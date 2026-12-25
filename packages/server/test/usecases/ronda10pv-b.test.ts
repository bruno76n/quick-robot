// Ronda 10 (produce and sell) phase B (mejoras/ronda-10.md §2, §3, §5, §6) through HTTP: a piece with preparation, colour times and options;
// an order that shares the preparation (P1); «Registrar placa» with its split (P2, P3), failures, parts that wait and join (P4), discarding
// them and undoing; selling and ordering with options (O1, O2). Everything that does not use the new fields answers as before.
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
const fil = { white: '', black: '' };
let printer = '';
const ids = { mono: '', llavero: '', servilletero: '', tacita: '', tacita0: '', tacita1: '', strap: '' };
const sup = { negra: '', piel: '', roja: '', frasco: '' };
const piece = (name: string, extra: J) => ({ name, mode: 'value', priceCents: 12000, hours: 1, extrasCents: 0, filaments: [], supplies: [], tracksStock: true, ...extra });
const supplyLeft = async (id: string) => (await call('GET', `/supplies/${id}`)).data.stock as number;
const onShelf = async (id: string) => (await call('GET', `/stock/${id}`)).data.physical as number;

beforeAll(async () => {
  s = await seededHarness();
  await call('PATCH', '/settings', { purgePct: 0 });
  const spool = async (color: string) => (await addSpool(s.h.deps, s.h.A, validSpool({ filament: { material: 'PLA', color }, costCents: 34000, shippingCents: 0, purchasedOn: '2026-11-01' }))).filament.id;
  fil.white = await spool('Blanco nieve');
  fil.black = await spool('Negro carbón');
  printer = first(s.a.printer);
  const supply = async (name: string, costCents: number, initialStock: number, usedIn = 'piece') => (await call('POST', '/supplies', { name, unit: 'pza', costCents, minimum: 0, note: '', initialStock, usedIn })).data.id as string;
  sup.negra = await supply('Correa negra', 400, 8);
  sup.piel = await supply('Correa de piel', 1200, 5);
  sup.roja = await supply('Correa roja', 400, 3);
  sup.frasco = await supply('Frasco', 500, 3, 'order');
  ids.mono = (await call('POST', '/products', piece('Mono de nieve', {
    prepMinutes: 8, filaments: [{ filamentId: fil.white, grams: 22, minutes: 35 }, { filamentId: fil.black, grams: 4, minutes: 12 }],
  }))).data.id;
  ids.llavero = (await call('POST', '/products', piece('Llavero con switch', { prepMinutes: 6, filaments: [{ filamentId: fil.black, grams: 9, minutes: 25 }] }))).data.id;
  ids.servilletero = (await call('POST', '/products', piece('Servilletero con logo', { filaments: [{ filamentId: fil.black, grams: 45, minutes: 150 }] }))).data.id;
}, 120_000);
afterAll(() => s.h.close());

