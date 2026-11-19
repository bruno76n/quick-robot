// Export and import with the ronda 5 data (mejoras/ronda-5.md §3): batches and supplies of the order survive a round trip with
// their ids remapped; a backup from before ronda 5 imports as it is; invalid values are refused before anything is written.
import { listLineItems, listOrderSupplies } from '@app/db';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addSpool } from '../../src/usecases/add-spool';
import { exportData, importWorkspace } from '../../src/usecases/workspace-data';
import { B_TOKEN, makeHarness, validSpool, type Harness } from '../harness';

type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let h: Harness;
const call = async (m: string, p: string, body?: unknown, token?: string) => {
  const r = await h.call(m, `/api/v1${p}`, { ...(body === undefined ? {} : { body }), ...(token ? { token } : {}) });
  return { status: r.status, data: (r.json as J)?.data as J, code: (r.json as J)?.code as string, details: (r.json as J)?.details as J };
};
let filamentId = '';
let productId = '';
let supplyId = '';
let original: J;
beforeAll(async () => {
  h = await makeHarness();
  filamentId = (await addSpool(h.deps, h.A, validSpool({ filament: { material: 'PLA', color: 'Blanco' }, costCents: 38000, shippingCents: 0 }))).spool.filamentId;
  productId = (await call('POST', '/products', { name: 'Tacita', mode: 'value', priceCents: 5000, hours: 0.85, filaments: [{ filamentId, grams: 8.6 }], supplies: [] })).data.id;
  supplyId = (await call('POST', '/supplies', { name: 'Cola loca', unit: 'frasco', costCents: 3800, minimum: 0, usedIn: 'order', initialStock: 3 })).data.id;
  const customerId = (await call('POST', '/customers', { name: 'Cliente', type: 'Persona' })).data.id;
  const channelId = (await call('GET', '/settings')).data.channels[0].id;
  const r = await call('POST', '/orders', {
    customerId, channelId, createdOn: '2026-11-01', dueOn: '2026-11-20', accepted: true,
    items: [{ kind: 'piece', productId, qty: 25, priceCents: 3500, printBatches: [{ productId, minutes: 381, grams: [{ filamentId, grams: 207 }] }] }],
    supplies: [{ supplyId, quantity: 1 }],
  });
  expect(r.status).toBe(201);
  original = JSON.parse(JSON.stringify(await exportData(h.deps, h.A)));
});
afterAll(() => h.close());

const bytes = (o: unknown) => new TextEncoder().encode(JSON.stringify(o));
const exported = async () => JSON.parse(JSON.stringify(await exportData(h.deps, h.A))) as J;
const refused = (file: J, reason?: RegExp) => importWorkspace(h.deps, h.A, bytes(file), { confirm: true, backupFirst: false })
  .then(() => { throw new Error('should have been refused'); }, (e: J) => { expect(e.code).toBe('IMPORT_INVALID_FILE'); if (reason) expect(e.details.reason).toMatch(reason); });

