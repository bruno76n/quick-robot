// What an order carries besides its items (ronda-5): the supplies spent on it as a whole (§2.7) and the slicer's batches
// set when production starts (§4 startProduction).
import { BusinessError, type OrderSupplyInput, type StartProductionInput, type Warning } from '@app/contract';
import { itemToPrint, round2 } from '@app/core';
import {
  getSuppliesByIds, insertSupplyMovements, listOrderSupplies, listProducts, replaceOrderSupplies, updateLineItem,
  type Ctx, type Executor, type LineItemRow, type OrderRow, type ProductFull,
} from '@app/db';
import { displayNames, loadCostingContext, supplyIdsOf } from '../../views/costing';
import { withAverages } from '../../views/stock-cost';
import { notFound } from '../../http';
import { assertOwnFilaments, batchRows, costItem, lineItemData, moveOptionSupplies, optionsCostCents, partsOfRow, pruneRow } from './common';
import { stockCostsOf } from './stock-at-delivery';

export const MAX_ORDER_SUPPLY_QTY = 100_000;

/** Quantity of a supply of the order: more than 0, at most 100,000 and two decimals at most (ORDER_SUPPLY_INVALID `quantity`). */
const validQuantity = (q: number) => Number.isFinite(q) && q > 0 && q <= MAX_ORDER_SUPPLY_QTY && Math.abs(q * 100 - Math.round(q * 100)) < 1e-6;

/**
 * Replaces the supplies of an order with what was sent. The unit cost is copied when a supply is added and kept for the ones
 * that were already there. In a ready order the difference is written to the supply ledger (a `use`, or a positive
 * `adjustment` when the quantity went down); before that, nothing moves until "Marcar listo".
 */
export async function applyOrderSupplies(tx: Executor, ctx: Ctx, o: Pick<OrderRow, 'id' | 'number' | 'status'>, input: readonly OrderSupplyInput[], nextId: () => string, today: string) {
  const seen = new Set<string>();
  for (const s of input) {
    if (!validQuantity(s.quantity)) throw new BusinessError('ORDER_SUPPLY_INVALID', { supplyId: s.supplyId, field: 'quantity' });
    if (seen.has(s.supplyId)) throw new BusinessError('ORDER_SUPPLY_INVALID', { supplyId: s.supplyId, field: 'duplicate' });
    seen.add(s.supplyId);
  }
  const before = await listOrderSupplies(tx, ctx, [o.id]);
  const had = new Map(before.map((r) => [r.supplyId, r]));
  const found = new Map((await getSuppliesByIds(tx, ctx, input.map((s) => s.supplyId))).map((s) => [s.id, s]));
  const rows = input.map((s) => {
    const sup = found.get(s.supplyId);
    const kept = had.get(s.supplyId);
    if (!sup || (sup.deletedAt && !kept)) throw notFound('supply');
    if (sup.usedIn !== 'order') throw new BusinessError('SUPPLY_NOT_FOR_ORDERS', { supplyId: s.supplyId });
    return { id: nextId(), supplyId: s.supplyId, quantity: round2(s.quantity), unitCostCents: kept?.unitCostCents ?? sup.costCents };
  });
  await replaceOrderSupplies(tx, ctx, o.id, rows);
  if (o.status !== 'ready') return;
  const now = new Map(rows.map((r) => [r.supplyId, r.quantity]));
  const moves = [...new Set([...had.keys(), ...now.keys()])].flatMap((supplyId) => {
    const diff = round2((now.get(supplyId) ?? 0) - (had.get(supplyId)?.quantity ?? 0));
    if (diff === 0) return [];
    const note = `Pedido #${o.number}`;
    return [diff > 0
      ? { id: nextId(), supplyId, on: today, kind: 'use', qty: -diff, note, refId: o.id }
      : { id: nextId(), supplyId, on: today, kind: 'adjustment', qty: -diff, note, refId: o.id, reason: 'other' }];
  });
  await insertSupplyMovements(tx, ctx, moves);
}

/** Marking ready spends the supplies of the order: one `use` per supply, ref = the order (case 7.3a: 3 → 2 frascos). */
export async function useOrderSupplies(tx: Executor, ctx: Ctx, o: Pick<OrderRow, 'id' | 'number'>, nextId: () => string, today: string, items: readonly LineItemRow[] = []) {
  const rows = await listOrderSupplies(tx, ctx, [o.id]);
  await insertSupplyMovements(tx, ctx, rows.map((r) => ({ id: nextId(), supplyId: r.supplyId, on: today, kind: 'use', qty: -r.quantity, note: `Pedido #${o.number}`, refId: o.id })));
  // The options chosen for its pieces (ronda 10 §3.2): one supply per piece, spent when the order is ready.
  await moveOptionSupplies(tx, ctx, items, 'use', { on: today, note: `Pedido #${o.number}`, refId: o.id, nextId });
}

/**
 * startProduction: puts, fixes or removes (`[]`) the batches of the given items, and drops the ones that no longer cover what is
 * printed, before the plan is made. Items whose batches change are recosted. Returns the rows as they are now.
 */
export async function applyStartBatches(tx: Executor, ctx: Ctx, items: readonly LineItemRow[], input: StartProductionInput['batches']): Promise<{ items: LineItemRow[]; warnings: Warning[] }> {
  const products: readonly ProductFull[] = await listProducts(tx, ctx);
  const byId = new Map(products.map((p) => [p.id, p]));
  const names = displayNames(products);
  const c = await withAverages(tx, ctx, await loadCostingContext(tx, ctx, supplyIdsOf(products)), products);
  const warnings: Warning[] = [];
  const asked = new Map<string, NonNullable<StartProductionInput['batches']>[number]['printBatches']>();
  for (const b of input ?? []) {
    if (!items.some((it) => it.id === b.lineItemId)) throw notFound('lineItem');
    asked.set(b.lineItemId, b.printBatches);
  }
  await assertOwnFilaments(tx, ctx, [...asked.values()]);
  const out: LineItemRow[] = [];
  for (const row of items) {
    let current = row;
    const pruned = pruneRow(row, byId, c, names, row.kind === 'set' ? partsOfRow(row, byId, c) : []);
    if (pruned) { current = (await updateLineItem(tx, ctx, row.id, pruned.patch))!; warnings.push(...pruned.warnings); }
    const sent = asked.get(row.id);
    // An item of an option's pieces (ronda 11 §2) costs nothing of its own: its pieces are costed in the item that chose them.
    if (sent && row.optionOf) throw new BusinessError('BATCH_INVALID', { productId: row.productId, field: 'piece' });
    if (sent) {
      const batches = batchRows(sent, itemToPrint(lineItemData(current)), byId, current.filamentOverrides);
      const parts = current.kind === 'set' ? partsOfRow(current, byId, c) : [];
      const { cost, partCosts } = costItem(byId, c, { kind: current.kind as 'piece' | 'set', productId: current.productId, qty: current.qty, extrasCents: current.extrasCents, fromStock: current.fromStock, printBatches: batches, filamentOverrides: current.filamentOverrides, plate: true }, current.kind === 'piece' ? [] : parts);
      current = (await updateLineItem(tx, ctx, row.id, {
        printBatches: batches.length ? batches : null, costCents: cost * 100 + optionsCostCents(current), stockCosts: stockCostsOf(current, byId, c),
        ...(current.parts ? { parts: current.parts.map((p, i) => ({ ...p, costCents: partCosts[i]! * 100 })) } : {}),
      }))!;
    }
    out.push(current);
  }
  return { items: out, warnings };
}
