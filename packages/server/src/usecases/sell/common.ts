// Shared pieces of the phase 3 use cases: the stock state, the photo of the moment of a line item,
// and conversions from rows to the shapes core computes with.
import { BusinessError, type LineItemInput, type Warning } from '@app/contract';
import {
  activeBatch, blendedPieceCost, effectiveFilaments, filKeyOf, free as freeOf, itemNeed, itemStockNeed, itemToPrint, normalizeOverrides, overrideProblem, partQty, physical, pruneBatches, reserved,
  optionProductUse, roundBatchGrams, setCost, setPrice, slotsOfKey, splitStockKey, stockKey, validateBatch, type FilamentOverride, type LineItemData, type OrderStatus, type OrderStockView, type SaleData, type SetPart,
} from '@app/core';
import {
  failureRunsOfOrders, getCollection, getFilament, getSettings, listCollections, listLineItems, listOrderSupplies, listOrders, listPayments, listProducts, stockShelves,
  type Ctx, type Executor, type FailureRunRow, type FrozenOption, type LineItemRow, type OrderRow, type OrderSupplyRow, type PaymentRow, type PrintBatchRow, type ProductFull, type SaleFact, type SaleRow,
} from '@app/db';
import { asPrinted, batchCostOf, type CostingContext, costOf, costOfN, displayNames, loadCostingContext, priceOf, setPartsOf, stockUnitCost, supplyIdsOf, withGrams, withPieces } from '../../views/costing';
import { withAverages } from '../../views/stock-cost';
import { notFound } from '../../http';
import { assertOptions, frozenOptions, optionsCostCents, optionsDeltaCents } from './options';
import { stockCostsOf } from './stock-at-delivery';

export { moveOptionSupplies, optionsCostCents } from './options';

export const ACTIVE: readonly OrderStatus[] = ['quoted', 'accepted', 'in_production', 'ready'];
export const RESERVING: readonly OrderStatus[] = ['accepted', 'in_production', 'ready'];

export function lineItemData(r: LineItemRow): LineItemData {
  return {
    kind: r.kind as 'piece' | 'set', productId: r.productId, collectionId: r.collectionId, name: r.name, qty: r.qty,
    price: r.priceCents / 100, list: r.listCents / 100, cost: r.costCents / 100, extras: r.extrasCents / 100,
    parts: (r.parts ?? []).map((p) => ({ productId: p.productId, name: p.name, qty: p.qty, list: p.listCents / 100, cost: p.costCents / 100 })),
    ...(r.fromStock ? { fromStock: r.fromStock } : {}),
    ...(r.printBatches?.length ? { printBatches: r.printBatches } : {}),
    ...(r.filamentOverrides?.length ? { filamentOverrides: r.filamentOverrides } : {}),
  };
}

export const groupBy = <T, K>(rows: readonly T[], key: (r: T) => K) => {
  const m = new Map<K, T[]>();
  for (const r of rows) m.set(key(r), [...(m.get(key(r)) ?? []), r]);
  return m;
};

// ---------- Stock state ----------
/** A shelf of Existencias: a piece in one combination of filaments ('' = the piece's own), ronda 10 §2.5. */
export interface Shelf { key: string; productId: string; filKey: string; physical: number; lastOn: string | null }

/**
 * Existencias per shelf. Every method takes a shelf's key (`stockKey`): without a change of filament it is the piece's id, so what was
 * there before ronda 10 reads the same. `shelves(productId)` lists the piece's shelves, its own first.
 */
export interface StockState {
  physical: Map<string, number>;
  tracks: Map<string, boolean>;
  orders: (OrderStockView & { number: number })[];
  reserved(key: string, exceptOrderId?: string): number;
  free(key: string, exceptOrderId?: string): number;
  shelves(productId: string): Shelf[];
}

