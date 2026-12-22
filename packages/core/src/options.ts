// Options when selling (mejoras/ronda-10.md §3, docs/04 §6 «Opciones al vender»): groups of a piece (Correa, Grabado, Empaque…), chosen when
// selling. An option may use a supply (one unit per piece) and add a price; it never changes what is printed nor splits the stock. A piece
// without groups sells exactly as before.
// Ronda 11 (mejoras/ronda-11.md §2–§3, docs/04 «Opciones que son productos», cases M1, M2, L1, L2): an option may use a PRODUCT of
// Existencias (in one of its filaments: «Tecla · PLA Rojo»), `units` pieces of it per pick, or nothing at all (only a typed cost); and a group
// may ask for several picks («Teclas: elige 3»), with the same option more than once when `allowRepeat`. What existed before reads as «elige 1»
// and an option of a supply, so every number of ronda 10 stays the same.
import { stockKey } from './fil-swap';

export type OptionKind = 'supply' | 'product' | 'none';

export interface SaleOption {
  id: string;
  name: string;
  /** What it uses (ronda 11): a supply, a product of Existencias or nothing. Absent = a supply when it has one, nothing otherwise (ronda 10). */
  kind?: OptionKind;
  /** The supply it uses, one unit per piece (optional). */
  supplyId?: string | null;
  /** The product it uses (kind «product»), in the combination of filaments `filKey` ('' = the product's own), `units` pieces per pick. */
  productId?: string | null;
  filKey?: string;
  units?: number;
  /** Cost of ONE pick in pesos: the supply's, `units` × the product's cost per piece, or the typed one. */
  cost: number;
  /** Price added to the piece's, per pick, in pesos (0 or more). */
  priceDelta: number;
}
export interface OptionGroup {
  id: string; name: string; required: boolean; options: readonly SaleOption[];
  /** How many picks (ronda 11): 1 (absent, as before) to 20. Required: exactly that many; optional: from 0 to that many. */
  pickCount?: number;
  /** The same option may count more than once (ronda 11); absent = no. */
  allowRepeat?: boolean;
}

/** The most a group of «Varias» can ask for (ronda-11.md §11-4). */
export const MAX_PICK_COUNT = 20;

/** A pick of a line: an option and how many times (ronda 11). A bare id is one pick, as ronda 10 sends it. */
export interface OptionPick { optionId: string; count: number }
export type PickInput = string | OptionPick;

/** A line of a sale or order item: its quantity and what was chosen (ids of ronda 10, or picks with a count). */
export interface OptionLine { qty: number; optionIds: readonly PickInput[] }

export type OptionProblem =
  | { code: 'OPTION_REQUIRED'; groupId: string; group: string }
  | { code: 'OPTION_PICK_COUNT'; groupId: string; group: string; pickCount: number; picked: number; required: boolean }
  | { code: 'OPTION_NO_REPEAT'; groupId: string; group: string; optionId: string; option: string }
  | { code: 'OPTION_OUT_OF_STOCK'; optionId: string; option: string; supplyId: string; available: number; needed: number }
  | { code: 'OPTION_OUT_OF_STOCK'; optionId: string; option: string; productId: string; filKey: string; available: number; needed: number }
  | { code: 'OPTION_INVALID'; optionId: string };

export const pickCountOf = (g: Pick<OptionGroup, 'pickCount'>) => Math.max(1, Math.round(g.pickCount ?? 1));
/** What an option uses: its kind, or the one ronda 10 implied (a supply when it has one; a product when it names one; nothing otherwise). */
export const optionKind = (o: Pick<SaleOption, 'kind' | 'supplyId' | 'productId'>): OptionKind => o.kind ?? (o.productId ? 'product' : o.supplyId ? 'supply' : 'none');
export const unitsOf = (o: Pick<SaleOption, 'units'>) => Math.max(1, Math.round(o.units ?? 1));

/** The picks of a line, merged by option in the order they first appear (ids of ronda 10 count 1 each). Counts of 0 or less are dropped. */
export function picksOf(ids: readonly PickInput[]): OptionPick[] {
  const out = new Map<string, number>();
  for (const x of ids) {
    const p = typeof x === 'string' ? { optionId: x, count: 1 } : x;
    const n = Math.round(p.count);
    if (n > 0) out.set(p.optionId, (out.get(p.optionId) ?? 0) + n);
  }
  return [...out].map(([optionId, count]) => ({ optionId, count }));
}

export type ChosenOption = SaleOption & { groupId: string; group: string; count: number };

/** The chosen options of a line, resolved against the piece's groups, with how many times each (unknown ids are left out; `optionsProblem` reports them). */
export function chosenOptions(groups: readonly OptionGroup[], ids: readonly PickInput[]): ChosenOption[] {
  const picks = picksOf(ids);
  const out: ChosenOption[] = [];
  for (const g of groups) for (const o of g.options) {
    const p = picks.find((x) => x.optionId === o.id);
    if (p) out.push({ ...o, groupId: g.id, group: g.name, count: p.count });
  }
  return out;
}

