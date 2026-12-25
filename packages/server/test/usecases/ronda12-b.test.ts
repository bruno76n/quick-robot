// Ronda 12 (costo real de existencias) phase B (mejoras/ronda-12.md §2, §5) through HTTP: what enters Existencias keeps its real cost and
// moves the average (R2); what leaves goes at the average and does not move it (R3); what an order prints passes through without touching
// it (R4); a return comes back at the cost it left with (R5); value = pieces × average after every step; a failure halfway leaves nothing;
// export and import keep it. A shelf with only old movements reads at the piece's cost, as before.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addSpool } from '../../src/usecases/add-spool';
import { logPlate } from '../../src/usecases/sell/plates';
import { createSale } from '../../src/usecases/sell/sales';
import { exportData, importWorkspace } from '../../src/usecases/workspace-data';
import { B_TOKEN, failOnWrite, validSpool } from '../harness';
import { first, seededHarness, type Seeded } from '../seeded';

let s: Seeded;
type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const call = async (m: string, p: string, body?: unknown, token?: string) => {
  const r = await s.h.call(m, `/api/v1${p}`, { ...(body === undefined ? {} : { body }), ...(token ? { token } : {}) });
  return { status: r.status, data: (r.json as J)?.data as J, code: (r.json as J)?.code as string };
};
let fil = '';
let printer = '';
let channel = '';
let pid = '';
let pieceCost = 0;
const shelf = async (token?: string, id = pid) => (await call('GET', `/stock/${id}`, undefined, token)).data;
/** Value = pieces × average, to the cent of rounding (docs/04 › Costo de las existencias). */
const balanced = (d: J) => expect(Math.abs(d.valueCents - d.physical * d.avgCostCents)).toBeLessThanOrEqual(Math.max(1, d.physical));

beforeAll(async () => {
  s = await seededHarness();
  await call('PATCH', '/settings', { purgePct: 0 });
  fil = (await addSpool(s.h.deps, s.h.A, validSpool({ filament: { material: 'PLA', color: 'Negro r12' }, costCents: 34000, shippingCents: 0, purchasedOn: '2026-11-01' }))).filament.id;
  printer = first(s.a.printer);
  channel = first(s.a.channel);
  const p = (await call('POST', '/products', { name: 'Llavero r12', mode: 'value', priceCents: 9000, hours: 1, extrasCents: 0, supplies: [], tracksStock: true,
    filaments: [{ filamentId: fil, grams: 10, minutes: 60 }] })).data;
  pid = p.id;
  pieceCost = p.costCents;
}, 120_000);
afterAll(() => s.h.close());

describe('the average of a shelf (R1–R5)', () => {
  it('R1: pieces counted in enter at the piece cost; the average is the piece cost, as before', async () => {
    expect((await call('POST', `/stock/${pid}/adjust`, { mode: 'count', value: 10, note: 'Conteo' })).status).toBe(200);
    const d = await shelf();
    expect([d.physical, d.avgCostCents, d.costCents]).toEqual([10, pieceCost, pieceCost]);
    balanced(d);
    expect(d.movements[0]).toMatchObject({ kind: 'adjustment', qty: 10, unitCostCents: pieceCost, after: 10, avgCents: pieceCost });
  });

  it('R2: a plate with its real cost enters at it and moves the average to the weighted one', async () => {
    // 20 pieces in 600 min with 150 g: the real cost of each one is lower than the piece's.
    const r = await call('POST', '/print-plates', { on: '2026-12-25', printerId: printer, rows: [{ productId: pid, qty: 20, reason: 'stock' }], real: { minutes: 600, grams: [{ filamentId: fil, grams: 150 }] } });
    expect(r.status).toBe(201);
    const d = await shelf();
    const entry = d.movements.find((m: J) => m.kind === 'print');
    expect(entry.unitCostCents).toBeLessThan(pieceCost);
    expect(d.physical).toBe(30);
    expect(Math.abs(d.avgCostCents - (10 * pieceCost + 20 * entry.unitCostCents) / 30)).toBeLessThanOrEqual(1);
    expect(d.costCents).toBe(pieceCost); // the piece's own cost does not change
    balanced(d);
  });

  it('R3: a sale takes the average as its cost and leaves the average as it was', async () => {
    const before = await shelf();
    const r = await call('POST', '/sales', { on: '2026-12-25', channelId: channel, items: [{ kind: 'piece', productId: pid, qty: 3, priceCents: 9000 }] });
    expect(r.status).toBe(201);
    expect(Math.abs(r.data.items[0].costCents - before.avgCostCents)).toBeLessThanOrEqual(1);
    const d = await shelf();
    expect([d.physical, d.avgCostCents]).toEqual([27, before.avgCostCents]);
    expect(d.movements.find((m: J) => m.kind === 'sale')).toMatchObject({ qty: -3, avgCents: before.avgCostCents });
    balanced(d);
  });

  it('R5: deleting or returning a sale brings the pieces back at the cost they left with; the average does not move', async () => {
    const avg = (await shelf()).avgCostCents;
    const sale = (await call('POST', '/sales', { on: '2026-12-25', channelId: channel, items: [{ kind: 'piece', productId: pid, qty: 2, priceCents: 9000 }] })).data;
    expect((await call('POST', `/sales/${sale.id}/return`, { on: '2026-12-26', restock: true })).status).toBe(200);
    let d = await shelf();
    expect([d.physical, d.avgCostCents]).toEqual([27, avg]);
    expect(d.movements.filter((m: J) => m.kind === 'return').at(-1)).toMatchObject({ qty: 2, unitCostCents: avg });
    const other = (await call('POST', '/sales', { on: '2026-12-25', channelId: channel, items: [{ kind: 'piece', productId: pid, qty: 1, priceCents: 9000 }] })).data;
    expect((await call('DELETE', `/sales/${other.id}`)).status).toBe(204);
    d = await shelf();
    expect([d.physical, d.avgCostCents]).toEqual([27, avg]);
    balanced(d);
  });

  it('an adjustment down leaves at the average and one up enters at it: neither moves it', async () => {
    const avg = (await shelf()).avgCostCents;
    await call('POST', `/stock/${pid}/adjust`, { mode: 'delta', value: -2, note: 'Rota' });
    await call('POST', `/stock/${pid}/adjust`, { mode: 'delta', value: 1, note: 'Apareció' });
    const d = await shelf();
    expect([d.physical, d.avgCostCents]).toEqual([26, avg]);
    balanced(d);
  });

});

