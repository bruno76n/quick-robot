// Corrections (ronda 7): the history of fixes to the past. Every function takes ctx. A supply movement is never deleted:
// a correction replaces it (`superseded_by`) and undoing the correction makes it count again.
import { and, desc, eq, gte, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import type { Ctx } from '../ctx';
import type { Executor } from '../db';
import { correction, costRevision, lineItem, printRun, sale, supply, supplyMovement } from '../schema';
import { inWorkspace } from './scope';

export type CorrectionRow = typeof correction.$inferSelect;
export type CostRevisionRow = typeof costRevision.$inferSelect;
export type CorrectionKind = 'split_supply' | 'order_consumption' | 'recipe_change' | 'recalc_consumption';

export async function insertCorrection(ex: Executor, ctx: Ctx, row: Pick<CorrectionRow, 'id' | 'kind' | 'reason' | 'note' | 'summary' | 'createdBy'>): Promise<CorrectionRow> {
  inWorkspace(correction.workspaceId, ctx);
  const [r] = await ex.insert(correction).values({ ...row, workspaceId: ctx.workspaceId }).returning();
  return r!;
}

export async function getCorrection(ex: Executor, ctx: Ctx, id: string, opts: { forUpdate?: boolean } = {}): Promise<CorrectionRow | undefined> {
  const q = ex.select().from(correction).where(and(inWorkspace(correction.workspaceId, ctx), eq(correction.id, id)));
  const [r] = opts.forUpdate ? await q.for('update') : await q;
  return r;
}

export async function listCorrections(ex: Executor, ctx: Ctx): Promise<CorrectionRow[]> {
  return ex.select().from(correction).where(inWorkspace(correction.workspaceId, ctx)).orderBy(desc(correction.createdAt), desc(correction.id));
}

export async function setCorrectionSummary(ex: Executor, ctx: Ctx, id: string, summary: Record<string, unknown>) {
  const [r] = await ex.update(correction).set({ summary }).where(and(inWorkspace(correction.workspaceId, ctx), eq(correction.id, id))).returning();
  return r;
}

export async function markCorrectionUndone(ex: Executor, ctx: Ctx, id: string, by: string, at: Date) {
  const [r] = await ex.update(correction).set({ undoneAt: at, undoneBy: by }).where(and(inWorkspace(correction.workspaceId, ctx), eq(correction.id, id), isNull(correction.undoneAt))).returning();
  return r;
}

export async function insertCostRevisions(ex: Executor, ctx: Ctx, rows: readonly Omit<typeof costRevision.$inferInsert, 'workspaceId' | 'createdAt'>[]) {
  inWorkspace(costRevision.workspaceId, ctx);
  if (!rows.length) return [];
  return ex.insert(costRevision).values(rows.map((r) => ({ ...r, workspaceId: ctx.workspaceId }))).returning();
}

export async function listCostRevisions(ex: Executor, ctx: Ctx, f: { correctionIds?: readonly string[]; lineItemIds?: readonly string[] }): Promise<CostRevisionRow[]> {
  if ((f.correctionIds && !f.correctionIds.length) || (f.lineItemIds && !f.lineItemIds.length)) return [];
  return ex.select().from(costRevision).where(and(
    inWorkspace(costRevision.workspaceId, ctx),
    f.correctionIds ? inArray(costRevision.correctionId, [...f.correctionIds]) : undefined,
    f.lineItemIds ? or(inArray(costRevision.lineItemId, [...f.lineItemIds]), inArray(costRevision.saleItemId, [...f.lineItemIds])) : undefined,
  )).orderBy(desc(costRevision.createdAt), desc(costRevision.id));
}

/** Cost revisions in force (their correction was not undone), oldest first, of order items or of the sale items copied from them. */
export async function activeCostRevisions(ex: Executor, ctx: Ctx, itemIds: readonly string[]): Promise<CostRevisionRow[]> {
  if (!itemIds.length) return [];
  const rows = await ex.select({ r: costRevision }).from(costRevision)
    .innerJoin(correction, and(eq(correction.workspaceId, costRevision.workspaceId), eq(correction.id, costRevision.correctionId)))
    .where(and(inWorkspace(costRevision.workspaceId, ctx), isNull(correction.undoneAt), or(inArray(costRevision.lineItemId, [...itemIds]), inArray(costRevision.saleItemId, [...itemIds]))))
    .orderBy(costRevision.createdAt, costRevision.id);
  return rows.map((x) => x.r);
}

/** What each supply entry was replaced by: only entries still counting are replaced (one correction at a time). */
export async function supersedeSupplyMovements(ex: Executor, ctx: Ctx, ids: readonly string[], correctionId: string) {
  if (!ids.length) return 0;
  const r = await ex.update(supplyMovement).set({ supersededBy: correctionId }).where(and(inWorkspace(supplyMovement.workspaceId, ctx), inArray(supplyMovement.id, [...ids]), isNull(supplyMovement.supersededBy))).returning({ id: supplyMovement.id });
  return r.length;
}

/** Undo: what the correction created stops counting and what it replaced counts again. */
export async function revertSupplyMovements(ex: Executor, ctx: Ctx, correctionId: string) {
  await ex.update(supplyMovement).set({ supersededBy: null }).where(and(inWorkspace(supplyMovement.workspaceId, ctx), eq(supplyMovement.supersededBy, correctionId), or(isNull(supplyMovement.correctionId), ne(supplyMovement.correctionId, correctionId))));
  await ex.update(supplyMovement).set({ supersededBy: correctionId }).where(and(inWorkspace(supplyMovement.workspaceId, ctx), eq(supplyMovement.correctionId, correctionId), isNull(supplyMovement.supersededBy)));
}

export type LedgerEntry = Pick<typeof supplyMovement.$inferSelect, 'id' | 'supplyId' | 'on' | 'kind' | 'qty' | 'refId' | 'correctionId' | 'lineItemId' | 'note' | 'reason'>;
const ledgerColumns = {
  id: supplyMovement.id, supplyId: supplyMovement.supplyId, on: supplyMovement.on, kind: supplyMovement.kind, qty: supplyMovement.qty, refId: supplyMovement.refId,
  correctionId: supplyMovement.correctionId, lineItemId: supplyMovement.lineItemId, note: supplyMovement.note, reason: supplyMovement.reason,
};

/** What the print runs of an order spent (entries that still count), with the piece each run printed. */
export async function orderRunSupplyLedger(ex: Executor, ctx: Ctx, orderId: string): Promise<(LedgerEntry & { productId: string | null })[]> {
  return ex.select({ ...ledgerColumns, productId: printRun.productId }).from(supplyMovement)
    .innerJoin(printRun, and(eq(printRun.workspaceId, supplyMovement.workspaceId), eq(printRun.id, supplyMovement.refId)))
    .where(and(inWorkspace(supplyMovement.workspaceId, ctx), eq(printRun.orderId, orderId), isNull(supplyMovement.supersededBy)));
}

/** Entries a correction wrote for these items of orders and that still count. */
export async function taggedSupplyLedger(ex: Executor, ctx: Ctx, lineItemIds: readonly string[]): Promise<LedgerEntry[]> {
  if (!lineItemIds.length) return [];
  return ex.select(ledgerColumns).from(supplyMovement).where(and(inWorkspace(supplyMovement.workspaceId, ctx), inArray(supplyMovement.lineItemId, [...lineItemIds]), isNull(supplyMovement.supersededBy)));
}

/** The order and piece of each print run (the ledger refers to the run that spent a supply). */
export async function printRunOrders(ex: Executor, ctx: Ctx, runIds: readonly string[]): Promise<Map<string, { orderId: string | null; productId: string | null }>> {
  if (!runIds.length) return new Map();
  const rows = await ex.select({ id: printRun.id, orderId: printRun.orderId, productId: printRun.productId }).from(printRun).where(and(inWorkspace(printRun.workspaceId, ctx), inArray(printRun.id, [...runIds])));
  return new Map(rows.map((r) => [r.id, { orderId: r.orderId, productId: r.productId }]));
}

/** Every entry of a supply that still counts. */
export async function liveSupplyLedger(ex: Executor, ctx: Ctx, supplyId: string): Promise<LedgerEntry[]> {
  return ex.select(ledgerColumns)
    .from(supplyMovement).where(and(inWorkspace(supplyMovement.workspaceId, ctx), eq(supplyMovement.supplyId, supplyId), isNull(supplyMovement.supersededBy)))
    .orderBy(supplyMovement.on, supplyMovement.createdAt, supplyMovement.id);
}

/** The later corrections that replaced entries this one wrote (they must be undone first). */
export async function correctionsThatReplaced(ex: Executor, ctx: Ctx, id: string): Promise<string[]> {
  const r = await ex.selectDistinct({ by: supplyMovement.supersededBy }).from(supplyMovement)
    .where(and(inWorkspace(supplyMovement.workspaceId, ctx), eq(supplyMovement.correctionId, id), ne(supplyMovement.supersededBy, id)));
  return r.map((x) => x.by).filter((x): x is string => !!x);
}

/** Supplies and items a correction touched, to know whether a later one blocks undoing it. */
export async function correctionFootprint(ex: Executor, ctx: Ctx, ids: readonly string[]) {
  const out = new Map<string, { supplyIds: Set<string>; itemIds: Set<string> }>(ids.map((id) => [id, { supplyIds: new Set(), itemIds: new Set() }]));
  if (!ids.length) return out;
  const moves = await ex.select({ supplyId: supplyMovement.supplyId, created: supplyMovement.correctionId, replaced: supplyMovement.supersededBy }).from(supplyMovement)
    .where(and(inWorkspace(supplyMovement.workspaceId, ctx), or(inArray(supplyMovement.correctionId, [...ids]), inArray(supplyMovement.supersededBy, [...ids]))));
  for (const m of moves) for (const c of [m.created, m.replaced]) if (c && out.has(c)) out.get(c)!.supplyIds.add(m.supplyId);
  for (const r of await listCostRevisions(ex, ctx, { correctionIds: ids })) out.get(r.correctionId)?.itemIds.add(r.lineItemId);
  return out;
}

/** The sale an order produced, if it was delivered (its items are copies of the order's, in the same positions). */
export async function saleOfOrder(ex: Executor, ctx: Ctx, orderId: string) {
  const [r] = await ex.select({ id: sale.id }).from(sale).where(and(inWorkspace(sale.workspaceId, ctx), eq(sale.orderId, orderId), isNull(sale.deletedAt))).limit(1);
  return r?.id;
}

/** Sales of the period whose cost a correction in force changed, and by how much the cost changed (cents, 4 decimals kept). */
export async function correctedSalesInRange(ex: Executor, ctx: Ctx, from: string, to: string): Promise<{ sales: number; costDeltaCents: number }> {
  const [r] = await ex.select({
    sales: sql<number>`count(distinct ${sale.id})::int`,
    costDelta: sql<string>`coalesce(sum((${costRevision.afterCents} - ${costRevision.beforeCents}) * ${lineItem.qty}), 0)`,
  }).from(costRevision)
    .innerJoin(correction, and(eq(correction.workspaceId, costRevision.workspaceId), eq(correction.id, costRevision.correctionId)))
    .innerJoin(lineItem, and(eq(lineItem.workspaceId, costRevision.workspaceId), eq(lineItem.id, costRevision.saleItemId)))
    .innerJoin(sale, and(eq(sale.workspaceId, lineItem.workspaceId), eq(sale.id, lineItem.parentId)))
    .where(and(inWorkspace(costRevision.workspaceId, ctx), isNull(correction.undoneAt), isNull(sale.deletedAt), gte(sale.on, from), lte(sale.on, to)));
  return { sales: r?.sales ?? 0, costDeltaCents: Number(r?.costDelta ?? 0) };
}

/** Every supply of the business that is not deleted, archived ones included (the caller decides what to do with them). */
export async function listSuppliesForRecalc(ex: Executor, ctx: Ctx) {
  return ex.select({ id: supply.id, name: supply.name, unit: supply.unit, usedIn: supply.usedIn, archivedAt: supply.archivedAt }).from(supply).where(and(inWorkspace(supply.workspaceId, ctx), isNull(supply.deletedAt)));
}
