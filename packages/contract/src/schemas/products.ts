// Pieces and collections (docs/12 §5).
import { recipeImpact } from './corrections';
import { z } from 'zod';
import { cents, filKey, grams, hex, id, LIMITS, name, note, pct } from './common';
import { stockShelf } from './stock-home';

const tag = z.string().trim().min(1).max(LIMITS.short);
export const productSpec = z.object({
  layer: z.string().max(LIMITS.short), infill: z.string().max(LIMITS.short), walls: z.string().max(LIMITS.short), supports: z.string().max(LIMITS.short),
  nozzle: z.string().max(LIMITS.short), bed: z.string().max(LIMITS.short), file: z.string().max(LIMITS.name * 2), note: z.string().max(LIMITS.note),
}).partial();

const minutes = z.number().int().min(0).max(100_000);
/**
 * Options chosen when selling (ronda 10 §3.1). An option uses a supply (one per piece; its cost is the supply's) or has a typed cost.
 * Ronda 11 §2: `kind` says what it uses — a supply, a product of Existencias (`productId`, in its filament `filKey`, `units` pieces) or nothing
 * (its typed cost). Absent = what ronda 10 sends: a supply when it has one, nothing otherwise.
 * `id`: the id it had, to keep it; a new one otherwise.
 */
export const saleOptionInput = z.object({
  id: id.optional(), name: z.string().trim().min(1).max(LIMITS.short), hex: hex.nullable().optional(), supplyId: id.nullable().optional(),
  costCents: cents(LIMITS.unitPriceCents).nullable().optional(), priceDeltaCents: cents(LIMITS.unitPriceCents).default(0),
  kind: z.enum(['supply', 'product', 'none']).optional(), productId: id.nullable().optional(), filKey: filKey.optional(), units: z.number().int().min(1).max(1000).optional(),
}).strict().superRefine((x, ctx) => {
  if (x.kind === 'product' && !x.productId) ctx.addIssue({ code: 'custom', path: ['productId'], message: 'required' });
  if (x.kind === 'supply' && !x.supplyId) ctx.addIssue({ code: 'custom', path: ['supplyId'], message: 'required' });
  if (x.kind !== 'product' && (x.productId || x.filKey || x.units !== undefined)) ctx.addIssue({ code: 'custom', path: ['productId'], message: 'invalid' });
});
/** Ronda 11 §3: `pickCount` 1 («Una», absent) to 20 («Varias») and «Se pueden repetir». */
export const optionGroupInput = z.object({
  id: id.optional(), name: z.string().trim().min(1).max(LIMITS.short), required: z.boolean().default(true), options: z.array(saleOptionInput).min(1).max(20),
  pickCount: z.number().int().min(1).max(20).optional(), allowRepeat: z.boolean().optional(),
  // A required group «elige 3» without repeats needs at least 3 options: otherwise no sale could fill it.
}).strict().refine((g) => !g.required || g.allowRepeat || (g.pickCount ?? 1) <= g.options.length, { path: ['pickCount'], message: 'too_many' });

export const saveProductInput = z.object({
  name, tags: z.array(tag).max(LIMITS.tagsPerProduct).default([]), mode: z.enum(['value', 'formula']),
  priceCents: cents(LIMITS.unitPriceCents).optional(), marginPct: pct.nullable().optional(), printerId: id.nullable().optional(),
  hours: z.number().min(0).max(LIMITS.hours), batchSize: z.number().int().min(1).max(10_000).default(1), extrasCents: cents(LIMITS.unitPriceCents).default(0),
  tracksStock: z.boolean().default(false),
  filaments: z.array(z.object({
    filamentId: id, grams: grams(LIMITS.movementGrams),
    /** The slicer's time of this colour (ronda 10 §2.2); absent = not given. */
    minutes: minutes.nullable().optional(),
  })).max(LIMITS.filamentsPerProduct).default([]),
  supplies: z.array(z.object({ supplyId: id, qty: z.number().min(0).max(LIMITS.qtyPerItem) })).max(LIMITS.suppliesPerProduct).default([]),
  spec: productSpec.nullable().optional(), note: note.default(''), photoFileId: id.nullable().optional(),
  /** Preparation counted once per plate (ronda 10 §2.1); absent = 0. */
  prepMinutes: minutes.optional(),
  /** Options when selling (ronda 10 §3.1); absent = none. */
  optionGroups: z.array(optionGroupInput).max(10).optional(),
  /** Only for a variant (PUT): its label. Ignored for an original. */
  variantLabel: z.string().trim().min(1).max(60).nullable().optional(),
});

/** A variant label: 1–60 letters (mejoras/ronda-2.md §3.1); required to create a variant. */
export const variantLabel = z.string().trim().min(1).max(60);
export const saveProductAsVariantInput = saveProductInput.extend({ variantLabel });
/** GET /products/:id/variant-by-filaments?filKey=…: the variant of the family that has those filaments, slot by slot (ronda 10 §2.7). */
export const variantByFilamentsQuery = z.object({ filKey: filKey.min(1) });

