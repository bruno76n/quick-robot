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
