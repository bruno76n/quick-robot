// Options when selling (mejoras/ronda-10.md §3, docs/04 §6 «Opciones al vender»): groups of a piece (Correa, Grabado, Empaque…), one option
// per piece in each group, chosen when selling. An option may use a supply (one unit per piece) and add a price; it never changes what is
// printed nor splits the stock. A piece without groups sells exactly as before.

export interface SaleOption {
  id: string;
  name: string;
  /** The supply it uses, one unit per piece (optional). */
  supplyId?: string | null;
  /** Unit cost in pesos: the supply's, or the typed one when it has no supply. */
  cost: number;
  /** Price added to the piece's, in pesos (0 or more). */
  priceDelta: number;
}
export interface OptionGroup { id: string; name: string; required: boolean; options: readonly SaleOption[] }

/** A line of a sale or order item: its quantity and the options chosen (one per group at most). */
export interface OptionLine { qty: number; optionIds: readonly string[] }

export type OptionProblem =
  | { code: 'OPTION_REQUIRED'; groupId: string; group: string }
  | { code: 'OPTION_OUT_OF_STOCK'; optionId: string; option: string; supplyId: string; available: number; needed: number }
  | { code: 'OPTION_INVALID'; optionId: string };

/** The chosen options of a line, resolved against the piece's groups (unknown ids are left out; `optionsProblem` reports them). */
export function chosenOptions(groups: readonly OptionGroup[], optionIds: readonly string[]): (SaleOption & { groupId: string; group: string })[] {
  const out: (SaleOption & { groupId: string; group: string })[] = [];
  for (const g of groups) for (const o of g.options) if (optionIds.includes(o.id)) out.push({ ...o, groupId: g.id, group: g.name });
  return out;
}

/**
 * What is wrong with the lines of ONE piece (case O2): an option that is not of the piece or two of the same group, a required group without
 * one, or supplies that do not reach (adding every line of the piece; `alsoUsed` is what other lines of the same sale already take).
 */
export function optionsProblem(groups: readonly OptionGroup[], lines: readonly OptionLine[], supplyFree: (supplyId: string) => number, alsoUsed: Readonly<Record<string, number>> = {}): OptionProblem | null {
  const groupOf = new Map<string, OptionGroup>();
  for (const g of groups) for (const o of g.options) groupOf.set(o.id, g);
  const use: Record<string, number> = { ...alsoUsed };
  for (const l of lines) {
    const seen = new Set<string>();
    for (const id of l.optionIds) {
      const g = groupOf.get(id);
      if (!g || seen.has(g.id)) return { code: 'OPTION_INVALID', optionId: id };
      seen.add(g.id);
    }
    for (const g of groups) if (g.required && g.options.length && !seen.has(g.id)) return { code: 'OPTION_REQUIRED', groupId: g.id, group: g.name };
    for (const o of chosenOptions(groups, l.optionIds)) if (o.supplyId) use[o.supplyId] = (use[o.supplyId] ?? 0) + Math.max(0, l.qty);
  }
  for (const l of lines) for (const o of chosenOptions(groups, l.optionIds)) {
    if (!o.supplyId) continue;
    const available = supplyFree(o.supplyId);
    if (use[o.supplyId]! > available) return { code: 'OPTION_OUT_OF_STOCK', optionId: o.id, option: o.name, supplyId: o.supplyId, available, needed: use[o.supplyId]! };
  }
  return null;
}

/** Price, list price and cost of one piece with its options (case O1): the piece's plus the extras and costs of what was chosen. */
export function withOptions(piece: { price: number; list: number; cost: number }, chosen: readonly Pick<SaleOption, 'cost' | 'priceDelta'>[]) {
  const delta = chosen.reduce((a, o) => a + (o.priceDelta || 0), 0);
  const cost = chosen.reduce((a, o) => a + (o.cost || 0), 0);
  return { price: piece.price + delta, list: piece.list + delta, cost: piece.cost + cost, optionsCost: cost, optionsDelta: delta };
}

/** Supplies the options of a line use: one unit per piece of each option with a supply. */
export function optionSupplyUse(chosen: readonly Pick<SaleOption, 'supplyId'>[], qty: number): { supplyId: string; qty: number }[] {
  const out = new Map<string, number>();
  for (const o of chosen) if (o.supplyId) out.set(o.supplyId, (out.get(o.supplyId) ?? 0) + qty);
  return [...out].map(([supplyId, q]) => ({ supplyId, qty: q }));
}

/**
 * The range the options give (the piece page: «Más la correa: de $4.00 a $12.00», «$102.17 a $114.17 según la correa»): a required group
 * adds from its cheapest to its dearest option; an optional one from nothing. Profit counts each option's extra price minus its cost.
 */
export function optionRange(groups: readonly OptionGroup[]) {
  let minCost = 0, maxCost = 0, minGain = 0, maxGain = 0;
  for (const g of groups) {
    if (!g.options.length) continue;
    const costs = g.options.map((o) => o.cost || 0);
    const gains = g.options.map((o) => (o.priceDelta || 0) - (o.cost || 0));
    minCost += g.required ? Math.min(...costs) : 0;
    maxCost += Math.max(...costs, g.required ? -Infinity : 0);
    minGain += g.required ? Math.min(...gains) : Math.min(0, ...gains);
    maxGain += g.required ? Math.max(...gains) : Math.max(0, ...gains);
  }
  return { minCost, maxCost, minGain, maxGain };
}

/** The cost Productos shows: the piece's with the cheapest choice (nothing in optional groups). Without groups, the piece's. */
export const cheapestOptionsCost = (groups: readonly OptionGroup[]) => optionRange(groups).minCost;
