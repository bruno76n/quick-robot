// Ronda 10 phase B (mejoras/ronda-10.md §3–4, §7) through HTTP: a print, a sale and an order in another filament; Existencias per
// filament; adjusting a shelf; «Guardar también como variante» in one transaction; «Ya tienes la variante»; densities; export and import.
import { listProducts } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addSpool } from '../../src/usecases/add-spool';
import { logPrintRun } from '../../src/usecases/sell/production';
import { exportData, importWorkspace } from '../../src/usecases/workspace-data';
import { failOnWrite, validSpool } from '../harness';
import { first, seededHarness, type Seeded } from '../seeded';

let s: Seeded;
type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const call = async (m: string, p: string, body?: unknown, token?: string) => {
  const r = await s.h.call(m, `/api/v1${p}`, { ...(body === undefined ? {} : { body }), ...(token ? { token } : {}) });
  return { status: r.status, data: (r.json as J)?.data as J, code: (r.json as J)?.code as string, details: (r.json as J)?.details as J, warnings: (r.json as J)?.warnings as J[] | undefined };
};
const fil = { plaVerde: '', petgBlanco: '', plaBlanco: '' };
let croc = '';
let crocPetg = ''; // the same piece written with PETG Blanco 51.2 g: what the cocodrilo costs in it
const spoolLeft = async (filamentId: string) => (await call('GET', `/filaments/${filamentId}`)).data.remainingGrams as number;
const petgKey = () => `0:${fil.petgBlanco}`;
const stock = async (filKey = '') => (await call('GET', `/stock/${croc}${filKey ? `?filKey=${filKey}` : ''}`)).data;
const crocItem = (qty: number, extra: J = {}) => ({ kind: 'piece', productId: croc, qty, priceCents: 12000, ...extra });
const inPetg = [{ slot: 0, filamentId: '' }];

beforeAll(async () => {
  s = await seededHarness();
  await call('PATCH', '/settings', { purgePct: 0 });
  const spool = async (material: string, color: string, costCents: number) => (await addSpool(s.h.deps, s.h.A, validSpool({ filament: { material, color }, costCents, shippingCents: 0, purchasedOn: '2026-11-01' }))).filament.id;
  fil.plaVerde = await spool('PLA', 'Verde', 34000);
  fil.petgBlanco = await spool('PETG', 'Blanco', 38000);
  fil.plaBlanco = (s.a.filament['PLA Blanco'] as string | undefined) ?? await spool('PLA', 'Blanco', 34000);
  inPetg[0]!.filamentId = fil.petgBlanco;
  const piece = (name: string, filamentId: string, grams: number) => call('POST', '/products', { name, mode: 'value', priceCents: 12000, hours: 2, extrasCents: 200, filaments: [{ filamentId, grams }], supplies: [], tracksStock: true });
  croc = (await piece('Cocodrilo articulado', fil.plaVerde, 50)).data.id;
  crocPetg = (await piece('Cocodrilo en PETG', fil.petgBlanco, 51.2)).data.id;
}, 120_000);
afterAll(() => s.h.close());

describe('densities (case R10.1)', () => {
  it('materials carry their density; it is edited and a wrong one refused', async () => {
    const mats = (await call('GET', '/settings')).data.catalogs.materials as J[];
    expect(Object.fromEntries(mats.filter((m) => ['PLA', 'PETG'].includes(m.name)).map((m) => [m.name, m.density]))).toEqual({ PLA: 1.24, PETG: 1.27 });
    const r = await call('PUT', '/settings/material-density', { material: 'Resina', density: 1.1 });
    expect(r.data.find((m: J) => m.name === 'Resina').density).toBe(1.1);
    expect((await call('PUT', '/settings/material-density', { material: 'Resina', density: null })).data.find((m: J) => m.name === 'Resina').density).toBeNull();
    expect((await call('PUT', '/settings/material-density', { material: 'PLA', density: 0.2 })).code).toBe('VALIDATION_ERROR');
  });
});

