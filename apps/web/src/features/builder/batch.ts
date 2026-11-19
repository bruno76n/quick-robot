// The slicer's time and grams for the plate of a piece printed in an order (docs/04 §2, ronda-5 §2). Drafts keep what
// the person typed; `core` does the money. The server recalculates and saves its own numbers.
import { roundBatchGrams } from '@app/core';
import { parseNumber } from '../../lib/input';

export interface BatchDraft { n: number; h: string; m: string; grams: Record<string, string> }
export interface ActiveBatch { n: number; minutes: number; grams: Record<string, number> }

export const draftMinutes = (b: Pick<BatchDraft, 'h' | 'm'>) => Math.max(0, Math.round(parseNumber(b.h) * 60 + parseNumber(b.m)));
const gramsOf = (b: BatchDraft, filamentId: string) => roundBatchGrams(Math.max(0, parseNumber(b.grams[filamentId] ?? '')));

/** The batch as `core` reads it, or null while the time is zero (the piece's own time and grams count until it is fixed). */
export function activeBatch(b: BatchDraft | undefined, printN: number, filamentIds: readonly string[]): ActiveBatch | null {
  if (!b || b.n !== printN || printN <= 0) return null;
  const minutes = draftMinutes(b);
  if (minutes < 1) return null;
  return { n: b.n, minutes, grams: Object.fromEntries(filamentIds.map((id) => [id, gramsOf(b, id)])) };
}

/** Starting values of the fields: the piece's own time and grams for `n` pieces (the person overwrites them). */
export function draftFromPiece(hoursEach: number, filaments: readonly { filamentId: string; grams: number }[], n: number): BatchDraft {
  const total = Math.max(1, Math.round(hoursEach * n * 60));
  return { n, h: String(Math.floor(total / 60)), m: String(total % 60), grams: Object.fromEntries(filaments.map((f) => [f.filamentId, String(roundBatchGrams(f.grams * n))])) };
}

export function draftFromServer(b: { n: number; minutes: number; grams: readonly { filamentId: string; grams: number }[] }): BatchDraft {
  return { n: b.n, h: String(Math.floor(b.minutes / 60)), m: String(b.minutes % 60), grams: Object.fromEntries(b.grams.map((g) => [g.filamentId, String(g.grams)])) };
}

export const toInput = (productId: string, b: ActiveBatch) => ({ productId, minutes: b.minutes, grams: Object.entries(b.grams).map(([filamentId, grams]) => ({ filamentId, grams })) });

/** "51 min", "6 h 21 min", "2 h". */
export function timeText(minutes: number): string {
  const m = Math.round(Math.max(0, minutes));
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
}