describe('an order (R4)', () => {
  it('R4: what an order prints passes through the shelf without touching the average; it keeps its own cost in the order', async () => {
    const avg = (await shelf()).avgCostCents;
    const o = await call('POST', '/orders', { customerId: first(s.a.customer), channelId: channel, createdOn: '2026-12-25', dueOn: '2026-12-30', accepted: true,
      items: [{ kind: 'piece', productId: pid, qty: 30, priceCents: 9000, fromStock: { [pid]: 26 } }] });
    expect(o.status).toBe(201);
    const order = o.data.order ?? o.data;
    const item = order.items[0];
    // 26 from the shelf at the average and 4 printed at the piece's cost.
    expect(item.fromStock).toEqual({ [pid]: 26 });
    expect(Math.abs(item.costCents - (26 * avg + 4 * pieceCost) / 30)).toBeLessThanOrEqual(1);
    expect((await call('POST', `/orders/${order.id}/start-production`, { deductFilament: false, assignments: order.items.map((it: J) => ({ lineItemId: it.id, printerId: printer })) })).status).toBe(200);
    expect((await call('POST', `/orders/${order.id}/ready`)).status).toBe(200);
    let d = await shelf();
    expect(d.avgCostCents).toBe(avg);
    expect((await call('POST', `/orders/${order.id}/deliver`, { on: '2026-12-30' })).status).toBe(200);
    d = await shelf();
    expect([d.physical, d.avgCostCents]).toEqual([0, avg]);
    balanced(d);
  });
});

describe('one transaction', () => {
  it('a plate that fails halfway leaves no movement, no cost and no fixed cost', async () => {
    const before = (await shelf()).movements.length;
    for (const n of [1, 2, 3, 4, 5]) {
      const deps = { ...s.h.deps, db: failOnWrite(s.h.db, n) };
      await expect(logPlate(deps, s.h.A, { on: '2026-12-27', printerId: printer, rows: [{ productId: pid, qty: 5, reason: 'stock' }], real: { minutes: 200, grams: [{ filamentId: fil, grams: 40 }] } } as never)).rejects.toThrow();
    }
    expect((await shelf()).movements.length).toBe(before);
  });

  it('a sale that fails halfway leaves the shelf as it was', async () => {
    await call('POST', `/stock/${pid}/adjust`, { mode: 'count', value: 4 });
    const before = await shelf();
    // The sale, its items and the movement out of the shelf.
    for (const n of [1, 2, 3]) {
      const deps = { ...s.h.deps, db: failOnWrite(s.h.db, n) };
      await expect(createSale(deps, s.h.A, { on: '2026-12-27', channelId: channel, items: [{ kind: 'piece', productId: pid, qty: 1, priceCents: 9000 }] } as never)).rejects.toThrow();
    }
    const d = await shelf();
    expect([d.physical, d.avgCostCents, d.movements.length]).toEqual([before.physical, before.avgCostCents, before.movements.length]);
  });
});

describe('export and import', () => {
  it('another business gets the same costs of every movement, average and value', async () => {
    const file = JSON.parse(JSON.stringify(await exportData(s.h.deps, s.h.A)));
    expect((file.tables.stock_movement as J[]).some((m) => m.unitCostCents !== null && m.unitCostCents !== undefined)).toBe(true);
    await importWorkspace(s.h.deps, s.h.B, new TextEncoder().encode(JSON.stringify(file)), { confirm: true, backupFirst: false });
    const bList = (await call('GET', '/stock?pageSize=100', undefined, B_TOKEN)).data.items as J[];
    const bId = bList.find((x) => x.name === 'Llavero r12')!.productId as string;
    const [a, b] = [await shelf(), await shelf(B_TOKEN, bId)];
    expect([b.physical, b.avgCostCents, b.valueCents, b.movements.map((m: J) => m.unitCostCents)]).toEqual([a.physical, a.avgCostCents, a.valueCents, a.movements.map((m: J) => m.unitCostCents)]);
  });
});