describe('a print in another filament (§2.2)', () => {
  it('3 in PLA Verde and 2 in PETG Blanco: PETG comes from its spool, never PLA, and gets its own shelf (case R10.3)', async () => {
    const pla0 = await spoolLeft(fil.plaVerde);
    const petg0 = await spoolLeft(fil.petgBlanco);
    const own = await call('POST', '/print-runs', { on: '2026-11-07', productId: croc, qty: 3, result: 'ok', hours: 6, reason: 'stock', filaments: [{ filamentId: fil.plaVerde, grams: 150 }] });
    expect(own.status).toBe(201);
    const r = await call('POST', '/print-runs', { on: '2026-11-08', productId: croc, qty: 2, result: 'ok', hours: 4, reason: 'stock', filaments: [{ filamentId: fil.petgBlanco, grams: 102.4 }], filamentOverrides: inPetg });
    expect(r.status).toBe(201);
    expect(r.data.filamentOverrides).toEqual([{ slot: 0, filamentId: fil.petgBlanco, grams: 51.2 }]);
    expect(r.data.slots).toEqual([{ slot: 0, filamentId: fil.petgBlanco, name: 'PETG Blanco', hex: expect.any(String), grams: 51.2, changed: true }]);
    expect(await spoolLeft(fil.plaVerde)).toBeCloseTo(pla0 - 150, 6);
    expect(await spoolLeft(fil.petgBlanco)).toBeCloseTo(petg0 - 102.4, 6);
    const own3 = await stock();
    expect(own3).toMatchObject({ physical: 3, free: 3 });
    expect(own3.shelves.map((x: J) => [x.filKey, x.physical, x.free, x.filaments.map((f: J) => f.name)])).toEqual([['', 3, 3, []], [petgKey(), 2, 2, ['PETG Blanco']]]);
    const petg = await stock(petgKey());
    expect(petg).toMatchObject({ physical: 2, free: 2, filKey: petgKey(), costCents: (await call('GET', `/products/${crocPetg}`)).data.costCents });
    expect(petg.movements.map((m: J) => [m.kind, m.qty])).toEqual([['print', 2]]);
    const row = ((await call('GET', '/stock?pageSize=200')).data.items as J[]).find((x) => x.productId === croc)!;
    expect(row).toMatchObject({ physical: 5, free: 5, status: 'few' });
    expect(row.shelves).toHaveLength(2);
    expect((await call('GET', `/print-runs/${r.data.id}`)).data.lock).toBeNull();
    // «¿Cuál?» when selling (phase D): the options carry the shelves of a piece in more than one filament, and only of those.
    const opts = (await call('GET', '/products/options')).data.items as J[];
    expect(opts.find((x) => x.id === croc)?.shelves.map((x: J) => [x.filKey, x.free])).toEqual([['', 3], [petgKey(), 2]]);
    expect(opts.find((x) => x.id === crocPetg)).not.toHaveProperty('shelves');
  });

  it('grams written by hand are kept; a slot the piece does not have or a filament of another business is refused', async () => {
    const bad = await call('POST', '/print-runs', { on: '2026-11-08', productId: croc, qty: 1, result: 'ok', hours: 1, reason: 'test', filaments: [], filamentOverrides: [{ slot: 1, filamentId: fil.petgBlanco }] });
    expect([bad.status, bad.code, bad.details.fields]).toEqual([422, 'VALIDATION_ERROR', [{ path: 'filamentOverrides[0].slot', rule: 'invalid' }]]);
    const foreign = await call('POST', '/print-runs', { on: '2026-11-08', productId: croc, qty: 1, result: 'ok', hours: 1, reason: 'test', filaments: [], filamentOverrides: [{ slot: 0, filamentId: first(s.b.filament) }] });
    expect(foreign.status).toBe(404);
    const hand = await call('POST', '/print-runs', { on: '2026-11-08', productId: croc, qty: 1, result: 'fail', hours: 1, reason: 'test', filaments: [{ filamentId: fil.petgBlanco, grams: 49 }], filamentOverrides: [{ slot: 0, filamentId: fil.petgBlanco, grams: 49 }] });
    expect(hand.data.filamentOverrides).toEqual([{ slot: 0, filamentId: fil.petgBlanco, grams: 49 }]);
    expect((await stock(petgKey())).physical).toBe(2);
  });
});

