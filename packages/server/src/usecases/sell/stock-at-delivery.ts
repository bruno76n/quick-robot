// Ronda 12 adjustment (docs/decisiones.md › Ronda 12 · Ajuste · Costo del pedido al entregarse): an order item keeps the cost of a piece of
// each shelf it takes from Existencias, as it was costed; delivering moves the sale's cost to the average those pieces leave with that day,
// so the sale and Existencias always add up. What the order prints keeps its cost.
import { deliveryCostDelta, filKeyOf, stockKey } from '@app/core';
import type { LineItemRow, ProductFull } from '@app/db';
import { type CostingContext, stockUnitCost } from '../../views/costing';

type Row = Pick<LineItemRow, 'kind' | 'fromStock' | 'filamentOverrides'>;
/** A set's parts come from the piece's own shelf; a piece item from the shelf of its filament (ronda 10 §2.5). */
const filKeyOfRow = (row: Row) => (row.kind === 'piece' ? filKeyOf(row.filamentOverrides ?? null) : '');

/** The cost of one piece (cents) of each shelf the item takes from Existencias, with the averages in `c`; null when it takes none. */
export function stockCostsOf(row: Row, byId: ReadonlyMap<string, ProductFull>, c: CostingContext): Record<string, number> | null {
  const out: Record<string, number> = {};
  const filKey = filKeyOfRow(row);
  for (const [productId, n] of Object.entries(row.fromStock ?? {})) {
    const unit = n > 0 ? stockUnitCost(c, byId.get(productId), filKey) : null;
    if (unit !== null) out[stockKey(productId, filKey)] = Math.round(unit * 1_000_000) / 10_000;
  }
  return Object.keys(out).length ? out : null;
}

/**
 * What each item's unit cost moves by (cents) when delivered: its pieces from Existencias at today's average instead of the one it was
 * costed with. The pieces of an option (ronda 11 §2) move the item that chose them. Items from before this change have no `stockCosts`.
 */
export function deliveryCostDeltas(items: readonly LineItemRow[], byId: ReadonlyMap<string, ProductFull>, c: CostingContext): Map<string, number> {
  const lines = new Map<string, { n: number; was: number; now: number }[]>();
  for (const it of items) {
    if (!it.stockCosts) continue;
    const filKey = filKeyOfRow(it);
    const owner = it.optionOf ?? it.id;
    for (const [productId, n] of Object.entries(it.fromStock ?? {})) {
      const was = it.stockCosts[stockKey(productId, filKey)];
      const now = stockUnitCost(c, byId.get(productId), filKey);
      if (was !== undefined && now !== null) lines.set(owner, [...(lines.get(owner) ?? []), { n, was, now: now * 100 }]);
    }
  }
  const qty = new Map(items.map((it) => [it.id, it.qty]));
  return new Map([...lines].map(([id, l]) => [id, Math.round(deliveryCostDelta(l, qty.get(id) ?? 0) * 10_000) / 10_000]));
}
