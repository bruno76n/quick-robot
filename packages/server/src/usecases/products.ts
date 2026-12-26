// Pieces and collections (docs/04 §2–3, docs/06 §3, docs/12 §5). The server recalculates every cost and price.
import {
  BusinessError, type CollectionDetail, type CollectionListItem, type ProductDetail, type ProductFamilyFilter, type ProductFamilyPage, type ProductListItem,
  type ProductVariantItem, type SaveCollectionInput, type SaveProductAsVariantInput, type SaveProductInput, type StockShelf,
} from '@app/contract';
import { allColoursTimed, effectiveFilaments, perPieceFromColours, sameFilaments, slotsOfKey, stockKey, TECHNICAL_MATERIALS, tidyName, variantDisplayName } from '@app/core';
import {
  countLiveVariants, getCollection, getFile, getFilament, getPrinter, getProduct, getSupply, insertCollection, insertProduct, listCollections, listPrinters, listProductFamilies, listProducts,
  optionGroupsOf, piecesUsingAsOption, replaceCollectionParts, replaceOptionGroups, replaceProductParts, supplyStocks, setCollectionDeleted, setProductDeleted, transaction, updateCollection, updateProduct,
  type Ctx, type Executor, type ProductFull,
} from '@app/db';
import type { Deps } from '../deps';
import { previewDone, recostOpenOrders, sameRecipe, type Recipe } from './corrections/recipe';
import { notFound } from '../http';
import { collectionDetailView, collectionListView, loadCostingContext, materialOf, productDetailView, productListView, supplyIdsOf, type CostingContext, type ProductExtras } from '../views/costing';
import { checkOptionProducts, costingFor, optionShelvesOf } from './product-options';
import { loadStockCosts } from '../views/stock-cost';
import { realCostsOf, withLastPrint, type RealCost } from '../views/real-cost';

/** Stock and order checks live in phase 3; they plug in here (decision 2.3). */
export interface ProductHooks {
  stock(tx: Executor, ctx: Ctx, productIds: readonly string[]): Promise<Map<string, { physical: number; reserved: number; free: number }>>;
  activeOrderFolios(tx: Executor, ctx: Ctx, productId: string): Promise<number[]>;
  /** Pieces sold (also inside sets) and sets sold, from phase 3. */
  sold(tx: Executor, ctx: Ctx, productIds?: readonly string[]): Promise<{ products: Map<string, number>; collections: Map<string, number> }>;
  /** Ronda 10: the shelves of the pieces that have more than one in sight (the others are not in the map). */
  shelves(tx: Executor, ctx: Ctx, productIds: readonly string[], today: string): Promise<Map<string, StockShelf[]>>;
  /** Ronda 11: free pieces of some shelves (`stockKey`), for options of products. */
  shelfFree(tx: Executor, ctx: Ctx, keys: readonly string[]): Promise<Map<string, number>>;
}
export const productHooks: ProductHooks = { stock: async () => new Map(), activeOrderFolios: async () => [], sold: async () => ({ products: new Map(), collections: new Map() }), shelves: async () => new Map(), shelfFree: async () => new Map() };

const NO_STOCK = { physical: 0, reserved: 0, free: 0 };

export async function photoUrl(_deps: Deps, _ctx: Ctx, fileId: string | null): Promise<string | null> {
  return fileId ? `/api/v1/files/${fileId}` : null;
}

/** Names of the originals of some pieces (for displayName), without loading the whole catalog. */
async function parentNamesOf(ex: Executor, ctx: Ctx, products: readonly ProductFull[]): Promise<Map<string, string>> {
  const names = new Map(products.map((p) => [p.id, p.name]));
  const missing = [...new Set(products.flatMap((p) => (p.parentId && !names.has(p.parentId) ? [p.parentId] : [])))];
  if (missing.length) for (const p of await listProducts(ex, ctx, { ids: missing })) names.set(p.id, p.name);
  return names;
}

