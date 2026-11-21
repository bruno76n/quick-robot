// Changing a recipe (docs/12 §8, ronda 7 §2.5): orders that have not spent their supplies are recosted with the new recipe;
// orders already produced or delivered are corrected only if the person asks, from a date, as one `recipe_change` correction.
import type { ApplyRecipeChangeInput, CorrectionEffect } from '@app/contract';
import { recipeNeed, type SupplyUse } from '@app/core';
import {
  getProduct, getSettings, getSuppliesByIds, insertCorrection, listLineItems, listOrders, setCorrectionSummary, updateLineItem, type Ctx, type Executor, type LineItemRow, type OrderRow, type ProductFull,
} from '@app/db';
import type { Deps } from '../../deps';
import { notFound } from '../../http';
import { correctionView } from './history';
import { effectOf, isCorrectable, liveSupplies, pictureOf, productsById, revisedUnitCostCents, runCorrection, takenByItem, toPrintOf, writeConsumption, writeRevisions, type Revision } from './shared';

const OPEN = ['quoted', 'accepted', 'in_production'];
const DONE = ['ready', 'delivered'];

export interface Recipe { supplyId: string; qty: number }
export const sameRecipe = (a: readonly Recipe[], b: readonly Recipe[]) => a.length === b.length && a.every((x) => b.some((y) => y.supplyId === x.supplyId && Math.abs(y.qty - x.qty) < 1e-9));

async function ordersWith(tx: Executor, ctx: Ctx, productId: string, statuses: readonly string[]) {
  const orders = await listOrders(tx, ctx, { statuses });
  const items = await listLineItems(tx, ctx, 'order', orders.map((o) => o.id));
  return orders.map((o) => ({ o, items: items.filter((i) => i.parentId === o.id) })).filter((x) => x.items.some((i) => isCorrectable(i) && i.productId === productId));
}

const useOf = (m: ReadonlyMap<string, number>, unit: (id: string) => number): SupplyUse[] => [...m].map(([id, quantity]) => ({ quantity, unitCost: unit(id) }));

/** The new recipe × what each item prints, as the real use per supply. */
const realFor = (item: LineItemRow, recipe: readonly Recipe[]) => new Map(recipeNeed(recipe.map((r) => ({ supplyId: r.supplyId, quantity: r.qty })), toPrintOf(item)).map((n) => [n.supplyId, n.quantity]));

/**
 * Orders that have not spent their supplies get the new recipe in their cost (not a correction: nothing was spent yet).
 * `before` is the recipe they were costed with. Returns the effect on each.
 */
export async function recostOpenOrders(tx: Executor, ctx: Ctx, product: ProductFull, before: readonly Recipe[]): Promise<CorrectionEffect['orders']> {
  const found = await ordersWith(tx, ctx, product.id, OPEN);
  const pictures = await pictureOf(tx, ctx, found.map((f) => f.o.id));
  const products = await productsById(tx, ctx);
  const failurePct = (await getSettings(tx, ctx))?.failurePct ?? 0;
  const ids = [...new Set([...before.map((r) => r.supplyId), ...product.supplies.map((r) => r.supplyId)])];
  const supplies = await costsOf(tx, ctx, ids);
  const unit = (id: string) => (supplies.get(id) ?? 0) / 100;
  for (const { o, items } of found) {
    const oldProducts = new Map(products).set(product.id, { ...product, supplies: before.map((r, n) => ({ id: String(n), productId: product.id, supplyId: r.supplyId, qty: r.qty })) } as ProductFull);
    const taken = await takenByItem(tx, ctx, o, items, (p) => p.supplies, oldProducts);
    for (const item of items.filter((i) => isCorrectable(i) && i.productId === product.id)) {
      const cost = revisedUnitCostCents(item, failurePct, useOf(taken.get(item.id) ?? new Map(), unit), useOf(realFor(item, product.supplies), unit));
      await updateLineItem(tx, ctx, item.id, { costCents: cost });
    }
  }
  const after = await pictureOf(tx, ctx, found.map((f) => f.o.id));
  return effectOf(pictures, after, []).orders;
}

/** Unit cost (cents) of supplies, also of archived ones: an old order may still have spent them. */
async function costsOf(tx: Executor, ctx: Ctx, ids: readonly string[]) {
  return new Map((await getSuppliesByIds(tx, ctx, ids)).map((s) => [s.id, s.costCents]));
}

