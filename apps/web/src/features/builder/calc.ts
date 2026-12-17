// The builder's live preview (mockup bAlloc, bCalc, bShare). Money in pesos; the server recalculates on save.
import { blendedPieceCost, chosenOptions, effectiveFilaments, filKeyOf, floorPrice, optionsProblem, stockKey, type CostBreakdown, type FilamentOverride, type OptionGroup, type OptionProblem } from '@app/core';
import { parseNumber } from '../../lib/input';
import { activeBatch, type ActiveBatch, type BatchDraft } from './batch';

export interface Line {
  kind: 'piece' | 'set'; id: string; qty: string; unit: string; man?: Record<string, number>; /** Slicer batches by piece (ronda-5). */ batches?: Record<string, BatchDraft>;
  /** Ronda 10: a piece line in another filament, slot → filament (only the slots that changed). */
  swap?: Record<number, string>;
  /** Ronda 10 §3.2: the options chosen for this line of a piece (one per group; absent = none yet). */
  opts?: string[];
}
export interface PieceDef { id: string; name: string; list: number; cost: number; hours: number; tracks: boolean; filaments?: readonly { filamentId: string; grams: number }[];
  /** Cost of ONE piece with the batch (core `costWithBatch`); only once the piece's details are known. */ batchCost?: (b: ActiveBatch) => number;
  /** Breakdown of one piece with its own data and with a batch, for the «Impresión» box. */ view?: { piece: CostBreakdown; batch: (b: ActiveBatch) => CostBreakdown };
  /** Ronda 10: cost of ONE piece printed with these filaments (core `costProduct`); only once the piece's details are known. */ costWith?: (filaments: readonly { filamentId: string; grams: number }[]) => number;
  /** Ronda 10 §3.2: its «Opciones al vender» (once its details are known); then `cost` is the piece's WITHOUT options, and each line adds what it chose. */ groups?: OptionGroup[] }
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
    // Cost of one unit of the line: each piece averages the shelf (its own cost) and the printed ones (batch cost, case 2.3).
    const avg = (pid: string) => {
      const p = d.pieces.get(pid)!, b = batch[pid];
      return blendedPieceCost(need[pid] ?? 0, print[pid] ?? 0, p.cost, b ? p.batchCost!(b) : p.cost);
    };
    let c1 = def.cost;
    const swapped = overrides.length ? (def as PieceDef).costWith : undefined;
    if (swapped) c1 = swapped(filsOf(line.id));
    else if (Object.keys(batch).length) {
      if (line.kind === 'piece') c1 = avg(line.id);
      else {
        const parts = d.sets.get(line.id)!.parts.filter((p) => d.pieces.has(p.productId));
        const extras = def.cost - parts.reduce((a, p) => a + Math.max(1, p.qty) * d.pieces.get(p.productId)!.cost, 0);
        c1 = parts.reduce((a, p) => a + Math.max(1, p.qty) * avg(p.productId), 0) + extras;
      }
    }
    // Options: one piece costs its own plus what was chosen; the list price adds their extras (case O1).
    const chosen = line.kind === 'piece' ? chosenOptions((def as PieceDef).groups ?? [], line.opts ?? []) : [];
    const optDelta = chosen.reduce((a, o) => a + o.priceDelta, 0), optCost = chosen.reduce((a, o) => a + o.cost, 0);
    c1 += optCost;
    rows.push({ i, line, name: def.name, set: line.kind === 'set', n, unit, c1, list: def.list + optDelta, total: n * unit, cost: n * c1, need, use, print, hours, pieces: sum(need), printN: sum(print), useN: sum(need) - sum(print), batch, stale, material, overrides, filKey, optDelta, optCost });
  });
  const f = 1 - o.gPct / 100;
  const sup = Math.max(0, o.suppliesCost ?? 0);
  const sub = rows.reduce((a, r) => a + r.total, 0), total = sub * f, itemsCost = rows.reduce((a, r) => a + r.cost, 0), cost = itemsCost + sup, commission = (total * o.commissionPct) / 100;
  const print: Record<string, number> = {};
  for (const r of rows) for (const [pid, k] of Object.entries(r.print)) print[pid] = (print[pid] ?? 0) + k;
  const material: Record<string, number> = {};
  for (const r of rows) for (const [id, g] of Object.entries(r.material)) material[id] = (material[id] ?? 0) + g;
  return {
    rows, sub, total, discount: sub - total, cost, itemsCost, suppliesCost: sup, commission, profit: total - commission - cost, print, material,
    hours: rows.reduce((a, r) => a + r.hours, 0), list: rows.reduce((a, r) => a + r.n * r.list, 0), pieces: rows.reduce((a, r) => a + r.pieces, 0),
    printN: rows.reduce((a, r) => a + r.printN, 0), useN: rows.reduce((a, r) => a + r.useN, 0),
    floor: rows.reduce((a, r) => a + r.n * floorPrice(r.c1, o.minMarginPct), 0) + (sup > 0 ? floorPrice(sup, o.minMarginPct) : 0),
  };
}
export type Calc = ReturnType<typeof calc>;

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

/** What is wrong with the options of the lines (ronda 10 §3.2, case O2): a required group without a choice, or (in a sale) a supply that does not reach. */
export function linesOptionsProblem(lines: readonly Line[], d: Defs, supplyFree: ((supplyId: string) => number) | null): (OptionProblem & { productId: string }) | null {
  const byPiece = new Map<string, { qty: number; optionIds: string[] }[]>();
  for (const l of lines) if (l.kind === 'piece' && d.pieces.get(l.id)?.groups?.length) byPiece.set(l.id, [...(byPiece.get(l.id) ?? []), { qty: lineQty(l), optionIds: l.opts ?? [] }]);
  const used: Record<string, number> = {};
  for (const [productId, ls] of byPiece) {
    const groups = d.pieces.get(productId)!.groups!;
    const p = optionsProblem(groups, ls, supplyFree ?? (() => Number.POSITIVE_INFINITY), used);
    if (p) return { ...p, productId };
    for (const l of ls) for (const o of chosenOptions(groups, l.optionIds)) if (o.supplyId) used[o.supplyId] = (used[o.supplyId] ?? 0) + l.qty;
  }
  return null;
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