async function extrasFor(deps: Deps, ex: Executor, ctx: Ctx, products: readonly ProductFull[], c?: CostingContext) {
  const names = await parentNamesOf(ex, ctx, products);
  const printers = new Map((await listPrinters(ex, ctx)).map((p) => [p.id, p.name]));
  const cols = await listCollections(ex, ctx);
  const stock = await productHooks.stock(ex, ctx, products.map((p) => p.id));
  // Only the pieces asked for (a page of families, or one piece): never a scan of every sale for nothing (R13).
  const sold = await productHooks.sold(ex, ctx, products.map((p) => p.id));
  const real = c ? await realCostsOf(ex, ctx, products, c) : new Map<string, RealCost>(); // ronda 12 §3: the reference cost
  return async (p: ProductFull): Promise<ProductExtras> => {
    const st = stock.get(p.id) ?? NO_STOCK;
    return {
      photoUrl: await photoUrl(deps, ctx, p.photoFileId), free: st.free, physical: st.physical, reserved: st.reserved, sold: sold.products.get(p.id) ?? 0,
      printerName: p.printerId ? printers.get(p.printerId) ?? null : null, parentName: p.parentId ? names.get(p.parentId) ?? null : null,
      collections: cols.filter((c) => c.parts.some((x) => x.productId === p.id)).map((c) => ({ id: c.id, name: c.name })), ...(real.has(p.id) ? { real: real.get(p.id)! } : {}),
    };
  };
}

/** Every live piece, ordered by family (the original first, then its variants): GET /products/options (D-1). */
export async function productOptions(deps: Deps, ex: Executor, ctx: Ctx): Promise<ProductListItem[]> {
  const products = await listProducts(ex, ctx);
  const c = await costingFor(ex, ctx, products, products);
  const extras = await extrasFor(deps, ex, ctx, products);
  const alive = new Set(products.map((p) => p.id));
  const rootOf = (p: ProductFull) => (p.parentId && alive.has(p.parentId) ? p.parentId : p.id);
  const order = new Map(products.filter((p) => rootOf(p) === p.id).map((p, i) => [p.id, i]));
  const sorted = products.map((p, i) => ({ p, i })).sort((a, b) => order.get(rootOf(a.p))! - order.get(rootOf(b.p))! || Number(rootOf(a.p) !== a.p.id) - Number(rootOf(b.p) !== b.p.id) || a.i - b.i);
  // Ronda 10: selling or reserving asks «¿Cuál?» when a piece has pieces in more than one filament.
  const tracked = products.filter((p) => p.tracksStock);
  const shelves = await productHooks.shelves(ex, ctx, tracked.map((p) => p.id), deps.clock.today());
  // Ronda 12 §2: selling takes from the shelf at its average; the builder shows it.
  const costs = await loadStockCosts(ex, ctx, { products: tracked, c });
  const avg = (key: string) => { const k = costs.get(key); return k ? { avgCostCents: Math.round(k.avg * 100) } : {}; };
  return Promise.all(sorted.map(async ({ p }) => ({
    ...productListView(p, c, await extras(p)), ...(p.tracksStock ? avg(p.id) : {}),
    ...(shelves.has(p.id) ? { shelves: shelves.get(p.id)!.map((sh) => ({ ...sh, ...avg(stockKey(p.id, sh.filKey)) })) } : {}),
  })));
}

const matches = (p: ProductFull, needle: string) => [p.name, p.variantLabel ?? '', ...p.tags].some((x) => x.toLocaleLowerCase('es').includes(needle));

