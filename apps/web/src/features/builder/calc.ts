// The builder's live preview (mockup bAlloc, bCalc, bShare). Money in pesos; the server recalculates on save.
import { blendedPieceCost, chosenOptions, effectiveFilaments, filKeyOf, floorPrice, optionProductUse, optionSupplyUse, optionsProblem, picksOf, pickCountOf, stockKey, type CostBreakdown, type FilamentOverride, type OptionGroup, type OptionPick, type OptionProblem } from '@app/core';
import { parseNumber } from '../../lib/input';
import { activeBatch, type ActiveBatch, type BatchDraft, type LastPlateHint } from './batch';

export interface Line {
  kind: 'piece' | 'set'; id: string; qty: string; unit: string; man?: Record<string, number>; /** Slicer batches by piece (ronda-5). */ batches?: Record<string, BatchDraft>;
  /** Ronda 10: a piece line in another filament, slot → filament (only the slots that changed). */
  swap?: Record<number, string>;
  /** Ronda 10 §3.2: the options chosen for this line of a piece (one per group; absent = none yet). Ronda 11: an id once per pick («2 negras» = twice). */
  opts?: string[];
}
export interface PieceDef { id: string; name: string; list: number; cost: number; hours: number; tracks: boolean; filaments?: readonly { filamentId: string; grams: number }[];
  /** Cost of ONE piece with the batch (core `costWithBatch`); only once the piece's details are known. */ batchCost?: (b: ActiveBatch) => number;
  /** Breakdown of one piece with its own data and with a batch, for the «Impresión» box. */ view?: { piece: CostBreakdown; batch: (b: ActiveBatch) => CostBreakdown };
  /** Ronda 10: cost of ONE piece printed with these filaments (core `costProduct`); only once the piece's details are known. */ costWith?: (filaments: readonly { filamentId: string; grams: number }[]) => number;
  /** Ronda 10 §3.2: its «Opciones al vender» (once its details are known); then `cost` is the piece's WITHOUT options, and each line adds what it chose. */ groups?: OptionGroup[];
  /** Ronda 12 §2: by shelf (`filKey`), the average cost of one piece in Existencias and how many there are; what leaves the shelf costs it. */ shelf?: Readonly<Record<string, { avg: number; physical: number }>>;
  /** Ronda 12 §4: its last plate, for «Usar lo de la última placa» in an order. */ last?: LastPlateHint | undefined }
export interface SetDef { id: string; name: string; list: number; cost: number; parts: readonly { productId: string; qty: number }[] }
/** `free` takes a shelf (core `stockKey`: the piece's id is its own filament). `overridesOf`: the slots a piece line changed, with grams of one piece. */
export interface Defs { pieces: Map<string, PieceDef>; sets: Map<string, SetDef>; free: (key: string) => number; overridesOf?: (l: Line) => FilamentOverride[] }

/** The slots a line prints in another filament (empty = the piece's own) and the shelf its pieces come from. */
export function lineFil(l: Line, d: Defs): { overrides: FilamentOverride[]; filKey: string } {
  const overrides = l.kind === 'piece' && l.swap && Object.keys(l.swap).length ? d.overridesOf?.(l) ?? [] : [];
  return { overrides, filKey: filKeyOf(overrides) };
}

export const lineQty = (l: Line) => Math.max(1, Math.round(parseNumber(l.qty, 1)));

export function lineNeed(l: Line, d: Defs): Record<string, number> {
  const n = lineQty(l), need: Record<string, number> = {};
  const add = (pid: string, q: number) => { if (d.pieces.has(pid)) need[pid] = (need[pid] ?? 0) + q; };
  if (l.kind === 'piece') add(l.id, n);
  else for (const p of d.sets.get(l.id)?.parts ?? []) add(p.productId, Math.max(1, p.qty) * n);
  return need;
}

