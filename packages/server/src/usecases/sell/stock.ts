// Existencias (docs/04 §5, docs/06 §11, docs/12 §8 › Producción y existencias).
import { BusinessError, type AdjustStockInput, type EnableStockInput, type StockShelf } from '@app/contract';
import { familyStockStatus, filamentRowVisible, soldCounts, stockKey, stockStatus, variantDisplayName } from '@app/core';
import {
  getProduct, listChannels, listCustomers, listOrders, listSales, listStockMovements, transaction, updateProduct,
  type Ctx, type Executor,
} from '@app/db';
import type { Deps } from '../../deps';
import { notFound } from '../../http';
import { asPrinted, costOf, loadCostingContext, priceOf, shelfOverrides, supplyIdsOf } from '../../views/costing';
import { photoUrl } from '../products';
import { loadStockCosts, type ShelfCost, writeStock } from '../../views/stock-cost';
import { ACTIVE, childrenOf, commissionOf, loadStock, saleData, type Shelf, type StockState } from './common';
import { filamentLabels, shelfView } from './fil-view';

/** One shelf: a piece in one combination of filaments (its key; the piece's id is its own filament). */
export const shelfLevel = (st: StockState, key: string) => {
  const physical = st.physical.get(key) ?? 0;
  const reserved = Math.min(physical, st.reserved(key));
  return { physical, reserved, free: Math.max(0, physical - reserved), status: stockStatus(physical, reserved) };
};

/** The shelves of a piece that are shown (ronda 10 §2.5): its own always; another filament while it has pieces or moved in the last 30 days. */
export const visibleShelves = (st: StockState, productId: string, today: string): (Shelf & ReturnType<typeof shelfLevel>)[] =>
  st.shelves(productId).map((s) => ({ ...s, ...shelfLevel(st, s.key) })).filter((s) => filamentRowVisible({ filKey: s.filKey, physical: s.physical, reserved: s.reserved, lastMovedOn: s.lastOn }, today));

/** A piece: the sum of its shelves and the family rule (case 5.3) when it has more than one; with one, as it always was. */
export const level = (st: StockState, id: string, today = '9999-12-31') => {
  const all = st.shelves(id).map((s) => shelfLevel(st, s.key));
  if (all.length === 1) return all[0]!;
  const sum = (k: 'physical' | 'reserved' | 'free') => all.reduce((a, x) => a + x[k], 0);
  const shown = visibleShelves(st, id, today);
  return { physical: sum('physical'), reserved: sum('reserved'), free: sum('free'), status: shown.length > 1 ? familyStockStatus(shown) : stockStatus(sum('physical'), sum('reserved')) };
};

/** Stock of some pieces (every filament together), for product tiles and the checks of phase 2 (PRODUCT_HAS_STOCK…). */
export async function stockOf(ex: Executor, ctx: Ctx, productIds: readonly string[]) {
  const st = await loadStock(ex, ctx);
  return new Map(productIds.map((id) => [id, level(st, id)]));
}

/** Ronda 10: the shelves in sight of the pieces that have more than one (for «¿Cuál?» when selling or reserving). */
export async function shelvesOf(ex: Executor, ctx: Ctx, productIds: readonly string[], today: string) {
  const st = await loadStock(ex, ctx);
  const out = new Map<string, StockShelf[]>();
  let labels: Awaited<ReturnType<typeof filamentLabels>> | null = null;
  for (const id of productIds) {
    const shelves = visibleShelves(st, id, today);
    if (shelves.length < 2) continue;
    labels ??= await filamentLabels(ex, ctx);
    out.set(id, shelves.map((s) => ({ filKey: s.filKey, filaments: shelfView(s.filKey, labels!), physical: s.physical, reserved: s.reserved, free: s.free, status: s.status })));
  }
  return out;
}

/** Folios of active orders that use a piece (PRODUCT_IN_ACTIVE_ORDERS). */
export async function activeOrderFolios(ex: Executor, ctx: Ctx, productId: string) {
  const orders = await listOrders(ex, ctx, { statuses: ACTIVE });
  const ch = await childrenOf(ex, ctx, 'order', orders.map((o) => o.id));
  return orders.filter((o) => ch.items(o.id).some((it) => it.productId === productId || (it.parts ?? []).some((p) => p.productId === productId))).map((o) => o.number);
}

/** Pieces sold (also inside sets) and sets sold; returned sales do not count. */
export async function soldOf(ex: Executor, ctx: Ctx) {
  const sales = await listSales(ex, ctx);
  const ch = await childrenOf(ex, ctx, 'sale', sales.map((s) => s.id));
  const channels = await listChannels(ex, ctx);
  return soldCounts(sales.map((s) => saleData(s, ch.items(s.id), ch.payments(s.id), commissionOf(channels, s.channelId))));
}

/**
 * The drawer of one shelf of a piece (`filKey`, '' = its own filament): its pieces, the orders that reserve them and its movements, at the
 * cost of the piece in that filament. A piece with other filaments also lists its shelves (ronda 10 §2.5).
 */
