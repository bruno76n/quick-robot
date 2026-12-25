// Costing context: everything core needs to cost pieces and sets, loaded once per request.
// The server always recalculates; it never trusts a cost sent by the client (CLAUDE.md rule 4).
import type { Breakdown, CollectionDetail, CollectionListItem, ProductDetail, ProductListItem } from '@app/contract';
import {
  cheapestOptionsCost, costHours, costProduct, hoursPerPieceOf, costWithBatch, defaultDensity, optionRange, type OptionGroup, effectiveMargin, floorPrice, gramsInMaterial, isTechnicalMaterial, listPrice, looseSum, normalizeName, partQty, profitAt,
  setCost, setPrice, slotsOfKey, stockKey, suggestedPrice, toCents, variantDisplayName, type CostSettings, type FilamentOverride, type PrinterCost, type SetPart,
} from '@app/core';
import {
  getSettings, listAllFilaments, listCatalog, listChannels, listPrinters, listSpools, type CollectionFull, type Ctx, type Executor, type FilamentRow,
  type ProductFull, type PrinterRow,
} from '@app/db';
import { getSuppliesByIds } from '@app/db';
import { filamentCostMap } from './filament-view';
import { realCostView, usesRealCost, type RealCost } from './real-cost-view';

export interface ProductExtras {
  photoUrl: string | null; free: number; physical: number; reserved: number; sold: number; printerName: string | null; parentName: string | null; collections: { id: string; name: string }[];
  /** Ronda 12 §3: what the piece's printed pieces really cost (`views/real-cost.ts`); absent where it is not loaded. */
  real?: RealCost;
}

export interface CostingContext {
  settings: CostSettings & { minMarginPct: number; formulaMarginPct: number };
  printers: Map<string, PrinterCost>;
  allPrinters: PrinterCost[];
  filamentCost: Map<string, number>;
  filaments: Map<string, FilamentRow>;
  supplyCost: Map<string, number>;
  channels: { id: string; name: string; commissionPct: number }[];
  /** Density per material of the list (normalized name → g/cm³ or null = without density), ronda 10 §2.3. */
  densities: Map<string, number | null>;
  /** The pieces an option may use (ronda 11 §2), to cost an option of a product; set with `withPieces`. Without it such an option costs 0. */
  pieces?: ReadonlyMap<string, ProductFull>;
  /**
   * Ronda 12 §2: the average of each shelf of Existencias by its key (`stockKey`), set with `withStockAvg`. With it, a piece that tracks stock
   * costs its shelf's average where a piece comes out of Existencias (a sale, an option of a product, the pieces an order takes); without it,
   * the piece's cost, as before.
   */
  stockAvg?: ReadonlyMap<string, number> | undefined;
}

/** The context with the pieces options of products use (their supplies must be in `supplyCost`: load it with `supplyIdsOf` of all of them). */
export const withPieces = (c: CostingContext, products: readonly ProductFull[]): CostingContext => ({ ...c, pieces: new Map(products.map((p) => [p.id, p])) });

/** The context with the averages of Existencias (ronda 12): pieces that leave a shelf cost its average (`stockUnitCost`). */
export const withStockAvg = (c: CostingContext, averages: ReadonlyMap<string, number>): CostingContext => ({ ...c, stockAvg: averages });

/**
 * Cost of ONE piece that comes out of a shelf of Existencias (ronda 12 §2): the shelf's average when the piece tracks stock and the context
 * carries the averages; otherwise null (the caller uses the piece's cost, as before).
 */
export function stockUnitCost(c: CostingContext, p: Pick<ProductFull, 'id' | 'tracksStock'> | undefined, filKey: string): number | null {
  if (!p?.tracksStock || !c.stockAvg) return null;
  return c.stockAvg.get(stockKey(p.id, filKey)) ?? null;
}

export const printerCost = (p: PrinterRow): PrinterCost => ({ costPesos: p.costCents / 100, lifeHours: p.lifeHours, maintenancePerHour: p.maintenanceCentsPerHour / 100, kw: p.kw });