/** What one line of a group asks for that the group does not allow (cases L2 and O2), or null. Groups of one keep ronda 10's errors. */
function groupProblem(g: OptionGroup, picks: readonly OptionPick[]): OptionProblem | null {
  const mine = picks.filter((p) => g.options.some((o) => o.id === p.optionId));
  const picked = mine.reduce((a, p) => a + p.count, 0);
  const n = pickCountOf(g);
  if (n === 1 && !g.allowRepeat) {
    if (picked > 1) return { code: 'OPTION_INVALID', optionId: mine[mine.length - 1]!.optionId };
    if (g.required && g.options.length && picked === 0) return { code: 'OPTION_REQUIRED', groupId: g.id, group: g.name };
    return null;
  }
  if (!g.allowRepeat) {
    const twice = mine.find((p) => p.count > 1);
    if (twice) return { code: 'OPTION_NO_REPEAT', groupId: g.id, group: g.name, optionId: twice.optionId, option: g.options.find((o) => o.id === twice.optionId)!.name };
  }
  if (!g.options.length) return null;
  if (g.required ? picked !== n : picked > n) return { code: 'OPTION_PICK_COUNT', groupId: g.id, group: g.name, pickCount: n, picked, required: g.required };
  return null;
}

/** Supplies the options of a line use: one unit per piece per pick of each option of a supply. */
export function optionSupplyUse(chosen: readonly (Pick<SaleOption, 'supplyId'> & { kind?: OptionKind; count?: number; productId?: string | null })[], qty: number): { supplyId: string; qty: number }[] {
  const out = new Map<string, number>();
  for (const o of chosen) if (o.supplyId && optionKind(o) === 'supply') out.set(o.supplyId, (out.get(o.supplyId) ?? 0) + qty * (o.count ?? 1));
  return [...out].map(([supplyId, q]) => ({ supplyId, qty: q }));
}

/** A product that leaves Existencias as an option: its shelf (`stockKey`) and how many pieces. */
export interface OptionProductUse { productId: string; filKey: string; key: string; qty: number }

/** Products the options of a line use (ronda 11 §2): `units` pieces per pick, from the shelf of the option's filament (case M1: 7 lines → 7 bases). */
export function optionProductUse(chosen: readonly (Pick<SaleOption, 'productId' | 'filKey' | 'units'> & { kind?: OptionKind; supplyId?: string | null; count?: number })[], qty: number): OptionProductUse[] {
  const out = new Map<string, OptionProductUse>();
  for (const o of chosen) {
    if (!o.productId || optionKind(o) !== 'product') continue;
    const key = stockKey(o.productId, o.filKey ?? '');
    const n = qty * (o.count ?? 1) * unitsOf(o);
    const prev = out.get(key);
    out.set(key, { productId: o.productId, filKey: o.filKey ?? '', key, qty: (prev?.qty ?? 0) + n });
  }
  return [...out.values()];
}

/**
 * What is wrong with the lines of ONE piece (cases O2, L2 and M2): an option that is not of the piece, a group whose picks do not match what
 * it asks (`OPTION_REQUIRED`, `OPTION_PICK_COUNT`, `OPTION_NO_REPEAT`), or supplies or products that do not reach, adding every line of the
 * piece. `alsoUsed` is what other lines of the same sale already take: supplies by id, products by shelf key (`stockKey`). `productFree`
 * (only when selling; absent = no limit, as in an order, where what is missing is printed) gives the free pieces of a shelf.
 */
export function optionsProblem(
  groups: readonly OptionGroup[], lines: readonly OptionLine[], supplyFree: (supplyId: string) => number, alsoUsed: Readonly<Record<string, number>> = {},
  productFree?: (key: string) => number,
): OptionProblem | null {
  const known = new Set(groups.flatMap((g) => g.options.map((o) => o.id)));
  const use: Record<string, number> = { ...alsoUsed };
  for (const l of lines) {
    const picks = picksOf(l.optionIds);
    const unknown = picks.find((p) => !known.has(p.optionId));
    if (unknown) return { code: 'OPTION_INVALID', optionId: unknown.optionId };
    for (const g of groups) { const p = groupProblem(g, picks); if (p) return p; }
    const chosen = chosenOptions(groups, picks);
    for (const u of optionSupplyUse(chosen, Math.max(0, l.qty))) use[u.supplyId] = (use[u.supplyId] ?? 0) + u.qty;
    for (const u of optionProductUse(chosen, Math.max(0, l.qty))) use[u.key] = (use[u.key] ?? 0) + u.qty;
  }
  for (const l of lines) for (const o of chosenOptions(groups, l.optionIds)) {
    const kind = optionKind(o);
    if (kind === 'supply' && o.supplyId) {
      const available = supplyFree(o.supplyId);
      if (use[o.supplyId]! > available) return { code: 'OPTION_OUT_OF_STOCK', optionId: o.id, option: o.name, supplyId: o.supplyId, available, needed: use[o.supplyId]! };
    }
    if (kind === 'product' && o.productId && productFree) {
      const key = stockKey(o.productId, o.filKey ?? '');
      const available = productFree(key);
      if (use[key]! > available) return { code: 'OPTION_OUT_OF_STOCK', optionId: o.id, option: o.name, productId: o.productId, filKey: o.filKey ?? '', available, needed: use[key]! };
    }
  }
  return null;
}

