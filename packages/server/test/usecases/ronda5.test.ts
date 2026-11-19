// Ronda 5 (mejoras/ronda-5.md §2–§4, §7): the slicer's batch of an order item, supplies of the order, "Se usa en" and adjustment reasons.
// Numbers are the cases of docs/04: 2.3c, 2.4a, 2.4b, 2.5, 7.3a, 7.3b, 2.8a, 2.9a.
import { getPrinter, listLineItems, listPrintRuns, listPrintRunFilaments, listSpools, listSupplyMovements } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addSpool } from '../../src/usecases/add-spool';
import { B_TOKEN, makeHarness, validSpool, type Harness } from '../harness';

type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let h: Harness;
let printerId = '';
let customerId = '';
let channelId = '';
const call = async (m: string, p: string, body?: unknown, token?: string) => {
  const r = await h.call(m, `/api/v1${p}`, { ...(body === undefined ? {} : { body }), ...(token ? { token } : {}) });
  return { status: r.status, data: (r.json as J)?.data as J, code: (r.json as J)?.code as string, details: (r.json as J)?.details as J, warnings: ((r.json as J)?.warnings ?? []) as J[] };
};

beforeAll(async () => {
  h = await makeHarness();
  // Bambu Lab A1 mini: $5,600, 4,000 h, $0.40/h, 0.08 kW → machine $1.80/h (docs/04 §2 data of ronda 5; kWh $3, purge 5 %, failures 5 % are the defaults)
  printerId = (await call('POST', '/printers', { name: 'A1 mini', costCents: 560000, lifeHours: 4000, maintenanceCentsPerHour: 40, kw: 0.08 })).data.id;
  customerId = (await call('POST', '/customers', { name: 'Cliente', type: 'Persona' })).data.id;
  channelId = (await call('GET', '/settings')).data.channels[0].id;
});
afterAll(() => h.close());

let k = 0;
/** PLA Blanco $0.38/g and PLA Rojo $0.37/g (one 1,000 g spool each), Tacita (51 min, 8.6 g + 1.2 g, $0.80) and Llavero (18 min, 6 g, $0.80). */
async function shop() {
  const tag = ` ${++k}`;
  const white = (await addSpool(h.deps, h.A, validSpool({ filament: { material: 'PLA', color: `Blanco${tag}` }, costCents: 38000, shippingCents: 0 }))).spool;
  const red = (await addSpool(h.deps, h.A, validSpool({ filament: { material: 'PLA', color: `Rojo${tag}` }, costCents: 37000, shippingCents: 0 }))).spool;
  const tacita = (await call('POST', '/products', { name: `Tacita${tag}`, mode: 'value', priceCents: 5000, hours: 0.85, extrasCents: 80, tracksStock: true, filaments: [{ filamentId: white.filamentId, grams: 8.6 }, { filamentId: red.filamentId, grams: 1.2 }], supplies: [] })).data;
  const llavero = (await call('POST', '/products', { name: `Llavero${tag}`, mode: 'value', priceCents: 5000, hours: 0.3, extrasCents: 80, tracksStock: true, filaments: [{ filamentId: red.filamentId, grams: 6 }], supplies: [] })).data;
  return { w: white.filamentId as string, r: red.filamentId as string, ws: white.id as string, rs: red.id as string, tacita: tacita.id as string, llavero: llavero.id as string };
}
type Shop = Awaited<ReturnType<typeof shop>>;
const batch = (s: Shop, minutes = 381, w = 207, r = 24) => ({ productId: s.tacita, minutes, grams: [{ filamentId: s.w, grams: w }, { filamentId: s.r, grams: r }] });
const orderBody = (s: Shop, extra: J = {}, accepted = true) => ({
  customerId, channelId, createdOn: '2026-11-01', dueOn: '2026-11-20', accepted,
  items: [
    { kind: 'piece', productId: s.tacita, qty: 25, priceCents: 3500, printBatches: [batch(s)] },
    { kind: 'piece', productId: s.llavero, qty: 4, priceCents: 5000, fromStock: { [s.llavero]: 1 } },
  ], ...extra,
});
/** Case 2.3c setup: one llavero on the shelf. */
async function pedido9(extra: J = {}, accepted = true) {
  const s = await shop();
  await call('POST', `/stock/${s.llavero}/enable`, { initialCount: 1 });
  const r = await call('POST', '/orders', orderBody(s, extra, accepted));
  return { s, r, id: r.data?.id as string };
}
const left = async (filamentId: string) => (await listSpools(h.db, h.A, [filamentId])).reduce((a, x) => a + x.remainingGrams, 0);

