// Print batches (docs/04 §2, §4; ronda 5): the time and grams the slicer gives for a whole plate of one piece in an
// order. The cost of a piece with a batch is the usual formula with the batch spread over its `n` pieces.
import { costProduct, type CostBreakdown, type CostSettings, type PrinterCost } from './costs';
import { itemToPrint, type LineItemData, type PrintBatch } from './line-items';

export const MAX_BATCH_MINUTES = 100_000;
export const MAX_BATCH_GRAMS = 100_000;

export type BatchField = 'minutes' | 'grams' | 'filament' | 'piece';
export interface BatchProblem { productId: string; field: BatchField }

/** Grams to one decimal (the slicer's precision); extra decimals are rounded away. */
export const roundBatchGrams = (g: number) => Math.round(g * 10) / 10;

export interface BatchPieceInput {
  extras: number;
  printer: PrinterCost | null;
  /** Filaments of the piece with their cost per gram: a batch can only use these. */
  filaments: readonly { filamentId: string; costPerGram: number }[];
  supplies: readonly { qty: number; unitCost: number }[];
}

/** Cost of ONE piece when `n` pieces are printed in a plate of `minutes` and `grams` (case 2.1b). */
export function costWithBatch(p: BatchPieceInput, b: Pick<PrintBatch, 'n' | 'minutes' | 'grams'>, printers: readonly PrinterCost[], s: CostSettings): CostBreakdown {
  const n = Math.max(1, b.n);
  return costProduct({
    hours: b.minutes / n / 60,
    extras: p.extras,
    printer: p.printer,
    filaments: p.filaments.map((f) => ({ grams: (b.grams[f.filamentId] ?? 0) / n, costPerGram: f.costPerGram })),
    supplies: p.supplies,
  }, printers, s);
}

/** Average cost of a piece of an item: `need` pieces, the ones not printed come from the shelf at the piece's own cost (case 2.3a). */
export function blendedPieceCost(need: number, toPrint: number, costOfPiece: number, costWithBatchPerPiece: number): number {
  if (need <= 0) return costOfPiece;
  const n = Math.min(need, Math.max(0, toPrint));
  return ((need - n) * costOfPiece + n * costWithBatchPerPiece) / need;
}

/** Why a batch is not acceptable, or null (BATCH_INVALID `details.field`). */
export function validateBatch(b: { productId: string; minutes: number; grams: Readonly<Record<string, number>> }, toPrint: Readonly<Record<string, number>>, filamentIdsOf: (productId: string) => readonly string[]): BatchProblem | null {
  const bad = (field: BatchField): BatchProblem => ({ productId: b.productId, field });
  if (!((toPrint[b.productId] ?? 0) > 0)) return bad('piece');
  if (!Number.isInteger(b.minutes) || b.minutes < 1 || b.minutes > MAX_BATCH_MINUTES) return bad('minutes');
  const allowed = new Set(filamentIdsOf(b.productId));
  for (const [id, g] of Object.entries(b.grams)) {
    if (!allowed.has(id)) return bad('filament');
    if (!Number.isFinite(g) || g < 0 || g > MAX_BATCH_GRAMS) return bad('grams');
  }
  return null;
}

export interface DiscardedBatch { productId: string; from: number; to: number }

/**
 * Keeps the batches that still cover exactly what is printed (§2.5). A piece that is no longer printed loses its batch
 * without a notice; one whose `n` changed loses it with a BATCH_DISCARDED notice.
 */
export function pruneBatches(it: LineItemData): { batches: PrintBatch[]; discarded: DiscardedBatch[] } {
  const toPrint = itemToPrint(it);
  const batches: PrintBatch[] = [];
  const discarded: DiscardedBatch[] = [];
  for (const b of it.printBatches ?? []) {
    const n = toPrint[b.productId] ?? 0;
    if (n === b.n && n > 0) batches.push(b);
    else if (n > 0) discarded.push({ productId: b.productId, from: b.n, to: n });
  }
  return { batches, discarded };
}
