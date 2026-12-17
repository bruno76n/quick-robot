// Live preview of a piece in the browser with the same core functions the server uses (docs/06 §3.1).
// The server recalculates when saving; this is only the preview.
import type { FilamentListItem, PrinterView, SettingsView, SupplyListItem } from '@app/contract';
import { allColoursTimed, costHours, costProduct, type OptionGroup, effectiveMargin, floorPrice, isTechnicalMaterial, listPrice, type PrinterCost } from '@app/core';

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
/** An option as typed: its supply (or '' = none, then `cost` is typed) and its extra price. */
export interface DraftOption { id?: string | undefined; name: string; hex?: string | null | undefined; supplyId: string; cost: string; delta: string }
export interface DraftGroup { id?: string | undefined; name: string; required: boolean; options: DraftOption[] }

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

export interface Catalog { settings: SettingsView; printers: PrinterView[]; filaments: FilamentListItem[]; supplies: SupplyListItem[] }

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

/** The cost of an option now: its supply's, or the one typed. */
export const optionCost = (o: DraftOption, c: Pick<Catalog, 'supplies'>) => (o.supplyId ? (c.supplies.find((x) => x.id === o.supplyId)?.costCents ?? 0) / 100 : num(o.cost));
/** The groups as core takes them (named options only). */
export function draftGroups(d: Pick<Draft, 'groups'>, c: Pick<Catalog, 'supplies'>): OptionGroup[] {
  return (d.groups ?? []).map((g, gi) => ({
    id: g.id ?? `g${gi}`, name: g.name, required: g.required,
    options: g.options.filter((o) => o.name.trim()).map((o, oi) => ({ id: o.id ?? `g${gi}o${oi}`, name: o.name, supplyId: o.supplyId || null, cost: optionCost(o, c), priceDelta: num(o.delta) })),
  })).filter((g) => g.name.trim() && g.options.length);
}

/**
 * The two ends the options give at the list price (reference/ronda-10/pieza-opciones.html): the choice with the least profit and the one
 * with the most (an optional group may also be left out). Each end: price charged, cost and profit of one piece. Null without options.
 */
export function optionEnds(groups: readonly OptionGroup[], price: number, cost: number) {
  if (!groups.length) return null;
  const pick = (most: boolean) => groups.reduce((acc, g) => {
    const opts = g.required ? g.options : [{ cost: 0, priceDelta: 0 }, ...g.options];
    const o = opts.reduce((a, b) => { const ga = a.priceDelta - a.cost, gb = b.priceDelta - b.cost; return (most ? gb > ga : gb < ga) ? b : a; });
    return { price: acc.price + o.priceDelta, cost: acc.cost + o.cost };
  }, { price, cost });
  return [pick(false), pick(true)].map((e) => ({ ...e, gain: e.price - e.cost })) as [OptionEnd, OptionEnd];
}
export interface OptionEnd { price: number; cost: number; gain: number }
/** «la correa», «el grabado»: the article of a group's name, for the sentences of the range (simple rule: -a, -ión → la). */
export const groupWithArticle = (name: string) => { const n = name.trim().toLowerCase(); return `${/(a|ión)$/.test(n) ? 'la' : 'el'} ${n}`; };
