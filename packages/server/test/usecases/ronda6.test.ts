// Ronda 6 (mejoras/ronda-6.md §2–§4, §7): failed prints with a real cost, charged to an order or not, and what Reportes shows.
// Numbers are the cases of docs/04: 2.1a (fallo $17.07), 7.4a (pedido #10), 7.4b, 13.1.
import { getPrintRun, listPrintRuns } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addSpool } from '../../src/usecases/add-spool';
import { B_TOKEN, makeHarness, validSpool, type Harness } from '../harness';

type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let h: Harness;
let printerId = '';
let customerId = '';
let channelId = '';
let filamentId = '';
const call = async (m: string, p: string, body?: unknown, token?: string) => {
  const r = await h.call(m, `/api/v1${p}`, { ...(body === undefined ? {} : { body }), ...(token ? { token } : {}) });
  return { status: r.status, data: (r.json as J)?.data as J, code: (r.json as J)?.code as string, details: (r.json as J)?.details as J };
};

beforeAll(async () => {
  h = await makeHarness();
  // Bambu Lab A1 mini → machine $1.80/h, 0.08 kW; kWh $3, purge 5 %, failures 5 % are the defaults; PLA Blanco $0.38/g.
  printerId = (await call('POST', '/printers', { name: 'A1 mini', costCents: 560000, lifeHours: 4000, maintenanceCentsPerHour: 40, kw: 0.08 })).data.id;
  customerId = (await call('POST', '/customers', { name: 'Cliente', type: 'Persona' })).data.id;
  channelId = (await call('GET', '/settings')).data.channels[0].id;
  filamentId = (await addSpool(h.deps, h.A, validSpool({ filament: { material: 'PLA', color: 'Blanco' }, costCents: 38000, shippingCents: 0 }))).spool.filamentId;
});
afterAll(() => h.close());

let k = 0;
/** "Placa para perro": 30 g of white, 2.5 h → piece cost 17.9684, on the shelf (so an order of it can be delivered without printing). */
async function placa() {
  const id = (await call('POST', '/products', { name: `Placa ${++k}`, mode: 'value', priceCents: 15000, hours: 2.5, extrasCents: 0, tracksStock: true, printerId, filaments: [{ filamentId, grams: 30 }], supplies: [] })).data.id as string;
  await call('POST', `/stock/${id}/enable`, { initialCount: 50 });
  return id;
}
const orderOf = async (productId: string, extra: J = {}) => (await call('POST', '/orders', {
  customerId, channelId, createdOn: '2025-01-01', dueOn: '2025-12-31', accepted: true,
  items: [{ kind: 'piece', productId, qty: 1, priceCents: 15000, fromStock: { [productId]: 1 } }], ...extra,
})).data;
const fail = (productId: string, on: string, extra: J = {}) => call('POST', '/print-runs', {
  on, productId, qty: 1, printerId, result: 'fail', hours: 2.5, reason: 'order', filaments: [{ filamentId, grams: 30 }], ...extra,
});
const report = async (from: string, to: string) => (await call('GET', `/reports?from=${from}&to=${to}`)).data;
const order = async (id: string) => (await call('GET', `/orders/${id}`)).data;

describe('case 2.1a · the real cost of a failure', () => {
  it('a failed print stores $17.07 (30 g white with 5 % purge, 2.5 h on the A1 mini); a good one has no loss', async () => {
    const p = await placa();
    const bad = await fail(p, '2025-02-01', { orderId: null });
    expect(bad.status).toBe(201);
    expect(bad.data.lossCents).toBe(1707);
    expect(bad.data.orderId).toBeNull();
    const ok = await call('POST', '/print-runs', { on: '2025-02-01', productId: p, qty: 1, printerId, result: 'ok', hours: 2.5, reason: 'stock', filaments: [{ filamentId, grams: 30 }] });
    expect(ok.data.lossCents).toBeNull();
  });

  it('the cost is the server\'s: a loss sent by the client is ignored', async () => {
    const p = await placa();
    const r = await fail(p, '2025-02-02', { lossCents: 1 });
    expect(r.status).toBe(201);
    expect(r.data.lossCents).toBe(1707);
  });

  it('an order id on a good print or on another reason is refused before anything is written', async () => {
    const p = await placa();
    const o = await orderOf(p);
    const before = (await listPrintRuns(h.db, h.A, {})).length;
    expect((await call('POST', '/print-runs', { on: '2025-02-03', productId: p, qty: 1, printerId, result: 'ok', hours: 1, reason: 'order', orderId: o.id, filaments: [] })).status).toBe(422);
    expect((await fail(p, '2025-02-03', { reason: 'stock', orderId: o.id })).status).toBe(422);
    expect((await listPrintRuns(h.db, h.A, {})).length).toBe(before);
  });

  it('an order of another business is 404; a delivered or cancelled order is ORDER_NOT_ACTIVE', async () => {
    const p = await placa();
    const mine = await orderOf(p);
    const other = (await call('POST', '/print-runs', { on: '2025-02-04', text: 'x', qty: 1, result: 'ok', hours: 0, reason: 'test', filaments: [] }, B_TOKEN));
    expect(other.status).toBe(201);
    expect((await fail(p, '2025-02-04', { orderId: '0190ffff-0000-7000-8000-00000000ffff' })).status).toBe(404);
    expect((await call('POST', '/orders/' + mine.id + '/cancel', { reason: 'Ya no' })).status).toBe(200);
    const cancelled = await fail(p, '2025-02-04', { orderId: mine.id });
    expect([cancelled.status, cancelled.code]).toEqual([409, 'ORDER_NOT_ACTIVE']);
  });
});

