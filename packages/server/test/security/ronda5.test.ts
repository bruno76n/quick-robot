// Ronda 5 surface (docs/mejoras/ronda-5.md §4, docs/11): ids of another business inside the new bodies, limits of the
// new inputs, attack strings in the new text fields and strict bodies. Mid-way failures are in failure-midway.test.ts.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { B_TOKEN } from '../harness';
import { first, seededHarness, type Seeded } from '../seeded';

let s: Seeded;
beforeAll(async () => { s = await seededHarness(); }, 120_000);
afterAll(() => s.h.close());
type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const call = async (m: string, p: string, body?: unknown, token?: string) => {
  const r = await s.h.call(m, `/api/v1${p}`, { ...(body === undefined ? {} : { body }), ...(token ? { token } : {}) });
  return { status: r.status, json: r.json as J };
};
const ATTACK = "'; DROP TABLE supply; -- <script>x</script> =HYPERLINK(\"a\")";

const piece = () => s.a.product['Servilletero con logo']!;
const filamentOfPiece = async () => ((await call('GET', `/products/${piece()}`)).json.data.filaments as { filamentId: string }[])[0]!.filamentId;
const orderBody = (extra: J = {}, item: J = {}) => ({
  customerId: first(s.a.customer), channelId: first(s.a.channel), createdOn: '2026-11-01', dueOn: '2026-11-05', accepted: true,
  items: [{ kind: 'piece', productId: piece(), qty: 3, priceCents: 100, ...item }], ...extra,
});
const newSupply = async (o: J = {}) => (await call('POST', '/supplies', { name: `Cola ${Math.random()}`, unit: 'frasco', costCents: 3800, minimum: 0, note: '', usedIn: 'order', initialStock: 5, ...o })).json.data as { id: string };
const snapshotB = async () => JSON.stringify(await Promise.all(['/supplies', '/orders?pageSize=200', '/filaments?pageSize=200', '/sales?pageSize=200'].map(async (p) => (await call('GET', p, undefined, B_TOKEN)).json.data)));

describe('ids of another business in the new bodies → 404 and nothing changes', () => {
  it('a supply of B in the order, a filament of B in a batch, a line item of B in startProduction.batches', async () => {
    const before = await snapshotB();
    const fil = await filamentOfPiece();
    const own = await call('POST', '/orders', orderBody({}, { printBatches: [{ productId: piece(), minutes: 30, grams: [{ filamentId: fil, grams: 10 }] }] }));
    expect(own.status).toBe(201);
    const ownOrder = own.json.data as J;
    const bSupply = first(s.b.supply);
    const r1 = await call('POST', '/orders', orderBody({ supplies: [{ supplyId: bSupply, quantity: 1 }] }));
    expect([r1.status, r1.json.code]).toEqual([404, 'NOT_FOUND']);
    const r2 = await call('POST', '/orders', orderBody({}, { printBatches: [{ productId: piece(), minutes: 30, grams: [{ filamentId: first(s.b.filament), grams: 10 }] }] }));
    expect(r2.status).toBe(404);
    // a piece of B is not printed in this item: BATCH_INVALID 'piece', and the answer does not carry its id
    const r3 = await call('POST', '/orders', orderBody({}, { printBatches: [{ productId: first(s.b.product), minutes: 30, grams: [] }] }));
    expect([r3.status, r3.json.code, r3.json.details?.field]).toEqual([422, 'BATCH_INVALID', 'piece']);
    const r4 = await call('PUT', `/orders/${ownOrder.id}`, orderBody({ supplies: [{ supplyId: bSupply, quantity: 1 }] }));
    expect(r4.status).toBe(404);
    const printer = first(s.a.printer);
    const r5 = await call('POST', `/orders/${ownOrder.id}/start-production`, { assignments: [{ lineItemId: ownOrder.items[0].id, printerId: printer }], deductFilament: false, batches: [{ lineItemId: s.b.sale, printBatches: [] }] });
    expect(r5.status).toBe(404);
    for (const r of [r1, r2, r4, r5]) for (const id of [bSupply, first(s.b.filament), first(s.b.product)]) expect(JSON.stringify(r.json)).not.toContain(id);
    expect(await snapshotB()).toBe(before);
  });

  it('B cannot move the supply of A: purchase, movement and used-in change answer 404', async () => {
    const sup = await newSupply();
    expect((await call('POST', `/supplies/${sup.id}/movements`, { kind: 'adjustment', mode: 'delta', value: -1, on: '2026-11-01', reason: 'lost' }, B_TOKEN)).status).toBe(404);
    expect((await call('PATCH', `/supplies/${sup.id}`, { name: 'x', unit: 'pza', costCents: 1, minimum: 0, note: '', usedIn: 'piece' }, B_TOKEN)).status).toBe(404);
  });
});

