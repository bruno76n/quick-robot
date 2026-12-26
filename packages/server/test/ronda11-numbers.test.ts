// Ronda 11 · phase 0 (docs/mejoras/ronda-11.md §1 and §8): «los datos que existen … y una copia de los datos de la ronda 10 con grupos de
// opciones dan los mismos números después de migrar». The seed and the v7 backup are measured by the ronda 9, 10 and 10pv measures; this one
// builds, on the development seed, the data of ronda 10's options (a piece with a required group of supplies and an optional typed one;
// sales with options, one returned with restock and one deleted; orders with options delivered, accepted, cancelled; a plate of two rows),
// and measures what they show: the piece, sales, orders, Existencias, the supplies, Reportes and the export. The same data restored from its
// committed copy (docs/mejoras/medidas-ronda11/datos-r10-opciones.json, written with the baseline) in another business is measured too: it
// is how the data of ronda 10 arrive to a later version.
// Compared with docs/mejoras/medidas-ronda11/numeros-base.json: a changed or missing key fails; an added key is allowed unless R11_STRICT=1.
//   R11_OUT=<path>     also writes the measure there (the collector uses <set>/<phase>-<when>/numeros-r11.json)
//   R11_WRITE_BASE=1   writes the baseline (and the copy of the data) and skips the comparison
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { diffJson, formatDiffs } from '../../../e2e/support/r9-diff';
import { applyDevelopmentSeed } from '../src/dev-seed';
import { exportData } from '../src/usecases/workspace-data';
import { A_TOKEN, B_TOKEN, makeHarness, type Harness } from './harness';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const DIR = resolve(ROOT, 'docs/mejoras/medidas-ronda11');
const BASE = resolve(DIR, 'numeros-base.json');
const DATA = resolve(DIR, 'datos-r10-opciones.json');
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const writeBase = process.env.R11_WRITE_BASE === '1';
/**
 * Ronda 12 (docs/mejoras/ronda-12.md §1): the data built here register a plate of 20 llaveros and 10 without options to Existencias, then
 * sell them; since ronda 12 a piece sold from Existencias costs its shelf's average (the plate's real cost), not the piece's. These are the
 * keys of the built data that follow from it (sales, orders that take from the shelf, and their sums); the restored copy must not move.
 */
const R12_CHANGED = ['$.built.sales', '$.built.orders', '$.built.salesTotals', '$.built.reports'];

type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let h: Harness;
const call = async (method: string, path: string, body?: unknown, token = A_TOKEN) => {
  const r = await h.call(method, `/api/v1${path}`, { token, ...(body === undefined ? {} : { body }) });
  if (r.status >= 300) throw new Error(`${method} ${path} → ${r.status} ${JSON.stringify(r.json)}`);
  return r.json?.data as J;
};