/** Where each piece comes from: the free pieces first (lines in order), the rest is printed. In an order the person can lower it. */
export function allocate(lines: readonly Line[], d: Defs, order: boolean): Record<string, number>[] {
  const rem = new Map<string, number>();
  const left = (key: string, pid: string) => { if (!rem.has(key)) rem.set(key, d.pieces.get(pid)?.tracks ? d.free(key) : 0); return rem.get(key)!; };
  return lines.map((l) => {
    const use: Record<string, number> = {};
    // Ronda 10: a line in another filament takes only from that filament's shelf; the others only from the piece's own (case R10.5).
    const { filKey } = lineFil(l, d);
    for (const [pid, need] of Object.entries(lineNeed(l, d))) {
      const key = l.kind === 'piece' ? stockKey(pid, filKey) : pid;
      const can = Math.max(0, Math.min(need, left(key, pid)));
      const u = order && l.man?.[pid] !== undefined ? Math.min(can, Math.max(0, l.man[pid]!)) : can;
      use[pid] = u;
      rem.set(key, left(key, pid) - u);
    }
    return use;
  });
}

export interface Row {
  i: number; line: Line; name: string; set: boolean; n: number; unit: number; c1: number; list: number; total: number; cost: number;
  /** Ronda 12 §2: the shelf a piece line takes pieces from at its average (only when it is not the piece's own cost). */
  shelf?: { avg: number; physical: number };
  need: Record<string, number>; use: Record<string, number>; print: Record<string, number>; hours: number; pieces: number; printN: number; useN: number;
  /** Batches that count (their n is what is printed and the time is over zero), and the ones that no longer fit. */
  batch: Record<string, ActiveBatch>; stale: { productId: string; from: number; to: number }[];
  material: Record<string, number>;
  /** Ronda 10: the slots this line prints in another filament (empty = the piece's own) and its shelf. */
  overrides: FilamentOverride[]; filKey: string;
  /** Ronda 10 §3.2: what the options chosen add to one piece (extra price and cost). */
  optDelta: number; optCost: number;
}
const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