/** Price, list price and cost of one piece with its options (cases O1, M1, L1): the piece's plus the extras and costs of each pick. */
export function withOptions(piece: { price: number; list: number; cost: number }, chosen: readonly (Pick<SaleOption, 'cost' | 'priceDelta'> & { count?: number })[]) {
  const delta = chosen.reduce((a, o) => a + (o.priceDelta || 0) * (o.count ?? 1), 0);
  const cost = chosen.reduce((a, o) => a + (o.cost || 0) * (o.count ?? 1), 0);
  return { price: piece.price + delta, list: piece.list + delta, cost: piece.cost + cost, optionsCost: cost, optionsDelta: delta };
}

/**
 * The least and the most a group adds, for values per pick `v` (a cost, or a profit): a required group takes exactly N picks, an optional one
 * from 0 to N; with repeats the same option may be all N, without them the N cheapest (or dearest) different ones. With N = 1 this is the
 * range of ronda 10.
 */
function groupEnds(values: readonly number[], n: number, required: boolean, repeat: boolean): { min: number; max: number } {
  if (!values.length) return { min: 0, max: 0 };
  const asc = [...values].sort((a, b) => a - b);
  if (repeat) {
    const lo = n * asc[0]!, hi = n * asc[asc.length - 1]!;
    return required ? { min: lo, max: hi } : { min: Math.min(0, lo), max: Math.max(0, hi) };
  }
  const k = Math.min(n, asc.length);
  const low = asc.slice(0, k), high = asc.slice(asc.length - k);
  const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
  return required ? { min: sum(low), max: sum(high) } : { min: sum(low.filter((x) => x < 0)), max: sum(high.filter((x) => x > 0)) };
}

/** What one group adds to the cost and to the profit at the list price (the piece page: «Más el llavero ($3.00 a $5.00) y 3 teclas ($3.60)»). */
export function groupRange(g: OptionGroup) {
  const n = pickCountOf(g);
  const repeat = !!g.allowRepeat && n > 1;
  const cost = groupEnds(g.options.map((o) => o.cost || 0), n, g.required, repeat);
  const gain = groupEnds(g.options.map((o) => (o.priceDelta || 0) - (o.cost || 0)), n, g.required, repeat);
  return { minCost: cost.min, maxCost: cost.max, minGain: gain.min, maxGain: gain.max };
}

/**
 * The range the options give (the piece page: «Más la correa: de $4.00 a $12.00», «$102.17 a $114.17 según la correa»; case L1): the sum of
 * what each group adds, from its cheapest to its dearest choice.
 */
export function optionRange(groups: readonly OptionGroup[]) {
  let minCost = 0, maxCost = 0, minGain = 0, maxGain = 0;
  for (const g of groups) {
    if (!g.options.length) continue;
    const r = groupRange(g);
    minCost += r.minCost; maxCost += r.maxCost; minGain += r.minGain; maxGain += r.maxGain;
  }
  return { minCost, maxCost, minGain, maxGain };
}

/** The cost Productos shows: the piece's with the cheapest choice (nothing in optional groups). Without groups, the piece's. */
export const cheapestOptionsCost = (groups: readonly OptionGroup[]) => optionRange(groups).minCost;

/** A product cannot be an option of itself, nor of a piece that is in turn an option of it (ronda 11 §2, «sin ciclos»). */
export function optionCycle(productId: string, optionProducts: readonly string[], optionsOf: (productId: string) => readonly string[]): boolean {
  const seen = new Set<string>();
  const stack = [...optionProducts];
  while (stack.length) {
    const id = stack.pop()!;
    if (id === productId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...optionsOf(id));
  }
  return false;
}

/**
 * Pieces of each product that left as options of other products (Reportes, «usada en opciones», case M1: 7 bases), from the frozen options
 * of sold items: `units` × count × the item's quantity, by product.
 */
export function usedInOptions(items: readonly { qty: number; options?: readonly { kind?: OptionKind; productId?: string | null; supplyId?: string | null; count?: number; units?: number }[] | null }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const it of items) for (const u of optionProductUse((it.options ?? []).map((o) => ({ ...o, productId: o.productId ?? null })), it.qty)) out[u.productId] = (out[u.productId] ?? 0) + u.qty;
  return out;
}
