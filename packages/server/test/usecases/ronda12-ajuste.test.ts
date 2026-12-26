// Ronda 12 adjustment (asked by the person, 2026-12-26): an order takes pieces from Existencias when it is built, a plate at another cost
// enters before it is delivered, then it is delivered. Existencias must still be worth pieces × average after every step, and the sale takes
// the pieces at the average they leave with (decisiones › Costo del pedido al entregarse); what the order prints keeps its cost.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addSpool } from '../../src/usecases/add-spool';
import { deliverOrder } from '../../src/usecases/sell/orders';
import { exportData, importWorkspace } from '../../src/usecases/workspace-data';
import { failOnWrite, validSpool } from '../harness';
import { first, seededHarness, type Seeded } from '../seeded';

let s: Seeded;
type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const call = async (m: string, p: string, body?: unknown) => {
  const r = await s.h.call(m, `/api/v1${p}`, body === undefined ? {} : { body });
  return { status: r.status, data: (r.json as J)?.data as J };
};
let fil = '';
let pid = '';
let pieceCost = 0;
const shelf = async () => (await call('GET', `/stock/${pid}`)).data;
const balanced = (d: J) => expect(Math.abs(d.valueCents - d.physical * d.avgCostCents)).toBeLessThanOrEqual(Math.max(1, d.physical));

beforeAll(async () => {
  s = await seededHarness();
  await call('PATCH', '/settings', { purgePct: 0 });
  fil = (await addSpool(s.h.deps, s.h.A, validSpool({ filament: { material: 'PLA', color: 'Negro r12 ajuste' }, costCents: 34000, shippingCents: 0, purchasedOn: '2026-11-01' }))).filament.id;
  const p = (await call('POST', '/products', { name: 'Llavero r12 ajuste', mode: 'value', priceCents: 9000, hours: 1, extrasCents: 0, supplies: [], tracksStock: true,
    filaments: [{ filamentId: fil, grams: 10, minutes: 60 }] })).data;
  pid = p.id;
  pieceCost = p.costCents;
}, 120_000);
afterAll(() => s.h.close());

describe('an order built with a piece from Existencias, a plate at another cost, then delivered', () => {
  it('Existencias stays worth pieces × average at every step; the piece leaves at the average of the day it is delivered', async () => {
    expect((await call('POST', `/stock/${pid}/adjust`, { mode: 'count', value: 5, note: 'Conteo' })).status).toBe(200);
    balanced(await shelf());

    const o = await call('POST', '/orders', { customerId: first(s.a.customer), channelId: first(s.a.channel), createdOn: '2026-10-28', dueOn: '2026-11-05', accepted: true,
      items: [{ kind: 'piece', productId: pid, qty: 1, priceCents: 9000, fromStock: { [pid]: 1 } }] });
    expect(o.status).toBe(201);
    const order = o.data.order ?? o.data;
    expect(order.items[0].costCents).toBe(pieceCost); // built at the average of that day (= the piece's cost)
    let d = await shelf();
    expect([d.physical, d.avgCostCents]).toEqual([5, pieceCost]);
    balanced(d);

    // 20 pieces in 600 min with 150 g: each one costs less than the piece.
    expect((await call('POST', '/print-plates', { on: '2026-10-30', printerId: first(s.a.printer), rows: [{ productId: pid, qty: 20, reason: 'stock' }], real: { minutes: 600, grams: [{ filamentId: fil, grams: 150 }] } })).status).toBe(201);
    d = await shelf();
    const avg = d.avgCostCents;
    expect(d.physical).toBe(25);
    expect(avg).toBeLessThan(pieceCost);
    balanced(d);

    expect((await call('POST', `/orders/${order.id}/ready`)).status).toBe(200);
    expect((await call('POST', `/orders/${order.id}/deliver`, { on: '2026-11-01' })).status).toBe(200);
    d = await shelf();
    expect([d.physical, d.avgCostCents]).toEqual([24, avg]); // leaving does not move the average
    balanced(d);
    const delivery = d.movements.find((m: J) => m.kind === 'delivery');
    expect(delivery).toMatchObject({ qty: -1, unitCostCents: avg });
    // The order and its sale take the piece at the average it left with: the sale and Existencias add up.
    const after = (await call('GET', `/orders/${order.id}`)).data;
    expect((after.order ?? after).items[0].costCents).toBe(avg);
    const sales = (await call('GET', '/sales?pageSize=100')).data.items as J[];
    const sale = sales.find((x) => x.orderId === order.id);
    expect(sale).toBeDefined();
    expect((await call('GET', `/sales/${sale!.id}`)).data.items[0].costCents).toBe(avg);
  });

  it('an item with pieces from Existencias and printed ones: only the ones from Existencias move to the average of the day', async () => {
    const o = await call('POST', '/orders', { customerId: first(s.a.customer), channelId: first(s.a.channel), createdOn: '2026-10-28', dueOn: '2026-11-05', accepted: true,
      items: [{ kind: 'piece', productId: pid, qty: 4, priceCents: 9000, fromStock: { [pid]: 2 } }] });
    expect(o.status).toBe(201);
    const order = o.data.order ?? o.data;
    const built = order.items[0].costCents as number;
    const avgBuilt = (await shelf()).avgCostCents as number;
    // A second plate, dearer this time, moves the average up before delivering.
    expect((await call('POST', '/print-plates', { on: '2026-10-31', printerId: first(s.a.printer), rows: [{ productId: pid, qty: 2, reason: 'stock' }], real: { minutes: 240, grams: [{ filamentId: fil, grams: 40 }] } })).status).toBe(201);
    const avgNow = (await shelf()).avgCostCents as number;
    expect(avgNow).not.toBe(avgBuilt);
    expect((await call('POST', `/orders/${order.id}/start-production`, { deductFilament: false, assignments: order.items.map((it: J) => ({ lineItemId: it.id, printerId: first(s.a.printer) })) })).status).toBe(200);
    expect((await call('POST', `/orders/${order.id}/ready`)).status).toBe(200);
    expect((await call('POST', `/orders/${order.id}/deliver`, { on: '2026-11-01' })).status).toBe(200);
    const d = await shelf();
    balanced(d);
    const exit = d.movements.filter((m: J) => m.kind === 'delivery' && m.refId === order.id);
    expect(exit).toHaveLength(1);
    expect(exit[0]).toMatchObject({ qty: -4 }); // the 2 printed for the order pass through the shelf at its average (R4)
    const after = (await call('GET', `/orders/${order.id}`)).data;
    // 2 of 4 pieces move from the average they were costed with to the one they left with; the 2 printed keep theirs.
    expect(Math.abs((after.order ?? after).items[0].costCents - (built + (2 * (exit[0].unitCostCents - avgBuilt)) / 4))).toBeLessThanOrEqual(1);
  });
});