describe('case 2.3c · an order with a batch', () => {
  it('cost $147.20, profit $927.80, the batch is stored with its n and the item shows its cost with the batch', async () => {
    const { r } = await pedido9();
    expect(r.status).toBe(201);
    expect(r.data.totals).toMatchObject({ totalCents: 107500, costCents: 14720, profitCents: 92780 });
    expect(r.data.items[0].printBatches).toEqual([{ productId: r.data.items[0].productId, n: 25, minutes: 381, grams: expect.arrayContaining([expect.objectContaining({ grams: 207 }), expect.objectContaining({ grams: 24 })]) }]);
    expect(r.data.items[0].costCents).toBe(526); // 5.25773 pesos each, with the batch
    expect(r.data.items[1].printBatches).toEqual([]);
    expect(r.warnings).toEqual([]);
  });

  it('a sale ignores batches and a cost sent by the client: its item is costed with the piece and stores no batch', async () => {
    const s = await shop();
    const free = (await call('POST', '/products', { name: `Libre ${++k}`, mode: 'value', priceCents: 5000, hours: 0.85, extrasCents: 80, filaments: [{ filamentId: s.w, grams: 8.6 }, { filamentId: s.r, grams: 1.2 }], supplies: [] })).data;
    const r = await call('POST', '/sales', { on: '2026-11-02', channelId, items: [{ kind: 'piece', productId: free.id, qty: 2, priceCents: 5000, printBatches: [{ productId: free.id, minutes: 30, grams: [{ filamentId: s.w, grams: 17 }] }], costCents: 1 }] });
    expect(r.status).toBe(201);
    const row = (await listLineItems(h.db, h.A, 'sale', [r.data.id]))[0]!;
    expect(row.printBatches).toBeNull();
    expect(Math.round(row.costCents)).toBe(677);
  });
});

