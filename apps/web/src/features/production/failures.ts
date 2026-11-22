// Failed prints on screen (docs/06 §9, ronda-6 §5): the real cost of a failure while it is typed and what it does to an
// order. Money comes from `core`; the server recalculates and saves its own number (loss_cents).
import { failureCost, failureExcess, type FailureCostBreakdown, type SpoolPick } from '@app/core';
import type { PrinterView } from '@app/contract';
import type { PrintRunInput, PrintRunKind } from './api';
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

export interface NoPieceDraft {
  name: string; kind: PrintRunKind; printerId: string; hours: number; orderId: string | null; photoFileId?: string | null;
  rows: readonly { filamentId: string; grams: number; spools?: SpoolPick[] | undefined }[];
}
/** Validates a print without a piece (ronda 7 §2.8) and builds what is sent: no productId, qty, result or reason. */
export function buildNoPiece(d: NoPieceDraft, on: string): { error: 'name' | 'grams' | 'printer' } | { input: PrintRunInput } {
  const name = d.name.trim();
  if (!name || name.length > 80) return { error: 'name' };
  const filaments = d.rows.filter((r) => r.grams > 0).map((r) => ({ filamentId: r.filamentId, grams: r.grams, ...(r.spools ? { spools: r.spools } : {}) }));
  if (!filaments.length) return { error: 'grams' };
  const hours = Math.max(0, d.hours);
  if (hours > 0 && !d.printerId) return { error: 'printer' };
  return { input: { on, kind: d.kind, text: name, hours, printerId: d.printerId || null, filaments, orderId: d.orderId, ...(d.photoFileId ? { photoFileId: d.photoFileId } : {}) } };
}
