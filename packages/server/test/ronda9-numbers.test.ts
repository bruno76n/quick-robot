// Ronda 9 · phase 0 (docs/mejoras/ronda-9.md §6.1, «Números de pantalla»): the figures every screen shows, read through the API
// with the development seed and with a workspace restored from reference/mockup-backup-v7.json (fixed clock: 2026-11-01).
// The result is compared with the committed baseline docs/mejoras/medidas-ronda9/numeros-base.json and any difference fails.
//   R9_OUT=<path>      also writes the measure there (the collector uses docs/mejoras/medidas-ronda9/<phase>-<when>/numeros.json)
//   R9_WRITE_BASE=1    writes the baseline (to R9_OUT, or to numeros-base.json) and skips the comparison
//   R9_STRICT=1        new keys fail too (by default, since phase E, a field added to Reportes or Gastos is allowed; a changed or missing key always fails)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { diffJson, formatDiffs } from '../../../e2e/support/r9-diff';
import { applyDevelopmentSeed } from '../src/dev-seed';
import { B_TOKEN, makeHarness, type Harness } from './harness';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const BASE = resolve(ROOT, 'docs/mejoras/medidas-ronda9/numeros-base.json');
const MOCKUP = readFileSync(resolve(ROOT, 'reference/mockup-backup-v7.json'));
const PERIODS = ['7', '30', '90', 'all'] as const;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/;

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

/** Ids are new in every run: drop them (the rows are identified by their names) and keep everything else as the API returns it. */
const scrub = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(scrub);
  if (typeof v !== 'object' || v === null) return v;
  return Object.fromEntries(Object.entries(v).filter(([k]) => !/^id$|Ids?$/.test(k)).map(([k, x]) => [k, scrub(x)]));
};
const byName = <T extends { name?: string; material?: string; color?: string }>(rows: T[]) => [...rows].sort((a, b) => label(a).localeCompare(label(b), 'es'));
const label = (r: { name?: string; material?: string; color?: string }) => r.name ?? `${r.material} ${r.color}`;

async function measure(token: string | undefined) {
  const get = async (path: string): Promise<J> => {
    const r = await h.call('GET', `/api/v1${path}`, token ? { token } : {});
    expect(r.status, path).toBe(200);
    return r.json.data as J;
  };
  const reports: Record<string, unknown> = {};
  for (const p of PERIODS) {
    const r = await get(`/reports?period=${p}`);
    reports[p] = { headline: { sales: r.totals.incomeCents, grossProfit: r.grossProfitCents, expenses: r.expensesCents, netProfit: r.netProfitCents, netMargin: r.netMarginPct }, report: scrub(r) };
  }
  const expenses = { sinceTheStart: scrub(await get('/expenses?pageSize=200')), last30Days: scrub(await get('/expenses?pageSize=200&from=2026-10-03&to=2026-11-01')) };
  const stock = await get('/stock?pageSize=200');
  const filaments = byName((await get('/filaments?pageSize=200')).items as J[]);
  const supplies = byName((await get('/supplies?pageSize=200')).items as J[]);
  const products = byName((await get('/products?pageSize=200')).items as J[]);
  const printers = await get('/printers');
  const home = await get('/home');
  return {
    reports,
    expenses,
    stock: { value: { atCostCents: (reports.all as J).report.inventory.atCostCents, atListCents: (reports.all as J).report.inventory.atListCents }, ...(scrub(stock) as J), items: byName(scrub(stock.items) as J[]) },
    filaments: {
      valueCents: filaments.reduce((a, f) => a + f.valueCents, 0), costPerGram: Object.fromEntries(filaments.map((f) => [label(f), f.costPerGram])),
      items: filaments.map((f) => scrub({ ...f, spools: byName(f.spools as J[]) })),
    },
    supplies: scrub(supplies),
    products: products.map((p) => scrub({ ...p, variants: byName(p.variants as J[]) })),
    printers: { investment: printers.investment, items: byName(printers.items as J[]).map((p) => scrub({ name: p.name, costCents: p.costCents, lifeHours: p.lifeHours, hours: p.hours, roi: p.roi, status: p.status, queue: p.queue, maintenance: p.maintenance })) },
    home: { stats: home.stats, attentions: scrub(home.attentions), printingNow: scrub(home.printingNow), upcoming: scrub(home.upcoming) },
  };
}

describe('numbers of the screens (ronda 9 · phase 0)', () => {
  it('matches the committed baseline (and writes R9_OUT when asked)', async () => {
    const out = { clock: '2026-11-01', seed: await measure(undefined), mockupV7: await measure(B_TOKEN) };
    const text = `${JSON.stringify(out, null, 2)}\n`;
    expect(text).not.toMatch(UUID); // a leaked id would make every run different

    // It measured something: every dataset has its reports, spools, supplies, pieces, printers and attentions.
    for (const d of [out.seed, out.mockupV7]) {
      expect(Object.keys(d.reports)).toEqual([...PERIODS]);
      expect((d.reports['30'] as J).headline.sales).toBeGreaterThan(0);
      expect(d.expenses.sinceTheStart).toMatchObject({ total: expect.any(Number) });
      expect(d.stock.items.length).toBeGreaterThan(0);
      expect(d.filaments.valueCents).toBeGreaterThan(0);
      expect(d.filaments.items.length).toBeGreaterThan(0);
      expect((d.supplies as unknown[]).length).toBeGreaterThan(0);
      expect((d.products as unknown[]).length).toBeGreaterThan(0);
      expect(d.printers.items.length).toBeGreaterThan(0);
      expect((d.home.attentions as unknown[]).length).toBeGreaterThan(0);
    }

    const writeBase = process.env.R9_WRITE_BASE === '1';
    const target = process.env.R9_OUT ?? (writeBase ? BASE : undefined);
    if (target) { mkdirSync(dirname(resolve(ROOT, target)), { recursive: true }); writeFileSync(resolve(ROOT, target), text); }
    if (writeBase) return;

    const diffs = diffJson(JSON.parse(readFileSync(BASE, 'utf8')), JSON.parse(text)).filter((d) => !(process.env.R9_STRICT !== '1' && d.kind === 'added'));
    expect(diffs.length, `The numbers moved from the baseline (docs/mejoras/medidas-ronda9/numeros-base.json):\n${formatDiffs(diffs)}`).toBe(0);
  });
});
