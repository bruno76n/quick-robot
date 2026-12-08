// How a print, an item or a shelf in another filament is shown (ronda 10 §2.2, §2.5): per slot of the piece, its filament (name and
// swatch) and grams, and whether it was changed. Without changes nothing of this is added to a response.
import { effectiveFilaments, slotsOfKey, type FilamentOverride } from '@app/core';
import { listAllFilaments, type Ctx, type Executor } from '@app/db';

export interface FilamentLabel { name: string; hex: string }
export type Labels = ReadonlyMap<string, FilamentLabel>;

const GREY = '#c9c9d1';
export async function filamentLabels(ex: Executor, ctx: Ctx): Promise<Map<string, FilamentLabel>> {
  return new Map((await listAllFilaments(ex, ctx)).map((f) => [f.id, { name: `${f.material} ${f.color}`, hex: f.hex ?? GREY }]));
}
const label = (labels: Labels, id: string) => labels.get(id) ?? { name: '', hex: GREY };

/** Every slot of the piece as printed: its filament, its grams per piece and whether it is another than the piece's. */
export function slotsView(own: readonly { filamentId: string; grams: number }[], overrides: readonly FilamentOverride[] | null | undefined, labels: Labels) {
  return effectiveFilaments(own, overrides).map((f, slot) => ({
    slot, filamentId: f.filamentId, ...label(labels, f.filamentId), grams: f.grams, changed: !!overrides?.some((o) => o.slot === slot),
  }));
}

/** The changed slots of a shelf of Existencias, to name it («PETG Blanco»). */
export const shelfView = (filKey: string, labels: Labels) => slotsOfKey(filKey).map((s) => ({ slot: s.slot, filamentId: s.filamentId, ...label(labels, s.filamentId) }));