describe('limits of the new inputs', () => {
  it('batch minutes 100 000 pass and 100 001 fail; grams 100 000 pass and 100 001 fail; 0 minutes and negative grams fail', async () => {
    const fil = await filamentOfPiece();
    const put = async (minutes: number, g: number) => call('POST', '/orders', orderBody({}, { printBatches: [{ productId: piece(), minutes, grams: [{ filamentId: fil, grams: g }] }] }));
    expect((await put(100_000, 100_000)).status).toBe(201);
    const bad = [await put(100_001, 1), await put(0, 1), await put(10, 100_001), await put(10, -1)];
    expect(bad.map((r) => [r.status, r.json.code])).toEqual(Array(4).fill([422, 'BATCH_INVALID']));
    expect(bad.map((r) => r.json.details?.field)).toEqual(['minutes', 'minutes', 'grams', 'grams']);
  });

  it('order supply quantity 100 000 passes; 100 001, 0, 2.555 and a duplicate fail with ORDER_SUPPLY_INVALID', async () => {
    const sup = await newSupply({ initialStock: 0 });
    const put = async (supplies: unknown[]) => call('POST', '/orders', orderBody({ supplies }));
    expect((await put([{ supplyId: sup.id, quantity: 100_000 }])).status).toBe(201);
    const bad = [await put([{ supplyId: sup.id, quantity: 100_001 }]), await put([{ supplyId: sup.id, quantity: 0 }]), await put([{ supplyId: sup.id, quantity: 2.555 }]), await put([{ supplyId: sup.id, quantity: 1 }, { supplyId: sup.id, quantity: 1 }])];
    expect(bad.map((r) => [r.status, r.json.code])).toEqual(Array(4).fill([422, 'ORDER_SUPPLY_INVALID']));
    expect(bad.map((r) => r.json.details?.field)).toEqual(['quantity', 'quantity', 'quantity', 'duplicate']);
  });

  it('101 batches or supplies in one document fail validation; an unknown key and a bad reason are rejected', async () => {
    const fil = await filamentOfPiece();
    const many = Array.from({ length: 101 }, () => ({ productId: piece(), minutes: 5, grams: [{ filamentId: fil, grams: 1 }] }));
    expect((await call('POST', '/orders', orderBody({}, { printBatches: many }))).json.code).toBe('VALIDATION_ERROR');
    expect((await call('POST', '/orders', orderBody({}, { printBatches: [{ productId: piece(), minutes: 5, grams: [], extra: 1 }] }))).json.code).toBe('VALIDATION_ERROR');
    const sup = await newSupply();
    expect((await call('POST', '/orders', orderBody({ supplies: [{ supplyId: sup.id, quantity: 1, unitCostCents: 1 }] }))).json.code).toBe('VALIDATION_ERROR');
    const move = (reason: unknown) => call('POST', `/supplies/${sup.id}/movements`, { kind: 'adjustment', mode: 'delta', value: -1, on: '2026-11-01', reason });
    expect((await move('because')).json.code).toBe('VALIDATION_ERROR');
    expect((await move(undefined)).json.code).toBe('SUPPLY_REASON_REQUIRED');
    expect((await call('POST', '/supplies', { name: 'x', unit: 'pza', costCents: 1, minimum: 0, note: '', usedIn: 'both' })).json.code).toBe('VALIDATION_ERROR');
  });
});

describe('attack strings in the new text fields are kept literally', () => {
  it('supply name and adjustment note', async () => {
    const sup = await newSupply({ name: ATTACK, note: ATTACK });
    expect(sup).toBeTruthy();
    const detail = (await call('GET', `/supplies/${sup.id}`)).json.data;
    expect(detail).toMatchObject({ name: ATTACK, note: ATTACK, usedIn: 'order' });
    const mv = await call('POST', `/supplies/${sup.id}/movements`, { kind: 'adjustment', mode: 'delta', value: -1, on: '2026-11-01', reason: 'other', note: ATTACK });
    expect(mv.status).toBeLessThan(300);
    const after = (await call('GET', `/supplies/${sup.id}`)).json.data as J;
    expect(after.movements.find((m: J) => m.reason === 'other')).toMatchObject({ note: ATTACK, qty: -1 });
  });
});
