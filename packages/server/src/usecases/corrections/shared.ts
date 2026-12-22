// What every correction shares (ronda 7 §2.1): the dry run, what an order's items took, the cost revision of an item
// (and of its sale) and the effect shown before and after.
import { BusinessError, type CorrectionEffect } from '@app/contract';
import {
  consumptionMovement, correctedItemCost, itemPieces, itemToPrint, orderCost, orderProfit, recipeNeed, round2, type SupplyUse,
} from '@app/core';
import {
  failureRunsOfOrders, getOrder, insertSupplyMovements, getSale, getSuppliesByIds, insertCostRevisions, listChannels, listLineItems, listProducts, orderRunSupplyLedger, saleOfOrder, taggedSupplyLedger, transaction, updateLineItem, updateSale,
  type Ctx, type Executor, type LineItemRow, type OrderRow, type ProductFull,
} from '@app/db';
import type { Deps } from '../../deps';
import { notFound } from '../../http';
import { cents, childrenOf, commissionOf, lineItemData, orderData } from '../sell/common';

/** Thrown inside the transaction to roll it back after a dry run; the effect travels with it. */
class DryRun extends Error {
  constructor(readonly effect: CorrectionEffect) { super('dry run'); }
}

export interface Applied<T> { effect: CorrectionEffect; value: T }

/** Runs a correction in one transaction; with `dryRun` it is rolled back and only the effect is returned (docs/12 §8). */
export async function runCorrection<T>(deps: Deps, dryRun: boolean, body: (tx: Executor) => Promise<Applied<T>>): Promise<{ applied: boolean; value: T | null; effect: CorrectionEffect }> {
  try {
    const r = await transaction(deps.db, async (tx) => {
      const out = await body(tx);
      if (dryRun) throw new DryRun(out.effect);
      return out;
    });
    return { applied: true, value: r.value, effect: r.effect };
  } catch (e) {
    if (e instanceof DryRun) return { applied: false, value: null, effect: e.effect };
    throw e;
  }
}

/** Items of an order that a correction can touch: a piece of a product (sets are not correctable yet, §10). */
/** Items whose cost a correction may revise: pieces of their own (an option's pieces cost 0, their cost is in the item that chose them). */
export const isCorrectable = (i: LineItemRow) => i.kind === 'piece' && !!i.productId && !i.optionOf;

export const toPrintOf = (i: LineItemRow) => (i.productId ? itemToPrint(lineItemData(i))[i.productId] ?? 0 : 0);
export const piecesOf = (i: LineItemRow) => itemPieces(lineItemData(i));

/**
 * What the system took for each item of an order, per supply (ronda 7 §2.3): once the order spent its supplies, what its print
 * runs and the corrections wrote (shared between items of the same piece in proportion to what each prints); before that, what
 * the recipe of the piece asks for the pieces it will print.
 */
export async function takenByItem(tx: Executor, ctx: Ctx, o: OrderRow, items: readonly LineItemRow[], recipeOf: (p: ProductFull) => readonly { supplyId: string; qty: number }[], products: ReadonlyMap<string, ProductFull>): Promise<Map<string, Map<string, number>>> {
  const out = new Map<string, Map<string, number>>();
  const pieces = items.filter(isCorrectable);
  const add = (itemId: string, supplyId: string, qty: number) => {
    const m = out.get(itemId) ?? new Map<string, number>();
    m.set(supplyId, round2((m.get(supplyId) ?? 0) + qty));
    out.set(itemId, m);
  };
  if (!o.runsLogged) {
    for (const i of pieces) {
      const p = products.get(i.productId!);
      if (p) for (const n of recipeNeed(recipeOf(p).map((r) => ({ supplyId: r.supplyId, quantity: r.qty })), toPrintOf(i))) add(i.id, n.supplyId, n.quantity);
    }
    return out;
  }
  const spent = new Map<string, Map<string, number>>();
  for (const e of await orderRunSupplyLedger(tx, ctx, o.id)) {
    if (!e.productId) continue;
    const m = spent.get(e.productId) ?? new Map<string, number>();
    m.set(e.supplyId, (m.get(e.supplyId) ?? 0) - e.qty);
    spent.set(e.productId, m);
  }
  for (const i of pieces) {
    const same = pieces.filter((x) => x.productId === i.productId);
    const total = same.reduce((a, x) => a + toPrintOf(x), 0);
    const share = total > 0 ? toPrintOf(i) / total : 1 / same.length;
    for (const [supplyId, q] of spent.get(i.productId!) ?? []) add(i.id, supplyId, q * share);
  }
  for (const e of await taggedSupplyLedger(tx, ctx, pieces.map((i) => i.id))) add(e.lineItemId!, e.supplyId, -e.qty);
  return out;
}

