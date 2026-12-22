// Ronda 11 phase F: what the closing review found. Changing an item of an order (the body of «Cambiar filamento») keeps its options and
// their pieces; a variant saved from a plate keeps groups of several picks and options of products; restoring a piece brings back the
// product its option uses; a required group «elige 3» without repeats needs three options.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addSpool } from '../../src/usecases/add-spool';
import { variantInputOf } from '../../src/usecases/products';
import { getProduct } from '@app/db';
import { validSpool } from '../harness';
import { first, seededHarness, type Seeded } from '../seeded';

let s: Seeded;
type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const call = async (m: string, p: string, body?: unknown) => {
  const r = await s.h.call(m, `/api/v1${p}`, body === undefined ? {} : { body });
  return { status: r.status, data: (r.json as J)?.data as J, code: (r.json as J)?.code as string };
};
const ids = { base: '', muneco: '', tecla: '', llavero: '' };
let white = '';
let black = '';
const piece = (name: string, extra: J) => ({ name, mode: 'value', priceCents: 8000, hours: 1, extrasCents: 0, filaments: [], supplies: [], tracksStock: true, ...extra });

beforeAll(async () => {
  s = await seededHarness();
  const spool = async (color: string) => (await addSpool(s.h.deps, s.h.A, validSpool({ filament: { material: 'PLA', color }, costCents: 34000, shippingCents: 0, purchasedOn: '2026-11-01' }))).filament.id;
  white = await spool('Blanco nieve');
  black = await spool('Negro carbón');
  ids.base = (await call('POST', '/products', piece('Base de muñeco', { priceCents: 3000, filaments: [{ filamentId: black, grams: 20 }] }))).data.id;
  ids.muneco = (await call('POST', '/products', piece('Muñeco', {
    filaments: [{ filamentId: white, grams: 40 }],
    optionGroups: [{ name: 'Base', required: false, options: [{ name: 'Con base', kind: 'product', productId: ids.base, priceDeltaCents: 2000 }] }],
  }))).data.id;
  ids.tecla = (await call('POST', '/products', piece('Tecla', { priceCents: 500, hours: 0.25, filaments: [{ filamentId: white, grams: 2 }, { filamentId: black, grams: 0.3 }] }))).data.id;
  ids.llavero = (await call('POST', '/products', piece('Llavero de teclas', {
    priceCents: 7900, filaments: [{ filamentId: white, grams: 10 }],
    optionGroups: [{ name: 'Teclas', required: true, pickCount: 3, allowRepeat: true, options: [
      { name: 'Letra negra', kind: 'product', productId: ids.tecla, priceDeltaCents: 0 },
      { name: 'Letra blanca', kind: 'product', productId: ids.tecla, filKey: `1:${white}`, units: 2, priceDeltaCents: 0 },
    ] }],
  }))).data.id;
}, 120_000);
afterAll(() => s.h.close());

describe('ronda 11 · closing review', () => {
  it('«Cambiar filamento» of an accepted order: the item keeps its options and the base stays an option piece', async () => {
    const conBase = (await call('GET', `/products/${ids.muneco}`)).data.optionGroups[0].options[0].id as string;
    const o = await call('POST', '/orders', { customerId: first(s.a.customer), channelId: first(s.a.channel), createdOn: '2026-12-22', dueOn: '2026-12-30', accepted: true, items: [{ kind: 'piece', productId: ids.muneco, qty: 2, priceCents: 10000, options: [conBase] }] });
    expect(o.status).toBe(201);
    const before = (await call('GET', `/orders/${o.data.id}`)).data;
    const item = before.items.find((x: J) => !x.optionOf);
    // The body of ItemFilament.tsx: the order as it is, without the option pieces, with the options of each item and a new price.
    const items = before.items.filter((x: J) => !x.optionOf).map((x: J) => ({ kind: x.kind, productId: x.productId, qty: x.qty, priceCents: 9500, options: x.options.map((p: J) => p.optionId) }));
    const up = await call('PUT', `/orders/${o.data.id}`, { customerId: before.customerId, channelId: before.channelId, createdOn: before.createdOn, dueOn: before.dueOn, note: before.note, items });
    expect(up.status).toBe(200);
    const after = (await call('GET', `/orders/${o.data.id}`)).data;
    expect(after.items).toHaveLength(2);
    const main = after.items.find((x: J) => !x.optionOf);
    expect([main.listCents, main.costCents, main.options.map((x: J) => x.name)]).toEqual([item.listCents, item.costCents, ['Con base']]);
    expect(after.items.filter((x: J) => x.optionOf).map((x: J) => [x.productId, x.qty, x.priceCents])).toEqual([[ids.base, 2, 0]]);
  });

  it('a variant saved from a plate keeps «elige 3, se pueden repetir» and the options of products', async () => {
    const input = variantInputOf((await getProduct(s.h.deps.db, s.h.A, ids.llavero))!, [{ filamentId: black, grams: 10 }], 'Negro');
    expect(input.optionGroups).toEqual([{ name: 'Teclas', required: true, pickCount: 3, allowRepeat: true, options: [
      { name: 'Letra negra', hex: null, kind: 'product', productId: ids.tecla, priceDeltaCents: 0 },
      { name: 'Letra blanca', hex: null, kind: 'product', productId: ids.tecla, filKey: `1:${white}`, units: 2, priceDeltaCents: 0 },
    ] }]);
  });

  it('restoring a piece brings back the product its option uses', async () => {
    const m = (await call('POST', '/products', piece('Muñeco 2', { filaments: [{ filamentId: white, grams: 40 }],
      optionGroups: [{ name: 'Base', required: false, options: [{ name: 'Con base', kind: 'product', productId: ids.base, priceDeltaCents: 2000 }] }] }))).data.id as string;
    const base2 = (await call('POST', '/products', piece('Base 2', { priceCents: 3000, filaments: [{ filamentId: black, grams: 20 }] }))).data.id as string;
    await call('PUT', `/products/${m}`, piece('Muñeco 2', { filaments: [{ filamentId: white, grams: 40 }],
      optionGroups: [{ name: 'Base', required: false, options: [{ name: 'Con base', kind: 'product', productId: base2, priceDeltaCents: 2000 }] }] }));
    expect((await call('DELETE', `/products/${base2}`)).code).toBe('PRODUCT_USED_AS_OPTION');
    expect((await call('DELETE', `/products/${m}`)).status).toBe(204);
    expect((await call('DELETE', `/products/${base2}`)).status).toBe(204);
    expect((await call('POST', `/products/${m}/restore`)).status).toBe(200);
    expect((await call('GET', `/products/${base2}`)).status).toBe(200);
  });

  it('a required group «elige 3» without repeats and two options is refused; with repeats or optional it is fine', async () => {
    const group = (extra: J) => ({ name: 'Teclas', options: [{ name: 'A', priceDeltaCents: 0 }, { name: 'B', priceDeltaCents: 0 }], pickCount: 3, ...extra });
    expect((await call('POST', '/products', piece('X1', { optionGroups: [group({ required: true })] }))).status).toBe(422);
    expect((await call('POST', '/products', piece('X2', { optionGroups: [group({ required: true, allowRepeat: true })] }))).status).toBe(201);
    expect((await call('POST', '/products', piece('X3', { optionGroups: [group({ required: false })] }))).status).toBe(201);
  });
});
