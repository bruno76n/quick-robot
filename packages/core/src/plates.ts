// Plates, preparation and parts (mejoras/ronda-10.md §2, docs/04 §2 «Preparación», §8 «Registrar placa»).
// A piece keeps its preparation (minutes, counted once per plate) and its time per piece. A piece with two or more filaments can be printed in
// parts, one per filament slot; the parts of one destination join into complete pieces. A plate's time is computed like the slicer does:
// preparation once (the largest) + Σ quantity × time per piece; the slicer's real total, when written, spreads in proportion.
// Every piece that exists has preparation 0 and no colour times, and with that every number is the one of before.
import { effectiveFilaments, normalizeOverrides, type FilamentOverride, type PieceFilament } from './fil-swap';
import { round2 } from './money';

/** Minutes of one piece printed alone: preparation + time per piece (its list cost uses this time; case P1). */
export const pieceMinutes = (prepMinutes: number, perPieceMinutes: number) => Math.max(0, prepMinutes || 0) + Math.max(0, perPieceMinutes || 0);

/** Minutes of `n` pieces of the same piece in one go: preparation once + n × time per piece (case P1). With n ≤ 0, nothing. */
export const runMinutes = (prepMinutes: number, perPieceMinutes: number, n: number) => (n > 0 ? Math.max(0, prepMinutes || 0) + n * Math.max(0, perPieceMinutes || 0) : 0);

/** Hours of a piece for its list cost: time per piece (hours) + preparation. Preparation 0 gives the hours of before. */
export const costHours = (hours: number, prepMinutes: number | null | undefined) => (hours || 0) + Math.max(0, prepMinutes || 0) / 60;

/** Hours per piece when `n` are printed in one go: (prep + n × per piece) ÷ n; with prep 0 it is the piece's hours. */
export const hoursPerPieceOf = (hours: number, prepMinutes: number | null | undefined, n: number) => (n > 0 ? (hours || 0) + Math.max(0, prepMinutes || 0) / 60 / n : costHours(hours, prepMinutes));

export interface ColourSlot { grams: number; minutes?: number | null | undefined }

/** Every colour has its time (and there is at least one): then the time per piece is their sum and is not typed. */
export const allColoursTimed = (slots: readonly ColourSlot[]) => slots.length > 0 && slots.every((s) => s.minutes !== null && s.minutes !== undefined && s.minutes >= 0);

/** Time per piece: the sum of the colours' times when all have one, otherwise what was typed (case P5). */
export const perPieceFromColours = (slots: readonly ColourSlot[], typedMinutes: number) => (allColoursTimed(slots) ? slots.reduce((a, s) => a + (s.minutes ?? 0), 0) : typedMinutes);

/**
 * Minutes of each part (one per slot): its own time when every colour has one; otherwise the time per piece spread by grams (case P5:
 * 47 × 22 ÷ 26 = 39.8 and 7.2). Without grams, in equal shares.
 */
export function partMinutes(slots: readonly ColourSlot[], perPieceMinutes: number): number[] {
  if (allColoursTimed(slots)) return slots.map((s) => s.minutes ?? 0);
  const g = slots.reduce((a, s) => a + Math.max(0, s.grams || 0), 0);
  return slots.map((s) => (g > 0 ? (perPieceMinutes * Math.max(0, s.grams || 0)) / g : slots.length ? perPieceMinutes / slots.length : 0));
}

/** A piece can be printed in parts when it has two or more filament slots. */
export const canPrintInParts = (slots: readonly unknown[]) => slots.length >= 2;

export interface PlateRowInput {
  qty: number;
  /** Minutes of one unit of this row (the piece, or its part). */
  minutes: number;
  /** Preparation of the piece (the same for any of its parts). */
  prepMinutes: number;
  /** Grams of one unit per filament id. */
  grams: Readonly<Record<string, number>>;
}

export interface PlateReal { minutes?: number | null; grams?: Readonly<Record<string, number>> | null }