export interface Revision { item: LineItemRow; unitCostCents: number }

/** The new unit cost of an item when `real` replaces `before` in its supplies (§2.2). */
export function revisedUnitCostCents(i: LineItemRow, failurePct: number, before: readonly SupplyUse[], real: readonly SupplyUse[]) {
  return correctedItemCost({ unitCost: i.costCents / 100, pieces: piecesOf(i), failurePct, before, real }) * 100;
}

export interface SaleSnapshot { saleId: string; failureReserveCents: number; failureCostCents: number }

/**
 * Writes the new unit cost of each item (and of its copy in the sale, same position) and keeps the sale's failure reserve in
 * proportion to the items' cost. Returns what the sales had, so undoing puts it back. The old cost of each item stays in cost_revision.
 */
export async function writeRevisions(tx: Executor, ctx: Ctx, deps: Deps, correctionId: string, revs: readonly Revision[]): Promise<SaleSnapshot[]> {
  const snapshots = new Map<string, SaleSnapshot>();
  const byOrder = new Map<string, Revision[]>();
  for (const r of revs) byOrder.set(r.item.parentId, [...(byOrder.get(r.item.parentId) ?? []), r]);
  for (const [orderId, list] of byOrder) {
    const saleId = await saleOfOrder(tx, ctx, orderId);
    const saleItems = saleId ? await listLineItems(tx, ctx, 'sale', [saleId]) : [];
    const oldCost = (await listLineItems(tx, ctx, 'order', [orderId])).reduce((a, i) => a + i.qty * i.costCents, 0);
    let newCost = oldCost;
    const rows: Parameters<typeof insertCostRevisions>[2][number][] = [];
    for (const r of list) {
      const copy = saleItems.find((s) => s.position === r.item.position);
      await updateLineItem(tx, ctx, r.item.id, { costCents: r.unitCostCents });
      if (copy) await updateLineItem(tx, ctx, copy.id, { costCents: r.unitCostCents });
      rows.push({ id: deps.ids.next(), correctionId, lineItemId: r.item.id, saleItemId: copy?.id ?? null, beforeCents: r.item.costCents, afterCents: r.unitCostCents });
      newCost += r.item.qty * (r.unitCostCents - r.item.costCents);
    }
    await insertCostRevisions(tx, ctx, rows);
    const s = saleId ? await getSale(tx, ctx, saleId, { forUpdate: true }) : undefined;
    if (s && oldCost > 0) {
      snapshots.set(s.id, { saleId: s.id, failureReserveCents: s.failureReserveCents, failureCostCents: s.failureCostCents });
      // The reserve is a share of the items' cost; what the failures add above it is what is left of their losses.
      const reserve = Math.round((s.failureReserveCents * newCost) / oldCost);
      const losses = (await failureRunsOfOrders(tx, ctx, [orderId])).reduce((a, f) => a + f.lossCents, 0);
      await updateSale(tx, ctx, s.id, { failureReserveCents: reserve, failureCostCents: Math.max(0, losses - reserve) });
    }
  }
  return [...snapshots.values()];
}