/** GET /products: one page of families with their variants and the counts of the chips (docs/12 §5). */
export async function productFamilies(deps: Deps, ex: Executor, ctx: Ctx, opts: { q?: string | undefined; filter?: ProductFamilyFilter | undefined; tag?: string | undefined; page: number; pageSize: number }): Promise<ProductFamilyPage> {
  const pg = await listProductFamilies(ex, ctx, { ...opts, technicalPrefixes: TECHNICAL_MATERIALS });
  const members = [...pg.roots, ...pg.variants];
  const c = await costingFor(ex, ctx, members);
  const extras = await extrasFor(deps, ex, ctx, members, c);
  const needle = opts.q?.trim().toLocaleLowerCase('es') ?? '';
  const items = await Promise.all(pg.roots.map(async (r) => {
    const own = pg.variants.filter((v) => v.parentId === r.id);
    const variants = await Promise.all(own.map(async (v) => variantItem(v, productListView(v, c, await extras(v)), c)));
    const base = productListView(r, c, await extras(r));
    return {
      ...base, material: materialOf(r, c), technical: base.technical || variants.some((v) => v.technical), variantCount: own.length, variants,
      matchedByVariant: Boolean(needle) && !matches(r, needle) && own.some((v) => matches(v, needle)),
    };
  }));
  return { items, page: opts.page, pageSize: opts.pageSize, total: pg.total, counts: pg.counts };
}

function variantItem(v: ProductFull, l: ProductListItem, c: CostingContext): ProductVariantItem {
  return {
    id: l.id, name: l.name, label: v.variantLabel ?? l.name, displayName: l.displayName, tags: l.tags, photoUrl: l.photoUrl, costCents: l.costCents, listCents: l.listCents,
    floorCents: l.floorCents, tracksStock: l.tracksStock, free: l.free, physical: l.physical, reserved: l.reserved, soldCount: l.sold, material: materialOf(v, c),
    hexes: l.hexes, technical: l.technical, printerId: l.printerId, printerName: l.printerName, mode: l.mode, hours: l.hours,
    ...(l.refCostCents !== undefined ? { refCostCents: l.refCostCents, refSource: l.refSource! } : {}) };
}

export async function productDetail(deps: Deps, ex: Executor, ctx: Ctx, id: string): Promise<ProductDetail> {
  const p = await getProduct(ex, ctx, id);
  if (!p) throw notFound('product');
  const c = await costingFor(ex, ctx, [p]);
  const optionSupplies = p.optionGroups.length ? await supplyStocks(ex, ctx, p.optionGroups.flatMap((g) => g.options.flatMap((o) => (o.supplyId ? [o.supplyId] : [])))) : new Map();
  return withLastPrint(ex, ctx, p, productDetailView(p, c, await (await extrasFor(deps, ex, ctx, [p], c))(p), optionSupplies, await optionShelvesOf(ex, ctx, p, c, productHooks.shelfFree)));
}

async function checkRefs(tx: Executor, ctx: Ctx, input: SaveProductInput, id?: string) {
  if (input.printerId && !(await getPrinter(tx, ctx, input.printerId))) throw notFound('printer');
  for (const f of input.filaments) if (!(await getFilament(tx, ctx, f.filamentId))) throw notFound('filament');
  for (const s of input.supplies) {
    const sup = await getSupply(tx, ctx, s.supplyId);
    if (!sup) throw notFound('supply');
    if (sup.archivedAt) throw new BusinessError('SUPPLY_ARCHIVED', { supplyId: s.supplyId });
    if (sup.usedIn !== 'piece') throw new BusinessError('SUPPLY_NOT_FOR_PIECES', { supplyId: s.supplyId });
  }
  // Options when selling (ronda 10 §3.1): a supply of an option must be one for pieces, like the piece's own.
  for (const o of (input.optionGroups ?? []).flatMap((g) => g.options)) {
    if (!o.supplyId) continue;
    const sup = await getSupply(tx, ctx, o.supplyId);
    if (!sup) throw notFound('supply');
    if (sup.archivedAt) throw new BusinessError('SUPPLY_ARCHIVED', { supplyId: o.supplyId });
    if (sup.usedIn !== 'piece') throw new BusinessError('SUPPLY_NOT_FOR_PIECES', { supplyId: o.supplyId });
  }
  await checkOptionProducts(tx, ctx, input, id);
  if (input.photoFileId) {
    const file = await getFile(tx, ctx, input.photoFileId);
    if (!file || file.kind !== 'product_photo') throw notFound('file');
  }
  if (input.mode === 'value' && !(input.priceCents && input.priceCents > 0)) throw new BusinessError('VALIDATION_ERROR', { fields: [{ path: 'price', rule: 'required' }] });
}

