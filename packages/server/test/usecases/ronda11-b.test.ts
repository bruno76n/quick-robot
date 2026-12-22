// Ronda 11 phase B (mejoras/ronda-11.md §2, §3, §5, §6) through HTTP: an option that uses a product of Existencias (cases M1, M2), groups
// of several picks with repeats (L1, L2), what an order reserves and prints for its options, what cannot be done (a product as its own
// option, deleting a product that is an option) and export and import of all of it.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addSpool } from '../../src/usecases/add-spool';
import { exportData, importWorkspace } from '../../src/usecases/workspace-data';
import { B_TOKEN, validSpool } from '../harness';
import { first, seededHarness, type Seeded } from '../seeded';

let s: Seeded;
type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const call = async (m: string, p: string, body?: unknown, token?: string) => {
  const r = await s.h.call(m, `/api/v1${p}`, { ...(body === undefined ? {} : { body }), ...(token ? { token } : {}) });
  return { status: r.status, data: (r.json as J)?.data as J, code: (r.json as J)?.code as string, details: (r.json as J)?.details as J, warnings: (r.json as J)?.warnings as J[] | undefined };
};
const fil = { white: '', black: '', yellow: '' };
let printer = '';
const ids = { base: '', muneco: '', tecla: '', llavero: '' };
const sup = { color: '', cadenita: '' };
const piece = (name: string, extra: J) => ({ name, mode: 'value', priceCents: 8000, hours: 1, extrasCents: 0, filaments: [], supplies: [], tracksStock: true, ...extra });
const shelf = async (id: string, filKey = '') => {
  const d = (await call('GET', `/stock/${id}${filKey ? `?filKey=${encodeURIComponent(filKey)}` : ''}`)).data;
  return d.physical as number;
};
const setShelf = (id: string, value: number, filKey?: string) => call('POST', `/stock/${id}/adjust`, { mode: 'count', value, ...(filKey ? { filKey } : {}) });
const detail = async (id: string) => (await call('GET', `/products/${id}`)).data;
const optionId = async (productId: string, name: string) => ((await detail(productId)).optionGroups as J[]).flatMap((g) => g.options).find((o: J) => o.name === name).id as string;
const sale = (items: J[]) => call('POST', '/sales', { on: '2026-12-22', channelId: first(s.a.channel), items });
const muneco = (qty: number, priceCents: number, options: unknown[]) => ({ kind: 'piece', productId: ids.muneco, qty, priceCents, options });

beforeAll(async () => {
  s = await seededHarness();
  await call('PATCH', '/settings', { purgePct: 0 });
  const spool = async (color: string) => (await addSpool(s.h.deps, s.h.A, validSpool({ filament: { material: 'PLA', color }, costCents: 34000, shippingCents: 0, purchasedOn: '2026-11-01' }))).filament.id;
  fil.white = await spool('Blanco nieve');
  fil.black = await spool('Negro carbón');
  fil.yellow = await spool('Amarillo sol');
  printer = first(s.a.printer);
  const supply = async (name: string, costCents: number, initialStock: number) => (await call('POST', '/supplies', { name, unit: 'pza', costCents, minimum: 0, note: '', initialStock, usedIn: 'piece' })).data.id as string;
  sup.color = await supply('Llavero de color', 300, 20);
  sup.cadenita = await supply('Llavero de cadenita', 500, 20);
  ids.base = (await call('POST', '/products', piece('Base de muñeco', { priceCents: 3000, filaments: [{ filamentId: fil.black, grams: 20 }] }))).data.id;
  ids.muneco = (await call('POST', '/products', piece('Muñeco', {
    filaments: [{ filamentId: fil.white, grams: 40 }],
    optionGroups: [{ name: 'Base', required: false, options: [{ name: 'Con base', kind: 'product', productId: ids.base, priceDeltaCents: 2000 }] }],
  }))).data.id;
  ids.tecla = (await call('POST', '/products', piece('Tecla', { priceCents: 500, hours: 0.25, filaments: [{ filamentId: fil.white, grams: 2 }, { filamentId: fil.black, grams: 0.3 }] }))).data.id;
  ids.llavero = (await call('POST', '/products', piece('Llavero de teclas', {
    priceCents: 7900, filaments: [{ filamentId: fil.white, grams: 10 }],
    optionGroups: [
      { name: 'Llaveros', required: true, options: [{ name: 'De color', supplyId: sup.color, priceDeltaCents: 0 }, { name: 'De cadenita', supplyId: sup.cadenita, priceDeltaCents: 0 }] },
      { name: 'Teclas', required: true, pickCount: 3, allowRepeat: true, options: [
        { name: 'Letra negra', kind: 'product', productId: ids.tecla, priceDeltaCents: 0 },
        { name: 'Letra amarilla', kind: 'product', productId: ids.tecla, filKey: `1:${fil.yellow}`, priceDeltaCents: 0 },
      ] },
    ],
  }))).data.id;
}, 120_000);
afterAll(() => s.h.close());

