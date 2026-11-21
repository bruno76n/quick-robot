// Export and import with the ronda 7 data (mejoras/ronda-7.md §3): a correction with its replaced entries, its cost revisions and
// a split supply survive a round trip with ids remapped; a backup from before the ronda imports as it is; bad references are refused.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { exportData, importWorkspace } from '../../src/usecases/workspace-data';
import { makeHarness, type Harness } from '../harness';

type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let h: Harness;
const call = async (m: string, p: string, body?: unknown) => {
  const r = await h.call(m, `/api/v1${p}`, body === undefined ? {} : { body });
  return { status: r.status, data: (r.json as J)?.data as J };
};
let original: J;
let packId = '';

beforeAll(async () => {
  h = await makeHarness();
  const printerId = (await call('POST', '/printers', { name: 'A1 mini', costCents: 560000, lifeHours: 4000, maintenanceCentsPerHour: 40, kw: 0.08 })).data.id;
  const customerId = (await call('POST', '/customers', { name: 'Cliente', type: 'Persona' })).data.id;
  const channelId = (await call('GET', '/settings')).data.channels[0].id;
  const pack = (await call('POST', '/supplies', { name: 'Paquete', unit: 'pza', costCents: 50, minimum: 1, note: '', initialStock: 20 })).data;
  packId = pack.id;
  const productId = (await call('POST', '/products', { name: 'Llavero', mode: 'value', priceCents: 1500, hours: 1, extrasCents: 90, printerId, tracksStock: false, filaments: [], supplies: [{ supplyId: packId, qty: 1 }] })).data.id;
  const o = (await call('POST', '/orders', { customerId, channelId, createdOn: '2026-11-01', dueOn: '2026-11-20', accepted: true, items: [{ kind: 'piece', productId, qty: 10, priceCents: 1500 }] })).data;
  await call('POST', `/orders/${o.id}/start-production`, { assignments: o.items.map((it: J) => ({ lineItemId: it.id, printerId })), deductFilament: true });
  await call('POST', `/orders/${o.id}/ready`);
  await call('POST', `/orders/${o.id}/deliver`, { on: '2026-11-03' });
  const split = await call('POST', `/supplies/${packId}/split`, {
    parts: [{ name: 'Argolla', unit: 'pza', quantity: 10, unitCostCents: 50 }, { name: 'Cadena', unit: 'pza', quantity: 10, unitCostCents: 50 }],
    consumption: [{ lineItemId: o.items[0].id, parts: [{ part: 0, quantity: 20 }, { part: 1, quantity: 0 }] }], correctCost: true,
  });
  expect(split.status).toBe(200);
  original = JSON.parse(JSON.stringify(await exportData(h.deps, h.A)));
}, 120_000);
afterAll(() => h.close());

const bytes = (o: unknown) => new TextEncoder().encode(JSON.stringify(o));
const refused = (file: J, reason: RegExp) => importWorkspace(h.deps, h.A, bytes(file), { confirm: true, backupFirst: false })
  .then(() => { throw new Error('should have been refused'); }, (e: J) => { expect(e.code).toBe('IMPORT_INVALID_FILE'); expect(e.details.reason).toMatch(reason); });
const clone = () => JSON.parse(JSON.stringify(original)) as J;

describe('export and import', () => {
  it('the correction, its replaced entries and revisions and the archived supply are exported', () => {
    expect(original.tables.correction).toHaveLength(1);
    expect(original.tables.cost_revision).toHaveLength(1);
    expect(original.tables.supply.filter((s: J) => s.archivedAt)).toHaveLength(1);
    expect(original.tables.supply.filter((s: J) => s.splitFrom === packId)).toHaveLength(2);
    expect(original.tables.supply_movement.some((m: J) => m.supersededBy)).toBe(true);
  });

  it('a round trip keeps the history, the stock and the costs (ids are new)', async () => {
    const before = (await call('GET', '/supplies')).data.items.map((s: J) => [s.name, s.stock]).sort();
    await importWorkspace(h.deps, h.A, bytes(clone()), { confirm: true, backupFirst: false });
    expect((await call('GET', '/supplies')).data.items.map((s: J) => [s.name, s.stock]).sort()).toEqual(before);
    const hist = (await call('GET', '/corrections')).data.items as J[];
    expect(hist).toHaveLength(1);
    expect(hist[0]!.kind).toBe('split_supply');
    expect(hist[0]!.canUndo).toBe(true);
    // The imported correction can be undone: what it replaced counts again.
    expect((await call('POST', `/corrections/${hist[0]!.id}/undo`)).status).toBe(200);
    expect((await call('GET', '/supplies')).data.items.map((s: J) => s.name)).toEqual(['Paquete']);
  });

  it('a backup from before ronda 7 (no corrections, no new columns) imports as it is', async () => {
    const old = clone();
    for (const t of ['correction', 'cost_revision', 'quote', 'quote_item']) delete old.tables[t];
    for (const m of old.tables.supply_movement) { delete m.correctionId; delete m.supersededBy; delete m.lineItemId; }
    for (const s of old.tables.supply) { delete s.archivedAt; delete s.splitFrom; }
    await importWorkspace(h.deps, h.A, bytes(old), { confirm: true, backupFirst: false });
    expect((await call('GET', '/corrections')).data.items).toEqual([]);
  });

  it('bad references or values are refused before anything is written', async () => {
    const stock = async () => JSON.stringify((await call('GET', '/supplies')).data.items);
    const kept = await stock();
    const a = clone(); a.tables.supply_movement[0].correctionId = '0190ffff-0000-7000-8000-00000000ffff';
    await refused(a, /correction-ref/);
    const b = clone(); b.tables.cost_revision[0].correctionId = '0190ffff-0000-7000-8000-00000000ffff';
    await refused(b, /correction-ref/);
    const c = clone(); c.tables.correction[0].kind = 'magic';
    await refused(c, /correction\.kind/);
    const d = clone(); d.tables.supply[1].splitFrom = '0190ffff-0000-7000-8000-00000000ffff';
    await refused(d, /supply-ref/);
    const e = clone(); e.tables.print_run = [{ id: '0190ffff-0000-7000-8000-000000000001', on: '2026-11-01', qty: 1, result: 'fail', hours: 1, reason: 'test', text: 'x', kind: 'other' }];
    await refused(e, /print_run\.kind/);
    expect(await stock()).toBe(kept);
  });
});
