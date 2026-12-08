// Access matrix (docs/12 §11, docs/11 A01): every registered route, called by A with ids of B → 404,
// nothing of B leaks or changes; no session → 401; unknown role → 403. A new route with an id that is not
// in SAMPLES makes this test fail until it is added.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { B_TOKEN } from '../harness';
import { first, seededHarness, type Seeded } from '../seeded';

let s: Seeded;
beforeAll(async () => { s = await seededHarness(); await s.h.call('POST', '/api/v1/backups', { token: B_TOKEN }); }, 120_000);
afterAll(() => s.h.close());

const spool = { filament: { material: 'PLA', color: 'Negro' }, brand: '', costCents: 100, shippingCents: 0, grams: 10, purchasedOn: '2026-11-01' };
const supply = { name: 'X', unit: 'pza', costCents: 1, minimum: 1, note: '' };
const printer = { name: 'X', costCents: 1, lifeHours: 1, maintenanceCentsPerHour: 0, kw: 0 };
const product = () => ({ name: 'X', mode: 'value', priceCents: 100, hours: 1, filaments: [], supplies: [] });

/** How to call each route with ids of workspace B. */
const SAMPLES: Record<string, { path: () => string; body?: () => unknown }> = {
  'GET /api/v1/filaments/:id': { path: () => `/api/v1/filaments/${first(s.b.filament)}` },
  'PATCH /api/v1/spools/:id': { path: () => `/api/v1/spools/${s.b.spool}`, body: () => ({ brand: 'x' }) },
  'DELETE /api/v1/spools/:id': { path: () => `/api/v1/spools/${s.b.spool}` },
  'POST /api/v1/spools/:id/restore': { path: () => `/api/v1/spools/${s.b.spool}/restore` },
  'POST /api/v1/spools/:id/movements': { path: () => `/api/v1/spools/${s.b.spool}/movements`, body: () => ({ kind: 'consumption', grams: -1, on: '2026-11-01' }) },
  'POST /api/v1/spools/:id/finish': { path: () => `/api/v1/spools/${s.b.spool}/finish`, body: () => ({}) },
  'POST /api/v1/spools/:id/weigh': { path: () => `/api/v1/spools/${s.b.spool}/weigh`, body: () => ({ scaleGrams: 300, tareGrams: 200 }) },
  'PATCH /api/v1/channels/:id': { path: () => `/api/v1/channels/${first(s.b.channel)}`, body: () => ({ name: 'x' }) },
  'DELETE /api/v1/channels/:id': { path: () => `/api/v1/channels/${first(s.b.channel)}` },
  'GET /api/v1/supplies/:id': { path: () => `/api/v1/supplies/${first(s.b.supply)}` },
  'PATCH /api/v1/supplies/:id': { path: () => `/api/v1/supplies/${first(s.b.supply)}`, body: () => supply },
  'DELETE /api/v1/supplies/:id': { path: () => `/api/v1/supplies/${first(s.b.supply)}` },
  'POST /api/v1/supplies/:id/restore': { path: () => `/api/v1/supplies/${first(s.b.supply)}/restore` },
  'POST /api/v1/supplies/:id/purchases': { path: () => `/api/v1/supplies/${first(s.b.supply)}/purchases`, body: () => ({ qty: 1, on: '2026-11-01' }) },
  'POST /api/v1/supplies/:id/movements': { path: () => `/api/v1/supplies/${first(s.b.supply)}/movements`, body: () => ({ kind: 'use', mode: 'delta', value: 1, on: '2026-11-01' }) },
  'PATCH /api/v1/suppliers/:id': { path: () => `/api/v1/suppliers/${first(s.b.supplier)}`, body: () => ({ name: 'x' }) },
  'DELETE /api/v1/suppliers/:id': { path: () => `/api/v1/suppliers/${first(s.b.supplier)}` },
  'POST /api/v1/suppliers/:id/restore': { path: () => `/api/v1/suppliers/${first(s.b.supplier)}/restore` },
  'PATCH /api/v1/printers/:id': { path: () => `/api/v1/printers/${first(s.b.printer)}`, body: () => printer },
  'DELETE /api/v1/printers/:id': { path: () => `/api/v1/printers/${first(s.b.printer)}` },
  'POST /api/v1/printers/:id/restore': { path: () => `/api/v1/printers/${first(s.b.printer)}/restore` },
  'POST /api/v1/printers/:id/maintenance': { path: () => `/api/v1/printers/${first(s.b.printer)}/maintenance`, body: () => ({ task: 'x', everyHours: 10 }) },
  'PATCH /api/v1/printers/:id/maintenance/:taskId': { path: () => `/api/v1/printers/${first(s.b.printer)}/maintenance/${s.b.task}`, body: () => ({ task: 'x', everyHours: 10 }) },
  'DELETE /api/v1/printers/:id/maintenance/:taskId': { path: () => `/api/v1/printers/${first(s.b.printer)}/maintenance/${s.b.task}` },
  'POST /api/v1/printers/:id/maintenance/:taskId/complete': { path: () => `/api/v1/printers/${first(s.b.printer)}/maintenance/${s.b.task}/complete`, body: () => ({ on: '2026-11-01' }) },
  'GET /api/v1/products/:id': { path: () => `/api/v1/products/${first(s.b.product)}` },
  'PUT /api/v1/products/:id': { path: () => `/api/v1/products/${first(s.b.product)}`, body: product },
  'POST /api/v1/products/:id/variant': { path: () => `/api/v1/products/${first(s.b.product)}/variant`, body: () => ({ ...product(), variantLabel: 'Azul' }) },
  'GET /api/v1/products/:id/variant-by-filaments': { path: () => `/api/v1/products/${first(s.b.product)}/variant-by-filaments?filKey=0:${first(s.b.filament)}` },
  'DELETE /api/v1/products/:id': { path: () => `/api/v1/products/${first(s.b.product)}` },
  'POST /api/v1/products/:id/restore': { path: () => `/api/v1/products/${first(s.b.product)}/restore` },
  'GET /api/v1/collections/:id': { path: () => `/api/v1/collections/${first(s.b.collection)}` },
  'PUT /api/v1/collections/:id': { path: () => `/api/v1/collections/${first(s.b.collection)}`, body: () => ({ name: 'x', parts: [{ productId: first(s.a.product), qty: 1 }] }) },
  'DELETE /api/v1/collections/:id': { path: () => `/api/v1/collections/${first(s.b.collection)}` },
  'POST /api/v1/collections/:id/restore': { path: () => `/api/v1/collections/${first(s.b.collection)}/restore` },
  'GET /api/v1/files/:id': { path: () => `/api/v1/files/${s.b.file}` },
  'GET /api/v1/stock/:productId': { path: () => `/api/v1/stock/${first(s.b.product)}` },
  'POST /api/v1/stock/:productId/enable': { path: () => `/api/v1/stock/${first(s.b.product)}/enable`, body: () => ({ initialCount: 3 }) },
  'POST /api/v1/stock/:productId/adjust': { path: () => `/api/v1/stock/${first(s.b.product)}/adjust`, body: () => ({ mode: 'delta', value: 1 }) },
  'GET /api/v1/customers/:id': { path: () => `/api/v1/customers/${first(s.b.customer)}` },
  'PATCH /api/v1/customers/:id': { path: () => `/api/v1/customers/${first(s.b.customer)}`, body: () => ({ note: 'x' }) },
  'DELETE /api/v1/customers/:id/logo': { path: () => `/api/v1/customers/${first(s.b.customer)}/logo` },
  'DELETE /api/v1/customers/:id': { path: () => `/api/v1/customers/${first(s.b.customer)}` },
  'POST /api/v1/customers/:id/restore': { path: () => `/api/v1/customers/${first(s.b.customer)}/restore` },
  'GET /api/v1/sales/:id': { path: () => `/api/v1/sales/${s.b.sale}` },
  'PATCH /api/v1/sales/:id': { path: () => `/api/v1/sales/${s.b.sale}`, body: () => ({ note: 'x' }) },
  'DELETE /api/v1/sales/:id': { path: () => `/api/v1/sales/${s.b.sale}` },
  'POST /api/v1/sales/:id/restore': { path: () => `/api/v1/sales/${s.b.sale}/restore` },
  'POST /api/v1/sales/:id/payments': { path: () => `/api/v1/sales/${s.b.saleWithPayment}/payments`, body: () => ({ on: '2026-11-01', amountCents: 100 }) },
  'DELETE /api/v1/sales/:id/payments/:paymentId': { path: () => `/api/v1/sales/${s.b.saleWithPayment}/payments/${s.b.salePayment}` },
  'POST /api/v1/sales/:id/return': { path: () => `/api/v1/sales/${s.b.sale}/return`, body: () => ({ on: '2026-11-01', restock: true }) },
  'GET /api/v1/orders/:id': { path: () => `/api/v1/orders/${s.b.order[6]}` },
  'PUT /api/v1/orders/:id': { path: () => `/api/v1/orders/${s.b.order[6]}`, body: () => ({ customerId: first(s.a.customer), channelId: first(s.a.channel), createdOn: '2026-11-01', dueOn: '2026-11-05', items: [{ kind: 'piece', productId: first(s.a.product), qty: 1, priceCents: 100 }] }) },
  'DELETE /api/v1/orders/:id': { path: () => `/api/v1/orders/${s.b.order[6]}` },
  'POST /api/v1/orders/:id/restore': { path: () => `/api/v1/orders/${s.b.order[6]}/restore` },
  'POST /api/v1/orders/:id/accept': { path: () => `/api/v1/orders/${s.b.order[6]}/accept` },
  'POST /api/v1/orders/:id/start-production': { path: () => `/api/v1/orders/${s.b.order[5]}/start-production`, body: () => ({ assignments: [], deductFilament: false }) },
  'POST /api/v1/orders/:id/reassign-printers': { path: () => `/api/v1/orders/${s.b.order[3]}/reassign-printers`, body: () => ({ assignments: [] }) },
  'POST /api/v1/orders/:id/ready': { path: () => `/api/v1/orders/${s.b.order[3]}/ready` },
  'POST /api/v1/orders/:id/deliver': { path: () => `/api/v1/orders/${s.b.order[2]}/deliver`, body: () => ({ on: '2026-11-01' }) },
  'POST /api/v1/orders/:id/cancel': { path: () => `/api/v1/orders/${s.b.order[6]}/cancel`, body: () => ({ reason: 'x' }) },
  'POST /api/v1/orders/:id/payments': { path: () => `/api/v1/orders/${s.b.order[6]}/payments`, body: () => ({ on: '2026-11-01', amountCents: 100 }) },
  'DELETE /api/v1/orders/:id/payments/:paymentId': { path: () => `/api/v1/orders/${s.b.orderWithPayment}/payments/${s.b.orderPayment}` },
  'POST /api/v1/printers/:id/queue/:entryId/finish': { path: () => `/api/v1/printers/${s.b.queue.printerId}/queue/${s.b.queue.entryId}/finish` },
  'GET /api/v1/print-runs/:id': { path: () => `/api/v1/print-runs/${s.b.printRun}` },
  'DELETE /api/v1/print-runs/:id': { path: () => `/api/v1/print-runs/${s.b.printRun}` },
  'POST /api/v1/print-runs/:id/order': { path: () => `/api/v1/print-runs/${s.b.printRun}/order`, body: () => ({ orderId: null }) },
  'PATCH /api/v1/expenses/:id': { path: () => `/api/v1/expenses/${s.b.expense}`, body: () => ({ on: '2026-11-01', concept: 'x', category: 'Otros', amountCents: 1, recurring: false }) },
  'DELETE /api/v1/expenses/:id': { path: () => `/api/v1/expenses/${s.b.expense}` },
  'POST /api/v1/expenses/:id/restore': { path: () => `/api/v1/expenses/${s.b.expense}/restore` },
  // Ronda 7: corrections of B's supplies, orders, products and history.
  'POST /api/v1/supplies/:id/split': { path: () => `/api/v1/supplies/${first(s.b.supply)}/split`, body: () => ({ parts: [{ name: 'A', quantity: 1, unitCostCents: 1 }, { name: 'B', quantity: 1, unitCostCents: 1 }] }) },
  'GET /api/v1/supplies/:id/split-preview': { path: () => `/api/v1/supplies/${first(s.b.supply)}/split-preview` },
  'POST /api/v1/orders/:id/consumption': { path: () => `/api/v1/orders/${s.b.order[6]}/consumption`, body: () => ({ lineItemId: first(s.a.product), supplies: [], reason: 'count' }) },
  'POST /api/v1/products/:id/recipe-change': { path: () => `/api/v1/products/${first(s.b.product)}/recipe-change`, body: () => ({ includeDone: true }) },
  'POST /api/v1/corrections/:id/undo': { path: () => `/api/v1/corrections/${s.b.correction}/undo` },
  'GET /api/v1/corrections/:id': { path: () => `/api/v1/corrections/${s.b.correction}` },
  // Ronda 7: quotes of B.
  'GET /api/v1/quotes/:id': { path: () => `/api/v1/quotes/${s.b.quote}` },
  'PATCH /api/v1/quotes/:id': { path: () => `/api/v1/quotes/${s.b.quote}`, body: () => ({ items: [{ name: 'x', quantity: 1, priceCents: 1 }] }) },
  'POST /api/v1/quotes/:id/status': { path: () => `/api/v1/quotes/${s.b.quote}/status`, body: () => ({ status: 'sent' }) },
  'POST /api/v1/quotes/:id/accept': { path: () => `/api/v1/quotes/${s.b.quote}/accept`, body: () => ({ variants: [] }) },
  'DELETE /api/v1/quotes/:id': { path: () => `/api/v1/quotes/${s.b.quote}` },
  'POST /api/v1/quotes/:id/restore': { path: () => `/api/v1/quotes/${s.b.quote}/restore` },
  // Backups are per business: B has today's backup (made in beforeAll), A asking for it gets 404.
  'POST /api/v1/backups/:id/restore': { path: () => '/api/v1/backups/2026-11-01/restore', body: () => ({ confirm: true }) },
};