export async function loadCostingContext(ex: Executor, ctx: Ctx, supplyIds: readonly string[] = []): Promise<CostingContext> {
  const s = await getSettings(ex, ctx);
  const printers = await listPrinters(ex, ctx);
  const filaments = await listAllFilaments(ex, ctx);
  const spools = await listSpools(ex, ctx, filaments.map((f) => f.id));
  const supplies = await getSuppliesByIds(ex, ctx, supplyIds);
  return {
    settings: {
      kwhPrice: (s?.kwhPriceCents ?? 0) / 100, failurePct: s?.failurePct ?? 0, purgePct: s?.purgePct ?? 0,
      minMarginPct: s?.minMarginPct ?? 0, formulaMarginPct: s?.formulaMarginPct ?? 0,
    },
    printers: new Map(printers.map((p) => [p.id, printerCost(p)])),
    allPrinters: printers.map(printerCost),
    filamentCost: new Map([...filamentCostMap(filaments, spools, s?.costAvgPurchases)].map(([id, x]) => [id, x.costPerGram])),
    filaments: new Map(filaments.map((f) => [f.id, f])),
    supplyCost: new Map(supplies.map((x) => [x.id, x.costCents / 100])),
    channels: (await listChannels(ex, ctx)).map((c) => ({ id: c.id, name: c.name, commissionPct: c.commissionPct })),
    densities: new Map((await listCatalog(ex, ctx, ['material'])).map((m) => [m.nameKey, m.density === null ? null : Number(m.density)])),
  };
}

/** Density of a material: the one of the list; a material that is not in the list takes its density by default (ronda 10 §2.3). */
export const densityOf = (c: Pick<CostingContext, 'densities'>, material: string) => {
  const k = normalizeName(material);
  return c.densities.has(k) ? c.densities.get(k)! : defaultDensity(material);
};
const materialDensity = (c: Pick<CostingContext, 'densities' | 'filaments'>, filamentId: string) => {
  const m = c.filaments.get(filamentId)?.material ?? '';
  return { material: m, density: densityOf(c, m) };
};

/** Grams per piece of a slot of the piece printed in another filament: the piece's grams turned into that material by density (case R10.1). */
export function slotGrams(p: Pick<ProductFull, 'filaments'>, slot: number, filamentId: string, c: Pick<CostingContext, 'densities' | 'filaments'>): number {
  const own = p.filaments[slot];
  if (!own) return 0;
  return gramsInMaterial(own.grams, materialDensity(c, own.filamentId), materialDensity(c, filamentId));
}

/** The changes as the server keeps them: grams given are kept, missing ones come from the density (ronda 10 §2.3). */
export const withGrams = (p: Pick<ProductFull, 'filaments'>, overrides: readonly { slot: number; filamentId: string; grams?: number | undefined }[], c: Pick<CostingContext, 'densities' | 'filaments'>): FilamentOverride[] =>
  overrides.map((o) => ({ slot: o.slot, filamentId: o.filamentId, grams: o.grams ?? slotGrams(p, o.slot, o.filamentId, c) }));

/** The changes of a shelf of Existencias (its key has no grams): the grams by density (to value its pieces). */
export const shelfOverrides = (p: Pick<ProductFull, 'filaments'>, filKey: string, c: Pick<CostingContext, 'densities' | 'filaments'>) => withGrams(p, slotsOfKey(filKey), c);

/** The piece as printed in other filaments (ronda 10 §2.4): its filaments with the changed slots in their place; the rest is the piece's. */
export function asPrinted(p: ProductFull, overrides: readonly FilamentOverride[] | null | undefined): ProductFull {
  if (!overrides?.length) return p;
  return { ...p, filaments: p.filaments.map((f, slot) => { const o = overrides.find((x) => x.slot === slot); return o ? { ...f, filamentId: o.filamentId, grams: o.grams } : f; }) };
}

/**
 * Cost of ONE piece of a product in the combination of filaments `filKey` (ronda 11 §2): the same with which Existencias values that shelf
 * (`stockDetail`, Reportes). An option of a product costs this × its units. Ronda 12: with the averages in the context, the shelf's average.
 */
export function shelfCostOf(c: CostingContext, productId: string, filKey: string): number {
  const p = c.pieces?.get(productId);
  if (!p) return 0;
  return stockUnitCost(c, p, filKey) ?? costOf(filKey ? asPrinted(p, shelfOverrides(p, filKey, c)) : p, c).total;
}

/** Supplies used by a set of pieces, and by their options (to load their costs). */
export const supplyIdsOf = (products: readonly ProductFull[]) => [...new Set(products.flatMap((p) => [
  ...p.supplies.map((s) => s.supplyId), ...(p.optionGroups ?? []).flatMap((g) => g.options.flatMap((o) => (o.supplyId ? [o.supplyId] : []))),
]))];