describe('the piece with an option of a product (§2, §6)', () => {
  it('the option costs a piece of the product, says what it uses and how many are free; the range is «con base»', async () => {
    await setShelf(ids.base, 10);
    const base = await detail(ids.base);
    const m = await detail(ids.muneco);
    const o = m.optionGroups[0].options[0];
    expect([o.kind, o.productId, o.productName, o.costCents, o.available, o.supplyId, o.typedCostCents]).toEqual(['product', ids.base, 'Base de muñeco', base.costCents, 10, null, null]);
    expect(m.optionGroups[0].pickCount).toBeUndefined();
    expect(m.optionRange.maxCostCents - m.optionRange.minCostCents).toBe(base.costCents);
  });

  it('a group of several says how many and whether they repeat; an option in another filament keeps its shelf', async () => {
    const l = await detail(ids.llavero);
    expect([l.optionGroups[1].pickCount, l.optionGroups[1].allowRepeat]).toEqual([3, true]);
    expect(l.optionGroups[1].options.map((o: J) => [o.name, o.filKey, o.filaments.map((f: J) => f.filamentId)]))
      .toEqual([['Letra negra', '', [fil.white, fil.black]], ['Letra amarilla', `1:${fil.yellow}`, [fil.white, fil.yellow]]]);
  });

  it('a product cannot be its own option, nor of a piece it has as option; a filament the product does not change is refused', async () => {
    const self = await call('PUT', `/products/${ids.base}`, piece('Base de muñeco', { priceCents: 3000, filaments: [{ filamentId: fil.black, grams: 20 }], optionGroups: [{ name: 'X', required: false, options: [{ name: 'Y', kind: 'product', productId: ids.base, priceDeltaCents: 0 }] }] }));
    expect([self.status, self.code]).toEqual([422, 'VALIDATION_ERROR']);
    const cycle = await call('PUT', `/products/${ids.tecla}`, piece('Tecla', { priceCents: 500, hours: 0.25, filaments: [{ filamentId: fil.white, grams: 2 }, { filamentId: fil.black, grams: 0.3 }], optionGroups: [{ name: 'X', required: false, options: [{ name: 'Y', kind: 'product', productId: ids.llavero, priceDeltaCents: 0 }] }] }));
    expect([cycle.status, cycle.code]).toEqual([422, 'VALIDATION_ERROR']);
    const same = await call('POST', '/products', piece('Otra', { optionGroups: [{ name: 'X', required: false, options: [{ name: 'Y', kind: 'product', productId: ids.tecla, filKey: `1:${fil.black}`, priceDeltaCents: 0 }] }] }));
    expect([same.status, same.code]).toEqual([422, 'VALIDATION_ERROR']);
    const noProduct = await call('POST', '/products', piece('Otra', { optionGroups: [{ name: 'X', required: false, options: [{ name: 'Y', kind: 'product', priceDeltaCents: 0 }] }] }));
    expect([noProduct.status, noProduct.code]).toEqual([422, 'VALIDATION_ERROR']);
  });

  it('deleting a product that is an option of another piece is refused (PRODUCT_USED_AS_OPTION)', async () => {
    const r = await call('DELETE', `/products/${ids.base}`);
    expect([r.status, r.code, r.details]).toEqual([409, 'PRODUCT_USED_AS_OPTION', { name: 'Base de muñeco', usedIn: 'Muñeco' }]);
  });

  it('a product of another business is 404', async () => {
    const bBase = (await call('POST', '/products', piece('Base ajena', {}), B_TOKEN)).data.id as string;
    const r = await call('POST', '/products', piece('Otra', { optionGroups: [{ name: 'X', required: false, options: [{ name: 'Y', kind: 'product', productId: bBase, priceDeltaCents: 0 }] }] }));
    expect(r.status).toBe(404);
  });
});