export interface PlateRowShare { minutes: number; grams: Record<string, number> }
/** A row's share before rounding (what a piece of the row costs and what the screen shows per piece). */
export interface PlateRowExact { minutes: number; grams: Record<string, number> }
export interface PlateSplit {
  /** Preparation counted once: the largest of the pieces with quantity > 0. */
  prep: number;
  /** Σ quantity × minutes of each row. */
  printing: number;
  /** prep + printing. */
  computed: number;
  /** The total that is spread: the real one when written, otherwise the computed one. */
  total: number;
  /** Grams per filament: computed (Σ quantity × grams) and the total that is spread. */
  gramsComputed: Record<string, number>;
  gramsTotal: Record<string, number>;
  /** Factor of the printing time (1 without a real total; case P3: 302 ÷ 323). */
  k: number;
  /** Rounded to 0.01 min and 0.1 g, adding up exactly to the totals (what is saved). */
  rows: PlateRowShare[];
  /** Before rounding. */
  exact: PlateRowExact[];
}

/**
 * Splits `total` (to `step`) among weights so the parts are multiples of `step` and add up EXACTLY to total; what rounding leaves goes to the
 * largest weight (ronda-10.md §11-2).
 */
export function splitExact(total: number, weights: readonly number[], step: number): number[] {
  const units = Math.round(total / step);
  const W = weights.reduce((a, w) => a + Math.max(0, w), 0);
  if (!weights.length) return [];
  const raw = weights.map((w) => (W > 0 ? (units * Math.max(0, w)) / W : units / weights.length));
  const out = raw.map((x) => Math.round(x));
  const diff = units - out.reduce((a, b) => a + b, 0);
  if (diff !== 0) {
    let big = 0;
    for (let i = 1; i < weights.length; i++) if (weights[i]! > weights[big]!) big = i;
    out[big] = out[big]! + diff;
  }
  const dec = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  return out.map((u) => Number((u * step).toFixed(dec)));
}

/**
 * The split of a plate (§2.4, cases P2 and P3). Each row gets its expected time plus its share of the preparation (by expected time), times k
 * when the slicer's real total is written; grams per filament are quantity × grams, scaled by real ÷ computed of that filament when written.
 * Minutes go to 0.01 and grams to 0.1, and the rows add up exactly to the total.
 */
export function splitPlate(rows: readonly PlateRowInput[], real?: PlateReal | null): PlateSplit {
  const live = rows.map((r) => (r.qty > 0 ? r : { ...r, qty: 0 }));
  const expected = live.map((r) => r.qty * Math.max(0, r.minutes || 0));
  const prep = live.reduce((a, r) => (r.qty > 0 ? Math.max(a, Math.max(0, r.prepMinutes || 0)) : a), 0);
  const printing = expected.reduce((a, b) => a + b, 0);
  const computed = prep + printing;
  const R = real?.minutes !== null && real?.minutes !== undefined && real.minutes > 0 ? real.minutes : null;
  let k = 1;
  let raw: number[];
  // Prep goes by expected time; with nothing expected (all rows without time) it goes by quantity.
  const prepW = printing > 0 ? expected : live.map((r) => r.qty);
  const prepWsum = prepW.reduce((a, b) => a + b, 0);
  const prepShare = (i: number) => (prepWsum > 0 ? (prep * prepW[i]!) / prepWsum : 0);
  if (R === null) raw = expected.map((e, i) => e + prepShare(i));
  else if (R > prep && printing > 0) { k = (R - prep) / printing; raw = expected.map((e, i) => e * k + prepShare(i)); }
  else { const f = computed > 0 ? R / computed : 0; k = f; raw = expected.map((e, i) => (e + prepShare(i)) * f); }
  const total = R ?? computed;
  const minutes = splitExact(total, raw, 0.01);

  const fils = [...new Set(live.flatMap((r) => Object.keys(r.grams)))];
  const gramsComputed: Record<string, number> = {};
  const gramsTotal: Record<string, number> = {};
  const perRow: Record<string, number>[] = live.map(() => ({}));
  const exactG: Record<string, number>[] = live.map(() => ({}));
  for (const f of fils) {
    const w = live.map((r) => r.qty * Math.max(0, r.grams[f] ?? 0));
    const c = w.reduce((a, b) => a + b, 0);
    gramsComputed[f] = round1x(c);
    const realG = real?.grams?.[f];
    const t = realG !== null && realG !== undefined && realG >= 0 ? realG : c;
    gramsTotal[f] = round1x(t);
    const parts = splitExact(t, w, 0.1);
    w.forEach((x, i) => { if (live[i]!.qty > 0 && (live[i]!.grams[f] ?? 0) > 0) exactG[i]![f] = c > 0 ? (t * x) / c : 0; });
    parts.forEach((g, i) => { if (live[i]!.qty > 0 && (live[i]!.grams[f] ?? 0) > 0) perRow[i]![f] = g; });
  }
  return { prep, printing: round2(printing), computed: round2(computed), total: round2(total), gramsComputed, gramsTotal, k, rows: live.map((_, i) => ({ minutes: minutes[i]!, grams: perRow[i]! })), exact: raw.map((m, i) => ({ minutes: m, grams: exactG[i]! })) };
}
const round1x = (n: number) => Math.round((n + Number.EPSILON) * 10) / 10 || 0;

