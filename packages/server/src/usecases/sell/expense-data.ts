// Expenses with what the rules need to know about their category (ronda 9 §2.6): is it a purchase of material or equipment?
import { normalizeName, type ExpenseData } from '@app/core';
import { listCatalog, listExpenses, type Ctx, type Executor, type ExpenseListRow } from '@app/db';

export interface ExpenseWithData { row: ExpenseListRow; data: ExpenseData }

/** Normalized names of the expense categories marked as a purchase of material or equipment. */
const materialKeys = async (ex: Executor, ctx: Ctx) => new Set((await listCatalog(ex, ctx, ['expense_category'])).filter((c) => c.isMaterialPurchase).map((c) => c.nameKey));

const withData = (row: ExpenseListRow, material: ReadonlySet<string>): ExpenseWithData => ({
  row,
  data: { on: row.on, amount: row.amountCents / 100, recurring: row.recurring, endsOn: row.endsOn, ...(material.has(normalizeName(row.category)) ? { material: true } : {}) },
});

/** The live expenses of the workspace, each with its `ExpenseData` (amount in pesos, `material` when its category is marked as a purchase). */
export async function loadExpenses(ex: Executor, ctx: Ctx, f: { category?: string | undefined } = {}): Promise<ExpenseWithData[]> {
  const material = await materialKeys(ex, ctx);
  return (await listExpenses(ex, ctx, f)).map((row) => withData(row, material));
}

/** One expense row (just written or read) with its `ExpenseData`. */
export const expenseWithData = async (ex: Executor, ctx: Ctx, row: ExpenseListRow): Promise<ExpenseWithData> => withData(row, await materialKeys(ex, ctx));