/** Writes of A that point to entities of B through the body must also fail (404) and leave B intact. */
const BODY_REFS: { method: string; path: () => string; body: () => unknown }[] = [
  { method: 'POST', path: () => '/api/v1/spools', body: () => ({ ...spool, filament: undefined, filamentId: first(s.b.filament) }) },
  { method: 'POST', path: () => '/api/v1/supplies', body: () => ({ ...supply, supplierId: first(s.b.supplier) }) },
  { method: 'POST', path: () => '/api/v1/products', body: () => ({ ...product(), printerId: first(s.b.printer) }) },
  { method: 'POST', path: () => '/api/v1/products', body: () => ({ ...product(), filaments: [{ filamentId: first(s.b.filament), grams: 1 }] }) },
  { method: 'POST', path: () => '/api/v1/products', body: () => ({ ...product(), supplies: [{ supplyId: first(s.b.supply), qty: 1 }] }) },
  { method: 'POST', path: () => '/api/v1/products', body: () => ({ ...product(), photoFileId: s.b.file }) },
  { method: 'POST', path: () => '/api/v1/collections', body: () => ({ name: 'x', parts: [{ productId: first(s.b.product), qty: 1 }] }) },
  { method: 'POST', path: () => '/api/v1/sales', body: () => ({ on: '2026-11-01', channelId: first(s.b.channel), items: [{ kind: 'piece', productId: first(s.a.product), qty: 1, priceCents: 1 }] }) },
  { method: 'POST', path: () => '/api/v1/sales', body: () => ({ on: '2026-11-01', channelId: first(s.a.channel), customerId: first(s.b.customer), items: [{ kind: 'piece', productId: first(s.a.product), qty: 1, priceCents: 1 }] }) },
  { method: 'POST', path: () => '/api/v1/sales', body: () => ({ on: '2026-11-01', channelId: first(s.a.channel), items: [{ kind: 'piece', productId: first(s.b.product), qty: 1, priceCents: 1 }] }) },
  { method: 'POST', path: () => '/api/v1/sales', body: () => ({ on: '2026-11-01', channelId: first(s.a.channel), items: [{ kind: 'set', collectionId: first(s.b.collection), qty: 1, priceCents: 1 }] }) },
  { method: 'POST', path: () => '/api/v1/orders', body: () => ({ customerId: first(s.b.customer), channelId: first(s.a.channel), createdOn: '2026-11-01', dueOn: '2026-11-02', accepted: false, items: [{ kind: 'piece', productId: first(s.a.product), qty: 1, priceCents: 1 }] }) },
  { method: 'POST', path: () => '/api/v1/print-runs', body: () => ({ on: '2026-11-01', productId: first(s.b.product), qty: 1, result: 'ok', hours: 1, reason: 'stock', filaments: [] }) },
  // Ronda 7: a quote of A with a customer, a product, a filament, a printer or a supply of B; a print without a piece charged to an order of B.
  { method: 'POST', path: () => '/api/v1/quotes', body: () => ({ customerId: first(s.b.customer), items: [{ name: 'x', quantity: 1, priceCents: 1 }] }) },
  { method: 'POST', path: () => '/api/v1/quotes', body: () => ({ items: [{ productId: first(s.b.product), quantity: 1, priceCents: 1 }] }) },
  { method: 'POST', path: () => '/api/v1/quotes', body: () => ({ items: [{ name: 'x', quantity: 1, priceCents: 1, overrides: { filaments: [{ filamentId: first(s.b.filament), grams: 1 }] } }] }) },
  { method: 'POST', path: () => '/api/v1/quotes', body: () => ({ items: [{ name: 'x', quantity: 1, priceCents: 1, overrides: { printerId: first(s.b.printer) } }] }) },
  { method: 'POST', path: () => '/api/v1/quotes', body: () => ({ items: [{ name: 'x', quantity: 1, priceCents: 1, overrides: { supplies: [{ supplyId: first(s.b.supply), quantity: 1 }] } }] }) },
  { method: 'POST', path: () => '/api/v1/print-runs', body: () => ({ on: '2026-11-01', kind: 'test', text: 'x', hours: 0, orderId: s.b.order[6], filaments: [] }) },
  { method: 'POST', path: () => '/api/v1/print-runs', body: () => ({ on: '2026-11-01', kind: 'test', text: 'x', hours: 1, printerId: first(s.b.printer), filaments: [] }) },
  { method: 'POST', path: () => '/api/v1/print-runs', body: () => ({ on: '2026-11-01', productId: first(s.a.product), qty: 1, printerId: first(s.b.printer), result: 'ok', hours: 1, reason: 'stock', filaments: [] }) },
  { method: 'POST', path: () => '/api/v1/print-runs', body: () => ({ on: '2026-11-01', text: 'x', qty: 1, result: 'ok', hours: 1, reason: 'test', filaments: [{ filamentId: first(s.b.filament), grams: 1 }] }) },
  // Ronda 6: a failed print charged to an order of B, and a print of B or A linked to an order of the other business.
  { method: 'POST', path: () => '/api/v1/print-runs', body: () => ({ on: '2026-11-01', productId: first(s.a.product), qty: 1, result: 'fail', hours: 1, reason: 'order', orderId: s.b.order[6], filaments: [] }) },
  { method: 'POST', path: () => `/api/v1/print-runs/${s.a.printRun}/order`, body: () => ({ orderId: s.b.order[6] }) },
  { method: 'POST', path: () => `/api/v1/orders/${s.a.order[5]}/start-production`, body: () => ({ assignments: [{ lineItemId: s.a.sale, printerId: first(s.b.printer) }], deductFilament: false }) },
];

