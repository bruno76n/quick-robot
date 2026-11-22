// Ronda 9 · phase 0 (docs/mejoras/ronda-9.md §6.1, «Rendimiento»): how long Materiales › Filamentos, Materiales › Insumos, Gastos and Reportes take to open with the
// workspace restored from reference/mockup-backup-v7.json (the dev seed is the same business, but this is the file a person would restore).
// «Open» = from asking for the page until its first row of data is on the screen (not until the network is quiet, which would add a fixed
// half second and hide the differences). Median and minimum of 9 loads (the first one warms the cache; the minimum is the steadier
// figure when the machine is busy). With R9_PHASE and R9_WHEN it writes docs/mejoras/medidas-ronda9/<phase>-<when>/tiempos.json.
// Times are not compared with a baseline here: the lead compares the files (no more than +5 % without an explanation in the report).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { R9_DIR, r9Run } from './support/ronda9';

/** `ready`: the element that shows the data of the screen has arrived. */
const SCREENS = [{ name: 'filamentos', path: '/materiales?tab=filamentos', ready: 'filament-row' }, { name: 'insumos', path: '/materiales?tab=insumos', ready: 'supply-card' }, { name: 'gastos', path: '/gastos', ready: 'expense-list' }, { name: 'reportes', path: '/reportes', ready: 'brief' }];
const LOADS = 9;
let server: LocalServer;
test.beforeAll(async () => { server = await startServer({ seed: false }); });
test.afterAll(async () => { await server.stop(); });
test.setTimeout(120_000);

test('open Filamentos, Insumos, Gastos and Reportes with the restored v7 backup', async ({ page, request }) => {
  const res = await request.post(`${server.url}/api/v1/workspace/import`, {
    multipart: { file: { name: 'copia.json', mimeType: 'application/json', buffer: readFileSync(join(process.cwd(), 'reference/mockup-backup-v7.json')) }, confirm: 'true' },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  const times: Record<string, { medianMs: number; minMs: number; samplesMs: number[] }> = {};
  for (const s of SCREENS) {
    const samplesMs: number[] = [];
    for (let i = 0; i < LOADS; i++) {
      const t0 = Date.now();
      await page.goto(`${server.url}${s.path}`);
      await page.getByTestId(s.ready).first().waitFor();
      samplesMs.push(Date.now() - t0);
    }
    const sorted = [...samplesMs].sort((a, b) => a - b);
    times[s.name] = { medianMs: sorted[Math.floor(LOADS / 2)]!, minMs: sorted[0]!, samplesMs };
  }
  console.log(`load times (ms, median / min of ${LOADS}): ${SCREENS.map((s) => `${s.name} ${times[s.name]!.medianMs} / ${times[s.name]!.minMs}`).join(' · ')}`);
  if (r9Run) {
    const dir = join(R9_DIR, `${r9Run.phase}-${r9Run.when}`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'tiempos.json'), `${JSON.stringify({ dataset: 'reference/mockup-backup-v7.json restored into an empty workspace', loads: LOADS, screens: times }, null, 2)}\n`);
  }
});
