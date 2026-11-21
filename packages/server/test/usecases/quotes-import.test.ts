// Export and import with quotes and prints without a piece (mejoras/ronda-7.md §3): they survive a round trip with their ids remapped,
// a backup from before the ronda imports as it is, and bad references are refused before anything is written.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addSpool } from '../../src/usecases/add-spool';
import { exportData, importWorkspace } from '../../src/usecases/workspace-data';
import { makeHarness, validSpool, type Harness } from '../harness';

type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let h: Harness;
const call = async (m: string, p: string, body?: unknown) => {
  const r = await h.call(m, `/api/v1${p}`, body === undefined ? {} : { body });
  return { status: r.status, data: (r.json as J)?.data as J };
};
let original: J;
let filamentId = '';

beforeAll(async () => {
  h = await makeHarness();
  const printerId = (await call('POST', '/printers', { name: 'A1 mini', costCents: 560000, lifeHours: 4000, maintenanceCentsPerHour: 40, kw: 0.08 })).data.id;
  const customerId = (await call('POST', '/customers', { name: 'Cafetería Alma', type: 'Empresa' })).data.id;
  filamentId = (await addSpool(h.deps, h.A, validSpool({ filament: { material: 'PLA', color: 'Blanco' }, costCents: 38000, shippingCents: 0 }))).spool.filamentId;
  const productId = (await call('POST', '/products', { name: 'Llavero', mode: 'value', priceCents: 1500, hours: 1, printerId, filaments: [{ filamentId, grams: 10 }], supplies: [] })).data.id;
  const q = await call('POST', '/quotes', { customerId, items: [{ productId, quantity: 2, priceCents: 1500, overrides: { hours: 2 }, colorHours: { [filamentId]: 2 } }, { name: 'A medida', quantity: 1, priceCents: 900, overrides: { hours: 1, printerId } }] });
  expect(q.status).toBe(201);
  await call('POST', `/quotes/${q.data.id}/status`, { status: 'sent' });
  const run = await call('POST', '/print-runs', { on: '2026-11-01', kind: 'test', text: 'Prueba en blanco', printerId, hours: 1, filaments: [{ filamentId, grams: 10 }] });
  expect(run.status).toBe(201);
  original = JSON.parse(JSON.stringify(await exportData(h.deps, h.A)));
}, 120_000);
afterAll(() => h.close());

const bytes = (o: unknown) => new TextEncoder().encode(JSON.stringify(o));
const refused = (file: J, reason: RegExp) => importWorkspace(h.deps, h.A, bytes(file), { confirm: true, backupFirst: false })
  .then(() => { throw new Error('should have been refused'); }, (e: J) => { expect(e.code).toBe('IMPORT_INVALID_FILE'); expect(e.details.reason).toMatch(reason); });
const clone = () => JSON.parse(JSON.stringify(original)) as J;

describe('export and import', () => {
  it('the quote with its items and the print without a piece are exported', () => {
    expect(original.tables.quote).toHaveLength(1);
    expect(original.tables.quote_item).toHaveLength(2);
    expect(original.tables.print_run.find((r: J) => r.kind === 'test')).toMatchObject({ text: 'Prueba en blanco', productId: null, result: 'fail' });
  });

  it('a round trip keeps the quote (folio, status, items, colors) and the print (kind, loss)', async () => {
    const before = (await call('GET', '/quotes')).data.items as J[];
    await importWorkspace(h.deps, h.A, bytes(clone()), { confirm: true, backupFirst: false });
    const after = (await call('GET', '/quotes')).data.items as J[];
    expect(after).toHaveLength(1);
    const strip = (q: J) => ({ ...q, id: undefined, customerId: undefined, items: q.items.map((i: J) => ({ ...i, id: undefined, productId: undefined, colorHours: Object.values(i.colorHours), colorOptions: undefined, overrides: { ...i.overrides, printerId: undefined } })) });
    expect(strip(after[0]!)).toEqual(strip(before[0]!));
    const runs = (await call('GET', '/print-runs')).data.items as J[];
    expect(runs.find((r) => r.kind === 'test')).toMatchObject({ lossCents: 603, kind: 'test' });
  });

  it('a backup from before ronda 7 imports as it is: no quotes', async () => {
    const old = clone();
    delete old.tables.quote; delete old.tables.quote_item;
    for (const r of old.tables.print_run) delete r.kind;
    await importWorkspace(h.deps, h.A, bytes(old), { confirm: true, backupFirst: false });
    expect((await call('GET', '/quotes')).data.items).toEqual([]);
  });

  it('bad references are refused before anything is written', async () => {
    const a = clone(); a.tables.quote_item[0].quoteId = '0190ffff-0000-7000-8000-00000000ffff';
    await refused(a, /quote-item/);
    const b = clone(); b.tables.quote[0].status = 'won';
    await refused(b, /quote#/);
    const c = clone(); c.tables.quote[0].orderId = '0190ffff-0000-7000-8000-00000000ffff';
    await refused(c, /quote-ref/);
    const d = clone(); d.tables.quote_item[0].productId = '0190ffff-0000-7000-8000-00000000ffff';
    await refused(d, /quote-item/);
  });
});