describe('selling (cases M1, M2, L1, L2)', () => {
  it('case M2: 4 with base and 3 bases is refused and nothing moves; a line of bases counts with the options', async () => {
    await setShelf(ids.muneco, 10);
    await setShelf(ids.base, 3);
    const conBase = await optionId(ids.muneco, 'Con base');
    const r = await sale([muneco(4, 10000, [conBase])]);
    expect([r.status, r.code, r.details]).toEqual([422, 'OPTION_OUT_OF_STOCK', { optionId: conBase, option: 'Con base', available: 3 }]);
    const both = await sale([muneco(2, 10000, [conBase]), { kind: 'piece', productId: ids.base, qty: 2, priceCents: 3000 }]);
    expect([both.status, both.code, both.details]).toEqual([422, 'OPTION_OUT_OF_STOCK', { optionId: conBase, option: 'Con base', available: 1 }]);
    expect([await shelf(ids.muneco), await shelf(ids.base)]).toEqual([10, 3]);
  });

  it('case M1: 7 with base and 3 without: $940, cost 10 muñecos + 7 bases; 0 muñecos and 3 bases left; deleting gives them back', async () => {
    await setShelf(ids.base, 10);
    const cost = { m: (await detail(ids.muneco)).costCents as number, b: (await detail(ids.base)).costCents as number };
    const conBase = await optionId(ids.muneco, 'Con base');
    const r = await sale([muneco(7, 10000, [conBase]), muneco(3, 8000, [])]);
    expect(r.status).toBe(201);
    expect(r.data.totals.grossCents).toBe(94000);
    expect(Math.abs(r.data.totals.costCents - (10 * cost.m + 7 * cost.b))).toBeLessThanOrEqual(5);
    expect(r.data.items[0].options).toEqual([expect.objectContaining({ name: 'Con base', count: 1, kind: 'product', productId: ids.base, filKey: '', units: 1, priceDeltaCents: 2000 })]);
    expect([await shelf(ids.muneco), await shelf(ids.base)]).toEqual([0, 3]);
    const moves = (await call('GET', `/stock/${ids.base}`)).data.movements as J[];
    expect(moves.some((m) => m.kind === 'option' && m.qty === -7)).toBe(true);
    expect((await call('DELETE', `/sales/${r.data.id}`)).status).toBe(204);
    expect([await shelf(ids.muneco), await shelf(ids.base)]).toEqual([10, 10]);
    expect((await call('POST', `/sales/${r.data.id}/restore`)).status).toBe(200);
    expect([await shelf(ids.muneco), await shelf(ids.base)]).toEqual([0, 3]);
    // Reportes (phase D): 10 muñecos sold; the 7 bases are «usadas en opciones», not sales of the base.
    const rep = (await call('GET', '/reports?from=2026-12-22&to=2026-12-22')).data;
    expect([(rep.topProducts as J[]).find((x) => x.productId === ids.muneco)?.qty, (rep.topProducts as J[]).some((x) => x.productId === ids.base)]).toEqual([10, false]);
    expect(rep.usedInOptions).toEqual([{ productId: ids.base, name: 'Base de muñeco', qty: 7 }]);
    expect((await call('POST', `/sales/${r.data.id}/return`, { on: '2026-12-22', restock: true })).status).toBe(200);
    expect([await shelf(ids.muneco), await shelf(ids.base)]).toEqual([10, 10]);
    expect((await call('GET', '/reports?from=2026-12-22&to=2026-12-22')).data.usedInOptions).toBeUndefined();
  });

  it('case L1: 1 with cadenita, 2 black and 1 yellow: cost = piece + 5.00 + 3 teclas; each tecla leaves its own filament', async () => {
    await setShelf(ids.llavero, 5);
    await setShelf(ids.tecla, 10);
    await setShelf(ids.tecla, 10, `1:${fil.yellow}`);
    const l = await detail(ids.llavero);
    const teclas = l.optionGroups[1].options as J[];
    const [negra, amarilla] = teclas.map((o) => o.id as string) as [string, string];
    const r = await sale([{ kind: 'piece', productId: ids.llavero, qty: 1, priceCents: 7900, options: [await optionId(ids.llavero, 'De cadenita'), { optionId: negra, count: 2 }, { optionId: amarilla, count: 1 }] }]);
    expect(r.status).toBe(201);
    expect(Math.abs(r.data.items[0].costCents - (l.costCents + 500 + 2 * teclas[0]!.costCents + teclas[1]!.costCents))).toBeLessThanOrEqual(1);
    expect(r.data.items[0].options.map((o: J) => [o.name, o.count])).toEqual([['De cadenita', 1], ['Letra negra', 2], ['Letra amarilla', 1]]);
    expect([await shelf(ids.tecla), await shelf(ids.tecla, `1:${fil.yellow}`), await shelf(ids.llavero)]).toEqual([8, 9, 4]);
  });

  it('case L2: 2 teclas is OPTION_PICK_COUNT; without repeats «2 negras» is OPTION_NO_REPEAT; nothing moves', async () => {
    const l = await detail(ids.llavero);
    const [negra, amarilla] = (l.optionGroups[1].options as J[]).map((o) => o.id as string) as [string, string];
    const color = await optionId(ids.llavero, 'De color');
    const two = await sale([{ kind: 'piece', productId: ids.llavero, qty: 1, priceCents: 7900, options: [color, { optionId: negra, count: 1 }, { optionId: amarilla, count: 1 }] }]);
    expect([two.status, two.code, two.details]).toEqual([422, 'OPTION_PICK_COUNT', { productId: ids.llavero, group: 'Teclas', pickCount: 3, picked: 2 }]);
    const groups = l.optionGroups.map((g: J) => ({ id: g.id, name: g.name, required: g.required, ...(g.pickCount ? { pickCount: g.pickCount } : {}), allowRepeat: false, options: g.options.map((o: J) => ({ id: o.id, name: o.name, priceDeltaCents: o.priceDeltaCents, ...(o.kind === 'product' ? { kind: 'product', productId: o.productId, filKey: o.filKey } : { supplyId: o.supplyId }) })) }));
    // Without repeats «elige 3» needs three options (phase F): a third tecla.
    groups[1].options.push({ name: 'Letra roja', priceDeltaCents: 0 });
    expect((await call('PUT', `/products/${ids.llavero}`, piece('Llavero de teclas', { priceCents: 7900, filaments: [{ filamentId: fil.white, grams: 10 }], optionGroups: groups }))).status).toBe(200);
    const twice = await sale([{ kind: 'piece', productId: ids.llavero, qty: 1, priceCents: 7900, options: [color, { optionId: negra, count: 2 }, amarilla] }]);
    expect([twice.status, twice.code, twice.details]).toEqual([422, 'OPTION_NO_REPEAT', { productId: ids.llavero, group: 'Teclas', option: 'Letra negra' }]);
    expect([await shelf(ids.tecla), await shelf(ids.llavero)]).toEqual([8, 4]);
  });
});