/** The time per piece: the sum of the colours' times when every colour has one (ronda 10 §2.2), otherwise what was typed. */
const hoursOf = (input: SaveProductInput) => {
  const fils = input.filaments.filter((f) => f.grams > 0);
  return allColoursTimed(fils) ? perPieceFromColours(fils, 0) / 60 : input.hours;
};

const productRow = (input: SaveProductInput, before?: Pick<ProductFull, 'prepMinutes'>) => ({
  name: tidyName(input.name), tags: [...new Set(input.tags.map(tidyName))], mode: input.mode, priceCents: input.priceCents ?? 0, marginPct: input.marginPct ?? null,
  printerId: input.printerId ?? null, hours: Math.round(hoursOf(input) * 100) / 100, prepMinutes: input.prepMinutes ?? before?.prepMinutes ?? 0, batchSize: input.batchSize, extrasCents: input.extrasCents, tracksStock: input.tracksStock,
  note: input.note.trim(), spec: input.spec ?? null, photoFileId: input.photoFileId ?? null,
});

async function writeParts(deps: Deps, tx: Executor, ctx: Ctx, id: string, input: SaveProductInput, before?: ProductFull) {
  const fil = input.filaments.filter((f) => f.grams > 0).map((f) => ({ id: deps.ids.next(), filamentId: f.filamentId, grams: f.grams, minutes: f.minutes ?? null }));
  const sup = input.supplies.filter((s) => s.qty > 0).map((s) => ({ id: deps.ids.next(), supplyId: s.supplyId, qty: s.qty }));
  await replaceProductParts(tx, ctx, id, fil, sup);
  // Groups and options keep the ids they had in this piece (so a sale being built still finds them); anything else gets a new one.
  const known = new Set((before?.optionGroups ?? []).flatMap((g) => [g.id, ...g.options.map((o) => o.id)]));
  const keep = (x: string | undefined) => (x && known.has(x) ? x : deps.ids.next());
  // Absent = as they are (a client that does not know options keeps them); [] removes them.
  if (input.optionGroups !== undefined) {
    await replaceOptionGroups(tx, ctx, id, (input.optionGroups ?? []).map((g) => ({
      id: keep(g.id), name: tidyName(g.name), required: g.required,
      // Ronda 11 §3: «Una» is 1 without repeats (repeating one pick means nothing).
      pickCount: g.pickCount ?? 1, allowRepeat: (g.pickCount ?? 1) > 1 && !!g.allowRepeat,
      options: g.options.map((o) => {
        const kind = o.kind ?? (o.productId ? 'product' : o.supplyId ? 'supply' : 'none');
        if (kind === 'product') return { id: keep(o.id), name: tidyName(o.name), hex: o.hex ?? null, kind, supplyId: null, productId: o.productId!, filKey: o.filKey ?? '', units: o.units ?? 1, costCents: null, priceDeltaCents: o.priceDeltaCents };
        return { id: keep(o.id), name: tidyName(o.name), hex: o.hex ?? null, kind, supplyId: kind === 'supply' ? o.supplyId ?? null : null, costCents: kind === 'supply' ? null : o.costCents ?? 0, priceDeltaCents: o.priceDeltaCents };
      }),
    })));
  }
}

/** A new original piece, inside the caller's transaction (also used when a quote with an estimated piece is accepted). */
export async function createProductIn(deps: Deps, tx: Executor, ctx: Ctx, input: SaveProductInput): Promise<{ id: string }> {
  await checkRefs(tx, ctx, input);
  const p = await insertProduct(tx, ctx, { id: deps.ids.next(), parentId: null, ...productRow(input) });
  await writeParts(deps, tx, ctx, p.id, input);
  return { id: p.id };
}