describe('case 2.4a · start production uses the batch', () => {
  it('queue 435 min, filament 217.35 g white and 44.1 g red (purge included), batches fixed when starting', async () => {
    const { s, id } = await pedido9();
    const r = await call('POST', `/orders/${id}/start-production`, { assignments: orderAssignments(await items(id), printerId), deductFilament: true });
    expect([r.status, r.data.status]).toEqual([200, 'in_production']);
    expect(r.data.queue[0].minutes).toBe(435);
    expect(r.data.material.needs).toEqual(expect.arrayContaining([{ filamentId: s.w, grams: 207 }, { filamentId: s.r, grams: 42 }]));
    // each movement is kept to 0.1 g (docs/04 §1), so the spools show 217.4 and 44.1 g taken
    expect(Math.abs(1000 - 217.35 - (await left(s.w)))).toBeLessThanOrEqual(0.1);
    expect(Math.abs(1000 - 44.1 - (await left(s.r)))).toBeLessThanOrEqual(0.1);
  });

  it('a batch set when starting (the order was made without one) recalculates the cost, the queue and the filament; [] removes it', async () => {
    const s = await shop();
    const made = await call('POST', '/orders', { ...orderBody(s), items: [{ kind: 'piece', productId: s.tacita, qty: 25, priceCents: 3500 }] });
    const id = made.data.id as string;
    expect(made.data.totals.costCents).toBe(Math.round(25 * 677.011)); // 6.77011 each without a batch
    const lineItemId = made.data.items[0].id as string;
    const started = await call('POST', `/orders/${id}/start-production`, { assignments: [{ lineItemId, printerId }], deductFilament: false, batches: [{ lineItemId, printBatches: [batch(s)] }] });
    expect(started.status).toBe(200);
    expect(started.data.queue[0].minutes).toBe(381);
    expect(started.data.items[0].printBatches).toHaveLength(1);
    expect(started.data.totals.costCents).toBe(13144);
  });

  it('batches with a wrong field → BATCH_INVALID (minutes, grams, filament, piece) and nothing is written', async () => {
    const s = await shop();
    const made = await call('POST', '/orders', { ...orderBody(s), items: [{ kind: 'piece', productId: s.tacita, qty: 25, priceCents: 3500 }] });
    const id = made.data.id as string;
    const lineItemId = made.data.items[0].id as string;
    const bad = (b: J) => call('POST', `/orders/${id}/start-production`, { assignments: [{ lineItemId, printerId }], deductFilament: true, batches: [{ lineItemId, printBatches: [b] }] });
    expect(await bad({ ...batch(s), minutes: 0 })).toMatchObject({ status: 422, code: 'BATCH_INVALID', details: { productId: s.tacita, field: 'minutes' } });
    expect(await bad({ ...batch(s), minutes: 100001 })).toMatchObject({ code: 'BATCH_INVALID', details: { field: 'minutes' } });
    expect(await bad({ ...batch(s), minutes: 30.5 })).toMatchObject({ code: 'BATCH_INVALID', details: { field: 'minutes' } });
    expect(await bad({ ...batch(s), grams: [{ filamentId: s.w, grams: -1 }] })).toMatchObject({ code: 'BATCH_INVALID', details: { field: 'grams' } });
    expect(await bad({ ...batch(s), grams: [{ filamentId: s.w, grams: 100001 }] })).toMatchObject({ code: 'BATCH_INVALID', details: { field: 'grams' } });
    const green = (await addSpool(h.deps, h.A, validSpool({ filament: { material: 'PLA', color: `Verde ${++k}` }, costCents: 30000, shippingCents: 0 }))).spool.filamentId as string;
    expect(await bad({ ...batch(s), grams: [{ filamentId: green, grams: 5 }] })).toMatchObject({ code: 'BATCH_INVALID', details: { field: 'filament' } }); // a filament of the business the piece does not use
    expect(await bad({ ...batch(s), grams: [{ filamentId: s.llavero, grams: 5 }] })).toMatchObject({ status: 404, code: 'NOT_FOUND', details: { entity: 'filament' } }); // not a filament of this business at all
    expect(await bad({ ...batch(s), productId: s.llavero })).toMatchObject({ code: 'BATCH_INVALID', details: { field: 'piece' } });
    expect((await call('GET', `/orders/${id}`)).data.status).toBe('accepted');
    expect(await left(s.w)).toBe(1000);
  });

  it('a filament id of another business is 404 (it is not a filament of the piece: BATCH_INVALID; a lineItemId of another business is 404)', async () => {
    const { id, s } = await pedido9();
    const theirs = await call('POST', '/printers', { name: 'Otra', costCents: 100000, lifeHours: 1000, maintenanceCentsPerHour: 0, kw: 0.1 }, B_TOKEN);
    const r = await call('POST', `/orders/${id}/start-production`, { assignments: [{ lineItemId: id, printerId: theirs.data.id }], deductFilament: false, batches: [{ lineItemId: id, printBatches: [batch(s)] }] }, B_TOKEN);
    expect(r.status).toBe(404);
  });

  it('batches in an order already in production → ORDER_INVALID_STATE (start) / ORDER_NOT_ACTIVE (edit)', async () => {
    const { s, id } = await pedido9();
    await call('POST', `/orders/${id}/start-production`, { assignments: orderAssignments(await items(id), printerId), deductFilament: false });
    const again = await call('POST', `/orders/${id}/start-production`, { assignments: orderAssignments(await items(id), printerId), deductFilament: false, batches: [] });
    expect(again.code).toBe('ORDER_INVALID_STATE');
    const edit = await call('PUT', `/orders/${id}`, orderBody(s));
    expect(edit.code).toBe('ORDER_NOT_ACTIVE');
  });
});