describe('an order reserves and prints what its options use (case M2, §6)', () => {
  it('100 with base, 10 muñecos and 3 bases free: reserves 10 and 3, prints 90 and 97; delivered, the sale has only the muñecos', async () => {
    await setShelf(ids.muneco, 10);
    await setShelf(ids.base, 3);
    const conBase = await optionId(ids.muneco, 'Con base');
    const o = await call('POST', '/orders', { customerId: first(s.a.customer), channelId: first(s.a.channel), createdOn: '2026-12-22', dueOn: '2026-12-30', accepted: true, items: [{ ...muneco(100, 10000, [conBase]), fromStock: { [ids.muneco]: 100 } }] });
    expect(o.status).toBe(201);
    const order = (o.data.order ?? o.data) as J;
    expect(order.items.map((it: J) => [it.name, it.qty, it.priceCents, it.costCents === 0, it.fromStock, it.toPrint, it.optionOf ?? null]))
      .toEqual([['Muñeco', 100, 10000, false, { [ids.muneco]: 10 }, 90, null], ['Base de muñeco', 100, 0, true, { [ids.base]: 3 }, 97, order.items[0].id]]);
    expect(order.totals.totalCents).toBe(1_000_000);
    expect([await shelf(ids.muneco), await shelf(ids.base)]).toEqual([10, 3]);
    const start = await call('POST', `/orders/${order.id}/start-production`, { deductFilament: false, assignments: order.items.map((it: J) => ({ lineItemId: it.id, printerId: printer })) });
    expect(start.status).toBe(200);
    expect((await call('POST', `/orders/${order.id}/ready`)).status).toBe(200);
    const d = await call('POST', `/orders/${order.id}/deliver`, { on: '2026-12-30' });
    expect(d.status).toBe(200);
    const saleId = d.data.saleId as string;
    const sold = (await call('GET', `/sales/${saleId}`)).data;
    expect(sold.items.map((it: J) => [it.name, it.qty, it.options?.[0]?.name])).toEqual([['Muñeco', 100, 'Con base']]);
    expect([await shelf(ids.muneco), await shelf(ids.base)]).toEqual([0, 0]);
  });

  it('an order of muñecos without base is the same as before: no other items', async () => {
    const o = await call('POST', '/orders', { customerId: first(s.a.customer), channelId: first(s.a.channel), createdOn: '2026-12-22', dueOn: '2026-12-30', accepted: false, items: [muneco(2, 8000, [])] });
    expect(o.status, JSON.stringify(o.details)).toBe(201);
    expect(((o.data.order ?? o.data) as J).items.length).toBe(1);
  });
});