export function calc(lines: readonly Line[], d: Defs, o: { order: boolean; gPct: number; commissionPct: number; minMarginPct: number; suppliesCost?: number }) {
  const uses = allocate(lines, d, o.order);
  const rows: Row[] = [];
  lines.forEach((line, i) => {
    const def = line.kind === 'set' ? d.sets.get(line.id) : d.pieces.get(line.id);
    if (!def) return;
    const n = lineQty(line), unit = Math.max(0, parseNumber(line.unit)), need = lineNeed(line, d), use = uses[i]!, print: Record<string, number> = {};
    const { overrides, filKey } = lineFil(line, d);
    const filsOf = (pid: string) => { const own = d.pieces.get(pid)?.filaments ?? []; return line.kind === 'piece' && overrides.length ? effectiveFilaments(own, overrides) : own; };
    for (const [pid, q] of Object.entries(need)) { const k = q - (use[pid] ?? 0); if (k > 0) print[pid] = k; }
    // Batches: only for orders, only what still covers exactly the pieces that are printed (docs/04 §2.5).
    const batch: Record<string, ActiveBatch> = {}, stale: Row['stale'] = [];
    // A line in another filament has no slicer batch here (it would be for the other filament): it is set in Poner en producción.
    if (o.order && !overrides.length) {
      for (const [pid, draft] of Object.entries(line.batches ?? {})) {
        const k = print[pid] ?? 0, piece = d.pieces.get(pid);
        const act = piece?.batchCost ? activeBatch(draft, k, (piece.filaments ?? []).map((f) => f.filamentId)) : null;
        if (act) batch[pid] = act;
        else if (draft.n !== k) stale.push({ productId: pid, from: draft.n, to: k });
      }
    }
    const hours = Object.entries(print).reduce((a, [pid, k]) => a + (batch[pid] ? batch[pid]!.minutes / 60 : (d.pieces.get(pid)?.hours ?? 0) * k), 0);
    const material: Record<string, number> = {};
    for (const [pid, k] of Object.entries(print)) {
      const b = batch[pid];
      for (const fl of filsOf(pid)) material[fl.filamentId] = (material[fl.filamentId] ?? 0) + (b ? (b.grams[fl.filamentId] ?? 0) : fl.grams * k);
    }
    // Cost of one unit of the line: each piece averages what comes from its shelf (the shelf's average, ronda 12 §2; its own cost
    // without one) and the printed ones (batch cost, case 2.3; its own cost without one). A set's parts come from their own shelf.
    const shelfOf = line.kind === 'piece' ? filKey : '';
    const avg = (pid: string, own: number) => {
      const p = d.pieces.get(pid)!, b = batch[pid], shelf = p.shelf?.[shelfOf]?.avg;
      return shelf === undefined && !b ? own : blendedPieceCost(need[pid] ?? 0, print[pid] ?? 0, shelf ?? own, b ? p.batchCost!(b) : own);
    };
    const swapped = overrides.length ? (def as PieceDef).costWith : undefined;
    let c1 = def.cost;
    if (line.kind === 'piece') c1 = avg(line.id, swapped ? swapped(filsOf(line.id)) : def.cost);
    else {
      const parts = d.sets.get(line.id)!.parts.filter((p) => d.pieces.has(p.productId));
      const partsCost = (f: (pid: string, own: number) => number) => parts.reduce((a, p) => a + Math.max(1, p.qty) * f(p.productId, d.pieces.get(p.productId)!.cost), 0);
      const own = partsCost((_, c) => c), mixed = partsCost(avg);
      if (Math.abs(mixed - own) > 1e-9) c1 = mixed + (def.cost - own);
    }
    // Options: one piece costs its own plus what was chosen; the list price adds their extras (case O1).
    const chosen = line.kind === 'piece' ? chosenOptions((def as PieceDef).groups ?? [], line.opts ?? []) : [];
    const optDelta = chosen.reduce((a, o) => a + o.priceDelta * o.count, 0), optCost = chosen.reduce((a, o) => a + o.cost * o.count, 0);
    c1 += optCost;
    const fromShelf = line.kind === 'piece' && (need[line.id] ?? 0) > (print[line.id] ?? 0) ? (def as PieceDef).shelf?.[filKey] : undefined;
    rows.push({ i, line, name: def.name, set: line.kind === 'set', n, unit, c1, list: def.list + optDelta, total: n * unit, cost: n * c1, need, use, print, hours, pieces: sum(need), printN: sum(print), useN: sum(need) - sum(print), batch, stale, material, overrides, filKey, optDelta, optCost, ...(fromShelf ? { shelf: fromShelf } : {}) });
  });
  const f = 1 - o.gPct / 100;
  const sup = Math.max(0, o.suppliesCost ?? 0);
  const sub = rows.reduce((a, r) => a + r.total, 0), total = sub * f, itemsCost = rows.reduce((a, r) => a + r.cost, 0), cost = itemsCost + sup, commission = (total * o.commissionPct) / 100;
  const print: Record<string, number> = {};
  for (const r of rows) for (const [pid, k] of Object.entries(r.print)) print[pid] = (print[pid] ?? 0) + k;
  // Ronda 11 §2: the pieces of the options of products, after the lines' own; in an order what is missing is printed (case M2).
  const optionPieces = allocateOptionPieces(rows, d), opt = optionTotals(optionPieces, d, o.order, print);
  const material: Record<string, number> = {};
  for (const r of rows) for (const [id, g] of Object.entries(r.material)) material[id] = (material[id] ?? 0) + g;
  return {
    rows, sub, total, discount: sub - total, cost, itemsCost, suppliesCost: sup, commission, profit: total - commission - cost, print, material, optionPieces,
    hours: rows.reduce((a, r) => a + r.hours, 0) + opt.hours, list: rows.reduce((a, r) => a + r.n * r.list, 0), pieces: rows.reduce((a, r) => a + r.pieces, 0),
    printN: rows.reduce((a, r) => a + r.printN, 0) + opt.printN, useN: rows.reduce((a, r) => a + r.useN, 0) + opt.useN,
    floor: rows.reduce((a, r) => a + r.n * floorPrice(r.c1, o.minMarginPct), 0) + (sup > 0 ? floorPrice(sup, o.minMarginPct) : 0),
  };
}
export type Calc = ReturnType<typeof calc>;