const snapshotB = async () => {
  const paths = ['/api/v1/filaments?pageSize=200', '/api/v1/supplies', '/api/v1/suppliers', '/api/v1/printers', '/api/v1/products', '/api/v1/products/options', '/api/v1/collections', '/api/v1/settings',
    `/api/v1/filaments/${first(s.b.filament)}`, `/api/v1/supplies/${first(s.b.supply)}`, `/api/v1/products/${first(s.b.product)}`,
    '/api/v1/stock', '/api/v1/customers', '/api/v1/orders?pageSize=200', '/api/v1/sales?pageSize=200', '/api/v1/print-runs', '/api/v1/expenses', '/api/v1/reports?period=all'];
  return JSON.stringify(await Promise.all(paths.map(async (p) => (await s.h.call('GET', p, { token: B_TOKEN })).json.data)));
};
const allB = () => [...Object.values(s.b).flatMap((v) => (typeof v === 'string' ? [v] : Object.values(v)))];

describe('access matrix', () => {
  it('every route with an id has a sample', () => {
    const withId = s.h.app.routes.filter((r) => r.path.includes(':')).map((r) => `${r.method} ${r.path}`);
    expect(withId.filter((k) => !SAMPLES[k])).toEqual([]);
  });

  it('A calling routes with ids of B gets 404, without B ids in the answer, and B is unchanged', async () => {
    const before = await snapshotB();
    for (const r of s.h.app.routes.filter((x) => x.path.includes(':'))) {
      const sample = SAMPLES[`${r.method} ${r.path}`]!;
      const res = await s.h.call(r.method, sample.path(), sample.body ? { body: sample.body() } : {});
      expect(res.status, `${r.method} ${r.path}`).toBe(404);
      const text = JSON.stringify(res.json);
      for (const id of allB()) expect(text).not.toContain(id);
    }
    for (const w of BODY_REFS) expect((await s.h.call(w.method, w.path(), { body: w.body() })).status, w.path()).toBe(404);
    expect(await snapshotB()).toBe(before);
  });

  it('a spool of B chosen in the body (Registrar impresión, Poner en producción) → 404 for the spool; nothing changes (ronda 4 · D)', async () => {
    const before = await snapshotB();
    const run = await s.h.call('POST', '/api/v1/print-runs', { body: { on: '2026-11-01', text: 'x', qty: 1, result: 'ok', hours: 0, reason: 'test', filaments: [{ filamentId: first(s.a.filament), grams: 1, spools: [{ spoolId: s.b.spool }] }] } });
    expect([run.status, run.json.details?.entity]).toEqual([404, 'spool']);
    // An order of A that can start, with a real item and printer of A: only the spool is of B.
    const orders = (await s.h.call('GET', '/api/v1/orders?pageSize=200')).json.data as { items: { id: string; status: string }[] };
    const order = orders.items.find((o) => o.status === 'accepted')!;
    const detail = (await s.h.call('GET', `/api/v1/orders/${order.id}`)).json.data as { items: { id: string; toPrint: number }[] };
    const item = detail.items.find((it) => it.toPrint > 0)!;
    const printers = (await s.h.call('GET', '/api/v1/printers')).json.data as { items: { id: string }[] };
    const start = await s.h.call('POST', `/api/v1/orders/${order.id}/start-production`, { body: { assignments: [{ lineItemId: item.id, printerId: printers.items[0]!.id, startSpools: [{ filamentId: first(s.a.filament), spoolId: s.b.spool }] }], deductFilament: true } });
    expect([start.status, start.json.details?.entity]).toEqual([404, 'spool']);
    expect((await s.h.call('GET', `/api/v1/orders/${order.id}`)).json.data).toMatchObject({ status: 'accepted' });
    expect(await snapshotB()).toBe(before);
  });

  it('lists of A never contain anything of B', async () => {
    for (const r of s.h.app.routes.filter((x) => x.method === 'GET' && !x.path.includes(':'))) {
      const text = JSON.stringify((await s.h.call('GET', r.path)).json);
      for (const id of allB()) expect(text, r.path).not.toContain(id);
    }
  });

  it('no session → 401 on every route', async () => {
    for (const r of s.h.app.routes) {
      const path = r.path.replace(/:[a-zA-Z]+/g, '00000000-0000-7000-8000-000000000000');
      const res = await s.h.call(r.method, path, { token: null, ...(r.method === 'GET' || r.method === 'DELETE' ? {} : { body: {} }) });
      expect(res.status, `${r.method} ${r.path}`).toBe(401);
    }
  });

  it('an unknown role → 403 on every route (deny by default)', async () => {
    for (const r of s.h.app.routes) {
      const path = r.path.replace(/:[a-zA-Z]+/g, '00000000-0000-7000-8000-000000000000');
      const res = await s.h.call(r.method, path, { token: 'token-nobody', ...(r.method === 'GET' || r.method === 'DELETE' ? {} : { body: {} }) });
      expect(res.status, `${r.method} ${r.path}`).toBe(403);
    }
  });

  it('invalid ids (not UUID, injection, relative paths) → 404 before the database', async () => {
    for (const bad of ['abc', "1'%20or%20'1'='1", '..%2F..%2Fetc%2Fpasswd']) {
      for (const base of ['filaments', 'products', 'supplies', 'collections', 'files']) expect((await s.h.call('GET', `/api/v1/${base}/${bad}`)).status).toBe(404);
    }
  });
});
