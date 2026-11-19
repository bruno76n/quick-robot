// Export and import with the ronda 6 data (mejoras/ronda-6.md §3): a failure charged to an order and the failure columns of a sale survive a
// round trip with their ids remapped; a backup from before ronda 6 imports as it is; invalid values are refused before anything is written.
import { listPrintRuns } from '@app/db';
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
beforeAll(async () => {
  h = await makeHarness();
  const printerId = (await call('POST', '/printers', { name: 'A1 mini', costCents: 560000, lifeHours: 4000, maintenanceCentsPerHour: 40, kw: 0.08 })).data.id;
  const filamentId = (await addSpool(h.deps, h.A, validSpool({ filament: { material: 'PLA', color: 'Blanco' }, costCents: 38000, shippingCents: 0 }))).spool.filamentId;
  const productId = (await call('POST', '/products', { name: 'Placa', mode: 'value', priceCents: 15000, hours: 2.5, printerId, tracksStock: true, filaments: [{ filamentId, grams: 30 }], supplies: [] })).data.id;
  await call('POST', `/stock/${productId}/enable`, { initialCount: 5 });
  const customerId = (await call('POST', '/customers', { name: 'Cliente', type: 'Persona' })).data.id;
  const channelId = (await call('GET', '/settings')).data.channels[0].id;
  const o = (await call('POST', '/orders', { customerId, channelId, createdOn: '2026-11-01', dueOn: '2026-11-20', accepted: true, items: [{ kind: 'piece', productId, qty: 1, priceCents: 15000, fromStock: { [productId]: 1 } }] })).data;
  await call('POST', '/print-runs', { on: '2026-11-02', productId, qty: 1, printerId, result: 'fail', hours: 2.5, reason: 'order', orderId: o.id, filaments: [{ filamentId, grams: 30 }] });
  await call('POST', `/orders/${o.id}/ready`);
  await call('POST', `/orders/${o.id}/deliver`, { on: '2026-11-03' });
  original = JSON.parse(JSON.stringify(await exportData(h.deps, h.A)));
});
afterAll(() => h.close());

const bytes = (o: unknown) => new TextEncoder().encode(JSON.stringify(o));
const refused = (file: J, reason?: RegExp) => importWorkspace(h.deps, h.A, bytes(file), { confirm: true, backupFirst: false })
  .then(() => { throw new Error('should have been refused'); }, (e: J) => { expect(e.code).toBe('IMPORT_INVALID_FILE'); if (reason) expect(e.details.reason).toMatch(reason); });
const clone = () => JSON.parse(JSON.stringify(original)) as J;

describe('export and import', () => {
  it('the loss, the order of a failed print and the failure columns of the sale are exported and survive a round trip with ids remapped', async () => {
    const file = clone();
    const run = file.tables.print_run.find((r: J) => r.result === 'fail');
    expect([run.lossCents, run.orderId === null]).toEqual([1707, false]);
    expect(file.tables.sale[0]).toMatchObject({ failureReserveCents: 90, failureCostCents: 1617 });
    await importWorkspace(h.deps, h.A, bytes(file), { confirm: true, backupFirst: false });
    const orderId = (await call('GET', '/orders?page=1&pageSize=10')).data.items[0].id;
    const runs = await listPrintRuns(h.db, h.A, {});
    expect(runs.find((r) => r.result === 'fail')).toMatchObject({ lossCents: 1707, orderId });
    expect(runs.find((r) => r.result === 'fail')!.orderId).not.toBe(run.orderId);
    const sale = (await call('GET', '/sales?page=1&pageSize=10')).data.items[0];
    expect([sale.costCents, sale.profitCents]).toEqual([3414, 11586]);
  });

  it('a backup from before ronda 6 (none of the new columns) imports: no loss, no failure cost in the sale', async () => {
    const file = clone();
    for (const r of file.tables.print_run) delete r.lossCents;
    for (const r of file.tables.sale) { delete r.failureReserveCents; delete r.failureCostCents; }
    file.schemaVersion = 10;
    await importWorkspace(h.deps, h.A, bytes(file), { confirm: true, backupFirst: false });
    expect((await listPrintRuns(h.db, h.A, {})).every((r) => r.lossCents === null)).toBe(true);
    const sale = (await call('GET', '/sales?page=1&pageSize=10')).data.items[0];
    expect(sale.costCents).toBe(1797);
  });

  it('invalid values → IMPORT_INVALID_FILE and nothing is written (negative or fractional loss, an order that is not in the file, bad sale columns)', async () => {
    const before = JSON.stringify((await call('GET', '/sales?page=1&pageSize=50')).data);
    const mutate = (f: (file: J) => void) => { const file = clone(); f(file); return file; };
    const fail = (file: J) => file.tables.print_run.find((r: J) => r.result === 'fail');
    await refused(mutate((f) => { fail(f).lossCents = -1; }), /lossCents/);
    await refused(mutate((f) => { fail(f).lossCents = 1.5; }), /lossCents/);
    await refused(mutate((f) => { fail(f).orderId = '0190aaaa-0000-7000-8000-00000000ffff'; }), /print-run-order/);
    await refused(mutate((f) => { f.tables.sale[0].failureReserveCents = -5; }), /failureReserveCents/);
    await refused(mutate((f) => { f.tables.sale[0].failureCostCents = 'x'; }), /type|failureCostCents/);
    expect(JSON.stringify((await call('GET', '/sales?page=1&pageSize=50')).data)).toBe(before);
  });
});
