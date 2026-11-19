// Shared pieces of the phase 3 use cases: the stock state, the photo of the moment of a line item,
// and conversions from rows to the shapes core computes with.
import { BusinessError, type LineItemInput, type Warning } from '@app/contract';
import {
  activeBatch, blendedPieceCost, free as freeOf, itemNeed, itemToPrint, partQty, physical, pruneBatches, reserved, roundBatchGrams, setCost, setPrice, validateBatch,
  type LineItemData, type OrderStatus, type OrderStockView, type SaleData, type SetPart,
} from '@app/core';
import {
  failureRunsOfOrders, getCollection, getFilament, getSettings, listCollections, listLineItems, listOrderSupplies, listOrders, listPayments, listProducts, physicalStock,
  type Ctx, type Executor, type FailureRunRow, type LineItemRow, type OrderRow, type OrderSupplyRow, type PaymentRow, type PrintBatchRow, type ProductFull, type SaleFact, type SaleRow,
} from '@app/db';
import { batchCostOf, type CostingContext, costOf, displayNames, loadCostingContext, priceOf, setPartsOf, supplyIdsOf } from '../../views/costing';
import { notFound } from '../../http';

export const ACTIVE: readonly OrderStatus[] = ['quoted', 'accepted', 'in_production', 'ready'];
export const RESERVING: readonly OrderStatus[] = ['accepted', 'in_production', 'ready'];

export function lineItemData(r: LineItemRow): LineItemData {
  return {
    kind: r.kind as 'piece' | 'set', productId: r.productId, collectionId: r.collectionId, name: r.name, qty: r.qty,
    price: r.priceCents / 100, list: r.listCents / 100, cost: r.costCents / 100, extras: r.extrasCents / 100,
    parts: (r.parts ?? []).map((p) => ({ productId: p.productId, name: p.name, qty: p.qty, list: p.listCents / 100, cost: p.costCents / 100 })),
    ...(r.fromStock ? { fromStock: r.fromStock } : {}),
    ...(r.printBatches?.length ? { printBatches: r.printBatches } : {}),
  };
}

export const groupBy = <T, K>(rows: readonly T[], key: (r: T) => K) => {
  const m = new Map<K, T[]>();
  for (const r of rows) m.set(key(r), [...(m.get(key(r)) ?? []), r]);
  return m;
};

// ---------- Stock state ----------
export interface StockState {
  physical: Map<string, number>;
  tracks: Map<string, boolean>;
  orders: (OrderStockView & { number: number })[];
  reserved(productId: string, exceptOrderId?: string): number;
  free(productId: string, exceptOrderId?: string): number;
}

/** Physical per piece (ledger), and the orders that reserve pieces (docs/04 §5). */
export async function loadStock(ex: Executor, ctx: Ctx, products?: readonly ProductFull[]): Promise<StockState> {
  const list = products ?? await listProducts(ex, ctx);
  const ph = await physicalStock(ex, ctx);
  const orders = await listOrders(ex, ctx, { statuses: RESERVING });
  const items = groupBy(await listLineItems(ex, ctx, 'order', orders.map((o) => o.id)), (r) => r.parentId);
  const views = orders.map((o) => ({ id: o.id, number: o.number, status: o.status as OrderStatus, items: (items.get(o.id) ?? []).map(lineItemData), reserved: o.stockReserved }));
  const tracks = new Map(list.map((p) => [p.id, p.tracksStock]));
  const res = (id: string, except?: string) => (tracks.get(id) ? reserved(id, views, except) : 0);
  return {
    physical: ph, tracks, orders: views, reserved: res,
    free: (id, except) => (tracks.get(id) ? freeOf(physical([ph.get(id) ?? 0]), res(id, except)) : 0),
  };
}

