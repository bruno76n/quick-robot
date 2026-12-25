// Ronda 12 · phase 0 (docs/mejoras/ronda-12.md §1 and §8): «con los datos que existen, todos los números deben quedar iguales hasta registrar
// una placa nueva». Measures, through the API, what the cost of Existencias touches in three sets of data: the development seed, a business
// restored from reference/mockup-backup-v7.json, and the copy of ronda 10's data with plates (docs/mejoras/medidas-ronda11/datos-r10-opciones.json,
// a plate of two rows to Existencias, sales and orders with options). For each one: every shelf of Existencias with its pieces, its cost per
// piece and its value; the value of Existencias in Reportes; every sale and order with the cost of each item; the cost and profit of Productos;
// the attentions of Inicio. And one scenario on the copy, «a new plate»: a plate of 20 pieces whose slicer total makes each piece cheaper
// than the piece's own cost, then one piece sold from Existencias. That scenario is the only one whose numbers this round changes (§8).
// Compared with docs/mejoras/medidas-ronda12/numeros-base.json: a changed or missing key fails; an added key is allowed unless R12_STRICT=1.
// Keys listed in R12_EXPECTED (a phase's report explains each) are the differences that phase asked for.
//   R12_OUT=<path>     also writes the measure there (the collector uses <set>/<phase>-<when>/numeros-r12.json)
//   R12_WRITE_BASE=1   writes the baseline and skips the comparison
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { diffJson, formatDiffs } from '../../../e2e/support/r9-diff';
import { applyDevelopmentSeed } from '../src/dev-seed';
import { A_TOKEN, B_TOKEN, makeHarness, type Harness } from './harness';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const DIR = resolve(ROOT, 'docs/mejoras/medidas-ronda12');
const BASE = resolve(DIR, 'numeros-base.json');
const MOCKUP = readFileSync(resolve(ROOT, 'reference/mockup-backup-v7.json'));
const R10_DATA = readFileSync(resolve(ROOT, 'docs/mejoras/medidas-ronda11/datos-r10-opciones.json'));
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const writeBase = process.env.R12_WRITE_BASE === '1';
/** Paths (prefixes) whose change is the one this round asks for; each phase report names them. */
export const R12_EXPECTED: readonly string[] = [
  // Phase B (informe-ronda12-b.md): after a new plate, a piece sold from Existencias costs the shelf's average, not the piece's cost.
  '$.newPlate.sale',
];

type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let h: Harness; // seed in A, v7 in B
let h2: Harness; // ronda 10's copy with plates in B, and the same copy in A for the «new plate» scenario

const caller = (hh: () => Harness, token: string) => async (method: string, path: string, body?: unknown) => {
  const r = await hh().call(method, `/api/v1${path}`, { token, ...(body === undefined ? {} : { body }) });
  if (r.status >= 300) throw new Error(`${method} ${path} → ${r.status} ${JSON.stringify(r.json)}`);
  return r.json?.data as J;
};

async function restore(hh: Harness, token: string, file: Buffer, name: string) {
  const fd = new FormData();
  fd.set('file', new Blob([file as unknown as ArrayBuffer], { type: 'application/json' }), name);
  fd.set('confirm', 'true');
  const res = await hh.app.request('http://127.0.0.1/api/v1/workspace/import', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: fd });
  expect(res.status, await res.clone().text()).toBe(200);
}

const stable = (v: unknown): unknown => JSON.parse(JSON.stringify(v, (k, x) => (['createdAt', 'updatedAt', 'exportedAt', 'deletedAt', 'photoUrl'].includes(k) ? undefined : x)));

