// Printing a piece in another filament (mejoras/ronda-10.md §2, docs/04 §2 «Otro filamento» and §5 «Existencias por filamento»).
// The piece never changes: a print, an order item or a sale item may say which filament filled each slot of the piece and how many grams
// per piece. What is not changed is «el de la pieza». Everything saved before ronda 10 has no change, so every number stays the same.
import { normalizeName } from './catalog';
import { round1 } from './money';

/** A slot of the piece (its position in the piece's filament list) filled with another filament; grams are per piece. */
export interface FilamentOverride { slot: number; filamentId: string; grams: number }
export interface PieceFilament { filamentId: string; grams: number }

/** Densities by default, g/cm³ (ronda 10 §2.3). */
export const DEFAULT_DENSITIES: Readonly<Record<string, number>> = { pla: 1.24, petg: 1.27, abs: 1.04, asa: 1.07, tpu: 1.21, pc: 1.2, nylon: 1.14 };
export const DENSITY = { min: 0.5, max: 3 } as const;

/**
 * Density by default of a material name: its own (PLA, PETG, ABS, ASA, TPU, PC, Nylon) or the one its name starts with, followed by a space or
 * a sign («PLA+», «PLA Silk», «TPU 95A» → PLA, PLA, TPU; «PCTG» is not PC). Anything else has none (the same grams).
 */
export function defaultDensity(material: string): number | null {
  const k = normalizeName(material);
  if (!k) return null;
  for (const [base, d] of Object.entries(DEFAULT_DENSITIES)) if (k === base || (k.startsWith(base) && !/[a-z0-9]/.test(k.charAt(base.length)))) return d;
  return null;
}

/**
 * Grams of a slot printed in another material (case R10.1): grams × new density ÷ the piece's density, to 0.1 g. The same material, or a
 * material without density on either side, keeps the same grams.
 */
export function gramsInMaterial(grams: number, from: { material: string; density: number | null }, to: { material: string; density: number | null }): number {
  if (normalizeName(from.material) === normalizeName(to.material)) return grams;
  if (!from.density || !to.density) return grams;
  return round1((grams * to.density) / from.density);
}

/** How the grams change: heavier, lighter or the same (for «pesa un poco más / menos»). */
export function densityChange(from: number | null, to: number | null): 'more' | 'less' | 'same' {
  if (!from || !to || from === to) return 'same';
  return to > from ? 'more' : 'less';
}

/**
 * The changes that really change something, sorted by slot: a slot of the piece whose filament is another one. A change to the piece's own
 * filament is not a change («el de la pieza»). Null when there is none. Slots that the piece does not have are left to `overrideProblem`.
 */
export function normalizeOverrides(own: readonly PieceFilament[], overrides: readonly FilamentOverride[] | null | undefined): FilamentOverride[] | null {
  const out = (overrides ?? []).filter((o) => own[o.slot] && own[o.slot]!.filamentId !== o.filamentId)
    .map((o) => ({ slot: o.slot, filamentId: o.filamentId, grams: round1(o.grams) }))
    .sort((a, b) => a.slot - b.slot);
  return out.length ? out : null;
}

/** What is wrong with a list of changes for a piece: a slot it does not have, a slot twice, or grams out of range. */
export function overrideProblem(own: readonly PieceFilament[], overrides: readonly FilamentOverride[]): { slot: number; field: 'slot' | 'grams' } | null {
  const seen = new Set<number>();
  for (const o of overrides) {
    if (!Number.isInteger(o.slot) || o.slot < 0 || o.slot >= own.length || seen.has(o.slot)) return { slot: o.slot, field: 'slot' };
    seen.add(o.slot);
    if (!(o.grams > 0) || o.grams > 100_000) return { slot: o.slot, field: 'grams' };
  }
  return null;
}

/** The filaments of one piece as they were printed: the piece's, slot by slot, with the changed ones in their place. */
export function effectiveFilaments(own: readonly PieceFilament[], overrides?: readonly FilamentOverride[] | null): PieceFilament[] {
  if (!overrides?.length) return own.map((f) => ({ filamentId: f.filamentId, grams: f.grams }));
  return own.map((f, slot) => {
    const o = overrides.find((x) => x.slot === slot);
    return o ? { filamentId: o.filamentId, grams: o.grams } : { filamentId: f.filamentId, grams: f.grams };
  });
}

/**
 * The key of a combination of filaments in Existencias: '' is the piece's own; otherwise «slot:filament» of each changed slot, by slot
 * (`docs/05` stock_movement.fil_key). The grams are not part of it: 50 g or 51.2 g of PETG Blanco are the same pieces.
 */
export function filKeyOf(overrides: readonly { slot: number; filamentId: string }[] | null | undefined): string {
  return [...(overrides ?? [])].sort((a, b) => a.slot - b.slot).map((o) => `${o.slot}:${o.filamentId}`).join(',');
}

/** The changed slots a key names. */
export function slotsOfKey(filKey: string): { slot: number; filamentId: string }[] {
  if (!filKey) return [];
  return filKey.split(',').map((p) => { const i = p.indexOf(':'); return { slot: Number(p.slice(0, i)), filamentId: p.slice(i + 1) }; });
}

/** One shelf of Existencias: a piece in one combination of filaments. The piece's own is just its id (as before ronda 10). */
export const stockKey = (productId: string, filKey = '') => (filKey ? `${productId}/${filKey}` : productId);
export function splitStockKey(key: string): { productId: string; filKey: string } {
  const i = key.indexOf('/');
  return i < 0 ? { productId: key, filKey: '' } : { productId: key.slice(0, i), filKey: key.slice(i + 1) };
}

/** Days a filament row with nothing in it stays in sight after its last movement (ronda 10 §10-1). */
export const FILAMENT_ROW_DAYS = 30;

/** A row of a piece in another filament shows while it has pieces, reserved ones, or a movement in the last 30 days; the piece's own always does. */
export function filamentRowVisible(r: { filKey: string; physical: number; reserved: number; lastMovedOn: string | null }, today: string): boolean {
  if (!r.filKey || r.physical > 0 || r.reserved > 0) return true;
  if (!r.lastMovedOn) return false;
  return (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${r.lastMovedOn}T00:00:00Z`)) / 864e5 < FILAMENT_ROW_DAYS;
}

export interface FilamentChoice { id: string; material: string; color: string }

/** The list to pick a filament (ronda 10 §10-3): the piece's first, then the same material, then the rest by name. */
export function orderFilamentChoices<T extends FilamentChoice>(list: readonly T[], pieceFilamentId: string | null): T[] {
  const own = list.find((f) => f.id === pieceFilamentId);
  const mat = own ? normalizeName(own.material) : null;
  const name = (f: T) => `${f.material} ${f.color}`;
  const rank = (f: T) => (f.id === pieceFilamentId ? 0 : mat !== null && normalizeName(f.material) === mat ? 1 : 2);
  return [...list].sort((a, b) => rank(a) - rank(b) || name(a).localeCompare(name(b), 'es'));
}

/** A variant «has those filaments» when its filaments, slot by slot, are the ones the print would use (the grams do not matter). */
export function sameFilaments(a: readonly { filamentId: string }[], b: readonly { filamentId: string }[]): boolean {
  return a.length === b.length && a.every((f, i) => f.filamentId === b[i]!.filamentId);
}
