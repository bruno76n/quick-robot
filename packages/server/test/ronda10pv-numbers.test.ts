// Ronda 10 «producir y vender» · phase 0 (docs/mejoras/ronda-10.md §8): what the ronda 9 and ronda 10 measures do not already read and this
// round touches — every piece's detail (cost breakdown, times, filaments, supplies), the printers (hours, recovered investment), every
// filament with its spools, every supply with its level, every print run and the workspace export — with the development seed and with a
// workspace restored from reference/mockup-backup-v7.json (fixed clock). Ids are replaced by what they name so runs compare.
// Compared with docs/mejoras/medidas-ronda10pv/numeros-base.json: a changed or missing key fails; an added key is allowed (a phase adds
// fields such as `prepMinutes`) unless R10PV_STRICT=1.
//   R10PV_OUT=<path>     also writes the measure there (the collector uses <set>/<phase>-<when>/numeros-pv.json)
//   R10PV_WRITE_BASE=1   writes the baseline and skips the comparison
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { diffJson, formatDiffs } from '../../../e2e/support/r9-diff';
import { applyDevelopmentSeed } from '../src/dev-seed';
import { B_TOKEN, makeHarness, type Harness } from './harness';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const BASE = resolve(ROOT, 'docs/mejoras/medidas-ronda10pv/numeros-base.json');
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

/** Drops what changes between runs and is not a number of the business (timestamps). */
const stable = (v: unknown): unknown => JSON.parse(JSON.stringify(v, (k, x) => (k === 'createdAt' || k === 'updatedAt' || k === 'exportedAt' ? undefined : x)));

async function measure(token: string | undefined) {
  const get = async (path: string): Promise<J> => {
    const r = await h.call('GET', `/api/v1${path}`, token ? { token } : {});
    expect(r.status, path).toBe(200);
    return r.json.data as J;
  };
  const names = new Map<string, string>();
  const products = (await get('/products?pageSize=200')).items as J[];
  const all: J[] = [];
  for (const p of products) { names.set(p.id, `pieza:${p.displayName}`); all.push(p); for (const v of (p.variants ?? []) as J[]) { names.set(v.id, `pieza:${v.displayName ?? v.name}`); all.push(v); } }
  const filaments = (await get('/filaments?pageSize=200')).items as J[];
  for (const f of filaments) names.set(f.id, `filamento:${f.material} ${f.color}`);
  const printers = await get('/printers');
  for (const x of printers.items as J[]) names.set(x.id, `impresora:${x.name}`);
  const supplies = await get('/supplies');
  for (const x of (supplies.items ?? []) as J[]) names.set(x.id, `insumo:${x.name}`);
  for (const c of ((await get('/customers')).items ?? []) as J[]) names.set(c.id, `cliente:${c.name}`);
  for (const o of (await get('/orders?pageSize=200')).items as J[]) names.set(o.id, `pedido:#${o.number}`);
  const name = (v: unknown) => JSON.parse(JSON.stringify(stable(v)).replace(UUID, (id) => names.get(id) ?? '<id>'));

  const pieces: J = {};
  for (const p of all.sort((a, b) => `${a.displayName}`.localeCompare(`${b.displayName}`, 'es'))) pieces[`${p.displayName}`] = name(await get(`/products/${p.id}`));
  const fil: J = {};
  for (const f of filaments) fil[`${f.material} ${f.color}`] = name(await get(`/filaments/${f.id}`));
  const sup: J = {};
  for (const x of (supplies.items ?? []) as J[]) sup[x.name] = name(await get(`/supplies/${x.id}`));
  const runs = await get('/print-runs?pageSize=200');
  return {
    pieces, printers: name(printers), filaments: fil, supplies: sup,
    printRuns: name({ total: runs.total, totals: runs.totals, items: (runs.items as J[]).map((r) => ({ ...r, id: undefined, photoUrl: undefined })) }),
    reports: name(await get('/reports?range=all')),
  };
}

describe('numbers of pieces, printers, filaments, supplies and print runs (ronda 10 «producir y vender» · phase 0)', () => {
  it('matches the committed baseline (and writes R10PV_OUT when asked)', async () => {
    const out = { clock: '2026-11-01', seed: await measure(undefined), mockupV7: await measure(B_TOKEN) };
    const text = `${JSON.stringify(out, null, 2)}\n`;
    expect(text).not.toMatch(UUID);
    for (const d of [out.seed, out.mockupV7]) expect(Object.keys(d.pieces).length).toBeGreaterThan(0);

    const writeBase = process.env.R10PV_WRITE_BASE === '1';
    const target = process.env.R10PV_OUT ?? (writeBase ? BASE : undefined);
    if (target) { mkdirSync(dirname(resolve(ROOT, target)), { recursive: true }); writeFileSync(resolve(ROOT, target), text); }
    if (writeBase) return;

    const diffs = diffJson(JSON.parse(readFileSync(BASE, 'utf8')), JSON.parse(text)).filter((d) => !(process.env.R10PV_STRICT !== '1' && d.kind === 'added'));
    expect(diffs.length, `The numbers moved from the baseline (docs/mejoras/medidas-ronda10pv/numeros-base.json):\n${formatDiffs(diffs)}`).toBe(0);
  });
});