describe('selling from one filament (case R10.4)', () => {
  it('selling 1 of PETG Blanco: PETG 2 → 1, PLA Verde stays 3; the cost is the cocodrilo\'s in PETG', async () => {
    const sale = await call('POST', '/sales', { on: '2026-11-09', channelId: first(s.a.channel), items: [crocItem(1, { filamentOverrides: inPetg })] });
    expect(sale.status).toBe(201);
    expect(sale.data.items[0]).toMatchObject({ costCents: (await call('GET', `/products/${crocPetg}`)).data.costCents, filamentOverrides: [{ slot: 0, filamentId: fil.petgBlanco, grams: 51.2 }] });
    expect(sale.data.items[0].listCents).toBe((await call('GET', `/products/${croc}`)).data.listCents);
    expect((await stock(petgKey())).physical).toBe(1);
    expect((await stock()).physical).toBe(3);
  });

  it('2 of PETG Blanco when it has 1 → INSUFFICIENT_STOCK of that shelf, even with 3 in PLA Verde; deleting the sale puts it back on its shelf', async () => {
    const r = await call('POST', '/sales', { on: '2026-11-09', channelId: first(s.a.channel), items: [crocItem(2, { filamentOverrides: inPetg })] });
    expect([r.code, r.details.items]).toEqual(['INSUFFICIENT_STOCK', [{ productId: croc, filKey: petgKey(), name: 'Cocodrilo articulado', requested: 2, free: 1 }]]);
    const one = await call('POST', '/sales', { on: '2026-11-09', channelId: first(s.a.channel), items: [crocItem(1, { filamentOverrides: inPetg })] });
    expect((await stock(petgKey())).physical).toBe(0);
    await call('DELETE', `/sales/${one.data.id}`);
    expect((await stock(petgKey())).physical).toBe(1);
    expect((await stock()).physical).toBe(3);
  });

  it('a set item cannot change filament', async () => {
    expect((await call('POST', '/sales', { on: '2026-11-09', channelId: first(s.a.channel), items: [{ kind: 'set', collectionId: first(s.a.collection), qty: 1, priceCents: 100, filamentOverrides: inPetg }] })).code).toBe('VALIDATION_ERROR');
  });
});