/** The pieces the options of products take, by shelf (ronda 11 §2): what is needed, what comes from what is free and what is printed. */
export interface OptionPieces { productId: string; filKey: string; key: string; need: number; use: number; print: number }

/** Each line's own pieces taken by shelf (a set takes its parts' own shelves). */
export function lineShelfUse(rows: readonly Row[]): Record<string, number> {
  const used: Record<string, number> = {};
  for (const r of rows) for (const [pid, u] of Object.entries(r.use)) { const key = r.set ? pid : stockKey(pid, r.filKey); used[key] = (used[key] ?? 0) + u; }
  return used;
}

/**
 * What the pieces of the options add to the preview: in an order, what is printed (added to `print`) and its hours; in a sale nothing is
 * printed (an option that does not reach is refused by its own check, case M2, not as a missing piece).
 */
function optionTotals(xs: readonly OptionPieces[], d: Defs, order: boolean, print: Record<string, number>) {
  if (order) for (const x of xs) if (x.print > 0) print[x.productId] = (print[x.productId] ?? 0) + x.print;
  const printed = order ? xs : [];
  return { printN: printed.reduce((a, x) => a + x.print, 0), useN: xs.reduce((a, x) => a + x.use, 0), hours: printed.reduce((a, x) => a + x.print * (d.pieces.get(x.productId)?.hours ?? 0), 0) };
}

/** Ronda 11 §2: the pieces of the options of products, from what the lines left free (the server reserves them after the lines, too). */
export function allocateOptionPieces(rows: readonly Row[], d: Defs): OptionPieces[] {
  const used = lineShelfUse(rows);
  const byKey = new Map<string, OptionPieces>();
  for (const r of rows) {
    if (r.set) continue;
    for (const u of optionProductUse(chosenOptions(d.pieces.get(r.line.id)?.groups ?? [], r.line.opts ?? []), r.n)) {
      const x = byKey.get(u.key) ?? { productId: u.productId, filKey: u.filKey, key: u.key, need: 0, use: 0, print: 0 };
      x.need += u.qty;
      byKey.set(u.key, x);
    }
  }
  for (const x of byKey.values()) {
    const free = d.pieces.get(x.productId)?.tracks ? Math.max(0, d.free(x.key) - (used[x.key] ?? 0)) : 0;
    x.use = Math.min(x.need, free);
    x.print = x.need - x.use;
  }
  return [...byKey.values()];
}

/** Each piece's share of the line price: a set is split by the list price of its pieces (mockup bShare). */
export function share(r: Row, d: Defs): Record<string, { qty: number; income: number }> {
  if (!r.set) return { [r.line.id]: { qty: r.n, income: r.n * r.unit } };
  const parts = (d.sets.get(r.line.id)?.parts ?? []).filter((p) => d.pieces.has(p.productId));
  const w = parts.map((p) => Math.max(0, d.pieces.get(p.productId)!.list) * Math.max(1, p.qty));
  const W = w.reduce((a, b) => a + b, 0);
  const out: Record<string, { qty: number; income: number }> = {};
  parts.forEach((p, k) => {
    const x = out[p.productId] ?? (out[p.productId] = { qty: 0, income: 0 });
    x.qty += Math.max(1, p.qty) * r.n;
    x.income += r.n * r.unit * (W > 0 ? w[k]! / W : 1 / parts.length);
  });
  return out;
}

/** "Separar en piezas": one line per part, the set price split by list price (mockup b-sep). */
export function splitSet(l: Line, d: Defs): Line[] {
  const s = d.sets.get(l.id);
  if (!s) return [l];
  const parts = s.parts.filter((p) => d.pieces.has(p.productId));
  const n = lineQty(l);
  const L = parts.reduce((a, p) => a + d.pieces.get(p.productId)!.list * Math.max(1, p.qty), 0);
  const f = L > 0 ? parseNumber(l.unit) / L : 1;
  return parts.map((p) => ({ kind: 'piece', id: p.productId, qty: String(Math.max(1, p.qty) * n), unit: String(Math.round(d.pieces.get(p.productId)!.list * f * 100) / 100) }));
}

