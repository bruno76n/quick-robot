// Ronda 12 (costo real de existencias) phase C (mejoras/ronda-12.md §2, §7) through HTTP: what the builder reads to sell from Existencias at
// the average (GET /products/options), and an option that is a product, which leaves its shelf at the average: the piece shows it and the
// sale records it.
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
const ids = { base: '', doll: '', plain: '' };
let fil = '';
let printer = '';

beforeAll(async () => {
  s = await seededHarness();
  await call('PATCH', '/settings', { purgePct: 0 });
  fil = (await addSpool(s.h.deps, s.h.A, validSpool({ filament: { material: 'PLA', color: 'Gris r12' }, costCents: 34000, shippingCents: 0, purchasedOn: '2026-11-01' }))).filament.id;
  printer = first(s.a.printer);
  const piece = (name: string, extra: J) => ({ name, mode: 'value', priceCents: 9000, hours: 1, extrasCents: 0, supplies: [], tracksStock: true, filaments: [{ filamentId: fil, grams: 10, minutes: 60 }], ...extra });
  ids.base = (await call('POST', '/products', piece('Base r12', {}))).data.id;
  ids.plain = (await call('POST', '/products', piece('Pieza sin placa r12', {}))).data.id;
  ids.doll = (await call('POST', '/products', piece('Muñeco r12', { optionGroups: [{ name: 'Base', required: false, options: [{ name: 'Con base', kind: 'product', productId: ids.base, priceDeltaCents: 2000 }] }] }))).data.id;
  await call('POST', `/stock/${ids.plain}/adjust`, { mode: 'count', value: 4 });
  // 10 bases from a plate whose real cost is lower than the piece's.
  await call('POST', '/print-plates', { on: '2026-12-25', printerId: printer, rows: [{ productId: ids.base, qty: 10, reason: 'stock' }], real: { minutes: 300, grams: [{ filamentId: fil, grams: 80 }] } });
  await call('POST', '/print-plates', { on: '2026-12-25', printerId: printer, rows: [{ productId: ids.doll, qty: 2, reason: 'stock' }] });
}, 120_000);
afterAll(() => s.h.close());

describe('what the builder reads (GET /products/options)', () => {
  it('a tracked piece brings its average; one counted in before has the piece cost; one without movements none', async () => {
    const items = (await call('GET', '/products/options')).data.items as J[];
    const by = (id: string) => items.find((x) => x.id === id)!;
    const base = (await call('GET', `/stock/${ids.base}`)).data;
    expect(by(ids.base).avgCostCents).toBe(base.avgCostCents);
    expect(by(ids.base).avgCostCents).toBeLessThan(by(ids.base).costCents);
    expect(by(ids.plain).avgCostCents).toBe(by(ids.plain).costCents);
    const fresh = (await call('POST', '/products', { name: 'Nueva r12', mode: 'value', priceCents: 9000, hours: 1, extrasCents: 0, supplies: [], tracksStock: true, filaments: [] })).data.id;
    expect((await call('GET', '/products/options')).data.items.find((x: J) => x.id === fresh)).not.toHaveProperty('avgCostCents');
  });
});

describe('an option that is a product leaves its shelf at the average', () => {
  it('the piece shows it, and a sale with it records it', async () => {
    const avg = (await call('GET', `/stock/${ids.base}`)).data.avgCostCents as number;
    const doll = (await call('GET', `/products/${ids.doll}`)).data;
    expect(doll.optionGroups[0].options[0].costCents).toBe(avg);
    const sale = await call('POST', '/sales', { on: '2026-12-26', channelId: first(s.a.channel), items: [{ kind: 'piece', productId: ids.doll, qty: 1, priceCents: 11000, options: [doll.optionGroups[0].options[0].id] }] });
    expect(sale.status).toBe(201);
    const dollAvg = (await call('GET', `/stock/${ids.doll}`)).data.avgCostCents as number;
    expect(Math.abs(sale.data.totals.costCents - (dollAvg + avg))).toBeLessThanOrEqual(1);
    expect((await call('GET', `/stock/${ids.base}`)).data.avgCostCents).toBe(avg);
  });
});