export async function stockDetail(deps: Deps, ex: Executor, ctx: Ctx, productId: string, filKey = '') {
  const p = await getProduct(ex, ctx, productId);
  if (!p) throw notFound('product');
  const st = await loadStock(ex, ctx);
  const c = await loadCostingContext(ex, ctx, supplyIdsOf([p]));
  const key = stockKey(productId, filKey);
  const total = costOf(asPrinted(p, shelfOverrides(p, filKey, c)), c).total;
  const shelf = (await loadStockCosts(ex, ctx, { productIds: [productId] })).get(key);
  const rows = shelfRows(shelf);
  const customers = new Map((await listCustomers(ex, ctx, { withDeleted: true })).map((x) => [x.id, x.name]));
  const orders = await listOrders(ex, ctx, { ids: st.orders.map((o) => o.id) });
  const reservedBy = st.orders.map((o) => ({ o, n: st.reserved(key) - st.reserved(key, o.id) })).filter((x) => x.n > 0)
    .map(({ o, n }) => ({ orderId: o.id, number: o.number, status: o.status, customer: customers.get(orders.find((r) => r.id === o.id)?.customerId ?? '') ?? '', qty: n }));
  const shelves = visibleShelves(st, productId, deps.clock.today());
  const labels = shelves.length > 1 || filKey ? await filamentLabels(ex, ctx) : new Map();
  return {
    productId: p.id, name: p.name, tracksStock: p.tracksStock, photoUrl: await photoUrl(deps, ctx, p.photoFileId),
    listCents: Math.round(priceOf(p, c) * 100), costCents: Math.round(total * 100), ...shelfLevel(st, key), reservedBy,
    // Ronda 12 §2: the shelf's average and value, and each movement with the cost it entered or left with and the average after it.
    avgCostCents: Math.round((shelf?.avg ?? total) * 100), valueCents: Math.round((shelf?.value ?? 0) * 100),
    movements: (await listStockMovements(ex, ctx, productId, { filKey })).map((m) => {
      const r = rows.get(m.id);
      return { id: m.id, on: m.on, kind: m.kind, qty: m.qty, note: m.note, refId: m.refId, ...(r ? { unitCostCents: Math.round(r.unitCost * 100), after: r.after, avgCents: Math.round(r.avg * 100) } : {}) };
    }),
    ...(filKey ? { filKey, filaments: shelfView(filKey, labels) } : {}),
    ...(shelves.length > 1 ? { shelves: shelves.map((s) => ({ filKey: s.filKey, filaments: shelfView(s.filKey, labels), physical: s.physical, reserved: s.reserved, free: s.free, status: s.status })) } : {}),
  };
}

/** Each movement of a shelf (by id) with what the fold of its cost says of it (ronda 12 §2). */
export function shelfRows(shelf: ShelfCost | undefined) {
  const out = new Map<string, ShelfCost['rows'][number]>();
  if (!shelf) return out;
  let i = 0;
  for (const m of shelf.moves) { if (m.qty === 0) continue; out.set(m.id, shelf.rows[i]!); i += 1; }
  return out;
}

/** A shelf named by the interface must be one the piece can have: its slots and filaments of this business (VALIDATION_ERROR / 404). */
async function assertShelf(tx: Executor, ctx: Ctx, p: { filaments: readonly unknown[] }, filKey: string) {
  if (!filKey) return;
  const c = await loadCostingContext(tx, ctx);
  const seen = new Set<number>();
  for (const part of filKey.split(',')) {
    const [slot, filamentId] = [Number(part.slice(0, part.indexOf(':'))), part.slice(part.indexOf(':') + 1)];
    if (slot >= p.filaments.length || seen.has(slot)) throw new BusinessError('VALIDATION_ERROR', { fields: [{ path: 'filKey', rule: 'invalid' }] });
    seen.add(slot);
    if (!c.filaments.has(filamentId)) throw notFound('filament');
  }
}

export async function enableStockTracking(deps: Deps, ctx: Ctx, productId: string, input: EnableStockInput) {
  const filKey = input.filKey ?? '';
  await transaction(deps.db, async (tx) => {
    const p = await getProduct(tx, ctx, productId, { forUpdate: true });
    if (!p) throw notFound('product');
    await assertShelf(tx, ctx, p, filKey);
    if (!p.tracksStock) await updateProduct(tx, ctx, productId, { tracksStock: true });
    // The initial count enters at the shelf's average, or at the piece's cost when it has none (ronda 12 §2).
    if (input.initialCount > 0) await writeStock(tx, ctx, [{ id: deps.ids.next(), productId, filKey, on: deps.clock.today(), kind: 'initial', qty: input.initialCount, note: '' }], () => deps.ids.next());
  });
  return stockDetail(deps, deps.db, ctx, productId, filKey);
}

/** Count (the real total) or a delta; never below what is reserved for orders (docs/06 §11). */
export async function adjustStock(deps: Deps, ctx: Ctx, productId: string, input: AdjustStockInput) {
  const filKey = input.filKey ?? '';
  await transaction(deps.db, async (tx) => {
    const p = await getProduct(tx, ctx, productId, { forUpdate: true });
    if (!p || !p.tracksStock) throw notFound('product');
    await assertShelf(tx, ctx, p, filKey);
    const st = await loadStock(tx, ctx);
    const { physical, reserved, free } = shelfLevel(st, stockKey(productId, filKey));
    const delta = input.mode === 'count' ? input.value - physical : input.value;
    if (input.mode === 'count' && input.value < reserved) throw new BusinessError('VALIDATION_ERROR', { fields: [{ path: 'value', rule: 'too_small', params: { min: reserved } }] });
    if (delta === 0) throw new BusinessError('COUNT_UNCHANGED');
    if (delta < 0 && -delta > free) {
      const parent = p.parentId ? await getProduct(tx, ctx, p.parentId) : undefined;
      const name = variantDisplayName(p.name, parent?.name, p.variantLabel);
      throw new BusinessError('INSUFFICIENT_STOCK', { items: [{ productId, name, requested: -delta, free }], productId, name, requested: -delta, free });
    }
    // Up: at the average (it does not move it); down: they leave at the average (ronda 12 §2).
    await writeStock(tx, ctx, [{ id: deps.ids.next(), productId, filKey, on: deps.clock.today(), kind: 'adjustment', qty: delta, note: input.note?.trim() ?? '' }], () => deps.ids.next());
  });
  return stockDetail(deps, deps.db, ctx, productId, filKey);
}