describe('the piece (§2.1, §2.2, §3.1)', () => {
  it('saves preparation and colour times; the time per piece is their sum (case P5)', async () => {
    const d = (await call('GET', `/products/${ids.mono}`)).data;
    expect(d.prepMinutes).toBe(8);
    expect(d.filaments).toEqual([{ filamentId: fil.white, grams: 22, minutes: 35 }, { filamentId: fil.black, grams: 4, minutes: 12 }]);
    expect(d.hours).toBe(0.78); // 47 min, kept with two decimals
  });

  it('a piece saved without the new fields answers without them and costs as before', async () => {
    const plain = (await call('POST', '/products', piece('Pieza de siempre', { hours: 0.75, filaments: [{ filamentId: fil.white, grams: 20 }] }))).data;
    expect(plain).not.toHaveProperty('prepMinutes');
    expect(plain).not.toHaveProperty('optionGroups');
    expect(plain).not.toHaveProperty('optionRange');
    expect(plain.filaments).toEqual([{ filamentId: fil.white, grams: 20 }]);
    const withPrep = (await call('POST', '/products', piece('Pieza con preparación', { hours: 0.75, prepMinutes: 60, filaments: [{ filamentId: fil.white, grams: 20 }] }))).data;
    const oneHourMore = (await call('POST', '/products', piece('Pieza de una hora más', { hours: 1.75, filaments: [{ filamentId: fil.white, grams: 20 }] }))).data;
    // One piece alone takes its preparation + its time (P1): 60 min of preparation cost what one more hour costs.
    expect(withPrep.costCents).toBe(oneHourMore.costCents);
  });

  it('options: groups with a supply or a typed cost; cost and profit «según la correa»; ids are kept when saved again', async () => {
    const groups = [{ name: 'Correa', required: true, options: [
      { name: 'Negra', hex: '#111111', supplyId: sup.negra, priceDeltaCents: 0 },
      { name: 'De piel', supplyId: sup.piel, priceDeltaCents: 2000 },
      { name: 'Roja', supplyId: sup.roja, priceDeltaCents: 0 },
    ] }, { name: 'Grabado', required: false, options: [{ name: 'Nombre', costCents: 150, priceDeltaCents: 3000 }] }];
    const d = (await call('PUT', `/products/${ids.llavero}`, piece('Llavero con switch', { prepMinutes: 6, filaments: [{ filamentId: fil.black, grams: 9, minutes: 25 }], optionGroups: groups }))).data;
    expect(d.optionGroups.map((g: J) => [g.name, g.required, g.options.map((o: J) => [o.name, o.costCents, o.priceDeltaCents, o.available, o.supplyName])])).toEqual([
      ['Correa', true, [['Negra', 400, 0, 8, 'Correa negra'], ['De piel', 1200, 2000, 5, 'Correa de piel'], ['Roja', 400, 0, 3, 'Correa roja']]],
      ['Grabado', false, [['Nombre', 150, 3000, null, null]]],
    ]);
    // «Más la correa: de $4.00 a $12.00»; the optional group adds nothing to the cheapest and its extra to the dearest.
    expect(d.optionRange.minCostCents).toBe(400);
    expect(d.optionRange.maxCostCents).toBe(1200 + 150);
    const list = d.listCents as number;
    expect(d.optionRange.minProfitCents).toBe(list - d.costCents - 400);
    expect(d.optionRange.maxProfitCents).toBe(list - d.costCents + 2000 - 1200 + 3000 - 150);
    // Productos shows the cost with the cheapest option of each required group.
    const row = ((await call('GET', '/products?pageSize=200')).data.items as J[]).find((x) => x.id === ids.llavero);
    if (row) expect(row.costCents).toBe(d.costCents + 400);
    const again = (await call('PUT', `/products/${ids.llavero}`, piece('Llavero con switch', {
      prepMinutes: 6, filaments: [{ filamentId: fil.black, grams: 9, minutes: 25 }],
      optionGroups: d.optionGroups.map((g: J) => ({ id: g.id, name: g.name, required: g.required, options: g.options.map((o: J) => ({ id: o.id, name: o.name, hex: o.hex, supplyId: o.supplyId, costCents: o.typedCostCents, priceDeltaCents: o.priceDeltaCents })) })),
    }))).data;
    expect(again.optionGroups.map((g: J) => g.options.map((o: J) => o.id))).toEqual(d.optionGroups.map((g: J) => g.options.map((o: J) => o.id)));
    ids.strap = again.optionGroups[0].id;
    // The list says which pieces have options (phase D: selling asks for them); a piece without them does not carry the field.
    const catalog = (await call('GET', '/products/options')).data.items as J[];
    expect(catalog.find((p) => p.id === ids.llavero)!.hasOptions).toBe(true);
    expect(catalog.filter((p) => p.id !== ids.llavero).every((p) => !('hasOptions' in p))).toBe(true);
  });

  it('an option supply of another business is 404; one for orders is refused', async () => {
    const withSupply = (supplyId: string) => piece('Llavero raro', { optionGroups: [{ name: 'Correa', options: [{ name: 'X', supplyId }] }] });
    expect((await call('POST', '/products', withSupply(first(s.b.supply)))).status).toBe(404);
    const r = await call('POST', '/products', withSupply(sup.frasco));
    expect([r.status, r.code]).toEqual([422, 'SUPPLY_NOT_FOR_PIECES']);
  });
});

