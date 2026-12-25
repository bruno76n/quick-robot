// Live preview of a piece in the browser with the same core functions the server uses (docs/06 §3.1).
// The server recalculates when saving; this is only the preview.
import type { FilamentListItem, PrinterView, ProductListItem, RealCostView, SettingsView, SupplyListItem } from '@app/contract';
import { allColoursTimed, costHours, costProduct, type OptionGroup, effectiveMargin, floorPrice, isTechnicalMaterial, listPrice, referenceCost, type PrinterCost } from '@app/core';

export interface Draft {
  name: string; tags: string[]; mode: 'value' | 'formula'; price: string; margin: string; printerId: string; hours: string; minutes: string;
  batch: string; extras: string; filaments: { filamentId: string; grams: string; minutes?: string }[]; supplies: { supplyId: string; qty: string }[];
  spec: Record<string, string>; note: string; tracksStock: boolean; photoFileId: string | null; photoUrl: string | null; parentId: string | null;
  /** Only for a variant: its label ("Silk morado"). */
  variantLabel: string;
  /** Ronda 10 §2.1: preparation in minutes, once per plate ('' = 0). `hadPrep`: the saved piece had some, so 0 is sent to clear it. */
  prep?: string; hadPrep?: boolean;
  /** Ronda 10 §3.1: «Opciones al vender». `hadGroups`: the saved piece had some, so an empty list is sent to clear them. */
  groups?: DraftGroup[]; hadGroups?: boolean;
}
/**
 * An option as typed: its supply (or '' = none, then `cost` is typed) and its extra price. Ronda 11 §2: or a product of Existencias
 * (`kind: 'product'`, in its filament `filKey`, `units` pieces); `known` is the cost of one piece of that shelf as the server gave it.
 */
export interface DraftOption {
  id?: string | undefined; name: string; hex?: string | null | undefined; supplyId: string; cost: string; delta: string;
  kind?: 'product' | undefined; productId?: string | undefined; filKey?: string | undefined; units?: string | undefined; known?: { key: string; cost: number; available?: number | undefined } | undefined;
}
/** Ronda 11 §3: `pickCount` > 1 = «Varias» (absent = «Una»), with or without repeats. */
export interface DraftGroup { id?: string | undefined; name: string; required: boolean; pickCount?: number | undefined; allowRepeat?: boolean | undefined; options: DraftOption[] }

export const num = (v: string | number | undefined, d = 0) => { const x = Number.parseFloat(String(v ?? '').replace(/[,\s$]/g, '')); return Number.isFinite(x) ? x : d; };
export const toPrinterCost = (p: PrinterView): PrinterCost => ({ costPesos: p.costCents / 100, lifeHours: p.lifeHours, maintenancePerHour: p.maintenanceCentsPerHour / 100, kw: p.kw });
/** The colours that count (a filament chosen) with their time, when every one has it (ronda 10 §2.2). */
const timedColours = (d: Pick<Draft, 'filaments'>) => {
  const fils = (d.filaments ?? []).filter((f) => f.filamentId);
  return allColoursTimed(fils.map((f) => ({ grams: num(f.grams), minutes: f.minutes?.trim() ? num(f.minutes) : null }))) ? fils : null;
};
/** Minutes of one piece from the colours, or null when some colour has no time. */
export const coloursMinutes = (d: Pick<Draft, 'filaments'>) => { const t = timedColours(d); return t ? t.reduce((a, f) => a + num(f.minutes), 0) : null; };
/** Time per piece in hours: the sum of the colours when all have it, otherwise what is typed. */
export const draftHours = (d: Pick<Draft, 'hours' | 'minutes'> & Partial<Pick<Draft, 'filaments'>>) => { const m = d.filaments ? coloursMinutes(d as Pick<Draft, 'filaments'>) : null; return m !== null ? m / 60 : num(d.hours) + num(d.minutes) / 60; };
export const draftPrep = (d: Pick<Draft, 'prep'>) => Math.max(0, Math.round(num(d.prep)));

export interface Catalog {
  settings: SettingsView; printers: PrinterView[]; filaments: FilamentListItem[]; supplies: SupplyListItem[];
  /** Ronda 11: the pieces an option may use (their cost in their own filament). */
  products?: readonly Pick<ProductListItem, 'id' | 'displayName' | 'costCents' | 'free' | 'tracksStock'>[];
}

export function previewCost(d: Draft, c: Catalog, printerId = d.printerId) {
  const printer = c.printers.find((p) => p.id === printerId);
  return costProduct({
    // One piece alone: preparation + time per piece (ronda 10 §2.1).
    hours: costHours(draftHours(d), draftPrep(d)), extras: num(d.extras), printer: printer ? toPrinterCost(printer) : null,
    filaments: d.filaments.filter((f) => f.filamentId).map((f) => ({ grams: num(f.grams), costPerGram: c.filaments.find((x) => x.id === f.filamentId)?.costPerGram ?? 0 })),
    supplies: d.supplies.filter((s) => s.supplyId).map((s) => ({ qty: num(s.qty), unitCost: (c.supplies.find((x) => x.id === s.supplyId)?.costCents ?? 0) / 100 })),
  }, c.printers.map(toPrinterCost), { kwhPrice: c.settings.kwhPriceCents / 100, purgePct: c.settings.purgePct, failurePct: c.settings.failurePct });
}