/** Physical per shelf (ledger), and the orders that reserve pieces (docs/04 §5). */
export async function loadStock(ex: Executor, ctx: Ctx, products?: readonly ProductFull[]): Promise<StockState> {
  const list = products ?? await listProducts(ex, ctx);
  const rows = await stockShelves(ex, ctx);
  const ph = new Map(rows.map((r) => [stockKey(r.productId, r.filKey), r.physical]));
  const byProduct = groupBy(rows.map((r): Shelf => ({ key: stockKey(r.productId, r.filKey), ...r })), (r) => r.productId);
  const orders = await listOrders(ex, ctx, { statuses: RESERVING });
  const items = groupBy(await listLineItems(ex, ctx, 'order', orders.map((o) => o.id)), (r) => r.parentId);
  const views = orders.map((o) => ({ id: o.id, number: o.number, status: o.status as OrderStatus, items: (items.get(o.id) ?? []).map(lineItemData), reserved: o.stockReserved }));
  const tracks = new Map(list.map((p) => [p.id, p.tracksStock]));
  const tracked = (key: string) => tracks.get(splitStockKey(key).productId) ?? false;
  const res = (key: string, except?: string) => (tracked(key) ? reserved(key, views, except) : 0);
  // Shelves that only orders know of (reserved but with no movement yet) still exist.
  const reservedKeys = new Set(views.flatMap((o) => [...Object.keys(o.reserved ?? {}), ...o.items.flatMap((it) => Object.keys(itemStockNeed(it)))]));
  return {
    physical: ph, tracks, orders: views, reserved: res,
    free: (key, except) => (tracked(key) ? freeOf(physical([ph.get(key) ?? 0]), res(key, except)) : 0),
    shelves: (productId) => {
      const own = byProduct.get(productId) ?? [];
      const extra = [...reservedKeys].map(splitStockKey).filter((k) => k.productId === productId && k.filKey && !own.some((s) => s.filKey === k.filKey) && res(stockKey(k.productId, k.filKey)) > 0)
        .map((k): Shelf => ({ key: stockKey(k.productId, k.filKey), productId, filKey: k.filKey, physical: 0, lastOn: null }));
      const all = [...own, ...extra];
      if (!all.some((s) => !s.filKey)) all.push({ key: productId, productId, filKey: '', physical: 0, lastOn: null });
      return all.sort((a, b) => Number(!!a.filKey) - Number(!!b.filKey) || a.filKey.localeCompare(b.filKey));
    },
  };
}

/** INSUFFICIENT_STOCK when a sale needs more free pieces of a shelf than there are (`need` by shelf key). */
export function assertStock(need: Record<string, number>, st: StockState, names: Map<string, string>) {
  const short = Object.entries(need).map(([key, n]) => ({ key, n, productId: splitStockKey(key).productId }))
    .filter(({ key, n, productId }) => st.tracks.get(productId) && n > st.free(key))
    .map(({ key, n, productId }) => ({ productId, filKey: splitStockKey(key).filKey, name: names.get(productId) ?? '', requested: n, free: st.free(key) }));
  if (short.length) throw new BusinessError('INSUFFICIENT_STOCK', { items: short, productId: short[0]!.productId, name: short[0]!.name, requested: short[0]!.requested, free: short[0]!.free });
}

/** The pieces some items take from or give back to Existencias, by shelf key (each item from its own filament's shelf). */
export function needOf(items: readonly LineItemData[]) {
  const out: Record<string, number> = {};
  for (const it of items) for (const [key, n] of Object.entries(itemStockNeed(it))) out[key] = (out[key] ?? 0) + n;
  return out;
}

/** The changes of filament of a piece item as the server keeps them: only real changes, checked against the piece, with their grams. */
export function overridesOf(p: ProductFull, input: readonly { slot: number; filamentId: string; grams?: number | undefined }[] | null | undefined, c: CostingContext, path = 'filamentOverrides'): FilamentOverride[] | null {
  if (!input?.length) return null;
  for (const o of input) if (!c.filaments.has(o.filamentId)) throw notFound('filament');
  const full = withGrams(p, input, c);
  const problem = overrideProblem(p.filaments, full);
  if (problem) {
    const i = full.findIndex((o) => o.slot === problem.slot);
    throw new BusinessError('VALIDATION_ERROR', { fields: [{ path: `${path}[${Math.max(0, i)}].${problem.field}`, rule: 'invalid' }] });
  }
  return normalizeOverrides(p.filaments, full);
}

