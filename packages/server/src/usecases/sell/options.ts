// Options chosen when selling (ronda 10 §3.2): checked against the piece's groups and what there is of their supplies, frozen with the item,
// and their supplies written to the ledger when they leave (a sale) or come back.
import { BusinessError, type LineItemInput } from '@app/contract';
import { chosenOptions, optionProductUse, optionsProblem, optionSupplyUse, picksOf, splitStockKey, type PickInput } from '@app/core';
import { insertSupplyMovements, supplyStocks, type Ctx, type Executor, type FrozenOption, type ProductFull } from '@app/db';
import { type CostingContext, saleOptionsOf } from '../../views/costing';
import { writeStock } from '../../views/stock-cost';

/** How many times an option was chosen (ronda 11 §3; what ronda 10 froze is once). */
const countOf = (o: Pick<FrozenOption, 'count'>) => o.count ?? 1;

/** What the options of an item add to its unit cost, in cents (frozen: recosting the piece keeps them). */
export const optionsCostCents = (r: { options?: readonly FrozenOption[] | null }) => (r.options ?? []).reduce((a, o) => a + o.costCents * countOf(o), 0);

/** What the options of an item add to its list price, in cents. */
export const optionsDeltaCents = (r: { options?: readonly FrozenOption[] | null }) => (r.options ?? []).reduce((a, o) => a + o.priceDeltaCents * countOf(o), 0);

/** Supplies the options of some items use, per supply (one per piece and pick). */
export function optionSupplies(items: readonly { qty: number; options?: readonly FrozenOption[] | null }[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const it of items) for (const u of optionSupplyUse(it.options ?? [], it.qty)) out.set(u.supplyId, (out.get(u.supplyId) ?? 0) + u.qty);
  return out;
}

/** Pieces of Existencias the options of products of some items use, by shelf key (ronda 11 §2). */
export function optionProducts(items: readonly { qty: number; options?: readonly FrozenOption[] | null }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const it of items) for (const u of optionProductUse(it.options ?? [], it.qty)) out[u.key] = (out[u.key] ?? 0) + u.qty;
  return out;
}

/**
 * Writes to Existencias what the options of products of a sale take (`use`: «option» movements, ronda 11 §2) or give back (`back`: «return»).
 * Pieces that do not track stock move nothing, as when they are sold.
 */
export async function moveOptionProducts(
  tx: Executor, ctx: Ctx, need: Readonly<Record<string, number>>, tracks: ReadonlyMap<string, boolean>, way: 'use' | 'back',
  opts: { on: string; note: string; refId: string; nextId: () => string; returnCosts?: ReadonlyMap<string, number | null> },
) {
  const rows = Object.entries(need).map(([key, n]) => ({ key, ...splitStockKey(key), n })).filter((m) => m.n > 0 && tracks.get(m.productId));
  if (!rows.length) return;
  // Ronda 12: they leave at the shelf's average; they come back at the cost they left with (case R5).
  await writeStock(tx, ctx, rows.map((m) => ({
    id: opts.nextId(), productId: m.productId, filKey: m.filKey, on: opts.on, kind: way === 'use' ? 'option' : 'return', qty: way === 'use' ? -m.n : m.n, note: opts.note, refId: opts.refId,
    ...(way === 'back' ? { unitCost: opts.returnCosts?.get(m.key) ?? null } : {}),
  })), opts.nextId);
}

/** Writes to the supply ledger what the options of some items use (`use`) or give back (`back`, a positive adjustment). */
export async function moveOptionSupplies(tx: Executor, ctx: Ctx, items: readonly { qty: number; options?: readonly FrozenOption[] | null }[], way: 'use' | 'back', opts: { on: string; note: string; refId: string; nextId: () => string }) {
  const uses = [...optionSupplies(items)].filter(([, n]) => n > 0);
  if (!uses.length) return;
  await insertSupplyMovements(tx, ctx, uses.map(([supplyId, n]) => (way === 'use'
    ? { id: opts.nextId(), supplyId, on: opts.on, kind: 'use', qty: -n, note: opts.note, refId: opts.refId }
    : { id: opts.nextId(), supplyId, on: opts.on, kind: 'adjustment', qty: n, note: opts.note, refId: opts.refId, reason: 'other' })));
}