/**
 * The option groups of a piece as core reads them (ronda 10 §3.1): an option with a supply costs the supply's unit cost now. Ronda 11: an
 * option of a product costs its units × the cost of a piece of that shelf (`shelfCostOf`), one of nothing its typed cost; groups of «Varias»
 * carry how many and whether they repeat.
 */
export function saleOptionsOf(p: Pick<ProductFull, 'optionGroups'>, c: CostingContext): OptionGroup[] {
  return (p.optionGroups ?? []).map((g) => ({
    id: g.id, name: g.name, required: g.required,
    ...(g.pickCount > 1 ? { pickCount: g.pickCount } : {}), ...(g.allowRepeat ? { allowRepeat: true } : {}),
    options: g.options.map((o) => {
      if (o.kind === 'product' && o.productId) {
        return { id: o.id, name: o.name, kind: 'product' as const, supplyId: null, productId: o.productId, filKey: o.filKey, units: o.units, cost: o.units * shelfCostOf(c, o.productId, o.filKey), priceDelta: o.priceDeltaCents / 100 };
      }
      return { id: o.id, name: o.name, supplyId: o.supplyId, cost: o.supplyId ? c.supplyCost.get(o.supplyId) ?? 0 : (o.costCents ?? 0) / 100, priceDelta: o.priceDeltaCents / 100 };
    }),
  }));
}

export function costOf(p: ProductFull, c: CostingContext) {
  // A printer that was deleted is not in the map: the piece is costed with the average (decision 2.3).
  // One piece alone takes its preparation + its time per piece (ronda 10 §2.1); preparation 0 is the cost of before.
  return costProduct({
    hours: costHours(p.hours, p.prepMinutes), extras: p.extrasCents / 100, printer: p.printerId ? c.printers.get(p.printerId) ?? null : null,
    filaments: p.filaments.map((f) => ({ grams: f.grams, costPerGram: c.filamentCost.get(f.filamentId) ?? 0 })),
    supplies: p.supplies.map((s) => ({ qty: s.qty, unitCost: c.supplyCost.get(s.supplyId) ?? 0 })),
  }, c.allPrinters, c.settings);
}

/** Cost of ONE piece of `n` printed together: the preparation is shared (ronda 10 §2.1, case P1). */
export function costOfN(p: ProductFull, c: CostingContext, n: number) {
  if (!p.prepMinutes || n <= 1) return costOf(p, c);
  return costOf({ ...p, hours: hoursPerPieceOf(p.hours, p.prepMinutes, n), prepMinutes: 0 }, c);
}

/** Cost of ONE piece printed in a plate of the slicer's `batch` (ronda-5 §2.2); filaments the batch does not mention count as 0 g. */
export function batchCostOf(p: ProductFull, c: CostingContext, b: { n: number; minutes: number; grams: Readonly<Record<string, number>> }) {
  return costWithBatch({
    extras: p.extrasCents / 100, printer: p.printerId ? c.printers.get(p.printerId) ?? null : null,
    filaments: p.filaments.map((f) => ({ filamentId: f.filamentId, costPerGram: c.filamentCost.get(f.filamentId) ?? 0 })),
    supplies: p.supplies.map((s) => ({ qty: s.qty, unitCost: c.supplyCost.get(s.supplyId) ?? 0 })),
  }, b, c.allPrinters, c.settings);
}

export function priceOf(p: ProductFull, c: CostingContext, total = costOf(p, c).total) {
  return listPrice(p.mode as 'value' | 'formula', total, effectiveMargin(p.marginPct, c.settings.formulaMarginPct), p.priceCents / 100);
}

export function breakdownOf(b: ReturnType<typeof costOf>): Breakdown {
  return { materialCents: toCents(b.M), powerCents: toCents(b.L), machineCents: toCents(b.Q), extrasCents: toCents(b.E), failureReserveCents: toCents(b.F), costCents: toCents(b.total) };
}

const hexesOf = (p: ProductFull, c: CostingContext) => p.filaments.map((f) => c.filaments.get(f.filamentId)?.hex ?? '#c9c9d1');