// ---------- Photo of the moment ----------
export type NewItem = Omit<LineItemRow, 'workspaceId' | 'createdAt' | 'updatedAt' | 'parentKind' | 'parentId'>;

type CostedPart = SetPart & { name: string };

/**
 * Unit cost of an item and of each of its parts, with the batches that still cover what is printed (docs/04 §2, §4):
 * pieces taken from the shelf cost the shelf's average (ronda 12 §2; the piece's own cost when the context has no averages or the piece
 * does not track stock), printed ones the cost with the batch. Without a batch the printed ones cost the piece's cost.
 */
export function costItem(
  byId: ReadonlyMap<string, ProductFull>, c: CostingContext,
  it: {
    kind: 'piece' | 'set'; productId: string | null; qty: number; extrasCents: number; fromStock: Record<string, number> | null; printBatches: readonly PrintBatchRow[] | null;
    filamentOverrides?: readonly FilamentOverride[] | null;
    /** An order: the pieces it prints share their preparation (ronda 10 §2.1); a sale is costed piece by piece. */
    plate?: boolean;
  },
  parts: readonly CostedPart[],
): { cost: number; partCosts: number[] } {
  const data: LineItemData = {
    kind: it.kind, productId: it.productId, name: '', qty: it.qty, price: 0, list: 0, cost: 0,
    parts: parts.map((p) => ({ productId: p.productId, name: p.name, qty: p.qty, list: p.listPrice, cost: p.cost })),
    ...(it.fromStock ? { fromStock: it.fromStock } : {}), ...(it.printBatches?.length ? { printBatches: it.printBatches } : {}),
  };
  const need = itemNeed(data);
  const toPrint = itemToPrint(data);
  // A piece item in another filament is costed as printed in it (ronda 10 §2.4), from the shelf or printed.
  const pieceOf = (productId: string) => { const p = byId.get(productId); return p && it.kind === 'piece' ? asPrinted(p, it.filamentOverrides) : p; };
  // A set's parts come from the piece's own shelf; a piece item from the shelf of its filament (ronda 10 §2.5).
  const shelfOf = it.kind === 'piece' ? filKeyOf(it.filamentOverrides ?? null) : '';
  const average = (productId: string, base: number) => {
    const b = activeBatch(data, productId);
    const p = pieceOf(productId);
    const n = toPrint[productId] ?? 0;
    const fromShelf = (need[productId] ?? 0) - n > 0 ? stockUnitCost(c, byId.get(productId), shelfOf) ?? base : base;
    if (b && p) return blendedPieceCost(need[productId] ?? 0, n, fromShelf, batchCostOf(p, c, b).total);
    // Without the slicer's batch, the printed ones of an order take the preparation once (case P1); preparation 0 changes nothing.
    if (it.plate && p?.prepMinutes && n > 1) return blendedPieceCost(need[productId] ?? 0, n, fromShelf, costOfN(p, c, n).total);
    return blendedPieceCost(need[productId] ?? 0, n, fromShelf, base);
  };
  if (it.kind === 'piece') {
    const p = pieceOf(it.productId!);
    return { cost: p ? average(p.id, costOf(p, c).total) : 0, partCosts: [] };
  }
  const partCosts = parts.map((p) => average(p.productId, p.cost));
  return { cost: setCost(parts.map((p, i) => ({ ...p, cost: partCosts[i]! })), it.extrasCents / 100), partCosts };
}

/** A filament named in a batch must be one of this business (404 otherwise, docs/11 A01); whether the piece uses it is BATCH_INVALID. */
export async function assertOwnFilaments(ex: Executor, ctx: Ctx, lists: Iterable<readonly { grams: readonly { filamentId: string }[] }[]>): Promise<void> {
  const ids = new Set<string>();
  for (const l of lists) for (const x of l) for (const g of x.grams) ids.add(g.filamentId);
  for (const id of ids) if (!(await getFilament(ex, ctx, id))) throw notFound('filament');
}