describe('an order shares the preparation (case P1)', () => {
  it('25 printed for an order cost the time per piece + preparation ÷ 25; one alone takes it whole', async () => {
    const base = { hours: 0.75, tracksStock: false, filaments: [{ filamentId: fil.white, grams: 20 }] };
    ids.tacita = (await call('POST', '/products', piece('Tacita llavero', { ...base, prepMinutes: 8 }))).data.id;
    const c0 = (await call('POST', '/products', piece('Tacita sin preparación', base))).data.costCents as number;
    const c1 = (await call('POST', '/products', piece('Tacita una hora más', { ...base, hours: 1.75 }))).data.costCents as number;
    const order = await call('POST', '/orders', { customerId: first(s.a.customer), channelId: first(s.a.channel), createdOn: '2026-11-10', dueOn: '2026-11-20', accepted: true, items: [{ kind: 'piece', productId: ids.tacita, qty: 25, priceCents: 9000 }] });
    expect(order.status).toBe(201);
    const item = (order.data.order ?? order.data).items[0];
    // Cost is affine in hours: c0 + (c1 − c0) × 8 ÷ 60 ÷ 25 (exact to the cent).
    expect(item.costCents).toBeCloseTo(c0 + ((c1 - c0) * 8) / 60 / 25, 0);
    const sold = await call('POST', '/sales', { on: '2026-11-10', channelId: first(s.a.channel), items: [{ kind: 'piece', productId: ids.tacita, qty: 25, priceCents: 9000 }] });
    expect(sold.data.items[0].costCents).toBe((await call('GET', `/products/${ids.tacita}`)).data.costCents);
  });
});

describe('Registrar placa (§2.3, §2.4)', () => {
  const p2 = () => [
    { productId: ids.mono, partSlot: 1, qty: 4, reason: 'stock' },
    { productId: ids.llavero, qty: 5, reason: 'stock' },
    { productId: ids.servilletero, qty: 1, reason: 'stock' },
  ];

  it('case P2: 331 min computed, each row its share; the runs are kept as rows of the plate', async () => {
    const before = await onShelf(ids.llavero).catch(() => 0);
    const r = await call('POST', '/print-plates', { on: '2026-12-16', printerId: printer, rows: p2() });
    expect(r.status).toBe(201);
    expect([r.data.prepMinutes, r.data.computedMinutes, r.data.totalMinutes]).toEqual([8, 331, 331]);
    expect(r.data.rows.map((x: J) => x.perPieceMinutes)).toEqual([12.3, 25.62, 153.72]);
    expect(r.data.rows.map((x: J) => x.minutes)).toEqual([49.19, 128.1, 153.71]);
    expect(r.data.rows.map((x: J) => x.grams[fil.black])).toEqual([16, 45, 45]);
    const runs = await Promise.all((r.data.runIds as string[]).map(async (id) => (await call('GET', `/print-runs/${id}`)).data));
    expect(runs.map((x) => [x.qty, x.hours, x.grams, x.plateId, x.partSlot])).toEqual([
      [4, 0.82, 16, r.data.id, 1], [5, 2.13, 45, r.data.id, undefined], [1, 2.56, 45, r.data.id, undefined],
    ]);
    expect(await onShelf(ids.llavero)).toBe(before + 5);
    // The black parts wait for the white ones (En partes).
    const parts = (await call('GET', '/parts')).data.items as J[];
    expect(parts.find((x) => x.productId === ids.mono)?.slots.map((x: J) => x.waiting)).toEqual([0, 4]);
  });

  it('case P3: with the slicer\'s 310 min and 100 g, each mono part takes 11.52 min and 3.77 g', async () => {
    const r = await call('POST', '/print-plates', { on: '2026-12-16', printerId: printer, rows: p2().map((x) => ({ ...x, reason: 'test' })), real: { minutes: 310, grams: [{ filamentId: fil.black, grams: 100 }] } });
    expect(r.status).toBe(201);
    expect(r.data.rows[0].perPieceMinutes).toBe(11.52);
    expect(r.data.rows[0].perPieceGrams[fil.black]).toBe(3.77);
    expect(r.data.totalMinutes).toBe(310);
  });

  it('case P4: 6 white parts + the 4 black ones waiting → 4 monos to Existencias and 2 white parts waiting', async () => {
    const r = await call('POST', '/print-plates', { on: '2026-12-17', printerId: printer, rows: [{ productId: ids.mono, partSlot: 0, qty: 6, reason: 'stock' }] });
    expect(r.data.joined).toEqual([{ productId: ids.mono, orderItemId: null, pieces: 4 }]);
    expect(await onShelf(ids.mono)).toBe(4);
    const parts = (await call('GET', '/parts')).data.items as J[];
    expect(parts.find((x) => x.productId === ids.mono)?.slots.map((x: J) => [x.waiting, x.since])).toEqual([[2, '2026-12-17'], [0, null]]);
    // A part that already joined is history; a part still waiting can be undone.
    expect((await call('GET', `/print-runs/${r.data.runIds[0]}`)).data.lock).toEqual({ reason: 'pieces_unavailable', pieces: 6 });
  });

});