export function productListView(p: ProductFull, c: CostingContext, opts: ProductExtras): ProductListItem {
  const cost = costOf(p, c);
  // Productos shows the cost with the cheapest option of each required group (ronda 10 §3.1); without options, the piece's.
  const groups = saleOptionsOf(p, c);
  const withOption = cost.total + cheapestOptionsCost(groups);
  return {
    id: p.id, name: p.name, tags: p.tags, parentId: p.parentId, photoUrl: opts.photoUrl, costCents: toCents(withOption), listCents: toCents(priceOf(p, c, cost.total)),
    floorCents: toCents(floorPrice(withOption, c.settings.minMarginPct)), tracksStock: p.tracksStock, free: opts.free,
    technical: p.filaments.some((f) => isTechnicalMaterial(c.filaments.get(f.filamentId)?.material ?? '')), mode: p.mode as 'value' | 'formula',
    hexes: hexesOf(p, c), hours: p.hours, printerId: p.printerId,
    printerName: opts.printerName, parentName: opts.parentName, collections: opts.collections, sold: opts.sold, physical: opts.physical, reserved: opts.reserved,
    displayName: variantDisplayName(p.name, p.parentId ? opts.parentName : null, p.variantLabel), variantLabel: p.parentId ? p.variantLabel : null,
    ...(groups.length ? { hasOptions: true } : {}),
    // Ronda 12 §3: Productos shows the reference cost when it is another than the piece's own, «con el costo real».
    ...(usesRealCost(opts.real) ? { refCostCents: toCents(opts.real.reference.cost + cheapestOptionsCost(groups)), refSource: opts.real.reference.source as 'stock' | 'lastPlate' } : {}),
  };
}

/** "PLA Silk Morado" (+ the other filaments): the Material column of the variants panel. */
export function materialOf(p: ProductFull, c: CostingContext): string | null {
  const names = [...new Set(p.filaments.map((f) => { const x = c.filaments.get(f.filamentId); return x ? `${x.material} ${x.color}` : ''; }).filter(Boolean))];
  return names.length ? names.join(' + ') : null;
}

/** Names and what there is of the supplies the options use (for «agotada» and the supply column). */
export type OptionSupplies = ReadonlyMap<string, { name: string; stock: number }>;
/** The shelves options of products use, by `stockKey` (ronda 11 §2): the product's name, its free pieces and the filaments of the shelf. */
export type OptionShelves = ReadonlyMap<string, { name: string; free: number; filaments: { slot: number; filamentId: string; label: string; hex: string | null }[] }>;

export function productDetailView(p: ProductFull, c: CostingContext, opts: ProductExtras, optionSupplies: OptionSupplies = new Map(), optionShelves: OptionShelves = new Map()): ProductDetail {
  const cost = costOf(p, c);
  const list = priceOf(p, c, cost.total);
  const margin = effectiveMargin(p.marginPct, c.settings.formulaMarginPct);
  const groups = saleOptionsOf(p, c);
  const range = groups.length ? optionRange(groups) : null;
  return {
    ...productListView(p, c, opts),
    // The piece page shows the cost without options and, below, what the options add (ronda 10 §3.1).
    costCents: toCents(cost.total), floorCents: toCents(floorPrice(cost.total, c.settings.minMarginPct)),
    ...(usesRealCost(opts.real) ? { refCostCents: toCents(opts.real.reference.cost), refSource: opts.real.reference.source as 'stock' | 'lastPlate' } : {}),
    // Only when it says something new: a costed print, or pieces worth another than the piece's cost (data from before look the same).
    ...(opts.real && (opts.real.lastPlate || usesRealCost(opts.real)) ? { realCost: realCostView(opts.real) } : {}),
    marginPct: p.marginPct, priceCents: p.priceCents, batchSize: p.batchSize, extrasCents: p.extrasCents, note: p.note, spec: p.spec ?? null, photoFileId: p.photoFileId,
    filaments: p.filaments.map((f) => ({ filamentId: f.filamentId, grams: f.grams, ...(f.minutes !== null && f.minutes !== undefined ? { minutes: f.minutes } : {}) })),
    supplies: p.supplies.map((s) => ({ supplyId: s.supplyId, qty: s.qty })),
    ...(p.prepMinutes ? { prepMinutes: p.prepMinutes } : {}),
    ...(groups.length ? {
      optionGroups: (p.optionGroups ?? []).map((g, gi) => ({
        id: g.id, name: g.name, required: g.required,
        ...(g.pickCount > 1 ? { pickCount: g.pickCount } : {}), ...(g.allowRepeat ? { allowRepeat: true } : {}),
        options: g.options.map((o, oi) => {
          const cost = toCents(groups[gi]!.options[oi]!.cost);
          if (o.kind === 'product' && o.productId) {
            const shelf = optionShelves.get(stockKey(o.productId, o.filKey));
            return {
              id: o.id, name: o.name, hex: o.hex, supplyId: null, supplyName: null, costCents: cost, typedCostCents: null, priceDeltaCents: o.priceDeltaCents,
              available: shelf?.free ?? 0, kind: 'product' as const, productId: o.productId, productName: shelf?.name ?? '', filKey: o.filKey, units: o.units, filaments: shelf?.filaments ?? [],
            };
          }
          return {
            id: o.id, name: o.name, hex: o.hex, supplyId: o.supplyId, supplyName: o.supplyId ? optionSupplies.get(o.supplyId)?.name ?? null : null,
            costCents: cost, typedCostCents: o.supplyId ? null : o.costCents ?? 0, priceDeltaCents: o.priceDeltaCents,
            available: o.supplyId ? optionSupplies.get(o.supplyId)?.stock ?? 0 : null,
          };
        }),
      })),
      optionRange: {
        minCostCents: toCents(range!.minCost), maxCostCents: toCents(range!.maxCost),
        minProfitCents: toCents(list - cost.total + range!.minGain), maxProfitCents: toCents(list - cost.total + range!.maxGain),
      },
    } : {}),
    breakdown: breakdownOf(cost), suggestedCents: toCents(suggestedPrice(cost.total, Math.min(95, margin))),
    profitByChannel: c.channels.map((ch) => ({
      channelId: ch.id, name: ch.name, commissionPct: ch.commissionPct,
      suggestedCents: toCents(suggestedPrice(cost.total, Math.min(95, margin), ch.commissionPct)), profitCents: toCents(profitAt(list, cost.total, ch.commissionPct).profit),
    })),
    stock: { physical: opts.physical, reserved: opts.reserved, free: opts.free },
  };
}