/**
 * What the person sent as batches of an item, checked and ready to store with its `n` (BATCH_INVALID otherwise). The filaments of a piece
 * item in another filament are the ones it is printed with (`overrides`).
 */
export function batchRows(input: NonNullable<LineItemInput['printBatches']>, toPrint: Readonly<Record<string, number>>, byId: ReadonlyMap<string, ProductFull>, overrides?: readonly FilamentOverride[] | null): PrintBatchRow[] {
  const seen = new Set<string>();
  return input.map((b) => {
    const dup = seen.has(b.productId);
    seen.add(b.productId);
    const grams: Record<string, number> = {};
    let repeated = false;
    for (const g of b.grams) { repeated ||= g.filamentId in grams; grams[g.filamentId] = g.grams; }
    const filamentsOf = (id: string) => effectiveFilaments(byId.get(id)?.filaments ?? [], overrides).map((f) => f.filamentId);
    const problem = dup ? { productId: b.productId, field: 'piece' as const } : validateBatch({ productId: b.productId, minutes: b.minutes, grams }, toPrint, filamentsOf);
    if (problem) throw new BusinessError('BATCH_INVALID', { ...problem });
    if (repeated) throw new BusinessError('BATCH_INVALID', { productId: b.productId, field: 'filament' });
    return { productId: b.productId, n: toPrint[b.productId]!, minutes: b.minutes, grams: Object.fromEntries(Object.entries(grams).map(([k, v]) => [k, roundBatchGrams(v)])) };
  });
}

/** Where the batches of an item come from when it is rebuilt: what was sent, else the ones of the same item before (§4). */
export interface BatchSource { previous?: readonly LineItemRow[]; warnings?: Warning[] }

/** Builds the frozen line items from what the interface sent; costs and list prices come from the server (docs/12 §3). */
/** A sale takes the piece from its shelf: the shelf's average (ronda 12 §2); an order is costed by costItem with what it prints. */
const saleUnitCost = (c: CostingContext, p: ProductFull, overrides: FilamentOverride[] | null, order: boolean) =>
  (order ? undefined : stockUnitCost(c, p, filKeyOf(overrides))) ?? costOf(asPrinted(p, overrides), c).total;