/** INSUFFICIENT_STOCK when a sale needs more free pieces than there are. */
export function assertStock(need: Record<string, number>, st: StockState, names: Map<string, string>) {
  const short = Object.entries(need).filter(([id, n]) => st.tracks.get(id) && n > st.free(id))
    .map(([id, n]) => ({ productId: id, name: names.get(id) ?? '', requested: n, free: st.free(id) }));
  if (short.length) throw new BusinessError('INSUFFICIENT_STOCK', { items: short, productId: short[0]!.productId, name: short[0]!.name, requested: short[0]!.requested, free: short[0]!.free });
}

export function needOf(items: readonly LineItemData[]) {
  const out: Record<string, number> = {};
  for (const it of items) for (const [id, n] of Object.entries(itemNeed(it))) out[id] = (out[id] ?? 0) + n;
  return out;
}

// ---------- Photo of the moment ----------
export type NewItem = Omit<LineItemRow, 'workspaceId' | 'createdAt' | 'updatedAt' | 'parentKind' | 'parentId'>;

type CostedPart = SetPart & { name: string };

/**
 * Unit cost of an item and of each of its parts, with the batches that still cover what is printed (docs/04 §2, §4):
 * pieces taken from the shelf keep the piece's own cost, printed ones the cost with the batch. Without a batch it is the piece's cost.
 */