/** «cada renglón tardó 7 % menos y usó 6 % menos filamento»: percent change of time and grams against what was computed (rounded). */
export function plateAdjustment(s: Pick<PlateSplit, 'computed' | 'total' | 'gramsComputed' | 'gramsTotal'>) {
  const gc = Object.values(s.gramsComputed).reduce((a, b) => a + b, 0);
  const gt = Object.values(s.gramsTotal).reduce((a, b) => a + b, 0);
  return { timePct: s.computed > 0 ? Math.round(((s.total - s.computed) / s.computed) * 100) : 0, gramsPct: gc > 0 ? Math.round(((gt - gc) / gc) * 100) : 0 };
}

/** A row with `failed` of its `qty` pieces failed is two records: the good ones and the failed ones, each with its share (by pieces). */
export function splitFailed(share: PlateRowShare, qty: number, failed: number): { ok: PlateRowShare & { qty: number }; fail: PlateRowShare & { qty: number } } {
  const f = Math.max(0, Math.min(qty, Math.round(failed || 0)));
  const failMin = qty > 0 ? Math.round((share.minutes * f * 100) / qty) / 100 : 0;
  const failG: Record<string, number> = {};
  const okG: Record<string, number> = {};
  for (const [id, g] of Object.entries(share.grams)) { const x = qty > 0 ? Math.round((g * f * 10) / qty) / 10 : 0; failG[id] = x; okG[id] = Math.round((g - x) * 10) / 10; }
  return { ok: { qty: qty - f, minutes: Math.round((share.minutes - failMin) * 100) / 100, grams: okG }, fail: { qty: f, minutes: failMin, grams: failG } };
}

/** One lot of parts waiting: a slot of a piece printed on a day, in a filament, with its unit cost. */
export interface PartLot { slot: number; filamentId: string; qty: number; unitCost: number; on: string; ref?: string }

export interface AssembledPiece { filaments: { slot: number; filamentId: string }[]; cost: number; lots: { slot: number; ref?: string; qty: number }[] }
export interface Assembly {
  /** Complete pieces: the minimum of what is waiting of each part (case P4). */
  complete: number;
  pieces: AssembledPiece[];
  /** What each lot gives (to write the movements out). */
  taken: { slot: number; ref?: string; filamentId: string; qty: number; cost: number }[];
  /** What is left waiting per slot. */
  left: Record<number, number>;
}

/**
 * Joins the parts of ONE destination (case P4): complete pieces = the minimum of each slot; each one takes the oldest unit of each slot and
 * costs the sum of its parts. What is left of a part stays waiting. `slots` is the number of parts of the piece.
 */