export async function buildItems(ex: Executor, ctx: Ctx, inputs: readonly LineItemInput[], nextId: () => string, opts: { keepFromStock: boolean } & BatchSource): Promise<NewItem[]> {
  if (!inputs.length) throw new BusinessError('LINE_ITEMS_REQUIRED');
  await assertOwnFilaments(ex, ctx, inputs.map((i) => i.printBatches ?? []));
  const products = await listProducts(ex, ctx);
  const [byId, names] = [new Map(products.map((p) => [p.id, p])), displayNames(products)] as const;
  const c = await withAverages(ex, ctx, withPieces(await loadCostingContext(ex, ctx, supplyIdsOf(products)), products), products); // ronda 12 §2
  const cols = new Map((await listCollections(ex, ctx)).map((x) => [x.id, x]));
  // Options: a sale takes their supplies and products now, so it checks there are enough; an order does not (ronda 10 §3.2, ronda 11 §2).
  await assertOptions(ex, ctx, inputs, byId, c, opts.keepFromStock ? null : await optionFree(ex, ctx, inputs, byId, products));
  const items = await Promise.all(inputs.map(async (it, position): Promise<NewItem> => {
    const base = { id: nextId(), position, qty: it.qty, priceCents: it.priceCents, printerId: null, printBatches: null as PrintBatchRow[] | null, filamentOverrides: null as FilamentOverride[] | null, options: null as FrozenOption[] | null, optionOf: null as string | null, stockCosts: null as Record<string, number> | null };
    // Batches: sent ones are checked against what is printed; absent ones are kept if the item is the same and its `n` did not change.
    const withBatches = (row: NewItem, parts: readonly CostedPart[]): NewItem => {
      if (!opts.keepFromStock) return row; // sales never carry batches
      const data = lineItemData({ ...row, workspaceId: ctx.workspaceId, parentKind: 'order', parentId: '', createdAt: new Date(), updatedAt: new Date() } as LineItemRow);
      const toPrint = itemToPrint(data);
      let batches: PrintBatchRow[] = [];
      if (it.printBatches) batches = batchRows(it.printBatches, toPrint, byId, row.filamentOverrides);
      else {
        const before = opts.previous?.[position];
        // A batch was made for some filaments: another filament on the item is another plate (ronda 10).
        const same = before && before.kind === row.kind && before.productId === row.productId && before.collectionId === row.collectionId
          && JSON.stringify(before.filamentOverrides ?? null) === JSON.stringify(row.filamentOverrides ?? null);
        if (same && before.printBatches?.length) {
          const pruned = pruneBatches({ ...data, printBatches: before.printBatches });
          batches = pruned.batches;
          for (const d of pruned.discarded) opts.warnings?.push(discardedWarning(d, byId, names));
        }
      }
      const { cost, partCosts } = costItem(byId, c, { kind: row.kind as 'piece' | 'set', productId: row.productId, qty: row.qty, extrasCents: row.extrasCents, fromStock: row.fromStock, printBatches: batches, filamentOverrides: row.filamentOverrides, plate: opts.keepFromStock }, parts);
      return {
        ...row, printBatches: batches.length ? batches : null, costCents: cost * 100 + optionsCostCents(row), stockCosts: stockCostsOf(row, byId, c),
        parts: row.parts ? row.parts.map((p, i) => ({ ...p, costCents: partCosts[i]! * 100 })) : null,
      };
    };
    if (it.kind === 'piece') {
      const p = byId.get(it.productId!);
      if (!p) throw notFound('product');
      // The list price is the piece's plus its options' extras; the cost, the piece's in the item's filament plus its options' (ronda 10 §2.4, §3.2).
      const filamentOverrides = overridesOf(p, it.filamentOverrides, c, `items[${position}].filamentOverrides`);
      const options = frozenOptions(p, c, it.options);
      const listCents = Math.round(priceOf(p, c) * 100) + optionsDeltaCents({ options });
      const fromStock = opts.keepFromStock && it.fromStock?.[p.id] ? { [p.id]: Math.min(it.qty, it.fromStock[p.id]!) } : null;
      return withBatches({ ...base, kind: 'piece', productId: p.id, collectionId: null, name: names.get(p.id) ?? p.name, listCents, costCents: saleUnitCost(c, p, filamentOverrides, opts.keepFromStock) * 100 + optionsCostCents({ options }), extrasCents: 0, parts: null, fromStock, filamentOverrides, options }, []);
    }
    const col = cols.get(it.collectionId!) ?? await getCollection(ex, ctx, it.collectionId!);
    if (!col) throw notFound('collection');
    const parts = setPartsOf(col, byId, c).map((x) => (opts.keepFromStock ? x : { ...x, cost: stockUnitCost(c, byId.get(x.productId), '') ?? x.cost }));
    let fromStock: Record<string, number> | null = null;
    if (opts.keepFromStock && it.fromStock) {
      const need: Record<string, number> = {};
      for (const p of parts) need[p.productId] = (need[p.productId] ?? 0) + p.qty * it.qty;
      const fs = Object.fromEntries(Object.entries(it.fromStock).filter(([id, n]) => need[id] && n > 0).map(([id, n]) => [id, Math.min(n, need[id]!)]));
      fromStock = Object.keys(fs).length ? fs : null;
    }
    return withBatches({
      ...base, kind: 'set', productId: null, collectionId: col.id, name: col.name,
      listCents: Math.round(setPrice(col.priceCents === null ? null : col.priceCents / 100, parts) * 100),
      costCents: setCost(parts, col.extrasCents / 100) * 100, extrasCents: col.extrasCents,
      parts: parts.map((p) => ({ productId: p.productId, name: p.name, qty: p.qty, listCents: Math.round(p.listPrice * 100), costCents: p.cost * 100 })), fromStock,
    }, parts);
  }));
  return opts.keepFromStock ? [...items, ...optionItems(items, byId, names, c, nextId)] : items;
}

