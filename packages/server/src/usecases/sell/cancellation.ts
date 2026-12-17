// Cancelling an order (docs/04 §7, ronda 7 §2.6): the loss proposed for filament already spent and what the deposit becomes.
import { failureCost, itemHours, itemMaterial } from '@app/core';
import type { Ctx, Executor, LineItemRow, OrderRow } from '@app/db';
import { listProducts } from '@app/db';
import { loadCostingContext } from '../../views/costing';
import { lineItemData } from './common';

/** The order spent filament (deducted when production started) but has not logged its prints: only then is there a loss to propose. */
export const spentWithoutRuns = (o: Pick<OrderRow, 'filamentDeducted' | 'runsLogged'>) => o.filamentDeducted && !o.runsLogged;

/**
 * Loss of what was deducted: filament with purge + power + machine of each item, with its printer (the average without one),
 * no extras, no supplies and no failure reserve (ronda 6 §2.1). In pesos; 0 when nothing was deducted without logging.
 */
export async function suggestedCancelLoss(ex: Executor, ctx: Ctx, o: Pick<OrderRow, 'filamentDeducted' | 'runsLogged'>, items: readonly LineItemRow[]): Promise<number> {
  if (!spentWithoutRuns(o)) return 0;
  const products = new Map((await listProducts(ex, ctx)).map((p) => [p.id, p]));
  const c = await loadCostingContext(ex, ctx);
  return items.reduce((sum, row) => {
    const it = lineItemData(row);
    const grams = Object.entries(itemMaterial(it, (id) => products.get(id)?.filaments ?? [])).map(([filamentId, g]) => ({ grams: g, costPerGram: c.filamentCost.get(filamentId) ?? 0 }));
    const hours = itemHours(it, (id) => products.get(id)?.hours ?? 0, (id) => products.get(id)?.prepMinutes ?? 0);
    return sum + failureCost({ hours, printer: row.printerId ? c.printers.get(row.printerId) ?? null : null, filaments: grams }, c.allPrinters, c.settings).total;
  }, 0);
}