describe('an order in another filament (case R10.5)', () => {
  const printer = () => first(s.a.printer);
  const newOrder = (items: J[], accepted = true) => call('POST', '/orders', { customerId: first(s.a.customer), channelId: first(s.a.channel), createdOn: '2026-11-10', dueOn: '2026-11-15', accepted, items });

  it('2 in PETG Blanco with 1 free: reserves 1 of PETG, PLA Verde untouched, 1 printed in PETG; ready and delivered on the PETG shelf', async () => {
    const o = await newOrder([crocItem(2, { filamentOverrides: inPetg, fromStock: { [croc]: 2 } })]);
    expect(o.warnings).toEqual([{ code: 'STOCK_SHORT', details: { missing: 1 } }]);
    expect(o.data.items[0]).toMatchObject({ fromStock: { [croc]: 1 }, toPrint: 1, freeNow: { [croc]: 1 }, filaments: [{ slot: 0, name: 'PETG Blanco', grams: 51.2, changed: true }] });
    expect(o.data.material.needs).toEqual([{ filamentId: fil.petgBlanco, grams: 51.2 }]);
    expect(await stock(petgKey())).toMatchObject({ physical: 1, reserved: 1, free: 0 });
    expect(await stock()).toMatchObject({ physical: 3, reserved: 0, free: 3 });
    // The order list carries the item's filament (ronda 10 · E: a plate row for it prints in PETG); items in their own filament do not.
    const listed = ((await call('GET', '/orders?view=list&pageSize=200')).data.items as J[]).flatMap((x) => x.items as J[]);
    expect(listed.find((it) => it.id === o.data.items[0].id)?.filamentOverrides).toEqual([{ slot: 0, filamentId: fil.petgBlanco, grams: 51.2 }]);
    expect(listed.filter((it) => it.id !== o.data.items[0].id).every((it) => !('filamentOverrides' in it))).toBe(true);
    const petg0 = await spoolLeft(fil.petgBlanco);
    const pla0 = await spoolLeft(fil.plaVerde);
    const started = await call('POST', `/orders/${o.data.id}/start-production`, { assignments: [{ lineItemId: o.data.items[0].id, printerId: printer() }], deductFilament: true });
    expect(started.status).toBe(200);
    expect(await spoolLeft(fil.petgBlanco)).toBeCloseTo(petg0 - 51.2, 6);
    expect(await spoolLeft(fil.plaVerde)).toBe(pla0);
    await call('POST', `/orders/${o.data.id}/ready`);
    expect(await stock(petgKey())).toMatchObject({ physical: 2, reserved: 2, free: 0 });
    const runs = (await call('GET', '/print-runs?reason=order')).data.items.filter((r: J) => r.orderId === o.data.id);
    expect(runs.map((r: J) => [r.qty, r.filaments.map((f: J) => [f.name, f.grams]), r.filamentOverrides])).toEqual([[1, [['PETG Blanco', 51.2]], [{ slot: 0, filamentId: fil.petgBlanco, grams: 51.2 }]]]);
    const d = await call('POST', `/orders/${o.data.id}/deliver`, { on: '2026-11-12' });
    expect(d.status).toBe(200);
    expect((await stock(petgKey())).physical).toBe(0);
    expect((await stock()).physical).toBe(3);
    expect((await call('GET', `/sales/${d.data.saleId}`)).data.items[0].filamentOverrides).toEqual([{ slot: 0, filamentId: fil.petgBlanco, grams: 51.2 }]);
  });

  it('an item without change never takes PETG pieces; «Poner en producción» can change it and it is recosted and printed in PETG', async () => {
    await call('POST', `/stock/${croc}/adjust`, { mode: 'delta', value: 2, filKey: petgKey() });
    const o = await newOrder([crocItem(2, { fromStock: { [croc]: 2 } })]);
    expect(o.data.items[0].fromStock).toEqual({ [croc]: 2 });
    expect(await stock(petgKey())).toMatchObject({ physical: 2, reserved: 0 });
    const plain = o.data.items[0].costCents;
    const o2 = await newOrder([crocItem(1)]);
    const petg0 = await spoolLeft(fil.petgBlanco);
    const started = await call('POST', `/orders/${o2.data.id}/start-production`, { assignments: [{ lineItemId: o2.data.items[0].id, printerId: printer(), filamentOverrides: inPetg }], deductFilament: true });
    expect(started.data.items[0]).toMatchObject({ filamentOverrides: [{ slot: 0, filamentId: fil.petgBlanco, grams: 51.2 }], costCents: (await call('GET', `/products/${crocPetg}`)).data.costCents });
    expect(started.data.items[0].costCents).not.toBe(plain);
    expect(await spoolLeft(fil.petgBlanco)).toBeCloseTo(petg0 - 51.2, 6);
    // Producción shows the job with the color it prints in (ronda 10 §2.6, phase C); the order page does not carry it.
    const petgHex = (await call('GET', `/filaments/${fil.petgBlanco}`)).data.hex as string;
    const job = ((await call('GET', '/printers')).data.items as J[]).flatMap((p) => p.queue as J[]).find((q) => q.orderId === o2.data.id)!;
    expect(job.hexes).toEqual([petgHex]);
    expect(((await call('GET', `/orders/${o2.data.id}`)).data.queue as J[]).every((q) => !('hexes' in q))).toBe(true);
  });

  it('«Cambiar filamento» on an open order is editing its item; the reservation moves to the new shelf', async () => {
    const o = await newOrder([crocItem(1, { fromStock: { [croc]: 1 } })]);
    expect(await stock()).toMatchObject({ reserved: 3 });
    const items = [crocItem(1, { fromStock: { [croc]: 1 }, filamentOverrides: inPetg })];
    const u = await call('PUT', `/orders/${o.data.id}`, { customerId: first(s.a.customer), channelId: first(s.a.channel), createdOn: '2026-11-10', dueOn: '2026-11-15', items });
    expect(u.status).toBe(200);
    expect(await stock()).toMatchObject({ reserved: 2 });
    expect(await stock(petgKey())).toMatchObject({ reserved: 1 });
  });
});