type Named = { id: string; name: string; parentId: string | null; variantLabel: string | null };
/** "<original> · <label>" for a variant whose original is in the list, the name otherwise. */
export const displayNameOf = (p: Named, byId: ReadonlyMap<string, { name: string }>) => variantDisplayName(p.name, p.parentId ? byId.get(p.parentId)?.name : null, p.variantLabel);
/** id → displayName for a list of pieces (their originals must be in the same list). */
export function displayNames(products: readonly Named[]): Map<string, string> {
  const byId = new Map(products.map((p) => [p.id, p]));
  return new Map(products.map((p) => [p.id, displayNameOf(p, byId)]));
}

export function setPartsOf(col: CollectionFull, products: ReadonlyMap<string, ProductFull>, c: CostingContext): (SetPart & { name: string })[] {
  return col.parts.flatMap((r) => {
    const p = products.get(r.productId);
    if (!p) return [];
    const total = costOf(p, c).total;
    return [{ productId: p.id, name: displayNameOf(p, products), qty: partQty(r.qty), listPrice: priceOf(p, c, total), cost: total }];
  });
}

export function collectionListView(col: CollectionFull, products: ReadonlyMap<string, ProductFull>, c: CostingContext, buildableSets: number, sold = 0): CollectionListItem {
  const parts = setPartsOf(col, products, c);
  return {
    id: col.id, name: col.name, tags: col.tags, listCents: toCents(setPrice(col.priceCents === null ? null : col.priceCents / 100, parts)),
    costCents: toCents(setCost(parts, col.extrasCents / 100)), looseCents: toCents(looseSum(parts)), buildableSets,
    pieces: parts.reduce((a, p) => a + p.qty, 0), hexes: [...new Set(parts.flatMap((p) => hexesOf(products.get(p.productId)!, c)))],
    partNames: parts.map((p) => p.name), typedPrice: Boolean(col.priceCents && col.priceCents > 0), sold,
    partHexes: parts.map((p) => hexesOf(products.get(p.productId)!, c)),
  };
}

export function collectionDetailView(col: CollectionFull, products: ReadonlyMap<string, ProductFull>, c: CostingContext, buildableSets: number): CollectionDetail {
  const parts = setPartsOf(col, products, c);
  const base = collectionListView(col, products, c, buildableSets);
  return {
    ...base, priceCents: col.priceCents, extrasCents: col.extrasCents, note: col.note,
    floorCents: toCents(floorPrice(setCost(parts, col.extrasCents / 100), c.settings.minMarginPct)),
    parts: parts.map((p) => ({ productId: p.productId, name: p.name, qty: p.qty, listCents: toCents(p.listPrice), costCents: toCents(p.cost) })),
  };
}