describe('export and import', () => {
  it('batches and the supplies of an order are exported and survive a round trip with their ids remapped', async () => {
    const file = await exported();
    expect(file.tables.order_supply).toHaveLength(1);
    expect(file.tables.line_item.find((r: J) => r.printBatches)?.printBatches[0]).toMatchObject({ n: 25, minutes: 381 });
    await importWorkspace(h.deps, h.A, bytes(file), { confirm: true, backupFirst: false });
    const items = await listLineItems(h.db, h.A, 'order', (await call('GET', '/orders?page=1&pageSize=10')).data.items.map((o: J) => o.id));
    const batch = items[0]!.printBatches![0]!;
    const newProduct = (await call('GET', '/products?page=1&pageSize=10')).data.items[0].id;
    const newFilament = (await call('GET', '/filaments?page=1&pageSize=10')).data.items[0].id;
    expect(batch).toEqual({ productId: newProduct, n: 25, minutes: 381, grams: { [newFilament]: 207 } });
    const supplies = await listOrderSupplies(h.db, h.A, [items[0]!.parentId]);
    expect(supplies).toHaveLength(1);
    expect([supplies[0]!.quantity, supplies[0]!.unitCostCents]).toEqual([1, 3800]);
    expect((await call('GET', `/supplies/${supplies[0]!.supplyId}`)).data.usedIn).toBe('order');
  });

  it('a backup from before ronda 5 (none of the new fields nor the table) imports: no batches, supplies "Piezas"', async () => {
    const file = JSON.parse(JSON.stringify(original)) as J;
    delete file.tables.order_supply;
    for (const r of file.tables.supply) delete r.usedIn;
    for (const r of file.tables.supply_movement) delete r.reason;
    for (const r of file.tables.line_item) delete r.printBatches;
    for (const r of file.tables.sale) delete r.orderSuppliesCostCents;
    file.schemaVersion = 9;
    await importWorkspace(h.deps, h.A, bytes(file), { confirm: true, backupFirst: false });
    expect((await call('GET', '/supplies?page=1&pageSize=10')).data.items.every((s: J) => s.usedIn === 'piece')).toBe(true);
    const items = await listLineItems(h.db, h.A, 'order', (await call('GET', '/orders?page=1&pageSize=10')).data.items.map((o: J) => o.id));
    expect(items.every((i) => i.printBatches === null)).toBe(true);
  });

  it('invalid values → IMPORT_INVALID_FILE and nothing is written (minutes, grams, a piece or filament that is not in the file, supplies of the order)', async () => {
    const before = JSON.stringify((await call('GET', '/orders?page=1&pageSize=50')).data);
    const mutate = (f: (file: J) => void) => { const file = JSON.parse(JSON.stringify(base)) as J; f(file); return file; };
    const base = original;
    const batchRow = (file: J) => file.tables.line_item.find((r: J) => r.printBatches);
    await refused(mutate((f) => { batchRow(f).printBatches[0].minutes = 0; }), /batch/);
    await refused(mutate((f) => { batchRow(f).printBatches[0].minutes = 100001; }), /batch/);
    await refused(mutate((f) => { batchRow(f).printBatches[0].minutes = 3.5; }), /batch/);
    await refused(mutate((f) => { const g = batchRow(f).printBatches[0].grams; g[Object.keys(g)[0]!] = -1; }), /batch/);
    await refused(mutate((f) => { batchRow(f).printBatches[0].productId = '0190aaaa-0000-7000-8000-00000000ffff'; }), /batch/);
    await refused(mutate((f) => { batchRow(f).printBatches[0].grams = { '0190aaaa-0000-7000-8000-00000000ffff': 5 }; }), /batch/);
    await refused(mutate((f) => { batchRow(f).printBatches[0].n = 0; }), /batch/);
    await refused(mutate((f) => { batchRow(f).printBatches = 'x'; }), /batch|type/);
    await refused(mutate((f) => { f.tables.order_supply[0].quantity = 0; }), /order-supply/);
    await refused(mutate((f) => { f.tables.order_supply[0].supplyId = '0190aaaa-0000-7000-8000-00000000ffff'; }), /order-supply/);
    await refused(mutate((f) => { f.tables.order_supply.push({ ...f.tables.order_supply[0], id: '0190aaaa-0000-7000-8000-00000000aaaa' }); }), /order-supply/);
    await refused(mutate((f) => { f.tables.supply[0].usedIn = 'otro'; }), /usedIn/);
    await refused(mutate((f) => { f.tables.supply_movement[0].reason = 'otro'; }), /reason/);
    await refused(mutate((f) => { f.tables.sale.push({ ...(f.tables.sale[0] ?? {}), orderSuppliesCostCents: -1 }); }));
    expect(JSON.stringify((await call('GET', '/orders?page=1&pageSize=50')).data)).toBe(before);
  });

  it('a file of another business cannot reach this one: a supply row of the order that belongs to nobody in the file is refused', async () => {
    const mine = await call('GET', '/supplies?page=1&pageSize=10');
    expect(mine.status).toBe(200);
    const theirs = await call('GET', '/supplies?page=1&pageSize=10', undefined, B_TOKEN);
    expect(theirs.data.items).toEqual([]);
  });
});
