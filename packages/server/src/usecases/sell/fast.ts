// Read paths for big data sets (docs/15 §1–3): sums come from SQL (saleFacts, saleTotals, orderFacts),
// the app only applies the rules of core on one row per sale or order.
import { ALL_TIME_FROM, isActive, orderOwed, saleCommission, saleCost, saleIncome, saleOwed, saleProfit, splitExpenses, type OrderStatus } from '@app/core';
import { cancelledInRange, grossProfitAllTime, listChannels, listCustomers, orderTotalsByCustomer, saleFacts, saleTotals, type Ctx, type Executor, type OrderFact, type SaleFilter, type SaleTotalsRow } from '@app/db';
import { cents, commissionOf, factSale } from './common';
import { loadExpenses } from './expense-data';

const pct = (profit: number, income: number) => (income ? Math.round((profit / income) * 1000) / 10 : 0);
export const totalsOf = (r: SaleTotalsRow | undefined) => {
  const t = r ?? { count: 0, grossCents: 0, incomeCents: 0, commissionCents: 0, costCents: 0, owedCents: 0, pieces: 0, listCents: 0, key: null };
  const profit = t.incomeCents - t.commissionCents - t.costCents;
  return { count: t.count, incomeCents: Math.round(t.incomeCents), commissionCents: Math.round(t.commissionCents), costCents: Math.round(t.costCents), profitCents: Math.round(profit), owedCents: Math.round(t.owedCents), pieces: t.pieces, listCents: Math.round(t.listCents), marginPct: pct(profit, t.incomeCents) };
};

export async function saleListFast(ex: Executor, ctx: Ctx, f: SaleFilter & { q?: string | undefined; page: number; pageSize: number }) {
  const channels = await listChannels(ex, ctx);
  const customers = new Map((await listCustomers(ex, ctx, { withDeleted: true })).map((c) => [c.id, c.name]));
  const [tot] = await saleTotals(ex, ctx, f);
  const page = await saleFacts(ex, ctx, { ...f, limit: f.pageSize, offset: (f.page - 1) * f.pageSize });
  const t = totalsOf(tot);
  return {
    items: page.map((s) => {
      const d = factSale(s, commissionOf(channels, s.channelId));
      return {
        id: s.id, on: s.on, channelId: s.channelId, channel: channels.find((c) => c.id === s.channelId)?.name ?? '', customerId: s.customerId,
        customer: s.customerId ? customers.get(s.customerId) ?? '' : '', itemsText: s.itemsText, note: s.note, totalCents: Math.round(s.grossCents),
        incomeCents: cents(saleIncome(d)), costCents: cents(saleCost(d)), commissionCents: cents(saleCommission(d)), profitCents: cents(saleProfit(d)),
        owedCents: cents(saleOwed(d)), returned: !!s.return, orderId: s.orderId, pieces: s.return ? 0 : s.pieces,
      };
    }),
    page: f.page, pageSize: f.pageSize, total: t.count,
    totals: { count: t.count, incomeCents: t.incomeCents, profitCents: t.profitCents, costCents: t.costCents, owedCents: t.owedCents },
  };
}

const orderData = (o: OrderFact) => ({ status: o.status as OrderStatus, items: [{ kind: 'piece' as const, name: '', qty: 1, price: o.grossCents / 100, list: 0, cost: o.costCents / 100 }], commissionPct: 0, payments: [o.paidCents / 100] });

/** Per customer: orders, active, sales, income, profit, owed and last activity (docs/04 §12), summed in SQL. */
export async function customerTotals(ex: Executor, ctx: Ctx) {
  const all = new Map((await saleTotals(ex, ctx, {}, 'customer')).map((r) => [r.key, r]));
  // Returned sales do not count in income and profit (docs/04 §12): the same query keeps their cost apart.
  const kept = new Map([...all].map(([key, r]) => [key, totalsOf({ ...r, costCents: r.keptCostCents })]));
  const orders = await orderTotalsByCustomer(ex, ctx);
  return (id: string) => {
    const a = all.get(id); const k = kept.get(id); const o = orders.get(id);
    const last = [a?.lastOn, o?.lastOn].filter((x): x is string => !!x).sort().at(-1) ?? null;
    return {
      orders: o?.orders ?? 0, activeOrders: o?.active ?? 0, sales: a?.count ?? 0, incomeCents: k?.incomeCents ?? 0, profitCents: k?.profitCents ?? 0,
      owedCents: Math.round((o?.owedCents ?? 0) + (a?.owedCents ?? 0)), lastActivity: last,
    };
  };
}

export const activeOwed = (orders: readonly OrderFact[]) => orders.filter((o) => isActive(o.status as OrderStatus)).reduce((a, o) => a + orderOwed(orderData(o)), 0);

/** Gross profit since always (SQL totals) and expenses since always to today (docs/04 §10–11). */
export async function grossProfitAndExpensesFast(ex: Executor, ctx: Ctx, today: string) {
  // Deposits the business kept when an order was cancelled are profit too (ronda 7 §2.6).
  const profitCents = (await grossProfitAllTime(ex, ctx)) + (await cancelledInRange(ex, ctx, ALL_TIME_FROM, today)).retainedCents;
  // Ronda 9 §2.6: only the operating expenses are subtracted (a purchase of material is already in the cost of every piece).
  const exp = await loadExpenses(ex, ctx);
  return { grossProfit: Math.round(profitCents) / 100, expenses: splitExpenses(exp.map((e) => e.data), ALL_TIME_FROM, today).operating };
}
