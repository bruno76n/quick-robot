// Expenses (docs/04 §10): one-off in its date; recurring (monthly) prorated by days in the range.
// Ronda 9 (§2.6): an expense whose category is a purchase of material or equipment (`material`) is money that went out, but it is not
// subtracted from the profit again: its cost is already in every piece. Operating expenses are the ones that are not.

export const DAYS_PER_MONTH = 30.4375;
export interface ExpenseData { on: string; amount: number; recurring: boolean; endsOn: string | null; /** The category is a purchase of material or equipment (default: no). */ material?: boolean }

const day = (iso: string) => Math.round(Date.parse(`${iso}T12:00:00Z`) / 864e5);

/** Amount that falls in [from, to] (calendar dates, inclusive) (case 10.1). */
export function expenseInRange(e: ExpenseData, from: string, to: string): number {
  const a = day(from);
  const b = day(to);
  const d0 = day(e.on);
  if (!e.recurring) return d0 >= a && d0 <= b ? e.amount : 0;
  const lo = Math.max(a, d0);
  const hi = Math.min(b, e.endsOn ? day(e.endsOn) : b);
  return hi >= lo ? (e.amount * (hi - lo + 1)) / DAYS_PER_MONTH : 0;
}

export const expensesInRange = (list: readonly ExpenseData[], from: string, to: string) => list.reduce((t, e) => t + expenseInRange(e, from, to), 0);

/** Fixed per month: recurring amounts still in force today. */
export const fixedPerMonth = (list: readonly ExpenseData[], today: string) => list.filter((e) => e.recurring && (!e.endsOn || day(e.endsOn) >= day(today))).reduce((t, e) => t + e.amount, 0);

/** "Desde siempre": from a very old date to today, like the mockup. */
export const ALL_TIME_FROM = '1900-01-01';

/** The expenses that are subtracted from the profit: everything that is not a purchase of material or equipment. */
export const operatingOnly = (list: readonly ExpenseData[]) => list.filter((e) => !e.material);

/** Operating expenses, purchases of material and everything that went out in [from, to] (cases 10.2 and 10.5). */
export function splitExpenses(list: readonly ExpenseData[], from: string, to: string) {
  const operating = expensesInRange(operatingOnly(list), from, to);
  const material = expensesInRange(list.filter((e) => e.material), from, to);
  return { operating, material, outflows: operating + material };
}

/** Money that really came in (positive) or went back (negative: a refund) on a date. */
export interface CashEvent { on: string; amount: number }

/** What was collected in [from, to], refunds included (case 10.3). */
export const collectedInRange = (events: readonly CashEvent[], from: string, to: string) => events.reduce((t, e) => (day(e.on) >= day(from) && day(e.on) <= day(to) ? t + e.amount : t), 0);

/** «Dinero que entró y salió»: collected − outflows. It is not the profit (case 10.3). */
export const cashDifference = (collected: number, outflows: number) => collected - outflows;