describe('adjusting a shelf', () => {
  it('a count on the PETG shelf touches only it; a slot the piece does not have is refused, a filament of another business is 404', async () => {
    const before = (await stock()).physical;
    const r = await call('POST', `/stock/${croc}/adjust`, { mode: 'count', value: 4, filKey: petgKey(), note: 'Conteo' });
    expect(r.data).toMatchObject({ physical: 4, filKey: petgKey() });
    expect((await stock()).physical).toBe(before);
    expect((await call('POST', `/stock/${croc}/adjust`, { mode: 'delta', value: 1, filKey: `3:${fil.petgBlanco}` })).code).toBe('VALIDATION_ERROR');
    expect((await call('POST', `/stock/${croc}/adjust`, { mode: 'delta', value: 1, filKey: `0:${first(s.b.filament)}` })).status).toBe(404);
    expect((await call('POST', `/stock/${croc}/adjust`, { mode: 'delta', value: 1, filKey: 'PETG' })).code).toBe('VALIDATION_ERROR');
    expect((await call('DELETE', `/products/${croc}`)).code).toBe('PRODUCT_IN_ACTIVE_ORDERS');
  });
});

describe('variants with other filaments (§2.7)', () => {
  it('«Ya tienes la variante»: the family member with those filaments, slot by slot; none otherwise', async () => {
    expect((await call('GET', `/products/${croc}/variant-by-filaments?filKey=0:${fil.plaBlanco}`)).data).toEqual({ variant: null });
    const v = (await call('POST', `/products/${croc}/variant`, { name: 'Cocodrilo articulado', mode: 'value', priceCents: 12000, hours: 2, extrasCents: 200, filaments: [{ filamentId: fil.plaBlanco, grams: 50 }], supplies: [], variantLabel: 'PLA Blanco' })).data;
    expect((await call('GET', `/products/${croc}/variant-by-filaments?filKey=0:${fil.plaBlanco}`)).data).toEqual({ variant: { id: v.id, label: 'PLA Blanco', displayName: 'Cocodrilo articulado · PLA Blanco' } });
    expect((await call('GET', `/products/${v.id}/variant-by-filaments?filKey=0:${fil.plaVerde}`)).data.variant).toMatchObject({ id: croc, label: null });
    expect((await call('GET', `/products/${croc}/variant-by-filaments?filKey=nada`)).code).toBe('VALIDATION_ERROR');
  });

  it('«Guardar también como variante»: the variant with PETG Blanco is created and what is printed goes to its stock, in one transaction', async () => {
    const count = async () => (await listProducts(s.h.db, s.h.A)).length;
    const n0 = await count();
    const input = { on: '2026-11-13', productId: croc, qty: 2, result: 'ok' as const, hours: 4, reason: 'stock' as const, filaments: [{ filamentId: fil.petgBlanco, grams: 102.4 }], filamentOverrides: inPetg, saveAsVariant: { label: 'PETG Blanco' } };
    for (let k = 1; k <= 4; k++) await expect(logPrintRun({ ...s.h.deps, db: failOnWrite(s.h.db, k) }, s.h.A, input)).rejects.toThrow();
    expect(await count()).toBe(n0);
    const r = await call('POST', '/print-runs', input);
    expect(r.status).toBe(201);
    expect(await count()).toBe(n0 + 1);
    const v = (await call('GET', `/products/${croc}/variant-by-filaments?filKey=${petgKey()}`)).data.variant;
    expect(r.data).toMatchObject({ productId: v.id });
    expect(r.data.filamentOverrides).toBeUndefined();
    expect((await call('GET', `/stock/${v.id}`)).data).toMatchObject({ physical: 2, tracksStock: true });
    expect((await call('GET', `/products/${v.id}`)).data).toMatchObject({ parentId: croc, variantLabel: 'PETG Blanco', filaments: [{ filamentId: fil.petgBlanco, grams: 51.2 }], hours: 2, priceCents: 12000 });
    expect((await call('POST', '/print-runs', { ...input, filamentOverrides: [{ slot: 0, filamentId: fil.plaVerde }] })).code).toBe('VALIDATION_ERROR');
  });
});

