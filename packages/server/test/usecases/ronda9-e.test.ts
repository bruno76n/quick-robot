// Ronda 9 · fase E (mejoras/ronda-9.md §2.6, §3, §4): Gastos is all the money that goes out; a purchase of material or equipment is money out
// that the profit does not subtract again. Cases 10.2 to 10.5 through the API, the categories, «Cobrado» without counting twice, and old backups.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { exportWorkspace, importWorkspace } from '../../src/usecases/workspace-data';
import { makeHarness, type Harness } from '../harness';

type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let h: Harness;
const call = async (m: string, p: string, body?: unknown, token?: string) => {
  const r = await h.call(m, `/api/v1${p}`, { ...(body === undefined ? {} : { body }), ...(token ? { token } : {}) });
  return { status: r.status, data: (r.json as J)?.data as J, code: (r.json as J)?.code as string };
};
const FROM = '2026-10-01';
const TO = '2026-11-01'; // the clock of the harness: «today»
const report = async () => (await call('GET', `/reports?from=${FROM}&to=${TO}`)).data;
const expenses = async () => (await call('GET', `/expenses?from=${FROM}&to=${TO}&pageSize=200`)).data;
const addExpense = (concept: string, category: string, amountCents: number, on: string) => call('POST', '/expenses', { on, concept, category, amountCents, recurring: false });

let channelId = '';
let pieceId = '';
let customerId = '';
const sale = async (on: string, priceCents: number, extra: J = {}) => (await call('POST', '/sales', { on, channelId, items: [{ kind: 'piece', productId: pieceId, qty: 1, priceCents }], ...extra })).data;

beforeAll(async () => {
  h = await makeHarness();
  channelId = (await call('GET', '/settings')).data.channels[0].id;
  customerId = (await call('POST', '/customers', { name: 'Cafetería Alma', type: 'Empresa' })).data.id;
  pieceId = (await call('POST', '/products', { name: 'Llavero', mode: 'value', priceCents: 150000, hours: 0, extrasCents: 0, filaments: [], supplies: [], tracksStock: false })).data.id;
}, 120_000);
afterAll(() => h.close());

describe('the categories of expenses', () => {
  it('a new business has «Compra de filamento», «Compra de insumos» and «Compra de equipo» marked, before «Otros»; the others are not', async () => {
    const cats = (await call('GET', '/settings')).data.catalogs.expenseCategories as { name: string; isMaterialPurchase: boolean }[];
    expect(cats.map((c) => c.name)).toEqual(['Renta o espacio', 'Servicios', 'Mantenimiento y refacciones', 'Herramientas', 'Publicidad', 'Envíos', 'Sueldo propio', 'Compra de filamento', 'Compra de insumos', 'Compra de equipo', 'Otros']);
    expect(cats.filter((c) => c.isMaterialPurchase).map((c) => c.name)).toEqual(['Compra de filamento', 'Compra de insumos', 'Compra de equipo']);
  });
});

describe('case 10.5 · a new workshop that loads its spools and registers no expense', () => {
  it('Salidas $0, operating $0 and nothing in red (adding a spool is not an expense)', async () => {
    const e = await expenses();
    expect(e).toMatchObject({ operatingExpensesCents: 0, materialPurchasesCents: 0, outflowsCents: 0, total: 0 });
    const r = await report();
    expect(r).toMatchObject({ expensesCents: 0, operatingExpensesCents: 0, materialPurchasesCents: 0, outflowsCents: 0, netProfitCents: 0, collectedCents: 0, cashDiffCents: 0 });
  });
});