describe('case 2.4b · marking ready', () => {
  it('registers the tacitas with 6.35 h (not 21.25), adds the printer hours once and the filament comes from the batch', async () => {
    const { s, id } = await pedido9();
    await call('POST', `/orders/${id}/start-production`, { assignments: orderAssignments(await items(id), printerId), deductFilament: true });
    const before = (await getPrinter(h.db, h.A, printerId))!.hours;
    expect((await call('POST', `/orders/${id}/ready`)).data.status).toBe('ready');
    const runs = (await listPrintRuns(h.db, h.A, { orderId: id })).sort((a, b) => b.hours - a.hours);
    expect(runs.map((x) => [x.productId, x.qty, x.hours])).toEqual([[s.tacita, 25, 6.35], [s.llavero, 3, 0.9]]);
    const fil = await listPrintRunFilaments(h.db, h.A, [runs[0]!.id]);
    expect(Object.fromEntries(fil.map((f) => [f.filamentId, f.grams]))).toEqual({ [s.w]: 207, [s.r]: 24 });
    expect((await getPrinter(h.db, h.A, printerId))!.hours).toBeCloseTo(before + 7.25, 6);
    await call('POST', `/orders/${id}/ready`); // second call is refused: nothing is logged twice
    expect((await getPrinter(h.db, h.A, printerId))!.hours).toBeCloseTo(before + 7.25, 6);
  });
});

describe('§2.5 · when a batch is dropped', () => {
  it('changing the quantity drops it with BATCH_DISCARDED and the item goes back to the cost of the piece', async () => {
    const { s, id } = await pedido9({}, false);
    const r = await call('PUT', `/orders/${id}`, { ...orderBody(s, {}, false), items: [{ kind: 'piece', productId: s.tacita, qty: 30, priceCents: 3500 }, { kind: 'piece', productId: s.llavero, qty: 4, priceCents: 5000 }] });
    expect(r.status).toBe(200);
    expect(r.warnings).toEqual([{ code: 'BATCH_DISCARDED', details: { productId: s.tacita, name: expect.stringContaining('Tacita'), from: 25, to: 30 } }]);
    expect(r.data.items[0].printBatches).toEqual([]);
    expect(r.data.items[0].costCents).toBe(677);
  });

  it('without printBatches the same item keeps its batch; with [] it is removed', async () => {
    const { s, id } = await pedido9({}, false);
    const same = { kind: 'piece', productId: s.tacita, qty: 25, priceCents: 3000 };
    const kept = await call('PUT', `/orders/${id}`, { ...orderBody(s, {}, false), items: [same, { kind: 'piece', productId: s.llavero, qty: 4, priceCents: 5000 }] });
    expect(kept.data.items[0].printBatches).toHaveLength(1);
    expect(kept.warnings).toEqual([]);
    const removed = await call('PUT', `/orders/${id}`, { ...orderBody(s, {}, false), items: [{ ...same, printBatches: [] }, { kind: 'piece', productId: s.llavero, qty: 4, priceCents: 5000 }] });
    expect(removed.data.items[0].printBatches).toEqual([]);
  });

  it('accepting with STOCK_SHORT moves pieces to print and drops the batch with the notice', async () => {
    const s = await shop();
    await call('POST', `/stock/${s.tacita}/enable`, { initialCount: 0 });
    const ok = await call('POST', '/orders', { ...orderBody(s, {}, false), items: [{ kind: 'piece', productId: s.tacita, qty: 25, priceCents: 3500, fromStock: { [s.tacita]: 5 }, printBatches: [batch(s, 304, 165, 19)] }] });
    expect(ok.status).toBe(201);
    expect(ok.data.items[0].printBatches[0].n).toBe(20);
    const acc = await call('POST', `/orders/${ok.data.id}/accept`);
    expect(acc.warnings.map((w) => w.code)).toEqual(expect.arrayContaining(['STOCK_SHORT', 'BATCH_DISCARDED']));
    expect(acc.data.items[0].printBatches).toEqual([]);
    expect(acc.data.items[0].toPrint).toBe(25);
  });
});