/**
 * What is wrong with the options of the lines (ronda 10 §3.2, case O2; ronda 11 cases L2 and M2): a required group without a choice or
 * without its picks, or (in a sale) a supply or a product that does not reach. `productFree` (only selling) gives what is free of a shelf
 * after the lines' own pieces.
 */
export function linesOptionsProblem(lines: readonly Line[], d: Defs, supplyFree: ((supplyId: string) => number) | null, productFree?: (key: string) => number): (OptionProblem & { productId: string }) | null {
  const byPiece = new Map<string, { qty: number; optionIds: string[] }[]>();
  for (const l of lines) if (l.kind === 'piece' && d.pieces.get(l.id)?.groups?.length) byPiece.set(l.id, [...(byPiece.get(l.id) ?? []), { qty: lineQty(l), optionIds: l.opts ?? [] }]);
  const used: Record<string, number> = {};
  for (const [productId, ls] of byPiece) {
    const groups = d.pieces.get(productId)!.groups!;
    const p = optionsProblem(groups, ls, supplyFree ?? (() => Number.POSITIVE_INFINITY), used, productFree);
    if (p) return { ...p, productId };
    for (const l of ls) {
      const chosen = chosenOptions(groups, l.optionIds);
      for (const u of optionSupplyUse(chosen, l.qty)) used[u.supplyId] = (used[u.supplyId] ?? 0) + u.qty;
      for (const u of optionProductUse(chosen, l.qty)) used[u.key] = (used[u.key] ?? 0) + u.qty;
    }
  }
  return null;
}

/** What a line sends as its options: an id per option picked once (the body of ronda 10), `{ optionId, count }` when picked more times. */
export const optionsBody = (opts: readonly string[]): (string | OptionPick)[] => picksOf(opts).map((p) => (p.count === 1 ? p.optionId : p));

/** Ronda 11 §3: one more (+1) or one less (−1) of an option in a group of «Varias»; the line price moves by its extra price. */
export function stepOption(l: Line, groups: readonly OptionGroup[], optionId: string, step: 1 | -1): Line {
  const g = groups.find((x) => x.options.some((o) => o.id === optionId));
  const o = g?.options.find((x) => x.id === optionId);
  if (!g || !o) return l;
  const opts = [...(l.opts ?? [])];
  const inGroup = new Set(g.options.map((x) => x.id));
  const mine = opts.filter((id) => id === optionId).length;
  if (step > 0 && (opts.filter((id) => inGroup.has(id)).length >= pickCountOf(g) || (mine >= 1 && !g.allowRepeat))) return l;
  if (step < 0 && mine === 0) return l;
  if (step > 0) opts.push(optionId); else opts.splice(opts.lastIndexOf(optionId), 1);
  const unit = Math.round((parseNumber(l.unit) + step * o.priceDelta) * 100) / 100;
  return { ...l, opts, unit: String(Math.max(0, unit)) };
}

/** Chooses `optionId` in its group for a line: the other option of that group leaves, and the line price moves by the change of extra price. */
export function chooseOption(l: Line, groups: readonly OptionGroup[], optionId: string | null, groupId: string): Line {
  const g = groups.find((x) => x.id === groupId);
  if (!g) return l;
  const inGroup = new Set(g.options.map((o) => o.id));
  const before = chosenOptions(groups, l.opts ?? []).reduce((a, o) => a + o.priceDelta, 0);
  const opts = [...(l.opts ?? []).filter((id) => !inGroup.has(id)), ...(optionId ? [optionId] : [])];
  const after = chosenOptions(groups, opts).reduce((a, o) => a + o.priceDelta, 0);
  const unit = Math.round((parseNumber(l.unit) + after - before) * 100) / 100;
  return { ...l, opts, unit: String(Math.max(0, unit)) };
}