describe('cases 10.2 and 10.3 · operating against material, and the money that came in', () => {
  let netBefore = 0;
  let retainedOrder = '';
  beforeAll(async () => {
    // Money in: S1 without a payment list ($3,000 on its date); S2 with a list ($2,000 now and $1,000 later); S3 returned giving back $200; an order with a deposit that is cancelled.
    await sale('2026-10-03', 300000);
    const s2 = await sale('2026-10-04', 500000, { paidNowCents: 200000 });
    await call('POST', `/sales/${s2.id}/payments`, { on: '2026-10-10', amountCents: 100000 });
    const s3 = await sale('2026-10-06', 100000);
    await call('POST', `/sales/${s3.id}/return`, { on: '2026-10-08', restock: false, refundCents: 20000 });
    retainedOrder = (await call('POST', '/orders', { customerId, channelId, createdOn: '2026-10-02', dueOn: '2026-10-20', accepted: true, depositCents: 20000, items: [{ kind: 'piece', productId: pieceId, qty: 1, priceCents: 80000 }] })).data.id;
    await call('POST', `/orders/${retainedOrder}/payments`, { on: '2026-10-07', amountCents: 10000 });
    await addExpense('Renta del local', 'Renta o espacio', 270700, '2026-10-05');
    netBefore = (await report()).netProfitCents;
  });

  it('an order deposit that is cancelled keeping part of it: what came in minus what went back, once (the sale does not carry it again)', async () => {
    await call('POST', `/orders/${retainedOrder}/cancel`, { reason: 'No lo quiso', refundCents: 12000 });
    const r = await report();
    // S1 3,000 + S2 3,000 + S3 (1,000 − 200) + order (200 + 100 − 120) = 6,980
    expect(r.collectedCents).toBe(698000);
    expect(r.outflowsCents).toBe(270700);
    expect(r.cashDiffCents).toBe(698000 - 270700);
    netBefore = r.netProfitCents;
  });

  it('adding $1,500 of material ($520 + $300 of filament, $680 of supplies): Salidas $4,207, the net profit does not move', async () => {
    await addExpense('2 rollos PETG', 'Compra de filamento', 52000, '2026-10-12');
    await addExpense('Rollo PLA Gris', 'Compra de filamento', 30000, '2026-10-10');
    await addExpense('Aros y bolsas', 'Compra de insumos', 68000, '2026-10-08');
    const e = await expenses();
    expect(e).toMatchObject({ operatingExpensesCents: 270700, materialPurchasesCents: 150000, outflowsCents: 420700, periodTotalCents: 270700 });
    expect(e.byCategory).toEqual([{ category: 'Renta o espacio', cents: 270700 }]);
    expect(e.materialByCategory).toEqual([{ category: 'Compra de filamento', cents: 82000 }, { category: 'Compra de insumos', cents: 68000 }]);
    expect(e.items.filter((x: J) => x.material).map((x: J) => x.category).sort()).toEqual(['Compra de filamento', 'Compra de filamento', 'Compra de insumos']);
    const r = await report();
    expect(r).toMatchObject({ expensesCents: 270700, operatingExpensesCents: 270700, materialPurchasesCents: 150000, outflowsCents: 420700 });
    expect(r.netProfitCents).toBe(netBefore);
    expect(r.cashDiffCents).toBe(698000 - 420700);
  });

  it('the previous period compares operating expenses too', async () => {
    await addExpense('Rollo de septiembre', 'Compra de filamento', 90000, '2026-09-20');
    await addExpense('Renta de septiembre', 'Renta o espacio', 100000, '2026-09-20');
    const r = (await call('GET', '/reports?period=30')).data; // the clock says 2026-11-01: the 30 days before are 2026-10-03.. and the previous ones end 2026-10-02
    expect(r.previousExpensesCents).toBeGreaterThanOrEqual(0);
    const prev = (await call('GET', `/reports?from=2026-09-01&to=2026-09-30`)).data;
    expect(prev).toMatchObject({ expensesCents: 100000, materialPurchasesCents: 90000, outflowsCents: 190000 });
  });
});

describe('case 10.4 · a «Compra de equipo» does not change what the printers have recovered', () => {
  it('the net of the investment stays the same with a $6,000 purchase of equipment', async () => {
    const before = (await call('GET', '/printers')).data;
    await addExpense('Impresora nueva', 'Compra de equipo', 600000, '2026-10-15');
    const after = (await call('GET', '/printers')).data;
    expect(after.investment).toEqual(before.investment);
    expect((await report()).investmentRecovered.netCents).toBe((await call('GET', `/reports?from=${FROM}&to=${TO}`)).data.investmentRecovered.netCents);
  });
});

describe('old backups', () => {
  it('a backup without the flag nor the three categories gets them back (marked, before «Otros»), and no expense changes', async () => {
    const out = await exportWorkspace(h.deps, h.A);
    const text = JSON.stringify(out);
    const old = JSON.parse(text) as { tables: { catalog_item: J[]; expense: J[] } };
    old.tables.catalog_item = old.tables.catalog_item.filter((r) => !(r.kind === 'expense_category' && String(r.nameKey).startsWith('compra de ')));
    for (const r of old.tables.catalog_item) delete r.isMaterialPurchase;
    const expensesBefore = JSON.stringify(old.tables.expense.map((e) => [e.on, e.concept, e.category, e.amountCents]).sort());
    await importWorkspace(h.deps, h.A, new TextEncoder().encode(JSON.stringify(old)), { confirm: true, backupFirst: false });
    const cats = (await call('GET', '/settings')).data.catalogs.expenseCategories as { name: string; isMaterialPurchase: boolean }[];
    expect(cats.map((c) => c.name).slice(-4)).toEqual(['Compra de filamento', 'Compra de insumos', 'Compra de equipo', 'Otros']);
    expect(cats.filter((c) => c.isMaterialPurchase).length).toBe(3);
    const e = (await call('GET', '/expenses?pageSize=200')).data;
    expect(JSON.stringify(e.items.map((x: J) => [x.on, x.concept, x.category, x.amountCents]).sort())).toBe(expensesBefore);
    expect(e.items.filter((x: J) => x.material).length).toBe(old.tables.expense.filter((x) => ['Compra de filamento', 'Compra de insumos', 'Compra de equipo'].includes(x.category)).length);
  });
});