/** What the cost of Existencias touches in one business (ids replaced by names, so two runs compare). */
async function measure(call: ReturnType<typeof caller>) {
  const get = (path: string) => call('GET', path);
  const names = new Map<string, string>();
  const products = (await get('/products?pageSize=200')).items as J[];
  for (const p of products) { names.set(p.id, `pieza:${p.displayName ?? p.name}`); for (const v of (p.variants ?? []) as J[]) names.set(v.id, `pieza:${v.displayName ?? v.name}`); }
  for (const f of (await get('/filaments?pageSize=200')).items as J[]) names.set(f.id, `filamento:${f.material} ${f.color}`);
  for (const c of ((await get('/customers')) ?? []) as J[]) names.set(c.id, `cliente:${c.name}`);
  const orders = (await get('/orders?pageSize=200')).items as J[];
  for (const o of orders) names.set(o.id, `pedido:#${o.number}`);
  const name = (v: unknown) => JSON.parse(JSON.stringify(stable(v)).replace(UUID, (id) => names.get(id) ?? '<id>'));

  // Existencias: every shelf of every tracked piece, its pieces, the cost the drawer shows and pieces × cost.
  const list = await get('/stock?pageSize=200');
  const shelves: J = {};
  let valueCents = 0;
  for (const row of list.items as J[]) {
    const members = (row.members as J[]).length ? row.members as J[] : [row];
    for (const m of members) {
      const keys = (m.shelves as J[] | undefined)?.map((s) => s.filKey as string) ?? [''];
      for (const filKey of keys) {
        const d = await get(`/stock/${m.productId}${filKey ? `?filKey=${encodeURIComponent(filKey)}` : ''}`);
        const label = `${m.displayName ?? m.name}${filKey ? ` · ${name(filKey)}` : ''}`;
        const value = d.physical * d.costCents;
        valueCents += value;
        shelves[label] = { physical: d.physical, reserved: d.reserved, free: d.free, costCents: d.costCents, valueCents: value, movements: (d.movements as J[]).map((x) => ({ on: x.on, kind: x.kind, qty: x.qty })), ...(d.avgCostCents !== undefined ? { avgCostCents: d.avgCostCents, stockValueCents: d.valueCents } : {}) };
      }
    }
  }
  const report = await get('/reports?period=all');
  // Every sale (deleted ones are not listed) and every order, with each item's cost.
  const sales: J[] = [];
  for (const s of ((await get('/sales?pageSize=200')).items as J[])) {
    const d = await get(`/sales/${s.id}`);
    sales.push(name({ on: d.on, channel: d.channel, orderNumber: d.orderNumber, returned: !!d.return, totals: d.totals,
      items: (d.items as J[]).map((it) => ({ name: it.name, qty: it.qty, priceCents: it.priceCents, costCents: it.costCents, parts: (it.parts as J[]).map((p) => ({ name: p.name, qty: p.qty, costCents: p.costCents })) })) }));
  }
  const ords: J = {};
  for (const o of orders) {
    const d = await get(`/orders/${o.id}`);
    ords[`#${o.number}`] = name({ status: d.status, totals: d.totals ?? null, items: (d.items as J[]).map((it) => ({ name: it.name, qty: it.qty, costCents: it.costCents, fromStock: it.fromStock ?? null })) });
  }
  const home = await get('/home');
  return {
    stock: { valueCents, reportAtCostCents: report.inventory.atCostCents, reportAtListCents: report.inventory.atListCents, totals: list.totals, shelves },
    sales, salesTotals: (await get('/sales?pageSize=200')).totals,
    orders: ords,
    products: Object.fromEntries(products.map((p) => [p.displayName ?? p.name, name({ costCents: p.costCents, listCents: p.listCents, profitCents: p.profitCents, marginPct: p.marginPct, variants: ((p.variants ?? []) as J[]).map((v) => ({ name: v.displayName ?? v.name, costCents: v.costCents, profitCents: v.profitCents })) })])),
    reports: { totals: report.totals, grossProfitCents: report.grossProfitCents, netProfitCents: report.netProfitCents },
    attentions: name(home.attentions),
  };
}

/**
 * The scenario of a new plate on the copy of ronda 10: «Llavero sin opciones (r10)» (12 g in a print of 31 min each, alone) printed 20 in a
 * plate whose slicer says 3 h and 200 g for all, then one sold from Existencias at $90. Before this round the sale took the piece's cost.
 */