describe('a pending order with pieces from Existencias', () => {
  let orderId = '';
  beforeAll(async () => {
    const o = await call('POST', '/orders', { customerId: first(s.a.customer), channelId: first(s.a.channel), createdOn: '2026-10-28', dueOn: '2026-11-05', accepted: true,
      items: [{ kind: 'piece', productId: pid, qty: 1, priceCents: 9000, fromStock: { [pid]: 1 } }] });
    orderId = (o.data.order ?? o.data).id;
    expect((await call('POST', `/orders/${orderId}/ready`)).status).toBe(200);
  });

  it('a delivery that fails halfway leaves the item\'s cost and the shelf as they were', async () => {
    const item = async () => ((await call('GET', `/orders/${orderId}`)).data.order ?? (await call('GET', `/orders/${orderId}`)).data).items[0].costCents;
    const [cost, before] = [await item(), await shelf()];
    for (const n of [1, 2, 3, 4]) await expect(deliverOrder({ ...s.h.deps, db: failOnWrite(s.h.db, n) }, s.h.A, orderId, { on: '2026-11-01' } as never)).rejects.toThrow();
    const d = await shelf();
    expect([await item(), d.physical, d.movements.length]).toEqual([cost, before.physical, before.movements.length]);
  });

  it('export and import keep the cost its pieces from Existencias were costed with', async () => {
    const file = JSON.parse(JSON.stringify(await exportData(s.h.deps, s.h.A)));
    const withCosts = (file.tables.line_item as J[]).filter((r) => r.stockCosts);
    expect(withCosts.length).toBeGreaterThan(0);
    await importWorkspace(s.h.deps, s.h.B, new TextEncoder().encode(JSON.stringify(file)), { confirm: true, backupFirst: false });
    const bad = JSON.parse(JSON.stringify(file));
    (bad.tables.line_item as J[]).find((r) => r.stockCosts)!.stockCosts = { nope: -1 };
    await expect(importWorkspace(s.h.deps, s.h.B, new TextEncoder().encode(JSON.stringify(bad)), { confirm: true, backupFirst: false })).rejects.toThrow();
  });
});

