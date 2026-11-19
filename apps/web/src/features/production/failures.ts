// Failed prints on screen (docs/06 §9, ronda-6 §5): the real cost of a failure while it is typed and what it does to an
// order. Money comes from `core`; the server recalculates and saves its own number (loss_cents).
import { failureCost, failureExcess, type FailureCostBreakdown } from '@app/core';
import type { PrinterView } from '@app/contract';
import { toPrinterCost } from '../products/costing';

export interface FailureSettings { kwhPriceCents: number; purgePct: number; failurePct: number }

/** Cost of a failure in pesos from the hours, the printer (none = average) and the grams of each filament. */
export function previewFailure(
  f: { hours: number; printerId: string; filaments: readonly { filamentId: string; grams: number }[] },
  printers: readonly PrinterView[], costPerGram: (filamentId: string) => number, s: FailureSettings,
): FailureCostBreakdown {
  const printer = f.printerId ? printers.find((p) => p.id === f.printerId) : undefined;
  return failureCost({
    hours: Math.max(0, Math.round(f.hours * 100) / 100), printer: printer ? toPrinterCost(printer) : null,
    filaments: f.filaments.filter((x) => x.grams > 0).map((x) => ({ grams: x.grams, costPerGram: costPerGram(x.filamentId) })),
  }, printers.map(toPrinterCost), { kwhPrice: s.kwhPriceCents / 100, purgePct: s.purgePct, failurePct: s.failurePct });
}

/** What one more failure does to an open order, in pesos: its reserve, what it already had over it, and how much this one drops the profit. */
export function effectOnOrder(o: { failureReserveCents: number; failures: readonly { runId: string; lossCents: number }[] }, loss: number, exceptRunId?: string) {
  const reserve = o.failureReserveCents / 100;
  const others = o.failures.filter((x) => x.runId !== exceptRunId).map((x) => x.lossCents / 100);
  const before = failureExcess(others, reserve);
  const after = failureExcess([...others, loss], reserve);
  return { reserve, others: others.reduce((a, x) => a + x, 0), before, after, drop: after - before };
}