async function newPlate(call: ReturnType<typeof caller>) {
  const products = (await call('GET', '/products?pageSize=200')).items as J[];
  const plain = products.find((p) => p.name === 'Llavero sin opciones (r10)')!;
  const piece = await call('GET', `/products/${plain.id}`);
  const filamentId = (piece.filaments as J[])[0]!.filamentId as string;
  const printer = ((await call('GET', '/printers')).items as J[])[0]!.id as string;
  const channel = ((await call('GET', '/settings')).channels as J[])[0]!.id as string;
  const before = await call('GET', `/stock/${plain.id}`);
  await call('POST', '/print-plates', { on: '2026-11-01', printerId: printer, rows: [{ productId: plain.id, qty: 20, reason: 'stock' }], real: { minutes: 180, grams: [{ filamentId, grams: 200 }] } });
  const after = await call('GET', `/stock/${plain.id}`);
  const sale = await call('POST', '/sales', { on: '2026-11-01', channelId: channel, items: [{ kind: 'piece', productId: plain.id, qty: 1, priceCents: 9000 }] });
  const sold = await call('GET', `/stock/${plain.id}`);
  const pick = (d: J) => ({ physical: d.physical, costCents: d.costCents, valueCents: d.physical * d.costCents, ...(d.avgCostCents !== undefined ? { avgCostCents: d.avgCostCents, stockValueCents: d.valueCents } : {}) });
  return {
    pieceCostCents: piece.costCents ?? null,
    before: pick(before), afterPlate: pick(after), afterSale: pick(sold),
    sale: { items: (sale.items as J[]).map((it) => ({ name: it.name, qty: it.qty, priceCents: it.priceCents, costCents: it.costCents })), totals: sale.totals },
  };
}

beforeAll(async () => {
  h = await makeHarness();
  await applyDevelopmentSeed(h.deps, h.A);
  await restore(h, B_TOKEN, MOCKUP, 'copia.json');
  h2 = await makeHarness();
  await restore(h2, B_TOKEN, R10_DATA, 'datos-r10-opciones.json');
  await restore(h2, A_TOKEN, R10_DATA, 'datos-r10-opciones.json');
}, 240_000);
afterAll(async () => { await h?.close(); await h2?.close(); });

describe('numbers of the cost of Existencias (ronda 12 · phase 0)', () => {
  it('matches the committed baseline (and writes R12_OUT when asked)', async () => {
    const out = {
      clock: '2026-11-01',
      seed: await measure(caller(() => h, A_TOKEN)),
      mockupV7: await measure(caller(() => h, B_TOKEN)),
      r10Plates: await measure(caller(() => h2, B_TOKEN)),
      newPlate: await newPlate(caller(() => h2, A_TOKEN)),
    };
    const text = `${JSON.stringify(out, null, 2)}\n`;
    expect(text).not.toMatch(UUID);
    for (const d of [out.seed, out.mockupV7, out.r10Plates]) {
      expect(Object.keys(d.stock.shelves).length).toBeGreaterThan(0);
      expect(d.sales.length).toBeGreaterThan(0);
      // The value of Existencias the drawers add up is the one Reportes shows.
      expect(Math.abs(d.stock.valueCents - d.stock.reportAtCostCents)).toBeLessThanOrEqual(Math.max(1, d.stock.totals.units)); // the drawers round each cost to the cent
    }
    expect(out.newPlate.afterPlate.physical).toBe(out.newPlate.before.physical + 20);

    const target = process.env.R12_OUT ?? (writeBase ? BASE : undefined);
    if (target) { mkdirSync(dirname(resolve(ROOT, target)), { recursive: true }); writeFileSync(resolve(ROOT, target), text); }
    if (writeBase) return;

    const expected = (process.env.R12_EXPECTED ?? '').split(',').filter(Boolean).concat(R12_EXPECTED);
    const diffs = diffJson(JSON.parse(readFileSync(BASE, 'utf8')), JSON.parse(text))
      .filter((d) => !(process.env.R12_STRICT !== '1' && d.kind === 'added'))
      .filter((d) => !expected.some((p) => d.path.startsWith(p)));
    expect(diffs.length, `The numbers moved from the baseline (docs/mejoras/medidas-ronda12/numeros-base.json):\n${formatDiffs(diffs)}`).toBe(0);
  });
});