/**
 * The items of an order for what its options of products use (ronda 11 §2): one per item and shelf, after all the others, with price, list
 * and cost 0 (the option's cost is in its item) and `optionOf` = that item. They ask for every piece from Existencias; accepting reserves
 * what is free and the rest is printed, like any item.
 */
function optionItems(items: readonly NewItem[], byId: ReadonlyMap<string, ProductFull>, names: ReadonlyMap<string, string>, c: CostingContext, nextId: () => string): NewItem[] {
  const out: NewItem[] = [];
  for (const it of items) {
    for (const u of optionProductUse(it.options ?? [], it.qty)) {
      const p = byId.get(u.productId);
      if (!p || u.qty <= 0) continue;
      const overrides = u.filKey ? normalizeOverrides(p.filaments, withGrams(p, slotsOfKey(u.filKey), c)) : null;
      out.push({
        id: nextId(), position: items.length + out.length, qty: u.qty, priceCents: 0, printerId: null, printBatches: null, filamentOverrides: overrides?.length ? overrides : null, options: null,
        optionOf: it.id, kind: 'piece', productId: p.id, collectionId: null, name: names.get(p.id) ?? p.name, listCents: 0, costCents: 0, extrasCents: 0, parts: null,
        fromStock: { [p.id]: u.qty }, stockCosts: stockCostsOf({ kind: 'piece', fromStock: { [p.id]: u.qty }, filamentOverrides: overrides?.length ? overrides : null }, byId, c),
      });
    }
  }
  return out;
}

/** Free pieces of a shelf for the options of products of a sale; a piece that does not track stock is not limited (ronda 11 §2). */
async function optionFree(ex: Executor, ctx: Ctx, inputs: readonly LineItemInput[], byId: ReadonlyMap<string, ProductFull>, products: readonly ProductFull[]) {
  const uses = inputs.some((it) => it.kind === 'piece' && it.options?.length && byId.get(it.productId ?? '')?.optionGroups.some((g) => g.options.some((o) => o.kind === 'product')));
  if (!uses) return () => Number.POSITIVE_INFINITY;
  const st = await loadStock(ex, ctx, products);
  return (key: string) => (st.tracks.get(splitStockKey(key).productId) ? st.free(key) : Number.POSITIVE_INFINITY);
}

export const discardedWarning = (d: { productId: string; from: number; to: number }, byId: ReadonlyMap<string, { name: string }>, names: ReadonlyMap<string, string>): Warning => ({
  code: 'BATCH_DISCARDED', details: { productId: d.productId, name: names.get(d.productId) ?? byId.get(d.productId)?.name ?? '', from: d.from, to: d.to },
});

/**
 * Drops the batches of an item that no longer cover what is printed (fromStock changed) and recosts it. Returns the patch
 * for the row, or null when nothing changed, plus the notices (§2.5).
 */
export function pruneRow(row: LineItemRow, byId: ReadonlyMap<string, ProductFull>, c: CostingContext, names: ReadonlyMap<string, string>, setParts: readonly CostedPart[]) {
  if (!row.printBatches?.length) return null;
  const { batches, discarded } = pruneBatches(lineItemData(row));
  if (batches.length === row.printBatches.length) return null;
  const { cost, partCosts } = costItem(byId, c, { kind: row.kind as 'piece' | 'set', productId: row.productId, qty: row.qty, extrasCents: row.extrasCents, fromStock: row.fromStock, printBatches: batches, filamentOverrides: row.filamentOverrides, plate: true }, setParts);
  return {
    patch: { printBatches: batches.length ? batches : null, costCents: cost * 100 + optionsCostCents(row), stockCosts: stockCostsOf(row, byId, c), ...(row.parts ? { parts: row.parts.map((p, i) => ({ ...p, costCents: partCosts[i]! * 100 })) } : {}) },
    warnings: discarded.map((d) => discardedWarning(d, byId, names)),
  };
}

/** The parts of a set row as costed parts (with today's costs), to recost it. */
export const partsOfRow = (row: LineItemRow, byId: ReadonlyMap<string, ProductFull>, c: CostingContext): CostedPart[] =>
  (row.parts ?? []).map((p) => {
    const prod = byId.get(p.productId);
    const cost = prod ? costOf(prod, c).total : p.costCents / 100;
    return { productId: p.productId, name: p.name, qty: partQty(p.qty), listPrice: p.listCents / 100, cost };
  });