export function costItem(
  byId: ReadonlyMap<string, ProductFull>, c: CostingContext,
  it: { kind: 'piece' | 'set'; productId: string | null; qty: number; extrasCents: number; fromStock: Record<string, number> | null; printBatches: readonly PrintBatchRow[] | null },
  parts: readonly CostedPart[],
): { cost: number; partCosts: number[] } {
  const data: LineItemData = {
    kind: it.kind, productId: it.productId, name: '', qty: it.qty, price: 0, list: 0, cost: 0,
    parts: parts.map((p) => ({ productId: p.productId, name: p.name, qty: p.qty, list: p.listPrice, cost: p.cost })),
    ...(it.fromStock ? { fromStock: it.fromStock } : {}), ...(it.printBatches?.length ? { printBatches: it.printBatches } : {}),
  };
  const need = itemNeed(data);
  const toPrint = itemToPrint(data);
  const average = (productId: string, base: number) => {
    const b = activeBatch(data, productId);
    const p = byId.get(productId);
    return b && p ? blendedPieceCost(need[productId] ?? 0, toPrint[productId] ?? 0, base, batchCostOf(p, c, b).total) : base;
  };
  if (it.kind === 'piece') {
    const p = byId.get(it.productId!);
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

/** What the person sent as batches of an item, checked and ready to store with its `n` (BATCH_INVALID otherwise). */
export function batchRows(input: NonNullable<LineItemInput['printBatches']>, toPrint: Readonly<Record<string, number>>, byId: ReadonlyMap<string, ProductFull>): PrintBatchRow[] {
  const seen = new Set<string>();
  return input.map((b) => {
    const dup = seen.has(b.productId);
    seen.add(b.productId);
    const grams: Record<string, number> = {};
    let repeated = false;
    for (const g of b.grams) { repeated ||= g.filamentId in grams; grams[g.filamentId] = g.grams; }
    const filamentsOf = (id: string) => (byId.get(id)?.filaments ?? []).map((f) => f.filamentId);
    const problem = dup ? { productId: b.productId, field: 'piece' as const } : validateBatch({ productId: b.productId, minutes: b.minutes, grams }, toPrint, filamentsOf);
    if (problem) throw new BusinessError('BATCH_INVALID', { ...problem });
    if (repeated) throw new BusinessError('BATCH_INVALID', { productId: b.productId, field: 'filament' });
    return { productId: b.productId, n: toPrint[b.productId]!, minutes: b.minutes, grams: Object.fromEntries(Object.entries(grams).map(([k, v]) => [k, roundBatchGrams(v)])) };
  });
}

/** Where the batches of an item come from when it is rebuilt: what was sent, else the ones of the same item before (§4). */
export interface BatchSource { previous?: readonly LineItemRow[]; warnings?: Warning[] }

/** Builds the frozen line items from what the interface sent; costs and list prices come from the server (docs/12 §3). */
export async function buildItems(ex: Executor, ctx: Ctx, inputs: readonly LineItemInput[], nextId: () => string, opts: { keepFromStock: boolean } & BatchSource): Promise<NewItem[]> {
  if (!inputs.length) throw new BusinessError('LINE_ITEMS_REQUIRED');
  await assertOwnFilaments(ex, ctx, inputs.map((i) => i.printBatches ?? []));
  const products = await listProducts(ex, ctx);
  const byId = new Map(products.map((p) => [p.id, p]));
  const names = displayNames(products);
  const c = await loadCostingContext(ex, ctx, supplyIdsOf(products));
  const cols = new Map((await listCollections(ex, ctx)).map((x) => [x.id, x]));
  return Promise.all(inputs.map(async (it, position): Promise<NewItem> => {
    const base = { id: nextId(), position, qty: it.qty, priceCents: it.priceCents, printerId: null, printBatches: null as PrintBatchRow[] | null };
    // Batches: sent ones are checked against what is printed; absent ones are kept if the item is the same and its `n` did not change.
    const withBatches = (row: NewItem, parts: readonly CostedPart[]): NewItem => {
      if (!opts.keepFromStock) return row; // sales never carry batches
      const data = lineItemData({ ...row, workspaceId: ctx.workspaceId, parentKind: 'order', parentId: '', createdAt: new Date(), updatedAt: new Date() } as LineItemRow);
      const toPrint = itemToPrint(data);
      let batches: PrintBatchRow[] = [];
      if (it.printBatches) batches = batchRows(it.printBatches, toPrint, byId);
      else {
        const before = opts.previous?.[position];
        const same = before && before.kind === row.kind && before.productId === row.productId && before.collectionId === row.collectionId;
        if (same && before.printBatches?.length) {
          const pruned = pruneBatches({ ...data, printBatches: before.printBatches });
          batches = pruned.batches;
          for (const d of pruned.discarded) opts.warnings?.push(discardedWarning(d, byId, names));
        }
      }
      const { cost, partCosts } = costItem(byId, c, { kind: row.kind as 'piece' | 'set', productId: row.productId, qty: row.qty, extrasCents: row.extrasCents, fromStock: row.fromStock, printBatches: batches }, parts);
      return {
        ...row, printBatches: batches.length ? batches : null, costCents: cost * 100,
        parts: row.parts ? row.parts.map((p, i) => ({ ...p, costCents: partCosts[i]! * 100 })) : null,
      };
    };
    if (it.kind === 'piece') {
      const p = byId.get(it.productId!);
      if (!p) throw notFound('product');
      const total = costOf(p, c).total;
      const fromStock = opts.keepFromStock && it.fromStock?.[p.id] ? { [p.id]: Math.min(it.qty, it.fromStock[p.id]!) } : null;
      return withBatches({ ...base, kind: 'piece', productId: p.id, collectionId: null, name: names.get(p.id) ?? p.name, listCents: Math.round(priceOf(p, c, total) * 100), costCents: total * 100, extrasCents: 0, parts: null, fromStock }, []);
    }
    const col = cols.get(it.collectionId!) ?? await getCollection(ex, ctx, it.collectionId!);
    if (!col) throw notFound('collection');
    const parts = setPartsOf(col, byId, c);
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
  const { cost, partCosts } = costItem(byId, c, { kind: row.kind as 'piece' | 'set', productId: row.productId, qty: row.qty, extrasCents: row.extrasCents, fromStock: row.fromStock, printBatches: batches }, setParts);
  return {
    patch: { printBatches: batches.length ? batches : null, costCents: cost * 100, ...(row.parts ? { parts: row.parts.map((p, i) => ({ ...p, costCents: partCosts[i]! * 100 })) } : {}) },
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