describe('export and import keep the filaments (§3)', () => {
  it('another business gets the same shelves and items in their filaments, with its own ids', async () => {
    const file = JSON.parse(JSON.stringify(await exportData(s.h.deps, s.h.A)));
    expect((file.tables.stock_movement as J[]).some((m) => m.filKey === petgKey())).toBe(true);
    await importWorkspace(s.h.deps, s.h.B, new TextEncoder().encode(JSON.stringify(file)), { confirm: true, backupFirst: false });
    const bProducts = (await call('GET', '/products/options', undefined, 'token-b')).data.items as J[];
    const bCroc = bProducts.find((p) => p.name === 'Cocodrilo articulado' && !p.parentId)!.id as string;
    const bStock = (await call('GET', `/stock/${bCroc}`, undefined, 'token-b')).data;
    const aStock = await stock();
    expect(bStock.shelves.map((x: J) => [x.physical, x.reserved, x.filaments.map((f: J) => f.name)])).toEqual(aStock.shelves.map((x: J) => [x.physical, x.reserved, x.filaments.map((f: J) => f.name)]));
    expect(bStock.shelves[1].filKey).not.toBe(petgKey());
    const bFil = (await call('GET', '/filaments?pageSize=200', undefined, 'token-b')).data.items.find((f: J) => f.material === 'PETG' && f.color === 'Blanco').id;
    expect(bStock.shelves[1].filKey).toBe(`0:${bFil}`);
  });

  it('an old file without the new columns: everything in the piece\'s own filament and materials with their density', async () => {
    const file = JSON.parse(JSON.stringify(await exportData(s.h.deps, s.h.A)));
    for (const r of file.tables.stock_movement as J[]) delete r.filKey;
    for (const t of ['print_run', 'line_item']) for (const r of file.tables[t] as J[]) delete r.filamentOverrides;
    for (const r of file.tables.catalog_item as J[]) delete r.density;
    await importWorkspace(s.h.deps, s.h.B, new TextEncoder().encode(JSON.stringify(file)), { confirm: true, backupFirst: false });
    const mats = (await call('GET', '/settings', undefined, 'token-b')).data.catalogs.materials as J[];
    expect(mats.find((m) => m.name === 'PETG')?.density).toBe(1.27);
    const bCroc = ((await call('GET', '/products/options', undefined, 'token-b')).data.items as J[]).find((p) => p.name === 'Cocodrilo articulado' && !p.parentId)!.id;
    expect((await call('GET', `/stock/${bCroc}`, undefined, 'token-b')).data.shelves).toBeUndefined();
  });

  it('a bad combination of filaments in a file is refused before anything is written', async () => {
    const file = JSON.parse(JSON.stringify(await exportData(s.h.deps, s.h.A)));
    (file.tables.stock_movement as J[])[0]!.filKey = 'PETG Blanco';
    await expect(importWorkspace(s.h.deps, s.h.B, new TextEncoder().encode(JSON.stringify(file)), { confirm: true, backupFirst: false })).rejects.toMatchObject({ code: 'IMPORT_INVALID_FILE' });
    (file.tables.stock_movement as J[])[0]!.filKey = '';
    (file.tables.line_item as J[])[0]!.filamentOverrides = [{ slot: 0, filamentId: 'x', grams: 1 }];
    await expect(importWorkspace(s.h.deps, s.h.B, new TextEncoder().encode(JSON.stringify(file)), { confirm: true, backupFirst: false })).rejects.toMatchObject({ code: 'IMPORT_INVALID_FILE' });
  });
});