/** The data of ronda 10's options, written through the API as a person would (fixed clock: 2026-11-01). */
async function buildOptionsData() {
  await call('PATCH', '/settings', { purgePct: 0 });
  const fils = ((await call('GET', '/filaments?pageSize=200')).items as J[]).filter((f) => f.spoolCount > 0 && f.remainingGrams >= 500);
  const white = fils[0]!;
  const black = fils[1]!;
  const printer = ((await call('GET', '/printers')).items as J[])[0]!.id as string;
  const channel = ((await call('GET', '/settings')).channels as J[])[0]!.id as string;
  const customer = ((await call('GET', '/customers')) as J[])[0]!.id as string;
  const supply = async (name: string, costCents: number, initialStock: number) => (await call('POST', '/supplies', { name, unit: 'pza', costCents, minimum: 0, note: '', initialStock })).id as string;
  const negra = await supply('Correa negra (r10)', 400, 30);
  const roja = await supply('Correa roja (r10)', 400, 6);
  const piel = await supply('Correa de piel (r10)', 1200, 12);
  const piece = (name: string, extra: J) => ({ name, mode: 'value', priceCents: 12000, hours: 31 / 60, prepMinutes: 6, extrasCents: 0, tracksStock: true, filaments: [{ filamentId: black.id, grams: 9, minutes: 25 }], supplies: [], ...extra });
  const llavero = (await call('POST', '/products', piece('Llavero con correa (r10)', {
    optionGroups: [
      { name: 'Correa', required: true, options: [
        { name: 'Negra', hex: '#1d1d1f', supplyId: negra, priceDeltaCents: 0 }, { name: 'Roja', hex: '#d22f2f', supplyId: roja, priceDeltaCents: 0 },
        { name: 'De piel', supplyId: piel, priceDeltaCents: 2000 },
      ] },
      { name: 'Grabado', required: false, options: [{ name: 'Nombre', costCents: 150, priceDeltaCents: 3000 }] },
    ],
  }))).id as string;
  const plain = (await call('POST', '/products', piece('Llavero sin opciones (r10)', { prepMinutes: 0, filaments: [{ filamentId: white.id, grams: 12 }] }))).id as string;
  const opt = async (name: string) => ((await call('GET', `/products/${llavero}`)).optionGroups as J[]).flatMap((g) => g.options as J[]).find((o) => o.name === name)!.id as string;
  const o = { negra: await opt('Negra'), roja: await opt('Roja'), piel: await opt('De piel'), nombre: await opt('Nombre') };
  // A plate of two rows to Existencias: 20 llaveros with options and 10 without.
  await call('POST', '/print-plates', { on: '2026-11-01', printerId: printer, rows: [{ productId: llavero, qty: 20, reason: 'stock' }, { productId: plain, qty: 10, reason: 'stock' }] });
  const line = (qty: number, priceCents: number, options?: string[], productId = llavero) => ({ kind: 'piece', productId, qty, priceCents, ...(options ? { options } : {}) });
  const sale = async (items: J[], extra: J = {}) => (await call('POST', '/sales', { on: '2026-11-01', channelId: channel, items, ...extra })).id as string;
  // Case O1 of ronda 10 and its neighbours.
  await sale([line(6, 12000, [o.negra]), line(4, 14000, [o.piel])]);
  await sale([line(2, 15000, [o.negra, o.nombre]), line(1, 9000, undefined, plain)], { customerId: customer, paidNowCents: 10000 });
  const returned = await sale([line(2, 12000, [o.roja])]);
  await call('POST', `/sales/${returned}/return`, { on: '2026-11-01', restock: true, refundCents: 0, note: 'No le gustó' });
  const deleted = await sale([line(1, 12000, [o.negra])]);
  await call('DELETE', `/sales/${deleted}`);
  // Orders: one delivered (2 from the shelf, 3 printed), one accepted, one cancelled.
  const order = async (items: J[]) => (await call('POST', '/orders', { customerId: customer, channelId: channel, createdOn: '2026-11-01', dueOn: '2026-11-08', items, accepted: false })).id as string;
  const delivered = await order([{ ...line(5, 14000, [o.piel]), fromStock: { [llavero]: 2 } }, { ...line(2, 9000, undefined, plain), fromStock: { [plain]: 2 } }]);
  await call('POST', `/orders/${delivered}/accept`);
  await call('POST', `/orders/${delivered}/ready`).catch(async () => {
    const d = await call('GET', `/orders/${delivered}`);
    await call('POST', `/orders/${delivered}/start-production`, { assignments: (d.items as J[]).filter((it) => it.toPrint > 0).map((it) => ({ lineItemId: it.id, printerId: printer })), deductFilament: true });
    await call('POST', `/orders/${delivered}/ready`);
  });
  await call('POST', `/orders/${delivered}/deliver`, { on: '2026-11-01', note: '' });
  const accepted = await order([{ ...line(3, 15000, [o.roja, o.nombre]), fromStock: { [llavero]: 3 } }]);
  await call('POST', `/orders/${accepted}/accept`);
  const cancelled = await order([line(2, 12000, [o.negra])]);
  await call('POST', `/orders/${cancelled}/accept`);
  await call('POST', `/orders/${cancelled}/cancel`, { reason: 'Ya no lo quiso', refundCents: 0 });
  return { llavero, plain, supplies: [negra, roja, piel] };
}

/** Drops what changes between runs and is not a number of the business (timestamps). */
const stable = (v: unknown): unknown => JSON.parse(JSON.stringify(v, (k, x) => (k === 'createdAt' || k === 'updatedAt' || k === 'exportedAt' || k === 'deletedAt' ? undefined : x)));

async function measure(token: string) {
  const get = (path: string) => call('GET', path, undefined, token);
  const names = new Map<string, string>();
  const products = (await get('/products?pageSize=200')).items as J[];
  for (const p of products) { names.set(p.id, `pieza:${p.displayName}`); for (const v of (p.variants ?? []) as J[]) names.set(v.id, `pieza:${v.displayName ?? v.name}`); }
  for (const f of (await get('/filaments?pageSize=200')).items as J[]) names.set(f.id, `filamento:${f.material} ${f.color}`);
  for (const x of (await get('/printers')).items as J[]) names.set(x.id, `impresora:${x.name}`);
  const supplies = ((await get('/supplies')).items ?? []) as J[];
  for (const x of supplies) names.set(x.id, `insumo:${x.name}`);
  for (const c of ((await get('/customers')) ?? []) as J[]) names.set(c.id, `cliente:${c.name}`);
  const orders = (await get('/orders?pageSize=200')).items as J[];
  for (const o of orders) names.set(o.id, `pedido:#${o.number}`);
  const ours = products.filter((p) => `${p.name}`.endsWith('(r10)'));
  const name = (v: unknown) => JSON.parse(JSON.stringify(stable(v)).replace(UUID, (id) => names.get(id) ?? '<id>'));
  // Option groups and options are named by what they say (their ids change with each run).
  for (const p of ours) for (const g of ((await get(`/products/${p.id}`)).optionGroups ?? []) as J[]) { names.set(g.id, `grupo:${g.name}`); for (const o of g.options as J[]) names.set(o.id, `opción:${g.name}/${o.name}`); }

  const pieces: J = {};
  for (const p of ours) pieces[p.displayName] = name(await get(`/products/${p.id}`));
  const stock: J = {};
  for (const p of ours) stock[p.displayName] = name(await get(`/stock/${p.id}`));
  const sales = (await get('/sales?pageSize=200')).items as J[];
  const saleDetails: J[] = [];
  for (const s of sales) {
    const d = await get(`/sales/${s.id}`);
    if ((d.items as J[]).some((it) => ours.some((p) => p.id === it.productId))) saleDetails.push(name({ ...d, id: undefined, payments: (d.payments as J[]).map((p) => ({ ...p, id: undefined })), items: (d.items as J[]).map((it) => ({ ...it, id: undefined })) }));
  }
  const orderDetails: J = {};
  for (const o of orders) {
    const d = await get(`/orders/${o.id}`);
    if ((d.items as J[]).some((it) => ours.some((p) => p.id === it.productId))) orderDetails[`#${o.number}`] = name({ ...d, id: undefined, items: (d.items as J[]).map((it) => ({ ...it, id: undefined })) });
  }
  const sup: J = {};
  for (const x of supplies.filter((s) => `${s.name}`.endsWith('(r10)'))) sup[x.name] = name(await get(`/supplies/${x.id}`));
  return {
    pieces, stock, sales: saleDetails, orders: orderDetails, supplies: sup,
    salesTotals: (await get('/sales?pageSize=200')).totals, stockTotals: (await get('/stock?pageSize=200')).totals,
    reports: name(await get('/reports?range=all')),
  };
}

