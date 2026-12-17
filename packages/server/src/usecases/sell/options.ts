// Options chosen when selling (ronda 10 §3.2): checked against the piece's groups and what there is of their supplies, frozen with the item,
// and their supplies written to the ledger when they leave (a sale) or come back.
import { BusinessError, type LineItemInput } from '@app/contract';
import { chosenOptions, optionsProblem, optionSupplyUse } from '@app/core';
import { insertSupplyMovements, supplyStocks, type Ctx, type Executor, type FrozenOption, type ProductFull } from '@app/db';
import { type CostingContext, saleOptionsOf } from '../../views/costing';

/** What the options of an item add to its unit cost, in cents (frozen: recosting the piece keeps them). */
export const optionsCostCents = (r: { options?: readonly FrozenOption[] | null }) => (r.options ?? []).reduce((a, o) => a + o.costCents, 0);

/** Supplies the options of some items use, per supply (one per piece). */
export function optionSupplies(items: readonly { qty: number; options?: readonly FrozenOption[] | null }[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const it of items) for (const u of optionSupplyUse((it.options ?? []).map((o) => ({ supplyId: o.supplyId })), it.qty)) out.set(u.supplyId, (out.get(u.supplyId) ?? 0) + u.qty);
  return out;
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
 * Checks the options of every piece item of a document (ronda 10 §3.2): options of that piece, one per group, every required group chosen
 * and, when `checkStock`, enough of each supply adding all the lines. Throws VALIDATION_ERROR, OPTION_REQUIRED or OPTION_OUT_OF_STOCK.
 */
export async function assertOptions(ex: Executor, ctx: Ctx, inputs: readonly LineItemInput[], byId: ReadonlyMap<string, ProductFull>, c: CostingContext, checkStock: boolean) {
  const byPiece = new Map<string, { i: number; qty: number; optionIds: string[] }[]>();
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
    const problem = optionsProblem(groups, lines, (id) => (checkStock ? stock.get(id)?.stock ?? 0 : Number.POSITIVE_INFINITY), used);
    if (problem?.code === 'OPTION_INVALID') {
      const line = lines.find((l) => l.optionIds.includes(problem.optionId)) ?? lines[0]!;
      throw new BusinessError('VALIDATION_ERROR', { fields: [{ path: `items[${line.i}].options`, rule: 'invalid' }] });
    }
    if (problem?.code === 'OPTION_REQUIRED') throw new BusinessError('OPTION_REQUIRED', { productId, group: problem.group });
    if (problem?.code === 'OPTION_OUT_OF_STOCK') throw new BusinessError('OPTION_OUT_OF_STOCK', { optionId: problem.optionId, option: problem.option, available: problem.available });
    for (const l of lines) for (const u of optionSupplyUse(chosenOptions(groups, l.optionIds), l.qty)) used[u.supplyId] = (used[u.supplyId] ?? 0) + u.qty;
  }
}

/** The options chosen for a piece item, frozen as they are today (their cost now and their extra price). */
export function frozenOptions(p: ProductFull, c: CostingContext, optionIds: readonly string[] | undefined): FrozenOption[] | null {
  if (!optionIds?.length || !p.optionGroups.length) return null;
  const groups = saleOptionsOf(p, c);
  const hex = new Map(p.optionGroups.flatMap((g) => g.options.map((o) => [o.id, o.hex] as const)));
  const out = chosenOptions(groups, optionIds).map((o) => ({
    groupId: o.groupId, group: o.group, optionId: o.id, name: o.name, hex: hex.get(o.id) ?? null, supplyId: o.supplyId ?? null, costCents: o.cost * 100, priceDeltaCents: Math.round(o.priceDelta * 100),
  }));
  return out.length ? out : null;
}

