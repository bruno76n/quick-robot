// Cost of Existencias (docs/04 §5 › Costo de las existencias, ronda 12): every shelf (a piece in one combination of filaments) keeps the
// real cost of what enters and sells at the moving average, like the cost per gram of a filament joins spools of different prices. The
// average is never written: it is folded from the ledger, like the pieces are summed (rule 9).
import { round2 } from './money';

/** A movement of a shelf as the fold reads it: pieces (+ in, − out) and the unit cost it entered with; null = at the average. */
export interface StockCostMove { qty: number; unitCost: number | null }
/** A movement after the fold: what entered or left at what unit cost, how many there are and the average after it. */
export interface StockCostRow { qty: number; unitCost: number; after: number; avg: number }
export interface StockCost {
  /** Pieces on the shelf: max(0, Σ movements), as Existencias counts them. */
  physical: number;
  /** Average cost of one piece (pesos, full precision; shown with 2 decimals). */
  avg: number;
  /** physical × avg. */
  value: number;
  /** Some entry took the piece's cost because there was no average yet (the movements from before this round). */
  usedFallback: boolean;
  rows: StockCostRow[];
}

/** Average after `n` pieces enter at `unitCost` on a shelf with `physical` pieces at `avg` (§2). With nothing on the shelf, it is the entry's. */
export function entryAverage(physical: number, avg: number | null, n: number, unitCost: number): number {
  if (physical <= 0 || avg === null) return unitCost;
  return (physical * avg + n * unitCost) / (physical + n);
}

/**
 * Folds the movements of a shelf, oldest first (§2, cases R1–R5). An entry with a cost moves the average; an entry without one (an
 * adjustment up, pieces of an order passing through, everything before this round) enters at the average, and when there is none yet at
 * `fallback`, the piece's cost in that filament (so a shelf with only old movements reads exactly as before). Exits leave at the average and
 * never move it. When the pieces reach zero the average is kept for entries without a cost, and the next entry with one sets it.
 */
export function stockCost(moves: readonly StockCostMove[], fallback: number): StockCost {
  let running = 0;
  let avg: number | null = null;
  let usedFallback = false;
  const rows: StockCostRow[] = [];
  for (const m of moves) {
    if (m.qty > 0) {
      let unit = m.unitCost;
      if (unit === null) { if (avg === null) { usedFallback = true; avg = fallback; } unit = avg; }
      avg = entryAverage(Math.max(0, running), avg, m.qty, unit);
      running += m.qty;
      rows.push({ qty: m.qty, unitCost: unit, after: running, avg });
    } else if (m.qty < 0) {
      const at = avg ?? fallback;
      running += m.qty;
      rows.push({ qty: m.qty, unitCost: at, after: running, avg: at });
    }
  }
  const physical = Math.max(0, running);
  const a = avg ?? fallback;
  return { physical, avg: a, value: physical * a, usedFallback, rows };
}

/**
 * The cost pieces come back at when a sale is cancelled or returned (case R5): the one they left at (the weighted average of its exits).
 * Null when some left without a recorded cost (before this round): they come back at the average, as before.
 */
export function returnCost(exits: readonly StockCostMove[]): number | null {
  const out = exits.filter((m) => m.qty < 0);
  if (!out.length || out.some((m) => m.unitCost === null)) return null;
  const n = out.reduce((a, m) => a - m.qty, 0);
  return out.reduce((a, m) => a - m.qty * m.unitCost!, 0) / n;
}

export type ReferenceSource = 'stock' | 'lastPlate' | 'single';

/**
 * The piece's reference cost (§3, case R6): the first that exists of the average in Existencias (with pieces), the cost per piece of the
 * last plate it was printed in, and the cost of printing one alone. Profit, margin, floor price, Productos and Inicio's attentions use it.
 * The real costs are the ones shown, to the cent («con el costo real ($6.38)»); the cost of one stays as it always was.
 */
export function referenceCost(r: { stock: { physical: number; avg: number } | null; lastPlate: number | null; single: number }): { cost: number; source: ReferenceSource } {
  if (r.stock && r.stock.physical > 0) return { cost: round2(r.stock.avg), source: 'stock' };
  if (r.lastPlate !== null) return { cost: round2(r.lastPlate), source: 'lastPlate' };
  return { cost: r.single, source: 'single' };
}

/**
 * «Usar lo de la última placa» (§4, case R7): what the last plate gave per piece (its time and grams ÷ its pieces) × the pieces to print,
 * as a batch of ronda 5. Minutes are whole and grams keep one decimal, like the batch the person writes.
 */
export function batchFromLastPlate(last: { qty: number; minutes: number; grams: Readonly<Record<string, number>> }, n: number): { n: number; minutes: number; grams: Record<string, number> } {
  const q = Math.max(1, last.qty);
  return {
    n, minutes: Math.max(1, Math.round((last.minutes / q) * n)),
    grams: Object.fromEntries(Object.entries(last.grams).map(([id, g]) => [id, Math.round((g / q) * n * 10) / 10])),
  };
}

/** Cost of a piece joined from its parts (§2): the parts' material, power and machine plus what the piece adds once, with the failures reserve. */
export function assembledPieceCost(partCosts: readonly number[], extrasAndSupplies: number, failurePct: number): number {
  return (partCosts.reduce((a, c) => a + c, 0) + extrasAndSupplies) / (1 - failurePct / 100);
}

/**
 * docs/04 › Costo de las existencias, caso R8 (ronda 12 adjustment): what the unit cost of an order item moves by when it is delivered.
 * Its pieces from Existencias were costed at `was` and leave at today's average `now`; what it printed does not move. Same unit as the costs.
 */
export function deliveryCostDelta(fromStock: readonly { n: number; was: number; now: number }[], qty: number): number {
  if (!(qty > 0)) return 0;
  return fromStock.reduce((a, s) => a + (s.n > 0 ? s.n * (s.now - s.was) : 0), 0) / qty;
}