export const breakdown = z.object({ materialCents: z.number().int(), powerCents: z.number().int(), machineCents: z.number().int(), extrasCents: z.number().int(), failureReserveCents: z.number().int(), costCents: z.number().int() });
/** Ronda 12 §3: the reference cost when it is another than the piece's own (pieces in Existencias at their average, or the last plate). */
const refCost = { refCostCents: z.number().int().optional(), refSource: z.enum(['stock', 'lastPlate']).optional() };
/** Ronda 12 §3: «Costo real · de lo que ya imprimiste»; present when the piece has pieces in Existencias or a costed plate. */
export const realCostView = z.object({
  stock: z.object({ pieces: z.number(), avgCents: z.number().int() }).nullable(),
  lastPlate: z.object({ on: z.string(), qty: z.number().int(), minutes: z.number(), grams: z.number(), costCents: z.number().int() }).nullable(),
  singleCents: z.number().int(), refCostCents: z.number().int(), source: z.enum(['stock', 'lastPlate', 'single']),
});
export const productListItem = z.object({
  id, name: z.string(), tags: z.array(z.string()), parentId: id.nullable(), photoUrl: z.string().nullable(), costCents: z.number().int(),
  listCents: z.number().int(), floorCents: z.number().int(), tracksStock: z.boolean(), free: z.number(), technical: z.boolean(), mode: z.enum(['value', 'formula']),
  hexes: z.array(z.string()), hours: z.number(), printerId: id.nullable(),
  printerName: z.string().nullable(), parentName: z.string().nullable(), collections: z.array(z.object({ id, name: z.string() })),
  sold: z.number(), physical: z.number(), reserved: z.number(),
  /** Ronda 10 §2.5 (GET /products/options only): a piece with more than one shelf in sight, each with its filaments and its numbers. */
  shelves: z.array(stockShelf).optional(),
  /** Ronda 12 §2 (GET /products/options only): the average cost of one piece on its own shelf, for a piece that tracks stock and has movements. */
  avgCostCents: z.number().int().optional(),
  /** Ronda 10 §3.2: present (true) when the piece has «Opciones al vender»; selling it asks for them. */
  hasOptions: z.boolean().optional(),
  /** "<original> · <label>" for a variant, the name otherwise (what pickers, documents and reports show). */
  displayName: z.string(), variantLabel: z.string().nullable(),
  ...refCost,
});
export const saleOptionView = z.object({
  id, name: z.string(), hex: z.string().nullable(), supplyId: id.nullable(), supplyName: z.string().nullable(),
  /** The option's cost now: its supply's, the product's (× units) or the typed one. */
  costCents: z.number().int(), typedCostCents: z.number().int().nullable(), priceDeltaCents: z.number().int(),
  /** How many of its supply there are, or free pieces of its product (null = nothing): at 0 it shows «agotada». */
  available: z.number().nullable(),
  /** Ronda 11 §2 (present only for an option of a product): what it uses, the product's name and the filaments of its shelf. */
  kind: z.literal('product').optional(), productId: id.optional(), productName: z.string().optional(), filKey: z.string().optional(), units: z.number().int().optional(),
  filaments: z.array(z.object({ slot: z.number().int(), filamentId: id, label: z.string(), hex: z.string().nullable() })).optional(),
});
/** Ronda 11 §3: `pickCount` and `allowRepeat` only on a group of «Varias». */
export const optionGroupView = z.object({ id, name: z.string(), required: z.boolean(), options: z.array(saleOptionView), pickCount: z.number().int().optional(), allowRepeat: z.boolean().optional() });
export const productDetail = productListItem.extend({
  marginPct: z.number().nullable(), priceCents: z.number().int(), batchSize: z.number().int(), extrasCents: z.number().int(), note: z.string(),
  spec: productSpec.nullable(), photoFileId: id.nullable(),
  filaments: z.array(z.object({ filamentId: id, grams: z.number(), minutes: z.number().nullable().optional() })), supplies: z.array(z.object({ supplyId: id, qty: z.number() })),
  /** Ronda 10 §2.1 (present when it is not 0). */
  prepMinutes: z.number().int().optional(),
  /** Ronda 10 §3.1 (present when the piece has options): the groups and what they add to the cost and the profit at the list price. */
  optionGroups: z.array(optionGroupView).optional(),
  optionRange: z.object({ minCostCents: z.number().int(), maxCostCents: z.number().int(), minProfitCents: z.number().int(), maxProfitCents: z.number().int() }).optional(),
  breakdown, suggestedCents: z.number().int(), profitByChannel: z.array(z.object({ channelId: id, name: z.string(), commissionPct: z.number(), suggestedCents: z.number().int(), profitCents: z.number().int() })),
  stock: z.object({ physical: z.number(), reserved: z.number(), free: z.number() }),
  /** Only in the answer of saving a piece whose supplies changed (ronda 7 §2.5). */
  recipeImpact: recipeImpact.optional(),
  realCost: realCostView.optional(),
  /** Ronda 12 §4: the last plate, for «Usar lo de la última placa» (totals of its `qty` pieces; `grams` by the piece's slots). */
  lastPrint: z.object({ on: z.string(), qty: z.number().int(), minutes: z.number(), grams: z.array(z.number()), parts: z.boolean() }).optional(),
});