describe('Registrar placa: failures, discarding and other businesses (§2.3, §2.5)', () => {
  it('a row with failures is two runs: the good ones and a loss with its cost', async () => {
    const before = await onShelf(ids.servilletero);
    const r = await call('POST', '/print-plates', { on: '2026-12-17', printerId: printer, rows: [{ productId: ids.servilletero, qty: 3, reason: 'stock', failedQty: 1 }] });
    const runs = await Promise.all((r.data.runIds as string[]).map(async (id) => (await call('GET', `/print-runs/${id}`)).data));
    expect(runs.map((x) => [x.result, x.qty, x.grams])).toEqual([['ok', 2, 90], ['fail', 1, 45]]);
    expect(runs[1]!.lossCents).toBeGreaterThan(0);
    expect(await onShelf(ids.servilletero)).toBe(before + 2);
  });

  it('discarding waiting parts is a loss; more than wait is refused; undoing the loss brings them back', async () => {
    const tooMany = await call('POST', '/parts/discard', { productId: ids.mono, slot: 0, qty: 3, on: '2026-12-18' });
    expect([tooMany.status, tooMany.code, tooMany.details]).toEqual([409, 'PARTS_NOT_WAITING', { waiting: 2 }]);
    const r = await call('POST', '/parts/discard', { productId: ids.mono, slot: 0, qty: 2, on: '2026-12-18' });
    expect(r.status).toBe(201);
    expect(r.data.lossCents).toBeGreaterThan(0);
    const loss = (await call('GET', `/print-runs/${r.data.id}`)).data;
    expect([loss.kind, loss.result, loss.lossCents, loss.grams]).toEqual(['waste', 'fail', r.data.lossCents, 0]);
    expect(((await call('GET', '/parts')).data.items as J[]).find((x) => x.productId === ids.mono)).toBeUndefined();
    expect((await call('DELETE', `/print-runs/${r.data.id}`)).status).toBe(204);
    expect(((await call('GET', '/parts')).data.items as J[]).find((x) => x.productId === ids.mono)?.slots[0].waiting).toBe(2);
  });

  it('a part of a piece with one filament, a piece of another business or a printer of another business are refused', async () => {
    const one = await call('POST', '/print-plates', { on: '2026-12-18', printerId: printer, rows: [{ productId: ids.llavero, partSlot: 0, qty: 1, reason: 'stock' }] });
    expect([one.status, one.details.fields]).toEqual([422, [{ path: 'rows[0].partSlot', rule: 'invalid' }]]);
    expect((await call('POST', '/print-plates', { on: '2026-12-18', printerId: printer, rows: [{ productId: first(s.b.product), qty: 1, reason: 'stock' }] })).status).toBe(404);
    expect((await call('POST', '/print-plates', { on: '2026-12-18', printerId: first(s.b.printer), rows: [{ productId: ids.llavero, qty: 1, reason: 'stock' }] })).status).toBe(404);
    expect((await call('POST', '/parts/discard', { productId: first(s.b.product), slot: 0, qty: 1, on: '2026-12-18' })).status).toBe(404);
    expect(((await call('GET', '/parts', undefined, B_TOKEN)).data.items as J[])).toEqual([]);
  });
});

