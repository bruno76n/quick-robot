// Recalcular lo gastado (docs/mejoras/ronda-7-ajuste.md §2.1): what today's recipe asks for against what an order's items took, per supply.
// It only moves stock; costs and profit are never touched. The recipe × pieces is `recipeNeed` and the entry to write is `consumptionMovement`.
import { round2 } from './money';
import { consumptionMovement } from './corrections';

export interface RecalcLine { orderId: string; itemId: string; supplyId: string; /** Today's recipe × the pieces the item prints. */ should: number; /** What the ledger took for it. */ deducted: number }
export interface RecalcRow extends RecalcLine {
  /** should − deducted: > 0 the order should have taken more. */
  diff: number;
  /** The ledger entry that closes the gap (a use, or a positive adjustment when it took too much). */
  movement: { kind: 'use' | 'adjustment'; quantity: number };
  /** Today's recipe spends less than what was taken. */
  lessThanTaken: boolean;
}

/** The lines that do not match, with the entry that fixes each; `supplyIds` limits them to the supplies chosen. */
export function recalcRows(lines: readonly RecalcLine[], opts: { supplyIds?: readonly string[] } = {}): RecalcRow[] {
  return lines.flatMap((l) => {
    if (opts.supplyIds && !opts.supplyIds.includes(l.supplyId)) return [];
    const movement = consumptionMovement(l.deducted, l.should);
    return movement ? [{ ...l, diff: round2(l.should - l.deducted), movement, lessThanTaken: l.should < l.deducted }] : [];
  });
}

export interface RecalcStock { supplyId: string; stockBefore: number; stockAfter: number; deltaQty: number; negative: boolean }

/** Stock of each supply before and after applying the rows (a stock below 0 is flagged, not blocked). */
export function recalcStock(rows: readonly RecalcRow[], stockOf: (supplyId: string) => number): RecalcStock[] {
  const delta = new Map<string, number>();
  for (const r of rows) delta.set(r.supplyId, round2((delta.get(r.supplyId) ?? 0) + r.movement.quantity));
  return [...delta].map(([supplyId, deltaQty]) => {
    const stockBefore = stockOf(supplyId);
    const stockAfter = round2(stockBefore + deltaQty);
    return { supplyId, stockBefore, stockAfter, deltaQty, negative: stockAfter < 0 };
  });
}
