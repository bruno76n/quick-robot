// «Cambiar filamento» in «Poner en producción» (ronda 10 §2.6): each piece item shows the filament of each slot (the one it was armed
// with, if it changed) and can print in another. The material, the spools and the plan follow the chosen filaments; the assignment
// sends `filamentOverrides` only for an item whose filaments changed here, so without a change the body is the one of before.
import type { FilamentListItem } from '@app/contract';
import { filKeyOf } from '@app/core';
import { useState } from 'react';
import { SlotLine, swapGrams, swapNote, useDensityOf } from '../filament/swap';
import type { FilamentOverride, OrderItem } from './api';

type FilamentsOf = (productId: string) => readonly { filamentId: string; grams: number }[];
interface Slot { slot: number; own: string; filamentId: string; pieceGrams: number; grams: number }

export function useStartFilaments(filamentsOf: FilamentsOf, filaments: readonly FilamentListItem[]) {
  const [swaps, setSwaps] = useState<Record<string, Record<number, string>>>({});
  const densityOf = useDensityOf();
  const fil = (id: string) => filaments.find((f) => f.id === id);
  const slotsOf = (it: OrderItem): Slot[] => (it.kind !== 'piece' || !it.productId ? [] : filamentsOf(it.productId).map((f, slot) => {
    const saved = it.filamentOverrides?.find((o) => o.slot === slot);
    const filamentId = swaps[it.id]?.[slot] ?? saved?.filamentId ?? f.filamentId;
    const grams = filamentId === f.filamentId ? f.grams : filamentId === saved?.filamentId ? saved.grams : swapGrams(fil(f.filamentId), fil(filamentId), f.grams, densityOf);
    return { slot, own: f.filamentId, filamentId, pieceGrams: f.grams, grams };
  }));
  const overridesOf = (it: OrderItem): FilamentOverride[] => slotsOf(it).filter((s) => s.filamentId !== s.own).map((s) => ({ slot: s.slot, filamentId: s.filamentId, grams: s.grams }));
  /** The filaments changed in this dialog (choosing the ones it already had is no change). */
  const changed = (it: OrderItem) => Boolean(swaps[it.id]) && filKeyOf(overridesOf(it)) !== filKeyOf(it.filamentOverrides ?? []);
  /** The item as it will be printed: its new filaments, and without the slicer's batches (they were for the other filament). */
  const apply = (it: OrderItem): OrderItem => {
    if (!changed(it)) return it;
    const ov = overridesOf(it);
    return { ...it, printBatches: [], ...(ov.length ? { filamentOverrides: ov } : { filamentOverrides: [] }) };
  };
  const choose = (it: OrderItem, slot: number, filamentId: string) => setSwaps({ ...swaps, [it.id]: { ...(swaps[it.id] ?? {}), [slot]: filamentId } });
  // Ronda 11 §2: the pieces of an option print in the filament of the option's shelf; that is chosen in the piece, not here.
  const render = (it: OrderItem) => (it.optionOf ? [] : slotsOf(it)).map((s) => {
    const own = fil(s.own);
    const cur = fil(s.filamentId);
    return own && cur ? <SlotLine key={s.slot} own={own} current={cur} filaments={filaments} note={swapNote(own, cur, s.pieceGrams, densityOf)} onChange={(id) => choose(it, s.slot, id)} /> : null;
  });
  /** Spread into an assignment: `{ filamentOverrides }` when the item changed here ([] = back to the piece's own). */
  const assignment = (it: OrderItem) => (changed(it) ? { filamentOverrides: overridesOf(it) } : {});
  return { apply, render, assignment, changed, any: (items: readonly OrderItem[]) => items.some(changed) };
}