describe('export and import keep options of products (§5)', () => {
  it('another business gets the same options with its own product ids, filaments and frozen picks', async () => {
    const file = JSON.parse(JSON.stringify(await exportData(s.h.deps, s.h.A)));
    await importWorkspace(s.h.deps, s.h.B, new TextEncoder().encode(JSON.stringify(file)), { confirm: true, backupFirst: false });
    const bList = (await call('GET', '/products/options', undefined, B_TOKEN)).data.items as J[];
    const bId = (name: string) => bList.find((p) => p.name === name)!.id as string;
    const bLlavero = (await call('GET', `/products/${bId('Llavero de teclas')}`, undefined, B_TOKEN)).data;
    const aLlavero = await detail(ids.llavero);
    const view = (l: J) => l.optionGroups.map((g: J) => [g.pickCount, g.allowRepeat, g.options.map((o: J) => [o.name, o.kind, o.productName, o.costCents, o.available])]);
    expect(view(bLlavero)).toEqual(view(aLlavero));
    expect(bLlavero.optionGroups[1].options[0].productId).toBe(bId('Tecla'));
    expect(bLlavero.optionGroups[1].options[1].filKey).not.toBe(aLlavero.optionGroups[1].options[1].filKey);
  });

  it('a file with an option of an unknown product is refused before anything is written', async () => {
    const file = JSON.parse(JSON.stringify(await exportData(s.h.deps, s.h.A)));
    const opt = (file.tables.product_option as J[]).find((o) => o.kind === 'product')!;
    opt.productId = '0190ffff-0000-7000-8000-000000000001';
    await expect(importWorkspace(s.h.deps, s.h.B, new TextEncoder().encode(JSON.stringify(file)), { confirm: true, backupFirst: false })).rejects.toMatchObject({ code: 'IMPORT_INVALID_FILE' });
  });
});
