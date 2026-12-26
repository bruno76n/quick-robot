// Ronda 12 (costo real de existencias) phase D (mejoras/ronda-12.md §3) through HTTP: the piece's «Costo real» (Existencias, last plate,
// one alone), the reference cost Productos shows and Inicio's «precio por debajo» attention uses.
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
const ids = { plated: '', never: '', sold: '', counted: '' };
let fil = '';
let printer = '';
const piece = (name: string, priceCents: number) => ({ name, mode: 'value', priceCents, hours: 2, extrasCents: 0, supplies: [], tracksStock: true, filaments: [{ filamentId: fil, grams: 40, minutes: 120 }] });
const belowFloor = async () => ((await call('GET', '/home')).data.attentions as J[]).filter((a) => a.kind === 'price_below_floor').map((a) => a.target.id as string);

beforeAll(async () => {
  s = await seededHarness();
  await call('PATCH', '/settings', { purgePct: 0 });
  fil = (await addSpool(s.h.deps, s.h.A, validSpool({ filament: { material: 'PLA', color: 'Gris r12d' }, costCents: 34000, shippingCents: 0, purchasedOn: '2026-11-01' }))).filament.id;
  printer = first(s.a.printer);
  // A price under one alone's floor that the plate's real cost clears (Inicio's attention).
  const single = (await call('POST', '/products', piece('Sonda r12d', 100))).data;
  const price = Math.round(single.costCents * 0.9);
  await call('DELETE', `/products/${single.id}`);
  ids.plated = (await call('POST', '/products', piece('Llavero placa r12d', price))).data.id;
  ids.sold = (await call('POST', '/products', piece('Llavero vendido r12d', price))).data.id;
  ids.never = (await call('POST', '/products', piece('Nunca impreso r12d', price))).data.id;
  ids.counted = (await call('POST', '/products', piece('Contado r12d', 9000))).data.id;
  await call('POST', `/stock/${ids.counted}/adjust`, { mode: 'count', value: 4 });
  for (const id of [ids.plated, ids.sold]) await call('POST', '/print-plates', { on: '2026-12-20', printerId: printer, rows: [{ productId: id, qty: 20, reason: 'stock' }], real: { minutes: 180, grams: [{ filamentId: fil, grams: 200 }] } });
  const sold = await call('POST', '/sales', { on: '2026-12-21', channelId: first(s.a.channel), items: [{ kind: 'piece', productId: ids.sold, qty: 20, priceCents: price }] });
  expect(sold.status).toBe(201);
}, 120_000);
afterAll(() => s.h.close());

describe('the piece: «Costo real · de lo que ya imprimiste»', () => {
  it('with pieces in Existencias: their average is the reference; the last plate says its date, pieces, grams and time each', async () => {
    const p = (await call('GET', `/products/${ids.plated}`)).data;
    const st = (await call('GET', `/stock/${ids.plated}`)).data;
    expect(p.realCost.stock).toEqual({ pieces: 20, avgCents: st.avgCostCents });
    expect(p.realCost.lastPlate).toMatchObject({ on: '2026-12-20', qty: 20, minutes: 9, grams: 10 });
    expect(p.realCost.lastPlate.costCents).toBe(st.avgCostCents);
    expect(p.realCost.singleCents).toBe(p.costCents);
    expect(p).toMatchObject({ refCostCents: st.avgCostCents, refSource: 'stock' });
    expect(p.refCostCents).toBeLessThan(p.costCents);
  });
  it('without pieces left, the last plate is the reference', async () => {
    const p = (await call('GET', `/products/${ids.sold}`)).data;
    expect(p.realCost.stock).toBeNull();
    expect(p).toMatchObject({ refSource: 'lastPlate', refCostCents: p.realCost.lastPlate.costCents });
  });
  it('a piece never printed, or with pieces only from before (at the piece cost), is as it was', async () => {
    const never = (await call('GET', `/products/${ids.never}`)).data;
    expect(never).not.toHaveProperty('realCost');
    expect(never).not.toHaveProperty('refCostCents');
    const counted = (await call('GET', `/products/${ids.counted}`)).data;
    expect(counted.stock.physical).toBe(4);
    expect(counted).not.toHaveProperty('realCost');
    expect(counted).not.toHaveProperty('refCostCents');
  });
});

describe('Productos and Inicio use the reference cost', () => {
  it('Productos brings the reference cost of a family (and only where it differs)', async () => {
    const items = (await call('GET', '/products?pageSize=100')).data.items as J[];
    const by = (id: string) => items.find((x) => x.id === id)!;
    const p = (await call('GET', `/products/${ids.plated}`)).data;
    expect(by(ids.plated)).toMatchObject({ refCostCents: p.refCostCents, refSource: 'stock' });
    expect(by(ids.never)).not.toHaveProperty('refCostCents');
    expect(by(ids.counted)).not.toHaveProperty('refCostCents');
  });
  it('«precio por debajo»: a price under one alone\'s floor but over the real cost\'s is not an attention; never printed, it is', async () => {
    const ids2 = await belowFloor();
    expect(ids2).toContain(ids.never);
    expect(ids2).not.toContain(ids.plated);
    expect(ids2).not.toContain(ids.sold);
  });
});

describe('a plate\'s real cost counts the piece\'s supplies (review of phase F)', () => {
  it('the same piece with a $2.00 ring enters Existencias and «Última placa» at least $2.00 dearer, as one alone does', async () => {
    const ring = (await call('POST', '/supplies', { name: 'Argolla r12d', unit: 'pza', costCents: 200, minimum: 0, note: '', initialStock: 100 })).data.id as string;
    const bare = (await call('POST', '/products', piece('Sin argolla r12d', 3000))).data;
    const ringed = (await call('POST', '/products', { ...piece('Con argolla r12d', 3000), supplies: [{ supplyId: ring, qty: 1 }] })).data;
    for (const id of [bare.id, ringed.id]) await call('POST', '/print-plates', { on: '2026-12-22', printerId: printer, rows: [{ productId: id, qty: 10, reason: 'stock' }], real: { minutes: 100, grams: [{ filamentId: fil, grams: 100 }] } });
    const avg = async (id: string) => (await call('GET', `/stock/${id}`)).data.avgCostCents as number;
    const single = ringed.costCents - bare.costCents;
    expect(single).toBeGreaterThanOrEqual(200);
    expect(await avg(ringed.id) - await avg(bare.id)).toBe(single);
    expect((await call('GET', `/products/${ringed.id}`)).data.realCost.lastPlate.costCents - (await call('GET', `/products/${bare.id}`)).data.realCost.lastPlate.costCents).toBe(single);
  });
});