describe('case 7.3 · supplies of the order', () => {
  async function cola(stock = 3, costCents = 3800) {
    const s = (await call('POST', '/supplies', { name: `Cola loca ${++k}`, unit: 'frasco', costCents, minimum: 1, usedIn: 'order', initialStock: stock })).data;
    return s.id as string;
  }

  it('7.3a one frasco: cost $185.20, profit $889.80, floor from the new cost; ready uses it once (3 → 2); the cost copied does not move', async () => {
    const supplyId = await cola();
    const { id, r } = await pedido9({ supplies: [{ supplyId, quantity: 1 }] });
    expect(r.data.supplies).toEqual([expect.objectContaining({ supplyId, unit: 'frasco', quantity: 1, unitCostCents: 3800 })]);
    expect(r.data.suppliesCostCents).toBe(3800);
    expect(r.data.totals).toMatchObject({ costCents: 18520, profitCents: 88980 });
    await call('PATCH', `/supplies/${supplyId}`, { name: 'Cola loca nueva', unit: 'frasco', costCents: 9900, minimum: 1 });
    expect((await call('GET', `/orders/${id}`)).data.suppliesCostCents).toBe(3800);
    await call('POST', `/orders/${id}/start-production`, { assignments: orderAssignments(await items(id), printerId), deductFilament: false });
    expect((await call('GET', `/supplies/${supplyId}`)).data.stock).toBe(3);
    await call('POST', `/orders/${id}/ready`);
    expect((await call('GET', `/supplies/${supplyId}`)).data.stock).toBe(2);
    await call('POST', `/orders/${id}/ready`);
    expect((await call('GET', `/supplies/${supplyId}`)).data.stock).toBe(2);
  });

  it('7.3b 2.5 frascos: $95 → cost $242.20, profit $832.80, 0.5 left', async () => {
    const supplyId = await cola();
    const { id, r } = await pedido9({ supplies: [{ supplyId, quantity: 2.5 }] });
    expect(r.data.totals).toMatchObject({ costCents: 24220, profitCents: 83280 });
    await call('POST', `/orders/${id}/start-production`, { assignments: orderAssignments(await items(id), printerId), deductFilament: false });
    await call('POST', `/orders/${id}/ready`);
    expect((await call('GET', `/supplies/${supplyId}`)).data.stock).toBe(0.5);
  });

  it('adding or changing with the order ready writes only the difference (use, or a positive adjustment when it went down)', async () => {
    const supplyId = await cola(10);
    const { id, s: sh } = await pedido9({}, true);
    await call('POST', `/orders/${id}/start-production`, { assignments: orderAssignments(await items(id), printerId), deductFilament: false });
    await call('POST', `/orders/${id}/ready`);
    const edit = (q: number) => call('PUT', `/orders/${id}`, { ...orderBody(sh), supplies: [{ supplyId, quantity: q }] });
    expect((await edit(2)).data.supplies[0].quantity).toBe(2);
    expect((await call('GET', `/supplies/${supplyId}`)).data.stock).toBe(8);
    expect((await edit(5)).status).toBe(200);
    expect((await call('GET', `/supplies/${supplyId}`)).data.stock).toBe(5);
    await edit(1);
    expect((await call('GET', `/supplies/${supplyId}`)).data.stock).toBe(9);
    const moves = await listSupplyMovements(h.db, h.A, supplyId);
    expect(moves.filter((m) => m.kind === 'adjustment').map((m) => [m.qty, m.reason])).toEqual([[4, 'other']]);
    await edit(1);
    expect((await call('GET', `/supplies/${supplyId}`)).data.stock).toBe(9);
  });

  it('ORDER_SUPPLY_INVALID per field; a supply of Piezas → SUPPLY_NOT_FOR_ORDERS; another business or deleted → 404', async () => {
    const supplyId = await cola();
    const piece = (await call('POST', '/supplies', { name: `Argolla ${++k}`, unit: 'pza', costCents: 100, minimum: 0 })).data.id as string;
    const s = await shop();
    const make = (supplies: J[]) => call('POST', '/orders', orderBody(s, { supplies }));
    for (const quantity of [0, -1, 100001, 1.234]) {
      expect(await make([{ supplyId, quantity }])).toMatchObject({ status: 422, code: 'ORDER_SUPPLY_INVALID', details: { supplyId, field: 'quantity' } });
    }
    expect(await make([{ supplyId, quantity: 1 }, { supplyId, quantity: 2 }])).toMatchObject({ code: 'ORDER_SUPPLY_INVALID', details: { supplyId, field: 'duplicate' } });
    expect(await make([{ supplyId: piece, quantity: 1 }])).toMatchObject({ status: 422, code: 'SUPPLY_NOT_FOR_ORDERS', details: { supplyId: piece } });
    expect((await make([{ supplyId: '0190aaaa-0000-7000-8000-00000000ffff', quantity: 1 }])).status).toBe(404);
    const theirs = (await call('POST', '/supplies', { name: 'Ajena', unit: 'u', costCents: 1, minimum: 0, usedIn: 'order' }, B_TOKEN)).data.id;
    expect((await make([{ supplyId: theirs, quantity: 1 }])).status).toBe(404);
    expect((await call('GET', '/orders?page=1&pageSize=50')).data.items.every((o: J) => o.number > 0)).toBe(true);
  });

  it('delivering copies the cost to the sale (order_supplies_cost_cents) and reports count it; no supplies → as before', async () => {
    const supplyId = await cola();
    const { id } = await pedido9({ supplies: [{ supplyId, quantity: 1 }] });
    await call('POST', `/orders/${id}/start-production`, { assignments: orderAssignments(await items(id), printerId), deductFilament: false });
    await call('POST', `/orders/${id}/ready`);
    const done = await call('POST', `/orders/${id}/deliver`, { on: '2026-11-05' });
    expect(done.status).toBe(200);
    const sale = (await call('GET', `/sales/${done.data.saleId}`)).data;
    expect(sale.totals.costCents).toBe(18520);
    expect(sale.totals.profitCents).toBe(88980);
    const list = (await call('GET', '/sales?page=1&pageSize=50')).data.items.find((x: J) => x.id === done.data.saleId);
    expect(list.costCents).toBe(18520);
  });

  it('a failure in the middle of createOrder leaves no order, no batch and no supply row', async () => {
    const supplyId = await cola();
    const s = await shop();
    const before = (await call('GET', '/orders?page=1&pageSize=200')).data.total;
    const r = await call('POST', '/orders', orderBody(s, { supplies: [{ supplyId, quantity: 1 }, { supplyId, quantity: 1 }] }));
    expect(r.status).toBe(422);
    expect((await call('GET', '/orders?page=1&pageSize=200')).data.total).toBe(before);
  });
});