// Families (docs/12 §5): a page counts families; each family is its original plus its live variants.
export const productFamilyFilter = z.enum(['all', 'technical', 'with_variants']);
export const productVariantItem = z.object({
  id, name: z.string(), label: z.string(), displayName: z.string(), tags: z.array(z.string()), photoUrl: z.string().nullable(),
  costCents: z.number().int(), listCents: z.number().int(), floorCents: z.number().int(), tracksStock: z.boolean(),
  free: z.number(), physical: z.number(), reserved: z.number(), soldCount: z.number(), material: z.string().nullable(), hexes: z.array(z.string()), technical: z.boolean(),
  printerId: id.nullable(), printerName: z.string().nullable(), mode: z.enum(['value', 'formula']), hours: z.number(),
  ...refCost,
});
export const productFamily = productListItem.extend({
  /** Material and color of the original's filaments (its row in the variants panel). */
  material: z.string().nullable(),
  variantCount: z.number().int(), variants: z.array(productVariantItem),
  /** The search text matched only a variant (not the original): the screen opens its panel. */
  matchedByVariant: z.boolean(),
});
export const productFamilyCounts = z.object({ families: z.number().int(), technical: z.number().int(), withVariants: z.number().int() });
export const productFamilyPage = z.object({ items: z.array(productFamily), page: z.number().int(), pageSize: z.number().int(), total: z.number().int(), counts: productFamilyCounts });
/** Flat list for pickers (D-1): every live piece, ordered by family with the original first. */
export const productOptions = z.object({ items: z.array(productListItem) });

export const saveCollectionInput = z.object({
  name, tags: z.array(tag).max(LIMITS.tagsPerProduct).default([]), parts: z.array(z.object({ productId: id, qty: z.number().int().min(1).max(LIMITS.qtyPerItem) })).max(LIMITS.partsPerCollection),
  extrasCents: cents(LIMITS.unitPriceCents).default(0), priceCents: cents(LIMITS.unitPriceCents).nullable().optional(), note: note.default(''),
});
export const collectionListItem = z.object({ id, name: z.string(), tags: z.array(z.string()), listCents: z.number().int(), costCents: z.number().int(), looseCents: z.number().int(), buildableSets: z.number().int(), pieces: z.number().int(), hexes: z.array(z.string()), partNames: z.array(z.string()), typedPrice: z.boolean(), sold: z.number(), partHexes: z.array(z.array(z.string())) });
export const collectionDetail = collectionListItem.extend({
  priceCents: z.number().int().nullable(), extrasCents: z.number().int(), note: z.string(), floorCents: z.number().int(),
  parts: z.array(z.object({ productId: id, name: z.string(), qty: z.number().int(), listCents: z.number().int(), costCents: z.number().int() })),
});

export const fileKind = z.enum(['product_photo', 'customer_logo', 'print_photo']);
export const uploadOutput = z.object({ fileId: id, url: z.string() });

export type SaveProductInput = z.infer<typeof saveProductInput>;
export type OptionGroupInput = z.infer<typeof optionGroupInput>;
export type OptionGroupView = z.infer<typeof optionGroupView>;
export type SaleOptionView = z.infer<typeof saleOptionView>;
export type ProductListItem = z.infer<typeof productListItem>;
export type SaveProductAsVariantInput = z.infer<typeof saveProductAsVariantInput>;
export type VariantByFilamentsQuery = z.infer<typeof variantByFilamentsQuery>;
export type ProductFamilyFilter = z.infer<typeof productFamilyFilter>;
export type ProductVariantItem = z.infer<typeof productVariantItem>;
export type ProductFamily = z.infer<typeof productFamily>;
export type ProductFamilyPage = z.infer<typeof productFamilyPage>;
export type ProductOptions = z.infer<typeof productOptions>;
export type ProductDetail = z.infer<typeof productDetail>;
export type RealCostView = z.infer<typeof realCostView>;
export type Breakdown = z.infer<typeof breakdown>;
export type SaveCollectionInput = z.infer<typeof saveCollectionInput>;
export type CollectionListItem = z.infer<typeof collectionListItem>;
export type CollectionDetail = z.infer<typeof collectionDetail>;
