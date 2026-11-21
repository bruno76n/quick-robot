// Recalcular lo gastado (docs/12 §8, ronda-7-ajuste.md §2.1): match the stock with the orders already made. For every item of an order that
// already spent its supplies it compares today's recipe × the pieces it prints with what the ledger took, and moves the difference of
// stock. It never touches a cost, a sale or the profit, and it writes no cost revision.
import { BusinessError, type RecalcInput, type RecalcPreview } from '@app/contract';
import { recalcRows, recalcStock, recipeNeed, type RecalcLine } from '@app/core';
import {
  getSupply, insertCorrection, insertSupplyMovements, listLineItems, listOrders, listProducts, listSuppliesForRecalc, setCorrectionSummary, transaction,
  type Ctx, type Executor, type OrderRow,
} from '@app/db';
import type { Deps } from '../../deps';
import { notFound } from '../../http';
import { correctionView } from './history';
import { isCorrectable, takenByItem, toPrintOf } from './shared';

/** The day an order spent its supplies: when it was made ready; the delivery if there is no such day. */
const spentOn = (o: OrderRow) => o.readyOn ?? o.deliveredOn ?? o.createdOn;

interface Computed { rows: ReturnType<typeof recalcRows>; since: string | null; meta: Map<string, { orderNumber: number; product: string; pieces: number; spentOn: string; order: OrderRow }> }

async function compute(tx: Executor, ctx: Ctx, input: Pick<RecalcInput, 'since' | 'supplyIds'>): Promise<Computed> {
  const products = new Map((await listProducts(tx, ctx)).map((p) => [p.id, p]));
  const found = await listSuppliesForRecalc(tx, ctx);
  const live = new Map(found.filter((s) => !s.archivedAt).map((s) => [s.id, s]));
  for (const id of input.supplyIds ?? []) {
    const s = found.find((x) => x.id === id);
    if (!s) throw notFound('supply');
    if (s.archivedAt) throw new BusinessError('SUPPLY_ARCHIVED', { supplyId: id });
  }
  const orders = (await listOrders(tx, ctx, { statuses: ['ready', 'delivered'] })).filter((o) => !input.since || spentOn(o) >= input.since).sort((a, b) => a.number - b.number);
  const lines: RecalcLine[] = [];
  const meta: Computed['meta'] = new Map();
  for (const o of orders) {
    const items = await listLineItems(tx, ctx, 'order', [o.id]);
    // The ledger only (not the recipe): as if the order had already spent its supplies.
    const taken = await takenByItem(tx, ctx, { ...o, runsLogged: true }, items, () => [], products);
    for (const item of items.filter(isCorrectable)) {
      const p = products.get(item.productId!);
      if (!p) continue;
      const should = new Map(recipeNeed(p.supplies.map((r) => ({ supplyId: r.supplyId, quantity: r.qty })), toPrintOf(item)).map((n) => [n.supplyId, n.quantity]));
      const had = taken.get(item.id) ?? new Map<string, number>();
      for (const supplyId of new Set([...should.keys(), ...had.keys()])) {
        if (!live.has(supplyId)) continue;
        lines.push({ orderId: o.id, itemId: item.id, supplyId, should: should.get(supplyId) ?? 0, deducted: had.get(supplyId) ?? 0 });
      }
      meta.set(item.id, { orderNumber: o.number, product: p.name, pieces: toPrintOf(item), spentOn: spentOn(o), order: o });
    }
  }
  return { rows: recalcRows(lines, input.supplyIds ? { supplyIds: input.supplyIds } : {}), since: input.since ?? null, meta };
}