/** saveProduct · POST /products and PUT /products/:id. Costs are never taken from the client. */
export async function saveProduct(deps: Deps, ctx: Ctx, input: SaveProductInput, id?: string): Promise<ProductDetail> {
  return transaction(deps.db, async (tx) => {
    await checkRefs(tx, ctx, input, id);
    let productId = id;
    let recipeBefore: Recipe[] | null = null;
    if (id) {
      const before = await getProduct(tx, ctx, id, { forUpdate: true });
      if (!before) throw notFound('product');
      recipeBefore = before.supplies.map((r) => ({ supplyId: r.supplyId, qty: r.qty }));
      if (before.tracksStock && !input.tracksStock) {
        const onHand = (await productHooks.stock(tx, ctx, [id])).get(id)?.physical ?? 0;
        if (onHand > 0) throw new BusinessError('STOCK_TRACKING_HAS_STOCK', { onHand });
      }
      await updateProduct(tx, ctx, id, { ...productRow(input, before), ...(before.parentId && input.variantLabel ? { variantLabel: tidyName(input.variantLabel) } : {}) });
      await writeParts(deps, tx, ctx, id, input, before);
    } else {
      productId = (await createProductIn(deps, tx, ctx, input)).id;
    }
    const detail = await productDetail(deps, tx, ctx, productId!);
    const after = recipeBefore && (await getProduct(tx, ctx, productId!))!;
    if (!recipeBefore || !after || sameRecipe(recipeBefore, after.supplies)) return detail;
    // The supplies changed (ronda 7 §2.5): orders that have not spent them are recosted; the done ones are only previewed.
    return { ...detail, recipeImpact: { openOrders: await recostOpenOrders(tx, ctx, after, recipeBefore), doneOrders: await previewDone(deps, tx, ctx, after) } };
  });
}

/**
 * A copy with parent_id = the root original (docs/06 §3, one level): from a variant, it goes up to its original.
 * The label is required (mejoras/ronda-2.md §3.1).
 */
export async function saveVariantIn(deps: Deps, tx: Executor, ctx: Ctx, sourceId: string, input: SaveProductAsVariantInput): Promise<{ id: string }> {
  const source = await getProduct(tx, ctx, sourceId);
  if (!source) throw notFound('product');
  const parent = source.parentId ? await getProduct(tx, ctx, source.parentId) : undefined;
  const rootId = parent ? parent.id : source.id;
  await checkRefs(tx, ctx, input);
  const p = await insertProduct(tx, ctx, { id: deps.ids.next(), parentId: rootId, ...productRow(input), variantLabel: tidyName(input.variantLabel) });
  await writeParts(deps, tx, ctx, p.id, input);
  return { id: p.id };
}

/** Everything of a piece as the input to save a copy of it (a variant with other filaments, ronda 10 §2.7): only the filaments change. */
export function variantInputOf(p: ProductFull, filaments: readonly { filamentId: string; grams: number }[], label: string): SaveProductAsVariantInput {
  return {
    name: p.name, tags: [...p.tags], mode: p.mode as 'value' | 'formula', priceCents: p.priceCents, marginPct: p.marginPct, printerId: p.printerId, hours: p.hours,
    batchSize: p.batchSize, extrasCents: p.extrasCents, tracksStock: p.tracksStock,
    // The colour times are of the piece's filaments: they go with the same slot (ronda 10 §2.2).
    filaments: filaments.map((f, i) => ({ filamentId: f.filamentId, grams: f.grams, ...(p.filaments[i]?.minutes !== null && p.filaments[i]?.minutes !== undefined ? { minutes: p.filaments[i]!.minutes } : {}) })),
    supplies: p.supplies.map((x) => ({ supplyId: x.supplyId, qty: x.qty })), spec: p.spec ?? null, note: p.note, photoFileId: p.photoFileId, variantLabel: label,
    ...(p.prepMinutes ? { prepMinutes: p.prepMinutes } : {}),
    ...(p.optionGroups.length ? {
      optionGroups: p.optionGroups.map((g) => ({
        name: g.name, required: g.required,
        // Ronda 11: a group of several picks and an option that uses a product keep what they are.
        ...(g.pickCount > 1 ? { pickCount: g.pickCount } : {}), ...(g.allowRepeat ? { allowRepeat: true } : {}),
        options: g.options.map((o) => (o.kind === 'product' && o.productId
          ? { name: o.name, hex: o.hex, kind: 'product' as const, productId: o.productId, ...(o.filKey ? { filKey: o.filKey } : {}), ...(o.units > 1 ? { units: o.units } : {}), priceDeltaCents: o.priceDeltaCents }
          : { name: o.name, hex: o.hex, supplyId: o.supplyId, costCents: o.costCents, priceDeltaCents: o.priceDeltaCents })),
      })),
    } : {}),
  };
}

