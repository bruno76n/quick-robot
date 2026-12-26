// The shapes of «Costo real · de lo que ya imprimiste» (ronda 12 §3), apart from `real-cost.ts` (which loads them) so the piece views can
// show them without importing what loads them.
import { toCents, type ReferenceSource } from '@app/core';

/** The last good print (a plate or one alone) a piece or one of its parts entered with its real cost, and what each piece took. */
export interface LastPlate {
  runId: string; on: string; qty: number; minutes: number; grams: Record<string, number>; cost: number; partSlot: number | null; filKey: string;
  /** The slots it printed in another filament (ronda 10), to read its grams slot by slot. */
  overrides: readonly { slot: number; filamentId: string }[];
}
export interface RealCost {
  /** Pieces in Existencias (its own filament) and their average; null without pieces. */
  stock: { pieces: number; avg: number } | null;
  lastPlate: LastPlate | null;
  /** One printed alone: the piece's cost as it always was. */
  single: number;
  /** The cost profit and the warnings use. A real cost that is the piece's own (pieces from before) uses the piece's, with all its precision. */
  reference: { cost: number; source: ReferenceSource };
}

/** Whether the reference is another cost than the piece's own (only then do the screens say «con el costo real»). */
export const usesRealCost = (r: RealCost | undefined): r is RealCost => Boolean(r && r.reference.source !== 'single' && Math.abs(r.reference.cost - r.single) >= 0.005);

/** «Costo real · de lo que ya imprimiste» as the piece page shows it (ronda 12 §3). */
export function realCostView(r: RealCost) {
  const lp = r.lastPlate;
  return {
    stock: r.stock ? { pieces: r.stock.pieces, avgCents: toCents(r.stock.avg) } : null,
    lastPlate: lp ? { on: lp.on, qty: lp.qty, minutes: lp.minutes / Math.max(1, lp.qty), grams: Object.values(lp.grams).reduce((a, g) => a + g, 0) / Math.max(1, lp.qty), costCents: toCents(lp.cost) } : null,
    singleCents: toCents(r.single), refCostCents: toCents(r.reference.cost), source: r.reference.source,
  };
}