let built: Awaited<ReturnType<typeof buildOptionsData>>;
beforeAll(async () => {
  h = await makeHarness();
  await applyDevelopmentSeed(h.deps, h.A);
  built = await buildOptionsData();
  // The copy of these data, as a backup of ronda 10 has them; restored in business B (written with the baseline).
  if (writeBase) {
    mkdirSync(DIR, { recursive: true });
    writeFileSync(DATA, `${JSON.stringify(await exportData(h.deps, h.A), null, 1)}\n`);
  }
  if (existsSync(DATA)) {
    const fd = new FormData();
    fd.set('file', new Blob([readFileSync(DATA) as unknown as ArrayBuffer], { type: 'application/json' }), 'datos-r10-opciones.json');
    fd.set('confirm', 'true');
    const res = await h.app.request('http://127.0.0.1/api/v1/workspace/import', { method: 'POST', headers: { authorization: `Bearer ${B_TOKEN}` }, body: fd });
    expect(res.status, await res.clone().text()).toBe(200);
  }
}, 180_000);
afterAll(() => h.close());

describe('numbers of ronda 10\'s options: the piece, sales, orders, Existencias, supplies and Reportes (ronda 11 · phase 0)', () => {
  it('matches the committed baseline (and writes R11_OUT when asked)', async () => {
    expect(built.llavero).toBeTruthy();
    const out = { clock: '2026-11-01', built: await measure(A_TOKEN), restored: existsSync(DATA) ? await measure(B_TOKEN) : null };
    const text = `${JSON.stringify(out, null, 2)}\n`;
    expect(text).not.toMatch(UUID);
    expect(Object.keys(out.built.pieces)).toEqual(['Llavero con correa (r10)', 'Llavero sin opciones (r10)']);
    expect(out.built.sales.length).toBeGreaterThanOrEqual(4);
    const target = process.env.R11_OUT ?? (writeBase ? BASE : undefined);
    if (target) { mkdirSync(dirname(resolve(ROOT, target)), { recursive: true }); writeFileSync(resolve(ROOT, target), text); }
    // The copy restored elsewhere showed what the business that wrote it shows. Since ronda 12 the data built here sell from Existencias
    // after a plate whose real cost is not the piece's, so they sell at the shelf's average; the restored copy (data from before) does not:
    // only those keys may differ (informe-ronda12-b.md).
    // The cost of each shelf (ronda 12's new fields of Existencias) differs for the same reason.
    // So do the piece's real cost, the reference cost (phase D) and the last plate (phase E): the copy's prints are from before ronda 12.
    const r12Cost = (path: string) => (path.startsWith('$.stock') && /\.(avgCostCents|valueCents|unitCostCents|avgCents)$/.test(path))
      || (path.startsWith('$.pieces.') && /\.(refCostCents|refSource|realCost(\..*)?|lastPrint(\..*)?)$/.test(path));
    if (out.restored) expect(diffJson(out.built, out.restored).filter((d) => !R12_CHANGED.some((p) => d.path.startsWith(p.replace('$.built', '$'))) && !r12Cost(d.path))).toEqual([]);
    if (writeBase) return;

    const diffs = diffJson(JSON.parse(readFileSync(BASE, 'utf8')), JSON.parse(text)).filter((d) => !(process.env.R11_STRICT !== '1' && d.kind === 'added'))
      .filter((d) => !R12_CHANGED.some((p) => d.path.startsWith(p)));
    expect(diffs.length, `The numbers moved from the baseline (docs/mejoras/medidas-ronda11/numeros-base.json):\n${formatDiffs(diffs)}`).toBe(0);
  });
});
