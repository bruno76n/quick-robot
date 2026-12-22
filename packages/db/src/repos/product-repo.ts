// Pieces (products), their filaments and supplies, and collections. Every function takes ctx.
import { and, asc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import type { Ctx } from '../ctx';
import type { Executor } from '../db';
import { collection, collectionPart, product, productFilament, productOption, productOptionGroup, productSupply } from '../schema';
import { inWorkspace } from './scope';

export type ProductRow = typeof product.$inferSelect;
export type ProductFilamentRow = typeof productFilament.$inferSelect;
export type ProductSupplyRow = typeof productSupply.$inferSelect;
export type CollectionRow = typeof collection.$inferSelect;
export type CollectionPartRow = typeof collectionPart.$inferSelect;
export type OptionGroupRow = typeof productOptionGroup.$inferSelect;
export type OptionRow = typeof productOption.$inferSelect;
export interface OptionGroupFull extends OptionGroupRow { options: OptionRow[] }
export interface ProductFull extends ProductRow { filaments: ProductFilamentRow[]; supplies: ProductSupplyRow[]; optionGroups: OptionGroupFull[] }

/** Option groups (with their options, in order) of some pieces (ronda 10 §3.1). */
export async function optionGroupsOf(ex: Executor, ctx: Ctx, productIds: readonly string[]): Promise<OptionGroupFull[]> {
  if (!productIds.length) return [];
  const groups = await ex.select().from(productOptionGroup).where(and(inWorkspace(productOptionGroup.workspaceId, ctx), inArray(productOptionGroup.productId, [...productIds]))).orderBy(asc(productOptionGroup.position));
  if (!groups.length) return [];
  const opts = await ex.select().from(productOption).where(and(inWorkspace(productOption.workspaceId, ctx), inArray(productOption.groupId, groups.map((g) => g.id)))).orderBy(asc(productOption.position));
  return groups.map((g) => ({ ...g, options: opts.filter((o) => o.groupId === g.id) }));
}
export interface CollectionFull extends CollectionRow { parts: CollectionPartRow[] }
type NewRow<T extends { $inferInsert: object }> = Omit<T['$inferInsert'], 'workspaceId' | 'createdAt' | 'updatedAt' | 'deletedAt'>;

/** All live pieces with their filaments and supplies (a small catalog: docs/15 §1, up to ~1 000). */
export async function listProducts(ex: Executor, ctx: Ctx, opts: { ids?: readonly string[]; withDeleted?: boolean } = {}): Promise<ProductFull[]> {
  const rows = await ex.select().from(product)
    .where(and(inWorkspace(product.workspaceId, ctx), opts.withDeleted ? undefined : isNull(product.deletedAt), opts.ids ? inArray(product.id, [...opts.ids]) : undefined))
    .orderBy(asc(product.createdAt), asc(product.id));
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const fil = await ex.select().from(productFilament).where(and(inWorkspace(productFilament.workspaceId, ctx), inArray(productFilament.productId, ids))).orderBy(asc(productFilament.position));
  const sup = await ex.select().from(productSupply).where(and(inWorkspace(productSupply.workspaceId, ctx), inArray(productSupply.productId, ids))).orderBy(asc(productSupply.position));
  const groups = await optionGroupsOf(ex, ctx, ids);
  return rows.map((r) => ({ ...r, filaments: fil.filter((f) => f.productId === r.id), supplies: sup.filter((s) => s.productId === r.id), optionGroups: groups.filter((g) => g.productId === r.id) }));
}

export async function getProduct(ex: Executor, ctx: Ctx, id: string, opts: { deleted?: boolean; forUpdate?: boolean } = {}): Promise<ProductFull | undefined> {
  const where = and(inWorkspace(product.workspaceId, ctx), eq(product.id, id), opts.deleted ? isNotNull(product.deletedAt) : isNull(product.deletedAt));
  const q = ex.select().from(product).where(where);
  const [r] = opts.forUpdate ? await q.for('update') : await q;
  if (!r) return undefined;
  const fil = await ex.select().from(productFilament).where(and(inWorkspace(productFilament.workspaceId, ctx), eq(productFilament.productId, id))).orderBy(asc(productFilament.position));
  const sup = await ex.select().from(productSupply).where(and(inWorkspace(productSupply.workspaceId, ctx), eq(productSupply.productId, id))).orderBy(asc(productSupply.position));
  return { ...r, filaments: fil, supplies: sup, optionGroups: await optionGroupsOf(ex, ctx, [id]) };
}

export async function insertProduct(ex: Executor, ctx: Ctx, row: NewRow<typeof product>) {
  inWorkspace(product.workspaceId, ctx);
  const [r] = await ex.insert(product).values({ ...row, workspaceId: ctx.workspaceId }).returning();
  return r!;
}

export async function updateProduct(ex: Executor, ctx: Ctx, id: string, patch: Partial<NewRow<typeof product>>) {
  const [r] = await ex.update(product).set({ ...patch, updatedAt: new Date() }).where(and(inWorkspace(product.workspaceId, ctx), eq(product.id, id), isNull(product.deletedAt))).returning();
  return r;
}

/** Replace the filaments and supplies of a piece (they are part of the piece, not a ledger). */
export async function replaceProductParts(ex: Executor, ctx: Ctx, productId: string, filaments: readonly { id: string; filamentId: string; grams: number; minutes?: number | null }[], supplies: readonly { id: string; supplyId: string; qty: number }[]) {
  await ex.delete(productFilament).where(and(inWorkspace(productFilament.workspaceId, ctx), eq(productFilament.productId, productId)));
  await ex.delete(productSupply).where(and(inWorkspace(productSupply.workspaceId, ctx), eq(productSupply.productId, productId)));
  if (filaments.length) await ex.insert(productFilament).values(filaments.map((f, i) => ({ ...f, productId, position: i, workspaceId: ctx.workspaceId })));
  if (supplies.length) await ex.insert(productSupply).values(supplies.map((s, i) => ({ ...s, productId, position: i, workspaceId: ctx.workspaceId })));
}

export interface NewOption {
  id: string; name: string; hex: string | null; supplyId: string | null; costCents: number | null; priceDeltaCents: number;
  /** Ronda 11 §2 (absent = what ronda 10 saved: a supply with one, nothing otherwise). */
  kind?: 'supply' | 'product' | 'none'; productId?: string | null; filKey?: string; units?: number;
}
export interface NewOptionGroup { id: string; name: string; required: boolean; pickCount?: number; allowRepeat?: boolean; options: readonly NewOption[] }

/** Replace the option groups of a piece (part of the piece, not a ledger; items keep a frozen copy of what was chosen). */
export async function replaceOptionGroups(ex: Executor, ctx: Ctx, productId: string, groups: readonly NewOptionGroup[]) {
  const old = await ex.select({ id: productOptionGroup.id }).from(productOptionGroup).where(and(inWorkspace(productOptionGroup.workspaceId, ctx), eq(productOptionGroup.productId, productId)));
  if (old.length) await ex.delete(productOption).where(and(inWorkspace(productOption.workspaceId, ctx), inArray(productOption.groupId, old.map((g) => g.id))));
  await ex.delete(productOptionGroup).where(and(inWorkspace(productOptionGroup.workspaceId, ctx), eq(productOptionGroup.productId, productId)));
  if (!groups.length) return;
  await ex.insert(productOptionGroup).values(groups.map((g, i) => ({ id: g.id, name: g.name, required: g.required, pickCount: g.pickCount ?? 1, allowRepeat: g.allowRepeat ?? false, productId, position: i, workspaceId: ctx.workspaceId })));
  const opts = groups.flatMap((g) => g.options.map((o, i) => ({
    ...o, kind: o.kind ?? (o.productId ? 'product' : o.supplyId ? 'supply' : 'none'), productId: o.productId ?? null, filKey: o.filKey ?? '', units: o.units ?? 1,
    groupId: g.id, position: i, workspaceId: ctx.workspaceId,
  })));
  if (opts.length) await ex.insert(productOption).values(opts);
}

export async function setProductDeleted(ex: Executor, ctx: Ctx, id: string, deletedAt: Date | null) {
  const [r] = await ex.update(product).set({ deletedAt, updatedAt: new Date() }).where(and(inWorkspace(product.workspaceId, ctx), eq(product.id, id), deletedAt ? isNull(product.deletedAt) : isNotNull(product.deletedAt))).returning();
  return r;
}

export async function listCollections(ex: Executor, ctx: Ctx, opts: { ids?: readonly string[] } = {}): Promise<CollectionFull[]> {
  const rows = await ex.select().from(collection).where(and(inWorkspace(collection.workspaceId, ctx), isNull(collection.deletedAt), opts.ids ? inArray(collection.id, [...opts.ids]) : undefined)).orderBy(asc(collection.createdAt), asc(collection.id));
  if (!rows.length) return [];
  const parts = await ex.select().from(collectionPart).where(and(inWorkspace(collectionPart.workspaceId, ctx), inArray(collectionPart.collectionId, rows.map((r) => r.id)))).orderBy(asc(collectionPart.position));
  return rows.map((r) => ({ ...r, parts: parts.filter((p) => p.collectionId === r.id) }));
}

export async function getCollection(ex: Executor, ctx: Ctx, id: string, opts: { deleted?: boolean } = {}): Promise<CollectionFull | undefined> {
  const [r] = await ex.select().from(collection).where(and(inWorkspace(collection.workspaceId, ctx), eq(collection.id, id), opts.deleted ? isNotNull(collection.deletedAt) : isNull(collection.deletedAt)));
  if (!r) return undefined;
  const parts = await ex.select().from(collectionPart).where(and(inWorkspace(collectionPart.workspaceId, ctx), eq(collectionPart.collectionId, id))).orderBy(asc(collectionPart.position));
  return { ...r, parts };
}

export async function insertCollection(ex: Executor, ctx: Ctx, row: NewRow<typeof collection>) {
  inWorkspace(collection.workspaceId, ctx);
  const [r] = await ex.insert(collection).values({ ...row, workspaceId: ctx.workspaceId }).returning();
  return r!;
}

export async function updateCollection(ex: Executor, ctx: Ctx, id: string, patch: Partial<NewRow<typeof collection>>) {
  const [r] = await ex.update(collection).set({ ...patch, updatedAt: new Date() }).where(and(inWorkspace(collection.workspaceId, ctx), eq(collection.id, id), isNull(collection.deletedAt))).returning();
  return r;
}

export async function replaceCollectionParts(ex: Executor, ctx: Ctx, collectionId: string, parts: readonly { id: string; productId: string; qty: number }[]) {
  await ex.delete(collectionPart).where(and(inWorkspace(collectionPart.workspaceId, ctx), eq(collectionPart.collectionId, collectionId)));
  if (parts.length) await ex.insert(collectionPart).values(parts.map((p, i) => ({ ...p, collectionId, position: i, workspaceId: ctx.workspaceId })));
}

export async function setCollectionDeleted(ex: Executor, ctx: Ctx, id: string, deletedAt: Date | null) {
  const [r] = await ex.update(collection).set({ deletedAt, updatedAt: new Date() }).where(and(inWorkspace(collection.workspaceId, ctx), eq(collection.id, id), deletedAt ? isNull(collection.deletedAt) : isNotNull(collection.deletedAt))).returning();
  return r;
}

/** The pieces that use a product as an option, by name of the piece (ronda 11 §2: deleting it is refused with PRODUCT_USED_AS_OPTION). */
export async function piecesUsingAsOption(ex: Executor, ctx: Ctx, productId: string): Promise<{ id: string; name: string }[]> {
  return ex.selectDistinct({ id: product.id, name: product.name }).from(productOption)
    .innerJoin(productOptionGroup, and(eq(productOptionGroup.workspaceId, productOption.workspaceId), eq(productOptionGroup.id, productOption.groupId)))
    .innerJoin(product, and(eq(product.workspaceId, productOptionGroup.workspaceId), eq(product.id, productOptionGroup.productId)))
    .where(and(inWorkspace(productOption.workspaceId, ctx), eq(productOption.productId, productId), isNull(product.deletedAt)))
    .orderBy(asc(product.name));
}