describe('options when selling (§3.2)', () => {
  const line = (qty: number, priceCents: number, options: string[]) => ({ kind: 'piece', productId: ids.llavero, qty, priceCents, options });
  const optionId = async (name: string) => ((await call('GET', `/products/${ids.llavero}`)).data.optionGroups as J[]).flatMap((g) => g.options).find((o: J) => o.name === name).id as string;

  it('case O2: a line of 4 red straps with 3 is refused; a required group without a choice too; an option of another piece is invalid', async () => {
    await call('POST', `/stock/${ids.llavero}/adjust`, { mode: 'count', value: 10 });
    const sale = (items: J[]) => call('POST', '/sales', { on: '2026-12-18', channelId: first(s.a.channel), items });
    const red = await sale([line(4, 12000, [await optionId('Roja')])]);
    expect([red.status, red.code, red.details]).toEqual([422, 'OPTION_OUT_OF_STOCK', { optionId: await optionId('Roja'), option: 'Roja', available: 3 }]);
    const none = await sale([line(1, 12000, [])]);
    expect([none.status, none.code, none.details]).toEqual([422, 'OPTION_REQUIRED', { productId: ids.llavero, group: 'Correa' }]);
    const foreign = await sale([line(1, 12000, [ids.strap])]);
    expect([foreign.status, foreign.code]).toEqual([422, 'VALIDATION_ERROR']);
    expect(await supplyLeft(sup.roja)).toBe(3);
  });

  it('case O1: 6 black and 4 leather: total $1,280, cost 10 × the shelf\'s average + 6 × 4 + 4 × 12; straps 8 → 2 and 5 → 1; deleting gives them back', async () => {
    // Ronda 12: the 10 leave Existencias at the shelf's average (they came from plates whose real cost may differ from the piece's by a cent).
    const pieceCost = (await call('GET', `/stock/${ids.llavero}`)).data.avgCostCents as number;
    const list = (await call('GET', `/products/${ids.llavero}`)).data.listCents as number;
    const r = await call('POST', '/sales', { on: '2026-12-18', channelId: first(s.a.channel), items: [line(6, 12000, [await optionId('Negra')]), line(4, 14000, [await optionId('De piel')])] });
    expect(r.status).toBe(201);
    expect(r.data.totals.grossCents).toBe(128000);
    expect(r.data.items.map((x: J) => [x.costCents, x.listCents])).toEqual([[pieceCost + 400, list], [pieceCost + 1200, list + 2000]]);
    // The average shown is rounded to the cent; ten of them may differ by a few cents.
    expect(Math.abs(r.data.totals.costCents - (10 * pieceCost + 6 * 400 + 4 * 1200))).toBeLessThanOrEqual(5);
    expect(await onShelf(ids.llavero)).toBe(0);
    expect([await supplyLeft(sup.negra), await supplyLeft(sup.piel)]).toEqual([2, 1]);
    expect((await call('DELETE', `/sales/${r.data.id}`)).status).toBe(204);
    expect([await supplyLeft(sup.negra), await supplyLeft(sup.piel)]).toEqual([8, 5]);
  });

  it('in an order the option goes with the item and its supply leaves when the order is ready', async () => {
    const o = await call('POST', '/orders', { customerId: first(s.a.customer), channelId: first(s.a.channel), createdOn: '2026-12-18', dueOn: '2026-12-20', accepted: true, items: [line(2, 12000, [await optionId('De piel')])] });
    expect(o.status).toBe(201);
    const id = (o.data.order ?? o.data).id as string;
    expect(await supplyLeft(sup.piel)).toBe(5);
    const items = (o.data.order ?? o.data).items as J[];
    const start = await call('POST', `/orders/${id}/start-production`, { deductFilament: false, assignments: items.map((it) => ({ lineItemId: it.id, printerId: printer })) });
    expect(start.status).toBe(200);
    const ready = await call('POST', `/orders/${id}/ready`);
    expect(ready.status).toBe(200);
    expect(await supplyLeft(sup.piel)).toBe(3);
  });
});