/** Corrects the orders ready or delivered (from `since`) that have the piece, with the recipe it has now. */
async function correctDone(deps: Deps, tx: Executor, ctx: Ctx, product: ProductFull, since: string | undefined, correctionId: string) {
  const found = (await ordersWith(tx, ctx, product.id, DONE)).filter(({ o }) => !since || (o.deliveredOn ?? o.readyOn ?? '') >= since);
  const orderIds = found.map((f) => f.o.id);
  const before = await pictureOf(tx, ctx, orderIds);
  const products = await productsById(tx, ctx);
  const failurePct = (await getSettings(tx, ctx))?.failurePct ?? 0;
  const supplies = await liveSupplies(tx, ctx, product.supplies.map((s) => s.supplyId));
  const revisions: Revision[] = [];
  const touched = new Set<string>();
  for (const { o, items } of found as { o: OrderRow; items: LineItemRow[] }[]) {
    const taken = await takenByItem(tx, ctx, o, items, (p) => p.supplies, products);
    for (const item of items.filter((i) => isCorrectable(i) && i.productId === product.id)) {
      const was = taken.get(item.id) ?? new Map<string, number>();
      const real = new Map(was);
      for (const [id, q] of realFor(item, product.supplies)) real.set(id, q);
      // A supply that left the recipe is no longer used by the pieces printed for this order.
      for (const id of was.keys()) if (!product.supplies.some((s) => s.supplyId === id)) real.set(id, 0);
      const known = await costsOf(tx, ctx, [...real.keys()]);
      const unit = (id: string) => (supplies.get(id)?.costCents ?? known.get(id) ?? 0) / 100;
      revisions.push({ item, unitCostCents: revisedUnitCostCents(item, failurePct, useOf(was, unit), useOf(real, unit)) });
      for (const id of await writeConsumption(tx, ctx, deps, { correctionId, order: o, item, taken: was, real, reason: 'recipe' })) touched.add(id);
    }
  }
  const sales = await writeRevisions(tx, ctx, deps, correctionId, revisions.filter((r) => Math.abs(r.unitCostCents - r.item.costCents) > 1e-9));
  return { before, orderIds, sales, touched: [...touched] };
}

export async function applyRecipeChange(deps: Deps, ctx: Ctx, productId: string, input: ApplyRecipeChangeInput) {
  if (!input.includeDone) {
    // "Solo hacia adelante": nothing is touched.
    if (!(await getProduct(deps.db, ctx, productId))) throw notFound('product');
    return { applied: true, correction: null, effect: { stock: [], orders: [], profitDeltaCents: 0 } satisfies CorrectionEffect };
  }
  const out = await runCorrection(deps, input.dryRun, async (tx) => {
    const product = await getProduct(tx, ctx, productId, { forUpdate: true });
    if (!product) throw notFound('product');
    const correction = await insertCorrection(tx, ctx, { id: deps.ids.next(), kind: 'recipe_change', reason: 'recipe', note: input.note?.trim() || null, createdBy: ctx.userId, summary: {} });
    const r = await correctDone(deps, tx, ctx, product, input.since, correction.id);
    const stock: CorrectionEffect['stock'] = [];
    const effect = effectOf(r.before, await pictureOf(tx, ctx, r.orderIds), stock);
    const summary = { productId, productName: product.name, since: input.since ?? null, sales: r.sales, effect };
    return { effect, value: (await setCorrectionSummary(tx, ctx, correction.id, summary))! };
  });
  return { applied: out.applied, correction: out.value ? await correctionView(deps.db, ctx, out.value) : null, effect: out.effect };
}

/** What changing the recipe does to orders already produced or delivered, without applying it (nested transaction rolled back). */
export async function previewDone(deps: Deps, tx: Executor, ctx: Ctx, product: ProductFull): Promise<CorrectionEffect['orders']> {
  class Preview extends Error { constructor(readonly orders: CorrectionEffect['orders']) { super('preview'); } }
  try {
    await tx.transaction(async (sp) => {
      const correction = await insertCorrection(sp, ctx, { id: deps.ids.next(), kind: 'recipe_change', reason: 'recipe', note: null, createdBy: ctx.userId, summary: {} });
      const r = await correctDone(deps, sp, ctx, product, undefined, correction.id);
      throw new Preview(effectOf(r.before, await pictureOf(sp, ctx, r.orderIds), []).orders);
    });
  } catch (e) {
    if (e instanceof Preview) return e.orders;
    throw e;
  }
  return [];
}