// ---------- Sales and orders as core data ----------
export const commissionOf = (channels: readonly { id: string; commissionPct: number }[], id: string) => channels.find((x) => x.id === id)?.commissionPct ?? 0;

export function saleData(s: SaleRow, items: readonly LineItemRow[], payments: readonly PaymentRow[], commissionPct: number): SaleData & { on: string; channelId: string } {
  return {
    id: s.id, on: s.on, channelId: s.channelId, items: items.map(lineItemData), commissionPct,
    payments: s.tracksPayments ? payments.map((p) => p.amountCents / 100) : null, suppliesCost: s.orderSuppliesCostCents / 100, failureCost: s.failureCostCents / 100,
    returned: s.return ? { on: s.return.on, restock: s.return.restock, refund: s.return.refundCents / 100, note: s.return.note } : null,
  };
}

export const suppliesOf = (rows: readonly OrderSupplyRow[]) => rows.map((s) => ({ quantity: s.quantity, unitCost: s.unitCostCents / 100 }));

/** Failed prints charged to an order and the workshop's failures %: the order's cost grows by what passes its reserve (ronda 6 §2.3). */
export interface OrderFailures { rows: readonly FailureRunRow[]; pct: number }
export const noFailures: OrderFailures = { rows: [], pct: 0 };

export function orderData(o: OrderRow, items: readonly LineItemRow[], payments: readonly PaymentRow[], commissionPct: number, supplies: readonly OrderSupplyRow[] = [], failures: OrderFailures = noFailures) {
  return {
    status: o.status as OrderStatus, items: items.map(lineItemData), commissionPct, payments: payments.map((p) => p.amountCents / 100), createdOn: o.createdOn, dueOn: o.dueOn,
    supplies: suppliesOf(supplies), failureLosses: failures.rows.map((r) => r.lossCents / 100), failurePct: failures.pct,
  };
}

/** Items and payments of many sales or orders in two queries. */
export async function childrenOf(ex: Executor, ctx: Ctx, kind: 'sale' | 'order', ids: readonly string[]) {
  const items = groupBy(await listLineItems(ex, ctx, kind, ids), (r) => r.parentId);
  const payments = groupBy(await listPayments(ex, ctx, kind, ids), (r) => r.parentId);
  const supplies = groupBy(kind === 'order' ? await listOrderSupplies(ex, ctx, ids) : [], (r) => r.orderId);
  const failureRows = groupBy(kind === 'order' ? await failureRunsOfOrders(ex, ctx, ids) : [], (r) => r.orderId);
  const pct = kind === 'order' ? (await getSettings(ex, ctx))?.failurePct ?? 0 : 0;
  return {
    items: (id: string) => items.get(id) ?? [], payments: (id: string) => payments.get(id) ?? [], supplies: (id: string) => supplies.get(id) ?? [],
    failures: (id: string): OrderFailures => ({ rows: failureRows.get(id) ?? [], pct }),
  };
}

/** Short text of the items: "2 × Llavero, 1 × Set". */
export const itemsText = (items: readonly { qty: number; name: string }[]) => items.map((i) => `${i.qty} × ${i.name}`).join(', ');
export const cents = (pesos: number) => Math.round(Math.round((pesos + Number.EPSILON) * 100) / 100 * 100);

/** A sale's sums as core data: one synthetic line with the totals (same income, commission, cost, profit and owed). */
export function factSale(f: SaleFact, commissionPct: number): SaleData {
  return {
    id: f.id, commissionPct, payments: f.tracksPayments ? [f.paidCents / 100] : null,
    items: [{ kind: 'piece', productId: null, name: '', qty: 1, price: f.grossCents / 100, list: f.listCents / 100, cost: f.costCents / 100 }],
    returned: f.return ? { on: f.return.on, restock: f.return.restock, refund: f.return.refundCents / 100, note: f.return.note } : null,
  };
}
