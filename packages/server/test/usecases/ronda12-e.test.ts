// Ronda 12 (costo real de existencias) phase E (mejoras/ronda-12.md §4, case R7) through HTTP: the piece brings its last plate for «Usar lo
// de la última placa»; a piece in parts uses the last of each part and, if one is missing, has none; the batch filled with it costs what the
// plate gave each piece.
import { batchFromLastPlate } from '@app/core';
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
const ids = { plated: '', parts: '', half: '', never: '' };
let negro = '';
let blanco = '';
let printer = '';

beforeAll(async () => {
  s = await seededHarness();
  await call('PATCH', '/settings', { purgePct: 0 });
  const spool = async (color: string) => (await addSpool(s.h.deps, s.h.A, validSpool({ filament: { material: 'PLA', color }, costCents: 32000, shippingCents: 0, purchasedOn: '2026-11-01' }))).filament.id;
  negro = await spool('Negro r12e');
  blanco = await spool('Blanco r12e');
  printer = first(s.a.printer);
  const piece = (name: string) => ({ name, mode: 'value', priceCents: 3000, hours: 100 / 60, extrasCents: 0, supplies: [], tracksStock: true, printerId: printer, filaments: [{ filamentId: negro, grams: 45 }, { filamentId: blanco, grams: 25 }] });
  for (const k of ['plated', 'parts', 'half', 'never'] as const) ids[k] = (await call('POST', '/products', piece(`Llavero ${k} r12e`))).data.id;
  const plate = (rows: J[], minutes: number, grams: J[]) => call('POST', '/print-plates', { on: '2026-12-12', printerId: printer, rows, real: { minutes, grams } });
  // R7: 20 pieces, 3 h and 200 g in all.
  expect((await plate([{ productId: ids.plated, qty: 20, reason: 'stock' }], 180, [{ filamentId: negro, grams: 130 }, { filamentId: blanco, grams: 70 }])).status).toBe(201);
  // In parts: 10 black parts in 60 min with 90 g, then 10 white ones in 40 min with 50 g.
  expect((await plate([{ productId: ids.parts, partSlot: 0, qty: 10, reason: 'stock' }], 60, [{ filamentId: negro, grams: 90 }])).status).toBe(201);
  expect((await plate([{ productId: ids.parts, partSlot: 1, qty: 10, reason: 'stock' }], 40, [{ filamentId: blanco, grams: 50 }])).status).toBe(201);
  expect((await plate([{ productId: ids.half, partSlot: 0, qty: 10, reason: 'stock' }], 60, [{ filamentId: negro, grams: 90 }])).status).toBe(201);
}, 120_000);
afterAll(() => s.h.close());

describe('the piece brings its last plate (GET /products/:id › lastPrint)', () => {
  it('R7: 20 pieces, 3 h, 130 g black and 70 g white; filling a batch of 20 gives the same, of 10 half', async () => {
    const p = (await call('GET', `/products/${ids.plated}`)).data;
    expect(p.lastPrint).toEqual({ on: '2026-12-12', qty: 20, minutes: 180, grams: [130, 70], parts: false });
    const g = { [negro]: 130, [blanco]: 70 };
    expect(batchFromLastPlate({ qty: 20, minutes: 180, grams: g }, 20)).toEqual({ n: 20, minutes: 180, grams: g });
    expect(batchFromLastPlate({ qty: 20, minutes: 180, grams: g }, 10)).toEqual({ n: 10, minutes: 90, grams: { [negro]: 65, [blanco]: 35 } });
  });
  it('a piece printed in parts adds the last of each part, per piece; with a part missing, or never printed, there is none', async () => {
    expect((await call('GET', `/products/${ids.parts}`)).data.lastPrint).toEqual({ on: '2026-12-12', qty: 1, minutes: 10, grams: [9, 5], parts: true });
    expect((await call('GET', `/products/${ids.half}`)).data).not.toHaveProperty('lastPrint');
    expect((await call('GET', `/products/${ids.never}`)).data).not.toHaveProperty('lastPrint');
  });
  it('an order of 20 with the batch filled from it costs, per piece, what the plate gave each piece', async () => {
    const p = (await call('GET', `/products/${ids.plated}`)).data;
    const b = batchFromLastPlate({ qty: p.lastPrint.qty, minutes: p.lastPrint.minutes, grams: { [negro]: p.lastPrint.grams[0], [blanco]: p.lastPrint.grams[1] } }, 20);
    const o = await call('POST', '/orders', {
      customerId: first(s.a.customer), channelId: first(s.a.channel), createdOn: '2026-12-25', dueOn: '2026-12-30', accepted: true,
      items: [{ kind: 'piece', productId: ids.never, qty: 20, priceCents: 3000, fromStock: { [ids.never]: 0 }, printBatches: [{ productId: ids.never, minutes: b.minutes, grams: Object.entries(b.grams).map(([filamentId, grams]) => ({ filamentId, grams })) }] }],
    });
    expect(o.status).toBe(201);
    // The same piece's numbers: the batch of 20 costs what the plate gave each one (the same formula, ronda 5).
    expect(Math.abs(o.data.items[0].costCents - p.realCost.lastPlate.costCents)).toBeLessThanOrEqual(1);
  });
});
