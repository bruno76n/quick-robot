// Print failures (docs/04 §2.1, §8, §13; ronda 6): the real cost of a failed print, how an order's failure reserve
// covers them first, and what is left for the net profit and the "did the reserve reach" panel of Reports.
import { costProduct, type CostSettings, type PrinterCost } from './costs';

export interface FailureCostInput {
  hours: number;
  /** null = average of the printers. */
  printer: PrinterCost | null;
  filaments: readonly { grams: number; costPerGram: number }[];
}
export interface FailureCostBreakdown { M: number; L: number; Q: number; total: number }

/** Real cost of a failed print: material with purge + power + machine, no extras, no supplies, no failure reserve (case 2.1). */
export function failureCost(f: FailureCostInput, printers: readonly PrinterCost[], s: CostSettings): FailureCostBreakdown {
  const c = costProduct({ hours: f.hours, extras: 0, printer: f.printer, filaments: f.filaments, supplies: [] }, printers, s);
  return { M: c.M, L: c.L, Q: c.Q, total: c.M + c.L + c.Q };
}

/** The part of an order's article cost that is failure reserve: cost × failures % (case 2.3). */
export const failureReserve = (itemsCost: number, failurePct: number) => (itemsCost * failurePct) / 100;

/** What the failures of an order add to its cost: only what passes the reserve. */
export const failureExcess = (losses: readonly number[], reserve: number) => Math.max(0, losses.reduce((a, x) => a + x, 0) - reserve);

export type FailureBucket = 'without_order' | 'in_orders' | 'open_orders';
/** Where a failure counts: no order or a cancelled one → without order; delivered → in orders; still open → open orders (counts nowhere yet). */
export function failureBucket(orderStatus: string | null | undefined): FailureBucket {
  if (!orderStatus || orderStatus === 'cancelled') return 'without_order';
  return orderStatus === 'delivered' ? 'in_orders' : 'open_orders';
}

export interface FailuresReport {
  realCost: number;
  reserveCharged: number;
  /** real − reserve charged: > 0 the reserve fell short, < 0 it was enough. */
  gap: number;
  withoutOrder: number;
  inOrders: number;
  openOrders: number;
}

/** Reports panel (case 2.5): real cost = failures without order + failures of delivered orders; open orders do not count yet. */
export function failuresReport(runs: readonly { loss: number; bucket: FailureBucket }[], reserveCharged: number): FailuresReport {
  const sum = (b: FailureBucket) => runs.filter((r) => r.bucket === b).reduce((a, r) => a + r.loss, 0);
  const withoutOrder = sum('without_order');
  const inOrders = sum('in_orders');
  const realCost = withoutOrder + inOrders;
  return { realCost, reserveCharged, gap: realCost - reserveCharged, withoutOrder, inOrders, openOrders: sum('open_orders') };
}

/** Net profit = gross profit − expenses − failures that are not in an order (case 2.5a). */
export const netProfitAfterFailures = (gross: number, expenses: number, withoutOrder: number) => gross - expenses - withoutOrder;