/**
 * The piece of the family (the original or a variant, not `productId` itself) whose filaments are, slot by slot, the ones of `productId`
 * with the changes of `filKey` (ronda 10 §2.7, «Ya tienes la variante»). Null when there is none.
 */
export async function variantByFilaments(_deps: Deps, ex: Executor, ctx: Ctx, productId: string, filKey: string) {
  const p = await getProduct(ex, ctx, productId);
  if (!p) throw notFound('product');
  const want = effectiveFilaments(p.filaments, slotsOfKey(filKey).map((x) => ({ ...x, grams: 0 })));
  const rootId = p.parentId ?? p.id;
  const family = (await listProducts(ex, ctx)).filter((x) => x.id !== p.id && (x.id === rootId || x.parentId === rootId));
  const found = family.find((x) => sameFilaments(x.filaments, want));
  if (!found) return { variant: null };
  const root = family.find((x) => x.id === rootId) ?? p;
  return { variant: { id: found.id, label: found.parentId ? found.variantLabel : null, displayName: variantDisplayName(found.name, found.parentId ? root.name : null, found.variantLabel) } };
}

export async function saveProductAsVariant(deps: Deps, ctx: Ctx, sourceId: string, input: SaveProductAsVariantInput): Promise<ProductDetail> {
  return transaction(deps.db, async (tx) => {
    const { id } = await saveVariantIn(deps, tx, ctx, sourceId, input);
    return productDetail(deps, tx, ctx, id);
  });
}

export async function deleteProduct(deps: Deps, ctx: Ctx, id: string): Promise<void> {
  await transaction(deps.db, async (tx) => {
    if (!(await getProduct(tx, ctx, id, { forUpdate: true }))) throw notFound('product');
    const variants = await countLiveVariants(tx, ctx, id);
    if (variants > 0) throw new BusinessError('PRODUCT_HAS_VARIANTS', { count: variants });
    // Ronda 11 §2: a product that is an option of another piece stays («Base de muñeco se usa como opción en Muñeco»).
    const usedIn = await piecesUsingAsOption(tx, ctx, id);
    if (usedIn.length) throw new BusinessError('PRODUCT_USED_AS_OPTION', { name: (await getProduct(tx, ctx, id))!.name, usedIn: usedIn.map((x) => x.name).join(', ') });
    const folios = await productHooks.activeOrderFolios(tx, ctx, id);
    if (folios.length) throw new BusinessError('PRODUCT_IN_ACTIVE_ORDERS', { count: folios.length, folios: folios.map((f) => `#${f}`) });
    const onHand = (await productHooks.stock(tx, ctx, [id])).get(id)?.physical ?? 0;
    if (onHand > 0) throw new BusinessError('PRODUCT_HAS_STOCK', { onHand });
    await setProductDeleted(tx, ctx, id, deps.clock.now());
  });
}

export async function restoreProduct(deps: Deps, ctx: Ctx, id: string): Promise<ProductDetail> {
  return transaction(deps.db, async (tx) => {
    if (!(await getProduct(tx, ctx, id, { deleted: true }))) throw notFound('product');
    await setProductDeleted(tx, ctx, id, null);
    // Ronda 11 §2: a product used as an option could only be deleted after this piece; it comes back with it, so no option points to a
    // deleted product (it would cost nothing and move no stock).
    const used = new Set((await optionGroupsOf(tx, ctx, [id])).flatMap((g) => g.options.flatMap((o) => (o.kind === 'product' && o.productId ? [o.productId] : []))));
    for (const pid of used) if ((await getProduct(tx, ctx, pid, { deleted: true }))?.deletedAt) await setProductDeleted(tx, ctx, pid, null);
    return productDetail(deps, tx, ctx, id);
  });
}

