// Ronda 10 §2.5: the shelves of a piece in the builder («¿Cuál?» when selling) as the slots a line changes.
import type { StockShelf } from '@app/contract';
import { slotsOfKey } from '@app/core';

/** The slots of a shelf's key as a line's `swap` (slot → filament); the piece's own shelf is no change. */
export const swapOfKey = (filKey: string): Record<number, string> => Object.fromEntries(slotsOfKey(filKey).map((s) => [s.slot, s.filamentId]));

/** The shelf a sale takes when the piece's own has nothing free: the first other one with free pieces; null = its own. */
export function firstShelfWith(shelves: readonly StockShelf[] | undefined): string | null {
  if (!shelves?.length) return null;
  if ((shelves.find((s) => s.filKey === '')?.free ?? 0) > 0) return null;
  return shelves.find((s) => s.filKey !== '' && s.free > 0)?.filKey ?? null;
}

/**
 * Ronda 12 §2: by shelf, the average cost of one piece in Existencias (pesos) and how many there are, when it is not the piece's own cost
 * (only shelves whose pieces entered with a real cost differ; the others cost the same and keep the builder as it was). Null = none.
 */
export function shelfCosts(p: { costCents: number; physical: number; avgCostCents?: number | undefined; shelves?: readonly StockShelf[] | undefined }): Record<string, { avg: number; physical: number }> | null {
  const list = p.shelves?.length ? p.shelves.map((s) => ({ filKey: s.filKey, avg: s.avgCostCents, physical: s.physical })) : [{ filKey: '', avg: p.avgCostCents, physical: p.physical }];
  const out = Object.fromEntries(list.filter((s) => s.avg !== undefined && (s.filKey !== '' || s.avg !== p.costCents)).map((s) => [s.filKey, { avg: s.avg! / 100, physical: s.physical }]));
  return Object.keys(out).length ? out : null;
}
