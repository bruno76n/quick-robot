// «Registrar placa» (ronda 10 §2.3–2.5, reference/ronda-10/placa.html): what each row prints, the split of the plate with core (the same
// function the server uses), the body of POST /print-plates and the lines of «Lo que va a pasar». Pure, so each case is tested.
import type { PlateInput } from '@app/contract';
import { colourRows, filKeyOf, partMinutes, perPieceFromColours, splitPlate, type FilamentOverride, type PlateRowInput, type PlateSplit } from '@app/core';

/** What a row needs of its piece (from GET /products/:id). */
export interface PieceInfo {
  id: string; name: string; hours: number; prepMinutes?: number | undefined; tracksStock: boolean;
  filaments: readonly { filamentId: string; grams: number; minutes?: number | null | undefined }[];
}
/** «¿Para qué?» of a row as the select keeps it: 'stock', 'test' or 'order:<order item id>'. */
export type DestValue = string;
export interface RowDraft {
  key: string; productId: string; part: number | null; qty: string; dest: DestValue; failed: string;
  /** Ronda 10 §4: the slots this row prints in another filament, with the grams of one piece. Absent = as it comes (the piece's, or its
   *  order item's); `[]` = the piece's own, said on purpose (an order row whose item is in another filament). */
  over?: FilamentOverride[] | undefined;
  /** Ronda 10 §4.6: «Guardar también como variante», checked for these filaments (`filKey`) with this label. */
  asVariant?: { filKey: string; label: string } | undefined;
  /** Ronda 11 §4: «Varios colores»: the slot that changes and how many pieces of each colour (then `qty` is not used). */
  colours?: { slot: number; list: ColourDraft[] } | undefined;
  /** A row made from a colour of «Varios colores» (expandRows): that colour, for «Lo que va a pasar». */
  colourOf?: string | undefined;
}
/** A colour of a row of «Varios colores»: its filament, how many pieces and, when something failed, how many of them. */
export interface ColourDraft { key: string; filamentId: string; qty: string; failed: string }

/**
 * Ronda 11 §4 (case C1): a row of «Varios colores» is several rows of the same piece, one per colour with the slot in that colour (core ›
 * colourRows), and is previewed and saved as them; the other rows stay as they are. `gramsOf` gives the grams of one piece of the slot in
 * another filament (by density, as «Cambiar filamento»).
 */
export function expandRows(rows: readonly RowDraft[], pieces: ReadonlyMap<string, PieceInfo>, gramsOf: (own: { filamentId: string; grams: number }, to: string) => number, overOf: (r: RowDraft) => readonly FilamentOverride[] = (r) => r.over ?? []): RowDraft[] {
  return rows.flatMap((r) => {
    const p = pieces.get(r.productId);
    if (!r.colours) return [r];
    if (!p || !p.filaments[r.colours.slot]) return [];
    const own = p.filaments.map((f) => ({ filamentId: f.filamentId, grams: f.grams }));
    const slot = r.colours.slot;
    return r.colours.list.filter((c) => c.filamentId && qtyOf(c) > 0).map((c) => {
      const [x] = colourRows({ qty: qtyOf(c), filamentOverrides: [...overOf(r)] }, own, slot, [{ filamentId: c.filamentId, qty: qtyOf(c) }], (id) => gramsOf(own[slot]!, id));
      // In the piece's own filaments a row for Existencias sends nothing, as a row of «Un color» does; one for an order says it on purpose.
      const over = x!.filamentOverrides ?? (r.dest.startsWith('order:') ? [] : undefined);
      return { ...r, key: `${r.key}.${c.key}`, qty: String(x!.qty), failed: c.failed, over, colours: undefined, asVariant: undefined, colourOf: c.filamentId };
    });
  });
}

/** The row may save its filaments as a variant: complete piece, for Existencias, in another filament (docs/12 › logPlate). */
export const canSaveAsVariant = (r: Pick<RowDraft, 'part' | 'dest' | 'over'>) => r.part === null && r.dest === 'stock' && Boolean(r.over?.length);
export interface PlateDraft { on: string; printerId: string; rows: readonly RowDraft[]; realH: string; realM: string; realG: Readonly<Record<string, string>>; failed: boolean; spools: Readonly<Record<string, string>>; photoFileId: string | null }
export type PlateError = 'printer' | 'rows' | 'qty';

const n = (v: string) => { const x = Number.parseFloat(String(v).replace(/[,\s]/g, '')); return Number.isFinite(x) ? x : 0; };
export const qtyOf = (r: Pick<RowDraft, 'qty'>) => Math.max(0, Math.round(n(r.qty)));