export const marginOf = (d: Draft, c: Catalog) => effectiveMargin(d.margin === '' ? null : num(d.margin), c.settings.formulaMarginPct);
export const priceOf = (d: Draft, c: Catalog, total: number) => listPrice(d.mode, total, marginOf(d, c), num(d.price));
export const floorOf = (total: number, c: Catalog) => floorPrice(total, c.settings.minMarginPct);
export const isTechnical = (d: Draft, c: Catalog) => d.filaments.some((f) => isTechnicalMaterial(c.filaments.find((x) => x.id === f.filamentId)?.material ?? ''));

/** Units of an option of a product (at least 1). */
export const optionUnits = (o: Pick<DraftOption, 'units'>) => Math.max(1, Math.round(num(o.units, 1)) || 1);
/** Cost of one piece of the product an option uses: the server's for that shelf when it is the one it gave, else the piece's own. */
export const productPieceCost = (o: DraftOption, c: Pick<Catalog, 'products'>) =>
  (o.known && o.known.key === `${o.productId}/${o.filKey ?? ''}` ? o.known.cost : (c.products?.find((p) => p.id === o.productId)?.costCents ?? 0) / 100);
/** The cost of an option now: its supply's, the product's × units, or the one typed. */
export const optionCost = (o: DraftOption, c: Pick<Catalog, 'supplies' | 'products'>) => (o.kind === 'product' ? optionUnits(o) * productPieceCost(o, c)
  : o.supplyId ? (c.supplies.find((x) => x.id === o.supplyId)?.costCents ?? 0) / 100 : num(o.cost));
/** The groups as core takes them (named options only). */
export function draftGroups(d: Pick<Draft, 'groups'>, c: Pick<Catalog, 'supplies' | 'products'>): OptionGroup[] {
  return (d.groups ?? []).map((g, gi) => ({
    id: g.id ?? `g${gi}`, name: g.name, required: g.required, ...((g.pickCount ?? 1) > 1 ? { pickCount: g.pickCount ?? 1, allowRepeat: !!g.allowRepeat } : {}),
    options: g.options.filter((o) => o.name.trim()).map((o, oi) => ({
      id: o.id ?? `g${gi}o${oi}`, name: o.name, supplyId: o.kind === 'product' ? null : o.supplyId || null, cost: optionCost(o, c), priceDelta: num(o.delta),
      ...(o.kind === 'product' ? { kind: 'product' as const, productId: o.productId ?? null, filKey: o.filKey ?? '', units: optionUnits(o) } : {}),
    })),
  })).filter((g) => g.name.trim() && g.options.length);
}

/**
 * The two ends the options give at the list price (reference/ronda-10/pieza-opciones.html): the choice with the least profit and the one
 * with the most (an optional group may also be left out). Each end: price charged, cost and profit of one piece. Null without options.
 */
export function optionEnds(groups: readonly OptionGroup[], price: number, cost: number) {
  if (!groups.length) return null;
  // Per group, the picks with the least (or most) profit: N of them (ronda 11 §3), the same one N times when they repeat; an optional group may
  // take fewer (none of those that lose).
  const pick = (most: boolean) => groups.reduce((acc, g) => {
    const n = Math.max(1, g.pickCount ?? 1);
    const gain = (o: { cost: number; priceDelta: number }) => o.priceDelta - o.cost;
    const sorted = [...g.options].sort((a, b) => (most ? gain(b) - gain(a) : gain(a) - gain(b)));
    let chosen = g.allowRepeat && n > 1 ? Array.from({ length: n }, () => sorted[0]!) : sorted.slice(0, n);
    if (!g.required) chosen = chosen.filter((o) => (most ? gain(o) > 0 : gain(o) < 0));
    return chosen.reduce((a, o) => ({ price: a.price + o.priceDelta, cost: a.cost + o.cost }), acc);
  }, { price, cost });
  return [pick(false), pick(true)].map((e) => ({ ...e, gain: e.price - e.cost })) as [OptionEnd, OptionEnd];
}
export interface OptionEnd { price: number; cost: number; gain: number }
/** «la correa», «el grabado»: the article of a group's name, for the sentences of the range (simple rule: -a, -ión → la). */
export const groupWithArticle = (name: string) => { const n = name.trim().toLowerCase(); return `${/(a|ión)$/.test(n) ? 'la' : 'el'} ${n}`; };

/**
 * The cost the piece's profit, margin, times and floor warning use (ronda 12 §3, case R6): Existencias' average, else the last plate, else
 * one alone (`single`, the live breakdown). `real` is false when it is one alone's (or a real cost equal to it): the page then says nothing.
 */
export function pieceReference(real: RealCostView | undefined, single: number, minMarginPct: number): { cost: number; real: boolean; floor: number } {
  const rc = real ? referenceCost({ stock: real.stock && { physical: real.stock.pieces, avg: real.stock.avgCents / 100 }, lastPlate: real.lastPlate ? real.lastPlate.costCents / 100 : null, single }) : null;
  const isReal = Boolean(rc && rc.source !== 'single' && Math.abs(rc.cost - single) >= 0.005);
  const cost = isReal ? rc!.cost : single;
  return { cost, real: isReal, floor: floorPrice(cost, minMarginPct) };
}