/**
 * Checks the options of every piece item of a document (ronda 10 §3.2, ronda 11 §3): options of that piece, how many per group, repeats,
 * every required group chosen and, when `free` is given (a sale), enough of each supply and of each product's shelf adding all the lines.
 * Throws VALIDATION_ERROR, OPTION_REQUIRED, OPTION_PICK_COUNT, OPTION_NO_REPEAT or OPTION_OUT_OF_STOCK.
 */
export async function assertOptions(ex: Executor, ctx: Ctx, inputs: readonly LineItemInput[], byId: ReadonlyMap<string, ProductFull>, c: CostingContext, free: ((key: string) => number) | null) {
  const checkStock = free !== null;
  const byPiece = new Map<string, { i: number; qty: number; optionIds: PickInput[] }[]>();
  inputs.forEach((it, i) => {
    if (it.kind !== 'piece' || !it.productId) return;
    const p = byId.get(it.productId);
    if (!p?.optionGroups.length && !it.options?.length) return;
    byPiece.set(it.productId, [...(byPiece.get(it.productId) ?? []), { i, qty: it.qty, optionIds: it.options ?? [] }]);
  });
  if (!byPiece.size) return;
  const supplyIds = [...byId.values()].flatMap((p) => p.optionGroups.flatMap((g) => g.options.flatMap((o) => (o.supplyId ? [o.supplyId] : []))));
  const stock = checkStock ? await supplyStocks(ex, ctx, supplyIds) : new Map<string, { stock: number }>();
  const used: Record<string, number> = {};
  for (const [productId, lines] of byPiece) {
    const groups = saleOptionsOf(byId.get(productId)!, c);
    const problem = optionsProblem(groups, lines, (id) => (checkStock ? stock.get(id)?.stock ?? 0 : Number.POSITIVE_INFINITY), used, free ?? undefined);
    if (problem?.code === 'OPTION_INVALID') {
      const line = lines.find((l) => picksOf(l.optionIds).some((x) => x.optionId === problem.optionId)) ?? lines[0]!;
      throw new BusinessError('VALIDATION_ERROR', { fields: [{ path: `items[${line.i}].options`, rule: 'invalid' }] });
    }
    if (problem?.code === 'OPTION_REQUIRED') throw new BusinessError('OPTION_REQUIRED', { productId, group: problem.group });
    if (problem?.code === 'OPTION_PICK_COUNT') throw new BusinessError('OPTION_PICK_COUNT', { productId, group: problem.group, pickCount: problem.pickCount, picked: problem.picked });
    if (problem?.code === 'OPTION_NO_REPEAT') throw new BusinessError('OPTION_NO_REPEAT', { productId, group: problem.group, option: problem.option });
    if (problem?.code === 'OPTION_OUT_OF_STOCK') throw new BusinessError('OPTION_OUT_OF_STOCK', { optionId: problem.optionId, option: problem.option, available: problem.available });
    for (const l of lines) {
      const chosen = chosenOptions(groups, l.optionIds);
      for (const u of optionSupplyUse(chosen, l.qty)) used[u.supplyId] = (used[u.supplyId] ?? 0) + u.qty;
      for (const u of optionProductUse(chosen, l.qty)) used[u.key] = (used[u.key] ?? 0) + u.qty;
    }
  }
}

/**
 * The options chosen for a piece item, frozen as they are today (their cost now and their extra price, per pick) with how many times each
 * was chosen; an option of a product also keeps which product, shelf and units it takes (ronda 11 §2).
 */
export function frozenOptions(p: ProductFull, c: CostingContext, optionIds: readonly PickInput[] | undefined): FrozenOption[] | null {
  if (!optionIds?.length || !p.optionGroups.length) return null;
  const groups = saleOptionsOf(p, c);
  const hex = new Map(p.optionGroups.flatMap((g) => g.options.map((o) => [o.id, o.hex] as const)));
  const out = chosenOptions(groups, optionIds).map((o): FrozenOption => ({
    groupId: o.groupId, group: o.group, optionId: o.id, name: o.name, hex: hex.get(o.id) ?? null, supplyId: o.supplyId ?? null, costCents: o.cost * 100, priceDeltaCents: Math.round(o.priceDelta * 100),
    count: o.count,
    ...(o.kind === 'product' && o.productId ? { kind: 'product' as const, productId: o.productId, filKey: o.filKey ?? '', units: o.units ?? 1 } : {}),
  }));
  return out.length ? out : null;
}