async function preview(tx: Executor, ctx: Ctx, c: Computed): Promise<RecalcPreview> {
  const found = new Map((await listSuppliesForRecalc(tx, ctx)).filter((s) => !s.archivedAt).map((s) => [s.id, s]));
  const stockOf = async (id: string) => (await getSupply(tx, ctx, id))!.stock;
  const stocks = recalcStock(c.rows, () => 0);
  const withStock = await Promise.all(stocks.map(async (s) => { const before = await stockOf(s.supplyId); const after = Math.round((before + s.deltaQty) * 100) / 100; return { ...s, stockBefore: before, stockAfter: after, negative: after < 0 }; }));
  const touched = new Set(c.rows.map((r) => r.orderId));
  const supplies = withStock.map((s) => ({
    supplyId: s.supplyId, name: found.get(s.supplyId)?.name ?? '', unit: found.get(s.supplyId)?.unit ?? '', stockBefore: s.stockBefore, stockAfter: s.stockAfter, deltaQty: s.deltaQty, negative: s.negative,
    rows: c.rows.filter((r) => r.supplyId === s.supplyId).map((r) => {
      const m = c.meta.get(r.itemId)!;
      return { orderId: r.orderId, orderNumber: m.orderNumber, lineItemId: r.itemId, product: m.product, pieces: m.pieces, should: r.should, deducted: r.deducted, diff: r.diff, spentOn: m.spentOn, lessThanTaken: r.lessThanTaken };
    }),
  })).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const matching = await Promise.all([...found.values()].filter((s) => s.usedIn === 'piece' && !supplies.some((x) => x.supplyId === s.id)).map(async (s) => ({ supplyId: s.id, name: s.name, unit: s.unit, stock: await stockOf(s.id) })));
  return { since: c.since, supplies, matching: matching.sort((a, b) => a.name.localeCompare(b.name, 'es')), ordersTouched: touched.size, costChangedCents: 0 };
}

/** What recalculating would do, without changing anything. Also feeds the notice of Insumos. */
export async function previewRecalcConsumption(_deps: Deps, ex: Executor, ctx: Ctx, input: Pick<RecalcInput, 'since' | 'supplyIds'>): Promise<RecalcPreview> {
  return preview(ex, ctx, await compute(ex, ctx, input));
}

/** The correction `recalc_consumption`, in one transaction; with `dryRun` it only answers what it would do. */
export async function recalcConsumption(deps: Deps, ctx: Ctx, input: RecalcInput) {
  if (input.dryRun) {
    const p = await previewRecalcConsumption(deps, deps.db, ctx, input);
    return { applied: false, correction: null, correctionId: null, ...p };
  }
  const out = await transaction(deps.db, async (tx) => {
    const c = await compute(tx, ctx, input);
    if (!c.rows.length) throw new BusinessError('RECALC_NOTHING_TO_DO');
    const view = await preview(tx, ctx, c);
    const correction = await insertCorrection(tx, ctx, { id: deps.ids.next(), kind: 'recalc_consumption', reason: null, note: input.note?.trim() || null, createdBy: ctx.userId, summary: {} });
    await insertSupplyMovements(tx, ctx, c.rows.map((r) => {
      const m = c.meta.get(r.itemId)!;
      return {
        id: deps.ids.next(), supplyId: r.supplyId, on: m.spentOn, kind: r.movement.kind, qty: r.movement.quantity, note: `Recalcular lo gastado · Pedido #${m.orderNumber}`, refId: r.orderId,
        lineItemId: r.itemId, correctionId: correction.id, ...(r.movement.kind === 'adjustment' ? { reason: 'other' } : {}),
      };
    }));
    // Nothing else is written: no cost, no sale, no cost revision. The summary says what was shown when confirming.
    const saved = await setCorrectionSummary(tx, ctx, correction.id, { recalc: { since: c.since, supplyIds: input.supplyIds ?? null, supplies: view.supplies.map(({ rows: _r, ...s }) => s), orders: [...new Set(c.rows.map((r) => r.orderId))] }, costChanged: false });
    return { saved: saved!, view };
  });
  return { applied: true, correction: await correctionView(deps.db, ctx, out.saved), correctionId: out.saved.id, ...out.view };
}