describe('export and import keep plates, parts and options (§5)', () => {
  it('another business gets the same preparation, options, waiting parts and frozen options, with its own ids', async () => {
    const file = JSON.parse(JSON.stringify(await exportData(s.h.deps, s.h.A)));
    expect((file.tables.part_movement as J[]).length).toBeGreaterThan(0);
    expect((file.tables.line_item as J[]).some((x) => x.options?.length)).toBe(true);
    await importWorkspace(s.h.deps, s.h.B, new TextEncoder().encode(JSON.stringify(file)), { confirm: true, backupFirst: false });
    const bList = (await call('GET', '/products/options', undefined, B_TOKEN)).data.items as J[];
    const bLlavero = (await call('GET', `/products/${bList.find((p) => p.name === 'Llavero con switch')!.id}`, undefined, B_TOKEN)).data;
    const aLlavero = (await call('GET', `/products/${ids.llavero}`)).data;
    expect([bLlavero.prepMinutes, bLlavero.optionRange, bLlavero.optionGroups.map((g: J) => g.options.map((o: J) => [o.name, o.costCents, o.available]))])
      .toEqual([aLlavero.prepMinutes, aLlavero.optionRange, aLlavero.optionGroups.map((g: J) => g.options.map((o: J) => [o.name, o.costCents, o.available]))]);
    expect(bLlavero.optionGroups[0].id).not.toBe(aLlavero.optionGroups[0].id);
    const parts = (await call('GET', '/parts', undefined, B_TOKEN)).data.items as J[];
    expect(parts.map((x) => [x.name, x.slots.map((y: J) => y.waiting)])).toEqual([['Mono de nieve', [2, 0]]]);
  });

  it('a file with a part of an unknown piece or a wrong option is refused before anything is written', async () => {
    const file = JSON.parse(JSON.stringify(await exportData(s.h.deps, s.h.A)));
    const bad = JSON.parse(JSON.stringify(file));
    bad.tables.part_movement[0].kind = 'robado';
    const r1 = await importWorkspace(s.h.deps, s.h.B, new TextEncoder().encode(JSON.stringify(bad)), { confirm: true, backupFirst: false }).catch((e) => e);
    expect([r1.code, r1.details]).toEqual(['IMPORT_INVALID_FILE', { reason: 'part_movement#0' }]);
    const bad2 = JSON.parse(JSON.stringify(file));
    bad2.tables.product[0].prepMinutes = -1;
    const r2 = await importWorkspace(s.h.deps, s.h.B, new TextEncoder().encode(JSON.stringify(bad2)), { confirm: true, backupFirst: false }).catch((e) => e);
    expect([r2.code, r2.details]).toEqual(['IMPORT_INVALID_FILE', { reason: 'value:product.prepMinutes#0' }]);
  });
});

describe('a client that does not know the new fields keeps them', () => {
  it('saving the piece without prepMinutes or optionGroups keeps both; [] removes the options', async () => {
    const d = (await call('GET', `/products/${ids.llavero}`)).data;
    const same = (await call('PUT', `/products/${ids.llavero}`, piece('Llavero con switch', { filaments: [{ filamentId: fil.black, grams: 9, minutes: 25 }] }))).data;
    expect([same.prepMinutes, same.optionGroups.length]).toEqual([6, d.optionGroups.length]);
    const none = (await call('PUT', `/products/${ids.servilletero}`, piece('Servilletero con logo', { filaments: [{ filamentId: fil.black, grams: 45, minutes: 150 }], optionGroups: [] }))).data;
    expect(none).not.toHaveProperty('optionGroups');
  });
});