export function assembleParts(slots: number, lots: readonly PartLot[]): Assembly {
  const queues: { slot: number; filamentId: string; unitCost: number; ref?: string; on: string }[][] = [];
  for (let s = 0; s < slots; s++) {
    const q = lots.filter((l) => l.slot === s && l.qty > 0).sort((a, b) => a.on.localeCompare(b.on));
    queues.push(q.flatMap((l) => Array.from({ length: l.qty }, () => ({ slot: s, filamentId: l.filamentId, unitCost: l.unitCost, on: l.on, ...(l.ref !== undefined ? { ref: l.ref } : {}) }))));
  }
  const complete = slots > 0 ? Math.min(...queues.map((q) => q.length)) : 0;
  const pieces: AssembledPiece[] = [];
  const takenMap = new Map<string, { slot: number; ref?: string; filamentId: string; qty: number; cost: number }>();
  for (let i = 0; i < complete; i++) {
    const units = queues.map((q) => q[i]!);
    pieces.push({ filaments: units.map((u) => ({ slot: u.slot, filamentId: u.filamentId })), cost: units.reduce((a, u) => a + u.unitCost, 0), lots: units.map((u) => ({ slot: u.slot, ...(u.ref !== undefined ? { ref: u.ref } : {}), qty: 1 })) });
    for (const u of units) {
      const key = `${u.slot}|${u.ref ?? ''}|${u.filamentId}`;
      const t = takenMap.get(key) ?? { slot: u.slot, ...(u.ref !== undefined ? { ref: u.ref } : {}), filamentId: u.filamentId, qty: 0, cost: 0 };
      t.qty += 1; t.cost += u.unitCost;
      takenMap.set(key, t);
    }
  }
  const left: Record<number, number> = {};
  queues.forEach((q, s) => { left[s] = q.length - complete; });
  return { complete, pieces, taken: [...takenMap.values()], left };
}

/**
 * Remaining lots of a FIFO ledger of parts: lots in (+) are consumed oldest first by the movements out (−) of the same slot.
 */
export function remainingLots(moves: readonly { slot: number; filamentId: string; qty: number; unitCost: number; on: string; ref?: string; seq?: number }[]): PartLot[] {
  const ins = moves.filter((m) => m.qty > 0).map((m) => ({ ...m })).sort((a, b) => a.on.localeCompare(b.on) || (a.seq ?? 0) - (b.seq ?? 0));
  for (const out of moves.filter((m) => m.qty < 0)) {
    let need = -out.qty;
    for (const l of ins) {
      if (need <= 0) break;
      if (l.slot !== out.slot || l.filamentId !== out.filamentId || l.qty <= 0) continue;
      const t = Math.min(l.qty, need);
      l.qty -= t; need -= t;
    }
  }
  return ins.filter((l) => l.qty > 0).map((l) => ({ slot: l.slot, filamentId: l.filamentId, qty: l.qty, unitCost: l.unitCost, on: l.on, ...(l.ref !== undefined ? { ref: l.ref } : {}) }));
}

// ---------- «Varios colores» in a row of the plate (mejoras/ronda-11.md §4, case C1) ----------

/** One colour of a row of «Varios colores»: the filament of the changing slot and how many pieces. */
export interface ColourQty { filamentId: string; qty: number; grams?: number }

/**
 * A row of «Varios colores» is the same as several rows of the same piece, one per colour, each with the changing slot in that colour (case
 * C1): the other slots stay as they are (the row's own changes, if any). A colour that is the piece's own filament is the piece itself (no
 * change); `gramsOf` gives the grams per piece of the slot in another filament (ronda 10: by density). Colours with 0 pieces are dropped.
 */
export function colourRows<T extends { qty: number; filamentOverrides?: readonly FilamentOverride[] | null }>(
  row: T, own: readonly PieceFilament[], slot: number, colours: readonly ColourQty[], gramsOf: (filamentId: string) => number,
): (T & { filamentOverrides: FilamentOverride[] | null })[] {
  const others = (row.filamentOverrides ?? []).filter((o) => o.slot !== slot);
  return colours.filter((c) => c.qty > 0).map((c) => {
    const grams = c.filamentId === own[slot]?.filamentId ? own[slot]!.grams : c.grams ?? gramsOf(c.filamentId);
    return { ...row, qty: c.qty, filamentOverrides: normalizeOverrides(own, [...others, { slot, filamentId: c.filamentId, grams }]) };
  });
}

/** Grams of one piece per filament of a row (the piece's, with the row's changes): what `splitPlate` takes for the row. */
export function rowGrams(own: readonly PieceFilament[], overrides?: readonly FilamentOverride[] | null): Record<string, number> {
  const out: Record<string, number> = {};
  for (const f of effectiveFilaments(own, overrides)) out[f.filamentId] = (out[f.filamentId] ?? 0) + f.grams;
  return out;
}