export interface OrderPicture { orderId: string; number: number; saleId: string | null; costCents: number; profitCents: number }

/** Cost and profit of orders as they are now (the sale of a delivered order has the same items). */
export async function pictureOf(tx: Executor, ctx: Ctx, orderIds: readonly string[]): Promise<Map<string, OrderPicture>> {
  const out = new Map<string, OrderPicture>();
  if (!orderIds.length) return out;
  const channels = await listChannels(tx, ctx);
  const ch = await childrenOf(tx, ctx, 'order', orderIds);
  for (const id of orderIds) {
    const o = await getOrder(tx, ctx, id);
    if (!o) continue;
    const d = orderData(o, ch.items(id), ch.payments(id), commissionOf(channels, o.channelId), ch.supplies(id), ch.failures(id));
    out.set(id, { orderId: id, number: o.number, saleId: (await saleOfOrder(tx, ctx, id)) ?? null, costCents: cents(orderCost(d)), profitCents: cents(orderProfit(d)) });
  }
  return out;
}

export function effectOf(before: ReadonlyMap<string, OrderPicture>, after: ReadonlyMap<string, OrderPicture>, stock: CorrectionEffect['stock']): CorrectionEffect {
  const orders = [...before.values()].map((b) => {
    const a = after.get(b.orderId) ?? b;
    return { orderId: b.orderId, number: b.number, saleId: b.saleId, costBeforeCents: b.costCents, costAfterCents: a.costCents, profitBeforeCents: b.profitCents, profitAfterCents: a.profitCents };
  });
  return { stock, orders, profitDeltaCents: orders.reduce((s, o) => s + o.profitAfterCents - o.profitBeforeCents, 0) };
}

/** Supplies by id, each one found in this business and not archived by a split. */
export async function liveSupplies(tx: Executor, ctx: Ctx, ids: readonly string[]) {
  const found = new Map((await getSuppliesByIds(tx, ctx, ids)).map((s) => [s.id, s]));
  for (const id of ids) {
    const s = found.get(id);
    if (!s || s.deletedAt) throw notFound('supply');
    if (s.archivedAt) throw new BusinessError('SUPPLY_ARCHIVED', { supplyId: id });
  }
  return found;
}

export const productsById = async (tx: Executor, ctx: Ctx) => new Map((await listProducts(tx, ctx)).map((p) => [p.id, p]));

const ADJUSTMENT_REASON = { recipe: 'other', count: 'count', lost: 'lost', other: 'other' } as const;

/**
 * Writes the entries that make an item's supplies reach what was really spent: a `use`, or a positive adjustment when it was less.
 * Before the order spent its supplies the ledger has nothing to fix (only the cost changes). Returns the supplies that moved.
 */
export async function writeConsumption(
  tx: Executor, ctx: Ctx, deps: Deps,
  p: { correctionId: string; order: OrderRow; item: LineItemRow; taken: ReadonlyMap<string, number>; real: ReadonlyMap<string, number>; reason: keyof typeof ADJUSTMENT_REASON },
): Promise<string[]> {
  const moves = [...p.real].flatMap(([supplyId, q]) => {
    const m = consumptionMovement(p.taken.get(supplyId) ?? 0, q);
    return m ? [{ supplyId, ...m }] : [];
  });
  if (!p.order.runsLogged) return [];
  await insertSupplyMovements(tx, ctx, moves.map((m) => ({
    id: deps.ids.next(), supplyId: m.supplyId, on: deps.clock.today(), kind: m.kind, qty: m.quantity, note: `Corrección · Pedido #${p.order.number}`, refId: p.order.id,
    lineItemId: p.item.id, correctionId: p.correctionId, ...(m.kind === 'adjustment' ? { reason: ADJUSTMENT_REASON[p.reason] } : {}),
  })));
  return moves.map((m) => m.supplyId);
}