/** Sets that can be built today with the free pieces (phase 3 fills the stock). */
export function buildable(parts: readonly { productId: string; qty: number }[], stock: Map<string, { free: number }>, tracks: Map<string, boolean>): number {
  if (!parts.length) return 0;
  return Math.min(...parts.map((p) => (tracks.get(p.productId) ? Math.floor((stock.get(p.productId)?.free ?? 0) / Math.max(1, p.qty)) : 0)));
}

async function collectionContext(ex: Executor, ctx: Ctx) {
  const products = await listProducts(ex, ctx);
  const map = new Map<string, ProductFull>(products.map((p) => [p.id, p]));
  const c = await loadCostingContext(ex, ctx, supplyIdsOf(products));
  const stock = await productHooks.stock(ex, ctx, products.map((p) => p.id));
  const tracks = new Map(products.map((p) => [p.id, p.tracksStock]));
  const sold = (await productHooks.sold(ex, ctx)).collections;
  return { map, c, stock, tracks, sold };
}

export async function collectionList(_deps: Deps, ex: Executor, ctx: Ctx, q?: string): Promise<CollectionListItem[]> {
  const { map, c, stock, tracks, sold } = await collectionContext(ex, ctx);
  const needle = q?.trim().toLocaleLowerCase('es');
  return (await listCollections(ex, ctx))
    .filter((col) => !needle || col.name.toLocaleLowerCase('es').includes(needle))
    .map((col) => collectionListView(col, map, c, buildable(col.parts.filter((p) => map.has(p.productId)), stock, tracks), sold.get(col.id) ?? 0));
}

export async function collectionDetail(_deps: Deps, ex: Executor, ctx: Ctx, id: string): Promise<CollectionDetail> {
  const col = await getCollection(ex, ctx, id);
  if (!col) throw notFound('collection');
  const { map, c, stock, tracks } = await collectionContext(ex, ctx);
  return collectionDetailView(col, map, c, buildable(col.parts.filter((p) => map.has(p.productId)), stock, tracks));
}

export async function saveCollection(deps: Deps, ctx: Ctx, input: SaveCollectionInput, id?: string): Promise<CollectionDetail> {
  return transaction(deps.db, async (tx) => {
    if (!(await listProducts(tx, ctx)).length) throw new BusinessError('NO_PRODUCTS');
    if (!input.parts.length) throw new BusinessError('COLLECTION_EMPTY');
    for (const p of input.parts) if (!(await getProduct(tx, ctx, p.productId))) throw notFound('product');
    const row = { name: tidyName(input.name), tags: [...new Set(input.tags.map(tidyName))], extrasCents: input.extrasCents, priceCents: input.priceCents && input.priceCents > 0 ? input.priceCents : null, note: input.note.trim() };
    let colId = id;
    if (id) {
      if (!(await updateCollection(tx, ctx, id, row))) throw notFound('collection');
    } else colId = (await insertCollection(tx, ctx, { id: deps.ids.next(), ...row })).id;
    await replaceCollectionParts(tx, ctx, colId!, input.parts.map((p) => ({ id: deps.ids.next(), productId: p.productId, qty: p.qty })));
    return collectionDetail(deps, tx, ctx, colId!);
  });
}

export async function deleteCollection(deps: Deps, ctx: Ctx, id: string): Promise<void> {
  await transaction(deps.db, async (tx) => {
    if (!(await setCollectionDeleted(tx, ctx, id, deps.clock.now()))) throw notFound('collection');
  });
}

export async function restoreCollection(deps: Deps, ctx: Ctx, id: string): Promise<CollectionDetail> {
  return transaction(deps.db, async (tx) => {
    if (!(await getCollection(tx, ctx, id, { deleted: true }))) throw notFound('collection');
    await setCollectionDeleted(tx, ctx, id, null);
    return collectionDetail(deps, tx, ctx, id);
  });
}
