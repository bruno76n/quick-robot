// Ronda 10 · phase 0 (docs/mejoras/ronda-10.md §6, «los números de pantalla»): what ronda 9's measure does not already read — every order and
// every sale with its items, costs, profit and what it takes from the shelf, and every tracked piece with its stock, what is reserved and for
// whom, and its movements — with the development seed and with a workspace restored from reference/mockup-backup-v7.json (fixed clock).
// Ids are replaced by what they name (a piece, a filament, a customer, «#<folio>»), so the measure is stable between runs.
// The result is compared with docs/mejoras/medidas-ronda10/numeros-base.json and any changed or missing key fails (an added key is allowed:
// a phase may add fields such as `filKey`; R10_STRICT=1 forbids that too).
//   R10_OUT=<path>      also writes the measure there (the collector uses docs/mejoras/medidas-ronda10/<phase>-<when>/numeros.json)
//   R10_WRITE_BASE=1    writes the baseline (to R10_OUT, or to numeros-base.json) and skips the comparison
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { diffJson, formatDiffs } from '../../../e2e/support/r9-diff';
import { applyDevelopmentSeed } from '../src/dev-seed';
import { B_TOKEN, makeHarness, type Harness } from './harness';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const BASE = resolve(ROOT, 'docs/mejoras/medidas-ronda10/numeros-base.json');
const MOCKUP = readFileSync(resolve(ROOT, 'reference/mockup-backup-v7.json'));
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let h: Harness;
beforeAll(async () => {
  h = await makeHarness();
  await applyDevelopmentSeed(h.deps, h.A);
  const fd = new FormData();
  fd.set('file', new Blob([MOCKUP as unknown as ArrayBuffer], { type: 'application/json' }), 'copia.json');
  fd.set('confirm', 'true');
  const res = await h.app.request('http://127.0.0.1/api/v1/workspace/import', { method: 'POST', headers: { authorization: `Bearer ${B_TOKEN}` }, body: fd });
  expect(res.status).toBe(200);
}, 120_000);
afterAll(() => h.close());

async function measure(token: string | undefined) {
  const get = async (path: string): Promise<J> => {
    const r = await h.call('GET', `/api/v1${path}`, token ? { token } : {});
    expect(r.status, path).toBe(200);
    return r.json.data as J;
  };
  // What each id names, so a key or a value that is an id reads the same in every run.
  const names = new Map<string, string>();
  const products = (await get('/products?pageSize=200')).items as J[];
  for (const p of products) { names.set(p.id, `pieza:${p.displayName}`); for (const v of (p.variants ?? []) as J[]) names.set(v.id, `pieza:${v.displayName ?? v.name}`); }
  for (const f of (await get('/filaments?pageSize=200')).items as J[]) names.set(f.id, `filamento:${f.material} ${f.color}`);
  for (const c of (await get('/customers')).items as J[] ?? []) names.set(c.id, `cliente:${c.name}`);
  for (const x of (await get('/printers')).items as J[]) names.set(x.id, `impresora:${x.name}`);
  const orderList = (await get('/orders?pageSize=200')).items as J[];
  for (const o of orderList) names.set(o.id, `pedido:#${o.number}`);
  const name = (v: unknown) => JSON.parse(JSON.stringify(v).replace(UUID, (id) => names.get(id) ?? '<id>'));

  const orders: J = {};
  for (const o of [...orderList].sort((a, b) => a.number - b.number)) {
    const d = await get(`/orders/${o.id}`);
    for (const it of d.items as J[]) { names.set(it.id, `artículo:#${o.number}/${it.name}`); }
    orders[`#${o.number}`] = name({ list: o, detail: d });
  }
  const saleList: J[] = [];
  for (let page = 1; ; page++) { const r = await get(`/sales?pageSize=200&page=${page}`); saleList.push(...(r.items as J[])); if (saleList.length >= r.total || !r.items.length) break; }
  const sales = [];
  for (const s of saleList) sales.push(name({ list: s, detail: await get(`/sales/${s.id}`) }));
  sales.sort((a: J, b: J) => `${a.list.on}|${a.list.itemsText}|${a.list.totalCents}|${a.list.note}`.localeCompare(`${b.list.on}|${b.list.itemsText}|${b.list.totalCents}|${b.list.note}`));

  const stock: J = {};
  for (const p of products.filter((x) => x.tracksStock).sort((a, b) => a.displayName.localeCompare(b.displayName, 'es'))) stock[p.displayName] = name(await get(`/stock/${p.id}`));
  const runs = await get('/print-runs?pageSize=200');
  return { orders, sales, stock, printRuns: { total: runs.total, totals: runs.totals } };
}

describe('numbers of orders, sales and stock (ronda 10 · phase 0)', () => {
  it('matches the committed baseline (and writes R10_OUT when asked)', async () => {
    const out = { clock: '2026-11-01', seed: await measure(undefined), mockupV7: await measure(B_TOKEN) };
    const text = `${JSON.stringify(out, null, 2)}\n`;
    expect(text).not.toMatch(UUID); // a leaked id would make every run different
    for (const d of [out.seed, out.mockupV7]) {
      expect(Object.keys(d.orders).length).toBeGreaterThan(0);
      expect(d.sales.length).toBeGreaterThan(0);
      expect(Object.keys(d.stock).length).toBeGreaterThan(0);
    }

    const writeBase = process.env.R10_WRITE_BASE === '1';
    const target = process.env.R10_OUT ?? (writeBase ? BASE : undefined);
    if (target) { mkdirSync(dirname(resolve(ROOT, target)), { recursive: true }); writeFileSync(resolve(ROOT, target), text); }
    if (writeBase) return;

    const diffs = diffJson(JSON.parse(readFileSync(BASE, 'utf8')), JSON.parse(text)).filter((d) => !(process.env.R10_STRICT !== '1' && d.kind === 'added'));
    expect(diffs.length, `The numbers moved from the baseline (docs/mejoras/medidas-ronda10/numeros-base.json):\n${formatDiffs(diffs)}`).toBe(0);
  });
});
