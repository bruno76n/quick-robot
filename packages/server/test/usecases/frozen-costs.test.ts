// docs/mejoras/ronda-7-ajuste.md §2.2 (caso 2.2a): the past does not move by itself. Changing the price of a supply, a filament, the
// machine or the power, or changing a recipe or a piece, never changes the cost of a delivered order, of its sale or of Reportes.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addSpool } from '../../src/usecases/add-spool';
import { makeHarness, validSpool, type Harness } from '../harness';

type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let h: Harness;
const call = async (m: string, p: string, body?: unknown) => {
  const r = await h.call(m, `/api/v1${p}`, body === undefined ? {} : { body });
  return { status: r.status, data: (r.json as J)?.data as J };
};
let printerId = '';
let productId = '';
let supplyId = '';
let filamentId = '';
let orderId = '';
let saleId = '';
let readyId = '';
let customerId = '';
let channelId = '';

const report = async () => (await call('GET', '/reports?from=2026-10-01&to=2026-11-30')).data;
const costs = async () => {
  const o = (await call('GET', `/orders/${orderId}`)).data;
  const s = (await call('GET', `/sales/${saleId}`)).data;
  const r = await report();
  return { order: o.totals, items: o.items.map((i: J) => i.costCents), sale: s.totals, items2: s.items.map((i: J) => i.costCents), profit: r.totals.profitCents, net: r.netProfitCents };
};

beforeAll(async () => {
  h = await makeHarness();
  printerId = (await call('POST', '/printers', { name: 'A1 mini', costCents: 560000, lifeHours: 4000, maintenanceCentsPerHour: 40, kw: 0.08 })).data.id;
  customerId = (await call('POST', '/customers', { name: 'Cliente', type: 'Persona' })).data.id;
  channelId = (await call('GET', '/settings')).data.channels[0].id;
  filamentId = (await addSpool(h.deps, h.A, validSpool({ filament: { material: 'PLA', color: 'Blanco' }, costCents: 38000, shippingCents: 0 }))).spool.filamentId;
  supplyId = (await call('POST', '/supplies', { name: 'Aro', unit: 'pza', costCents: 22, minimum: 1, note: '', initialStock: 500 })).data.id;
  productId = (await call('POST', '/products', { name: 'Llavero de taza', mode: 'value', priceCents: 1500, hours: 1, extrasCents: 90, printerId, filaments: [{ filamentId, grams: 5 }], supplies: [{ supplyId, qty: 2 }] })).data.id;
  const place = async (qty: number) => {
    const o = (await call('POST', '/orders', { customerId, channelId, createdOn: '2026-10-01', dueOn: '2026-10-20', accepted: true, items: [{ kind: 'piece', productId, qty, priceCents: 1500 }] })).data;
    await call('POST', `/orders/${o.id}/start-production`, { assignments: o.items.map((it: J) => ({ lineItemId: it.id, printerId })), deductFilament: true });
    await call('POST', `/orders/${o.id}/ready`);
    return o.id as string;
  };
  orderId = await place(50);
  const d = await call('POST', `/orders/${orderId}/deliver`, { on: '2026-10-25' });
  saleId = d.data.saleId;
  readyId = await place(10); // ready, not delivered yet
}, 120_000);
afterAll(() => h.close());

describe('case 2.2a · a delivered order and its sale keep their cost', () => {
  it('a new price of the supply, a new spool of filament, the machine, the power and the failure % change nothing', async () => {
    const before = await costs();
    expect((await call('PATCH', `/supplies/${supplyId}`, { name: 'Aro', unit: 'pza', costCents: 30, minimum: 1, note: '' })).status).toBe(200);
    expect((await call('POST', `/supplies/${supplyId}/purchases`, { qty: 100, on: '2026-11-01', costCents: 5000 })).status).toBe(201);
    await addSpool(h.deps, h.A, validSpool({ filament: { material: 'PLA', color: 'Blanco' }, costCents: 90000, shippingCents: 5000 }));
    expect((await call('PATCH', `/printers/${printerId}`, { name: 'A1 mini', costCents: 1000000, lifeHours: 1000, maintenanceCentsPerHour: 500, kw: 0.3 })).status).toBe(200);
    expect((await call('PATCH', '/settings', { kwhPriceCents: 900, failurePct: 20, purgePct: 30 })).status).toBe(200);
    expect(await costs()).toEqual(before);
  });

  it('changing the piece (hours, extras, grams, recipe) changes nothing in a delivered order; a ready one is not recosted either', async () => {
    const before = await costs();
    const ready = (await call('GET', `/orders/${readyId}`)).data.totals;
    const detail = (await call('GET', `/products/${productId}`)).data;
    const saved = await call('PUT', `/products/${productId}`, { ...detail, hours: 3, extrasCents: 500, filaments: [{ filamentId, grams: 40 }], supplies: [{ supplyId, qty: 5 }] });
    expect(saved.status).toBe(200);
    expect(await costs()).toEqual(before);
    expect((await call('GET', `/orders/${readyId}`)).data.totals).toEqual(ready);
  });

  it('a new order with the piece does use today\'s prices', async () => {
    const o = (await call('POST', '/orders', { customerId, channelId, createdOn: '2026-11-01', dueOn: '2026-11-20', accepted: false, items: [{ kind: 'piece', productId, qty: 1, priceCents: 1500 }] })).data;
    const old = (await call('GET', `/orders/${orderId}`)).data.items[0].costCents as number;
    expect(o.items[0].costCents).toBeGreaterThan(old);
  });

  it('nothing in the history was written: no correction exists', async () => {
    expect((await call('GET', '/corrections')).data.items).toEqual([]);
    expect((await call('GET', `/orders/${orderId}`)).data.items[0].costRevised).toBe(false);
  });
});
