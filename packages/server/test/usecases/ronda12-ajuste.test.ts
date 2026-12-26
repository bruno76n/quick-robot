// Ronda 12 adjustment (asked by the person, 2026-12-26): an order takes 1 piece from Existencias when it is built, a plate at another cost
// enters before it is delivered, then it is delivered. Existencias must still be worth pieces × average after every step.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addSpool } from '../../src/usecases/add-spool';
import { validSpool } from '../harness';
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
    // The order's item keeps the cost it was built with (decisiones › Fase B): the sale does not follow the plate that came after.
    const sale = (await call('GET', `/orders/${order.id}`)).data;
    expect((sale.order ?? sale).items[0].costCents).toBe(pieceCost);
  });
});
