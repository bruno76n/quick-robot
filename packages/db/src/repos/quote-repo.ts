// Quotes (ronda 7 §2.7): a price for a customer that is not an order. Every function takes ctx.
import { and, asc, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { Ctx } from '../ctx';
import type { Executor } from '../db';
import { quote, quoteItem, workspace } from '../schema';
import { inWorkspace } from './scope';

export type QuoteRow = typeof quote.$inferSelect;
export type QuoteItemRow = typeof quoteItem.$inferSelect;
type NewQuote = Omit<typeof quote.$inferInsert, 'workspaceId' | 'createdAt' | 'updatedAt' | 'deletedAt'>;
type NewItem = Omit<typeof quoteItem.$inferInsert, 'workspaceId'>;

/** Next folio (`C-n`) of the business; the workspace row is locked so two creations never share a number. */
export async function nextQuoteNumber(ex: Executor, ctx: Ctx): Promise<number> {
  await ex.select({ id: workspace.id }).from(workspace).where(eq(workspace.id, ctx.workspaceId)).for('update');
  const [r] = await ex.select({ n: sql<number>`coalesce(max(${quote.number}), 0)` }).from(quote).where(inWorkspace(quote.workspaceId, ctx));
  return Number(r?.n ?? 0) + 1;
}

export async function insertQuote(ex: Executor, ctx: Ctx, row: NewQuote): Promise<QuoteRow> {
  inWorkspace(quote.workspaceId, ctx);
  const [r] = await ex.insert(quote).values({ ...row, workspaceId: ctx.workspaceId }).returning();
  return r!;
}

export async function getQuote(ex: Executor, ctx: Ctx, id: string, opts: { deleted?: boolean; forUpdate?: boolean } = {}): Promise<QuoteRow | undefined> {
  const q = ex.select().from(quote).where(and(inWorkspace(quote.workspaceId, ctx), eq(quote.id, id), opts.deleted ? isNotNull(quote.deletedAt) : isNull(quote.deletedAt)));
  const [r] = opts.forUpdate ? await q.for('update') : await q;
  return r;
}

export async function listQuotes(ex: Executor, ctx: Ctx, f: { status?: string | undefined } = {}): Promise<QuoteRow[]> {
  return ex.select().from(quote).where(and(inWorkspace(quote.workspaceId, ctx), isNull(quote.deletedAt), f.status ? eq(quote.status, f.status) : undefined)).orderBy(desc(quote.number));
}

export async function updateQuote(ex: Executor, ctx: Ctx, id: string, patch: Partial<NewQuote & { deletedAt: Date | null }>) {
  const [r] = await ex.update(quote).set({ ...patch, updatedAt: new Date() }).where(and(inWorkspace(quote.workspaceId, ctx), eq(quote.id, id))).returning();
  return r;
}

export async function listQuoteItems(ex: Executor, ctx: Ctx, quoteIds: readonly string[]): Promise<QuoteItemRow[]> {
  if (!quoteIds.length) return [];
  return ex.select().from(quoteItem).where(and(inWorkspace(quoteItem.workspaceId, ctx), inArray(quoteItem.quoteId, [...quoteIds]))).orderBy(asc(quoteItem.quoteId), asc(quoteItem.position));
}

/** Replaces the items of a quote with `rows` (the use case decided everything). */
export async function replaceQuoteItems(ex: Executor, ctx: Ctx, quoteId: string, rows: readonly Omit<NewItem, 'quoteId'>[]) {
  inWorkspace(quoteItem.workspaceId, ctx);
  await ex.delete(quoteItem).where(and(inWorkspace(quoteItem.workspaceId, ctx), eq(quoteItem.quoteId, quoteId)));
  if (rows.length) await ex.insert(quoteItem).values(rows.map((r) => ({ ...r, quoteId, workspaceId: ctx.workspaceId })));
}