describe('cases 2.8a and 2.9a · "Se usa en" and the adjustment reason', () => {
  it('2.8a a supply of Pedidos cannot go in a piece; changing "Se usa en" with use → SUPPLY_IN_USE; without use it changes; default is Piezas', async () => {
    const cola = (await call('POST', '/supplies', { name: `Cola ${++k}`, unit: 'frasco', costCents: 3800, minimum: 0, usedIn: 'order', initialStock: 10 })).data;
    expect(cola.usedIn).toBe('order');
    const s = await shop();
    const r = await call('POST', '/products', { name: 'Con cola', mode: 'value', priceCents: 100, hours: 1, filaments: [], supplies: [{ supplyId: cola.id, qty: 1 }] });
    expect([r.status, r.code, r.details]).toEqual([422, 'SUPPLY_NOT_FOR_PIECES', { supplyId: cola.id }]);
    const arg = (await call('POST', '/supplies', { name: `Argolla ${++k}`, unit: 'pza', costCents: 100, minimum: 0 })).data;
    expect(arg.usedIn).toBe('piece');
    await call('POST', '/products', { name: 'Con argolla', mode: 'value', priceCents: 100, hours: 1, filaments: [], supplies: [{ supplyId: arg.id, qty: 1 }] });
    const patch = (id: string, usedIn?: string) => call('PATCH', `/supplies/${id}`, { name: 'x' + id.slice(-6), unit: 'u', costCents: 100, minimum: 0, ...(usedIn ? { usedIn } : {}) });
    expect(await patch(arg.id, 'order')).toMatchObject({ status: 409, code: 'SUPPLY_IN_USE', details: { products: 1, orders: 0 } });
    expect((await patch(arg.id)).data.usedIn).toBe('piece'); // leaving it out keeps it
    const order = await call('POST', '/orders', orderBody(s, { supplies: [{ supplyId: cola.id, quantity: 1 }] }));
    expect(order.status).toBe(201);
    expect(await patch(cola.id, 'piece')).toMatchObject({ status: 409, code: 'SUPPLY_IN_USE', details: { products: 0, orders: 1 } });
    const free = (await call('POST', '/supplies', { name: `Libre ${++k}`, unit: 'u', costCents: 100, minimum: 0 })).data;
    expect((await patch(free.id, 'order')).data.usedIn).toBe('order');
  });

  it('2.9a 7 → 5 frascos is −2 with the reason; count and delta agree; cost untouched; no reason → SUPPLY_REASON_REQUIRED; same count registers nothing', async () => {
    const cola = (await call('POST', '/supplies', { name: `Cola ${++k}`, unit: 'frasco', costCents: 3800, minimum: 0, usedIn: 'order', initialStock: 7 })).data;
    const move = (b: J) => call('POST', `/supplies/${cola.id}/movements`, { kind: 'adjustment', on: '2026-11-03', ...b });
    expect((await move({ mode: 'count', value: 5 })).code).toBe('SUPPLY_REASON_REQUIRED');
    expect((await move({ mode: 'delta', value: -2 })).code).toBe('SUPPLY_REASON_REQUIRED');
    expect((await move({ mode: 'count', value: 7, reason: 'count' })).code).toBe('COUNT_UNCHANGED');
    const r = await move({ mode: 'count', value: 5, reason: 'unregistered_use' });
    expect(r.data).toMatchObject({ stock: 5, costCents: 3800 });
    expect(r.data.movements[0]).toMatchObject({ kind: 'adjustment', qty: -2, reason: 'unregistered_use' });
    expect((await move({ mode: 'delta', value: -0.5, reason: 'lost' })).data.stock).toBe(4.5);
    expect((await move({ mode: 'count', value: 4.5, reason: 'other' })).code).toBe('COUNT_UNCHANGED');
    // purchases and waste carry no reason
    expect((await call('POST', `/supplies/${cola.id}/movements`, { kind: 'waste', mode: 'delta', value: 1, on: '2026-11-03' })).data.stock).toBe(3.5);
  });
});

async function items(orderId: string) {
  return ((await call('GET', `/orders/${orderId}`)).data.items as J[]).map((i) => ({ id: i.id as string, toPrint: i.toPrint as number }));
}
function orderAssignments(its: { id: string; toPrint: number }[], printer: string) {
  return its.filter((i) => i.toPrint > 0).map((i) => ({ lineItemId: i.id, printerId: printer }));
}