describe('case 7.4a · a failure charged to an order', () => {
  it('pedido #10: reserve $0.90 covers first, the excess $16.17 cuts the profit 132.03 → 115.86 and the floor $26 → $49', async () => {
    const p = await placa();
    const o = await orderOf(p);
    expect(o.totals).toMatchObject({ totalCents: 15000, costCents: 1797, profitCents: 13203 });
    expect(o.failures).toEqual([]);
    const f = await fail(p, '2025-03-01', { orderId: o.id });
    expect(f.status).toBe(201);
    const d = await order(o.id);
    expect(d.failures).toEqual([{ runId: f.data.id, on: '2025-03-01', lossCents: 1707 }]);
    expect([d.failureReserveCents, d.failureExcessCents]).toEqual([90, 1617]);
    expect(d.totals).toMatchObject({ totalCents: 15000, costCents: 3414, profitCents: 11586 });
    // the price and what is owed do not move
    expect(d.totals.owedCents).toBe(o.totals.owedCents);
  });

  it('a first failure below the reserve does not move the profit (case 7.4b logic): reserve covers first', async () => {
    const p = await placa();
    const o = await orderOf(p, { items: [{ kind: 'piece', productId: p, qty: 100, priceCents: 15000, fromStock: { [p]: 50 } }] });
    // reserve = 100 × 17.9684 × 5 % ≈ $89.84 > one failure of $17.07
    const f = await fail(p, '2025-03-02', { orderId: o.id });
    expect(f.status).toBe(201);
    const d = await order(o.id);
    expect(d.failureExcessCents).toBe(0);
    expect(d.totals.costCents).toBe(o.totals.costCents);
  });

  it('link later, change order and let go (null) recompute both orders; a good print is PRINT_RUN_NOT_FAILED', async () => {
    const p = await placa();
    const a = await orderOf(p);
    const b = await orderOf(p);
    const loose = await fail(p, '2025-03-03', { orderId: null });
    expect(loose.data.orderId).toBeNull();
    expect((await order(a.id)).failureExcessCents).toBe(0);
    const linked = await call('POST', `/print-runs/${loose.data.id}/order`, { orderId: a.id });
    expect(linked.status).toBe(200);
    expect(linked.data).toMatchObject({ orderId: a.id, reason: 'order', lossCents: 1707 });
    expect((await order(a.id)).failureExcessCents).toBe(1617);
    await call('POST', `/print-runs/${loose.data.id}/order`, { orderId: b.id });
    expect((await order(a.id)).failureExcessCents).toBe(0);
    expect((await order(b.id)).failureExcessCents).toBe(1617);
    const released = await call('POST', `/print-runs/${loose.data.id}/order`, { orderId: null });
    expect(released.data.orderId).toBeNull();
    expect((await order(b.id)).totals.profitCents).toBe(13203);
    const good = await call('POST', '/print-runs', { on: '2025-03-03', productId: p, qty: 1, printerId, result: 'ok', hours: 1, reason: 'stock', filaments: [] });
    const r = await call('POST', `/print-runs/${good.data.id}/order`, { orderId: a.id });
    expect([r.status, r.code, r.details]).toEqual([422, 'PRINT_RUN_NOT_FAILED', { runId: good.data.id }]);
  });

  it('a delivered or cancelled order does not receive or let go of failures (ORDER_NOT_ACTIVE) and an order of B is 404', async () => {
    const p = await placa();
    const o = await orderOf(p);
    const f = await fail(p, '2025-03-04', { orderId: o.id });
    await call('POST', `/orders/${o.id}/ready`);
    await call('POST', `/orders/${o.id}/deliver`, { on: '2025-03-05' });
    const loose = await fail(p, '2025-03-04', { orderId: null });
    const toDelivered = await call('POST', `/print-runs/${loose.data.id}/order`, { orderId: o.id });
    expect([toDelivered.status, toDelivered.code]).toEqual([409, 'ORDER_NOT_ACTIVE']);
    const letGo = await call('POST', `/print-runs/${f.data.id}/order`, { orderId: null });
    expect([letGo.status, letGo.code]).toEqual([409, 'ORDER_NOT_ACTIVE']);
    // two businesses: B cannot touch A's run, and A cannot link to an order id that is not its own
    expect((await call('POST', `/print-runs/${loose.data.id}/order`, { orderId: null }, B_TOKEN)).status).toBe(404);
    expect((await call('POST', `/print-runs/${loose.data.id}/order`, { orderId: '0190ffff-0000-7000-8000-00000000ffff' })).status).toBe(404);
  });

  it('undoing a failure charged to an open order recomputes the order; after delivery it is locked', async () => {
    const p = await placa();
    const o = await orderOf(p);
    const f = await fail(p, '2025-03-06', { orderId: o.id });
    expect((await order(o.id)).failureExcessCents).toBe(1617);
    expect((await call('DELETE', `/print-runs/${f.data.id}`)).status).toBe(204);
    expect((await order(o.id)).failureExcessCents).toBe(0);
    const g = await fail(p, '2025-03-06', { orderId: o.id });
    await call('POST', `/orders/${o.id}/ready`);
    await call('POST', `/orders/${o.id}/deliver`, { on: '2025-03-07' });
    const locked = await call('DELETE', `/print-runs/${g.data.id}`);
    expect([locked.status, locked.code, locked.details.reason]).toEqual([409, 'PRINT_RUN_LOCKED', 'order_delivered']);
  });
});