/** Time (min) and grams of one unit of the row: the piece, or one of its parts (§2.2: the colour's own time, or the time spread by grams). */
export function unitOf(p: PieceInfo, part: number | null, over: readonly FilamentOverride[] = []): { minutes: number; grams: Record<string, number>; prep: number } {
  const perPiece = perPieceFromColours(p.filaments, p.hours * 60);
  // Another filament changes what is spent, not the time (§4.1).
  const printed = p.filaments.map((f, slot) => { const o = over.find((x) => x.slot === slot); return o ? { ...f, filamentId: o.filamentId, grams: o.grams } : f; });
  const fils = part === null ? printed : printed[part] ? [printed[part]] : [];
  const grams: Record<string, number> = {};
  for (const f of fils) grams[f.filamentId] = (grams[f.filamentId] ?? 0) + f.grams;
  return { minutes: part === null ? perPiece : partMinutes(p.filaments, perPiece)[part] ?? 0, grams, prep: Math.max(0, p.prepMinutes ?? 0) };
}

/** The split of the plate (cases P2 and P3); rows without a piece yet count as empty. */
export function previewPlate(rows: readonly RowDraft[], pieces: ReadonlyMap<string, PieceInfo>, real: { minutes: number | null; grams: Record<string, number> | null }, overOf: (r: RowDraft) => readonly FilamentOverride[] = (r) => r.over ?? []): PlateSplit {
  const input: PlateRowInput[] = rows.map((r) => {
    const p = pieces.get(r.productId);
    if (!p) return { qty: 0, minutes: 0, prepMinutes: 0, grams: {} };
    const u = unitOf(p, r.part, overOf(r));
    return { qty: qtyOf(r), minutes: u.minutes, prepMinutes: u.prep, grams: u.grams };
  });
  return splitPlate(input, real);
}

/** What the slicer said: minutes (h + min) and grams per filament, or null when nothing was written. */
export function realOf(d: Pick<PlateDraft, 'realH' | 'realM' | 'realG'>) {
  const minutes = Math.round(n(d.realH) * 60 + n(d.realM));
  const grams = Object.fromEntries(Object.entries(d.realG).filter(([, v]) => v.trim() && n(v) >= 0).map(([k, v]) => [k, n(v)]));
  return { minutes: minutes > 0 ? minutes : null, grams: Object.keys(grams).length ? grams : null };
}

/** «Parte blanca»: the colour of the slot, in feminine when it is one word ending in -o (Blanco → blanca, Verde stays). */
export function partColour(f: { material: string; color: string }, others: readonly { color: string }[]): string {
  const c = f.color.trim().toLowerCase();
  const word = !c.includes(' ') && c.endsWith('o') ? `${c.slice(0, -1)}a` : c;
  // Two slots of the same colour (PLA Blanco and PETG Blanco) are told apart by their material.
  return others.filter((o) => o.color.trim().toLowerCase() === c).length > 1 ? `${f.material} ${word}` : word;
}

/** The body of POST /print-plates (docs/12 › logPlate). */
export function buildPlate(d: PlateDraft): { error: PlateError } | { input: PlateInput } {
  if (!d.printerId) return { error: 'printer' };
  const rows = d.rows.filter((r) => r.productId);
  if (!rows.length) return { error: 'rows' };
  if (rows.some((r) => qtyOf(r) < 1)) return { error: 'qty' };
  const real = realOf(d);
  const used = new Set(Object.keys(d.spools));
  return {
    input: {
      on: d.on, printerId: d.printerId,
      rows: rows.map((r) => {
        const order = r.dest.startsWith('order:') ? r.dest.slice(6) : null;
        const failed = d.failed ? Math.min(qtyOf(r), Math.round(n(r.failed))) : 0;
        return {
          productId: r.productId, ...(r.part !== null ? { partSlot: r.part } : {}), qty: qtyOf(r), reason: order ? 'order' as const : r.dest === 'test' ? 'test' as const : 'stock' as const,
          ...(order ? { orderItemId: order } : {}), ...(failed > 0 ? { failedQty: failed } : {}),
          // Only a row whose filament was touched says it; the server takes the order item's otherwise.
          // A part prints one slot: only its filament is sent (an order item's other slots do not apply to it).
          ...(r.over !== undefined ? { filamentOverrides: r.over.filter((o) => r.part === null || o.slot === r.part).map((o) => ({ slot: o.slot, filamentId: o.filamentId, grams: o.grams })) } : {}),
          ...(r.asVariant && canSaveAsVariant(r) && filKeyOf(r.over!) === r.asVariant.filKey ? { saveAsVariant: { label: r.asVariant.label } } : {}),
        };
      }),
      ...(real.minutes !== null || real.grams ? { real: { ...(real.minutes !== null ? { minutes: real.minutes } : {}), ...(real.grams ? { grams: Object.entries(real.grams).map(([filamentId, grams]) => ({ filamentId, grams })) } : {}) } } : {}),
      ...(used.size ? { spools: [...used].map((filamentId) => ({ filamentId, spoolId: d.spools[filamentId]! })) } : {}),
      ...(d.photoFileId ? { photoFileId: d.photoFileId } : {}),
    },
  };
}

/** Pieces that join when this plate adds `adding` of some parts to what waits (§2.5: the minimum of every part). */
export function joinedAfter(slots: number, waiting: readonly number[], adding: Readonly<Record<number, number>>): number {
  let min = Infinity;
  for (let s = 0; s < slots; s++) min = Math.min(min, (waiting[s] ?? 0) + (adding[s] ?? 0));
  return Number.isFinite(min) ? min : 0;
}