describe('delivery and sales copy the failure numbers (§2.5)', () => {
  it('deliverOrder copies the reserve $0.90 and the excess $16.17; the sale cost and profit include it; a direct sale copies only the reserve', async () => {
    const p = await placa();
    const o = await orderOf(p);
    await fail(p, '2025-04-01', { orderId: o.id });
    await call('POST', `/orders/${o.id}/ready`);
    const d = await call('POST', `/orders/${o.id}/deliver`, { on: '2025-04-02' });
    const sale = (await call('GET', `/sales/${d.data.saleId}`)).data;
    expect(sale.totals ?? sale).toBeDefined();
    const rows = (await call('GET', '/sales?page=1&pageSize=200&from=2025-04-02&to=2025-04-02')).data.items as J[];
    const mine = rows.find((r) => r.id === d.data.saleId)!;
    expect(mine.costCents).toBe(3414);
    expect(mine.profitCents).toBe(11586);
    const direct = await call('POST', '/sales', { on: '2025-04-03', channelId, items: [{ kind: 'piece', productId: p, qty: 1, priceCents: 15000 }] });
    expect(direct.status).toBe(201);
    const row = (await call('GET', '/sales?page=1&pageSize=200&from=2025-04-03&to=2025-04-03')).data.items.find((r: J) => r.id === direct.data.id);
    expect(row.costCents).toBe(1797);
  });
});

describe('case 13.1 · Reportes', () => {
  it('failures without an order cut the net profit and show in the panel; the ones of a delivered order are in its cost; open orders do not count', async () => {
    const p = await placa();
    const base = await report('2025-05-01', '2025-05-31');
    await fail(p, '2025-05-02', { orderId: null });
    const open = await orderOf(p);
    await fail(p, '2025-05-03', { orderId: open.id });
    const delivered = await orderOf(p);
    await fail(p, '2025-05-04', { orderId: delivered.id });
    await call('POST', `/orders/${delivered.id}/ready`);
    await call('POST', `/orders/${delivered.id}/deliver`, { on: '2025-05-05' });
    const r = await report('2025-05-01', '2025-05-31');
    expect(r.failures).toEqual({ realCents: 1707 + 1707, reserveChargedCents: 90, withoutOrderCents: 1707, inOrdersCents: 1707, openOrdersCents: 1707, cancelledOrdersCents: 0 }); // ronda 7 adds the cancelled-orders row, 0 here
    expect(r.failures.realCents - r.failures.reserveChargedCents).toBe(3324); // "faltó"
    // net = gross profit (the delivered order, already with its excess) − expenses − failures without an order
    expect(r.netProfitCents).toBe(r.totals.profitCents - r.expensesCents - 1707);
    expect(base.failures).toEqual({ realCents: 0, reserveChargedCents: 0, withoutOrderCents: 0, inOrdersCents: 0, openOrdersCents: 0, cancelledOrdersCents: 0 });
  });

  it('a failure of a cancelled order counts as without order, by the date of the print', async () => {
    const p = await placa();
    const o = await orderOf(p);
    await fail(p, '2025-06-02', { orderId: o.id });
    expect((await report('2025-06-01', '2025-06-30')).failures).toMatchObject({ withoutOrderCents: 0, openOrdersCents: 1707 });
    await call('POST', `/orders/${o.id}/cancel`, { reason: 'Ya no' });
    expect((await report('2025-06-01', '2025-06-30')).failures).toMatchObject({ withoutOrderCents: 1707, openOrdersCents: 0 });
    expect((await report('2025-07-01', '2025-07-31')).failures.withoutOrderCents).toBe(0);
  });

  it('failures before ronda 6 (no loss) do not count anywhere', async () => {
    const p = await placa();
    const f = await fail(p, '2025-08-02', { orderId: null });
    await h.db.execute((await import('drizzle-orm')).sql`update print_run set loss_cents = null where id = ${f.data.id}`);
    expect((await getPrintRun(h.db, h.A, f.data.id))!.lossCents).toBeNull();
    expect((await report('2025-08-01', '2025-08-31')).failures.realCents).toBe(0);
  });
});
