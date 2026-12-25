// Ronda 12 · measure → build → measure (docs/mejoras/ronda-12.md §8), on the tools of rondas 9, 10 and 11: runs every measure that is not
// the full test run and writes docs/mejoras/medidas-ronda12/<phase>-<when>.json with what each one found. Besides ronda 11's measures it runs
// ronda 12's numbers (the cost of Existencias in the seed, the v7 backup and ronda 10's copy with plates, and the «new plate» scenario) and
// shots (the piece, Existencias, selling from it and an order's slicer box).
//   node scripts/measure-ronda12.mjs <phase> <antes|despues> [--units "<N> tests"] [--e2e "<N> passed"]
// The full `pnpm test` and the full e2e are the lead's gate: pass their result with --units and --e2e (otherwise they stay null).
// Steps: numbers (ronda 9's and ronda 10's, vitest) · bodies (ronda 10), shots (ronda 9's screens + ronda 10's dialogs) · clicks and a11y · size.
// Exit code 0 when every step passed; the JSON is written either way.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const flag = (name) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] ?? null : null; };
const [phase, when] = argv.filter((a, i) => !a.startsWith('--') && !argv[i - 1]?.startsWith('--'));
if (!phase || !['antes', 'despues'].includes(when ?? '')) {
  console.error('usage: node scripts/measure-ronda12.mjs <phase> <antes|despues> [--units "<N> tests"] [--e2e "<N> passed"]');
  process.exit(2);
}

const ROOT = process.cwd();
const REL = process.env.MEASURE_SET ?? 'docs/mejoras/medidas-ronda12';
const tag = `${phase}-${when}`;
const dir = join(ROOT, REL, tag);
const capturesDir = join(ROOT, REL, 'capturas', tag);
rmSync(dir, { recursive: true, force: true });
rmSync(capturesDir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });

const phaseEnv = { R9_PHASE: phase, R9_WHEN: when, R10_PHASE: phase, R10_WHEN: when, MEASURE_DIR: REL };
let skipBuild = false; // the first Playwright run builds the interface (global setup); the others reuse it

/** Runs a command, keeps its output, prints a one-line verdict. */
function run(label, cmd, args, env = {}) {
  const t0 = Date.now();
  process.stdout.write(`${label} ... `);
  const r = spawnSync(cmd, args, { cwd: ROOT, env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const ms = Date.now() - t0;
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  console.log(`${r.status === 0 ? 'ok' : 'FAILED'} (${(ms / 1000).toFixed(1)} s)`);
  return { ok: r.status === 0, ms, out };
}

/** Playwright with the JSON reporter on the side: counts and the titles of what failed. */
function playwright(label, specs, env = {}) {
  const report = join(tmpdir(), `r12-${tag}-${label.replace(/\W/g, '')}.json`);
  rmSync(report, { force: true });
  const r = run(label, 'pnpm', ['exec', 'playwright', 'test', ...specs, '--reporter=list,json'], { ...env, ...(skipBuild ? { E2E_SKIP_BUILD: '1' } : {}), PLAYWRIGHT_JSON_OUTPUT_NAME: report });
  skipBuild = true;
  const result = { ok: r.ok, ms: r.ms, passed: 0, failed: 0, skipped: 0, failures: [], identityChecks: 0 };
  if (!existsSync(report)) { result.ok = false; result.failures.push(r.out.split('\n').slice(-15).join('\n')); return result; }
  const json = JSON.parse(readFileSync(report, 'utf8'));
  result.passed = json.stats.expected; result.failed = json.stats.unexpected + json.stats.flaky; result.skipped = json.stats.skipped;
  const walk = (suite, path) => {
    const here = suite.title && !suite.title.endsWith('.ts') ? [...path, suite.title] : path;
    for (const spec of suite.specs ?? []) {
      if (!spec.ok) result.failures.push([suite.file ?? '', ...here, spec.title].filter(Boolean).join(' › '));
      if (spec.title.includes('identical to the baseline')) result.identityChecks += 1; // the pixel-identity checks of the shots spec
    }
    for (const s of suite.suites ?? []) walk(s, here);
  };
  for (const s of json.suites) walk(s, []);
  if (!result.identityChecks) delete result.identityChecks;
  rmSync(report, { force: true });
  return result;
}

const readJson = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null);
const steps = {};

// 1. The numbers: ronda 9's screens (compared with medidas-ronda9/numeros-base.json) and ronda 10's orders, sales and stock (medidas-ronda10).
{
  const r9 = run('numbers r9', 'pnpm', ['exec', 'vitest', 'run', '--project', 'server', 'packages/server/test/ronda9-numbers.test.ts'], { R9_OUT: `${REL}/${tag}/numeros-r9.json` });
  const r10 = run('numbers r10', 'pnpm', ['exec', 'vitest', 'run', '--project', 'server', 'packages/server/test/ronda10-numbers.test.ts'], { R10_OUT: `${REL}/${tag}/numeros.json` });
  const pv = run('numbers r10pv', 'pnpm', ['exec', 'vitest', 'run', '--project', 'server', 'packages/server/test/ronda10pv-numbers.test.ts'], { R10PV_OUT: `${REL}/${tag}/numeros-pv.json` });
  const r11 = run('numbers r11', 'pnpm', ['exec', 'vitest', 'run', '--project', 'server', 'packages/server/test/ronda11-numbers.test.ts'], { R11_OUT: `${REL}/${tag}/numeros-r11.json` });
  const r12 = run('numbers r12', 'pnpm', ['exec', 'vitest', 'run', '--project', 'server', 'packages/server/test/ronda12-numbers.test.ts'], { R12_OUT: `${REL}/${tag}/numeros-r12.json` });
  const diff = (r) => (r.ok ? [] : r.out.split('\n').filter((l) => /^(changed|missing|added)\s/.test(l.trim())).slice(0, 40));
  const numbers = readJson(join(dir, 'numeros.json'));
  steps.numbers = {
    ok: r9.ok && r10.ok && pv.ok && r11.ok && r12.ok, ms: r9.ms + r10.ms + pv.ms + r11.ms + r12.ms, files: [`${REL}/${tag}/numeros-r9.json`, `${REL}/${tag}/numeros.json`, `${REL}/${tag}/numeros-pv.json`, `${REL}/${tag}/numeros-r11.json`, `${REL}/${tag}/numeros-r12.json`], differences: [...diff(r9), ...diff(r10), ...diff(pv), ...diff(r11), ...diff(r12)],
    ...(numbers ? { orders: Object.keys(numbers.seed.orders).length, sales: numbers.seed.sales.length, trackedPieces: Object.keys(numbers.seed.stock).length } : {}),
  };
}

// 2. Bodies of the forms without changing the filament, 3. captures (the menu with pixel identity, and ronda 10's dialogs).
{
  const b = playwright('bodies', ['e2e/ronda10-bodies.spec.ts', 'e2e/ronda10pv-bodies.spec.ts', 'e2e/ronda11-bodies.spec.ts'], phaseEnv);
  const bodies = { ...readJson(join(dir, 'cuerpos.json')), ...readJson(join(dir, 'cuerpos-pv.json')), ...readJson(join(dir, 'cuerpos-r11.json')) };
  steps.bodies = { ...b, file: `${REL}/${tag}/cuerpos.json`, forms: bodies ? Object.keys(bodies).length : 0, requests: bodies ? Object.values(bodies).flat().length : 0 };
  const s = playwright('shots', ['e2e/ronda9-shots.spec.ts', 'e2e/ronda10-shots.spec.ts', 'e2e/ronda11-shots.spec.ts', 'e2e/ronda12-shots.spec.ts'], phaseEnv);
  steps.shots = { ...s, captures: `${REL}/capturas/${tag}`, captureCount: existsSync(capturesDir) ? readdirSync(capturesDir).length : 0 };
}

// 5. Clicks against budget.ts and accessibility.
steps.clicksAndA11y = playwright('clicks + a11y', ['e2e/clicks', 'e2e/a11y.spec.ts']);

// 6. Size of the initial JavaScript (pnpm size builds the interface itself).
{
  const r = run('size', 'pnpm', ['size']);
  const kb = r.out.match(/initial JS \(gzip\): ([\d.]+) KB/);
  steps.size = { ok: r.ok, ms: r.ms, initialJsKb: kb ? Number(kb[1]) : null, limitKb: 350 };
}

const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();
const summary = {
  phase, when, date: new Date().toISOString(), commit: git('rev-parse', '--short', 'HEAD'), dirty: git('status', '--porcelain', '--', 'apps', ...['core', 'contract', 'db', 'server'].map((p) => `packages/${p}/src`)).length > 0, // product code not committed
  ok: Object.values(steps).every((s) => s.ok),
  units: flag('units'), e2eFull: flag('e2e'),
  steps,
  files: { numbers: steps.numbers.files, bodies: steps.bodies.file, captures: steps.shots.captures },
};
writeFileSync(join(ROOT, REL, `${tag}.json`), `${JSON.stringify(summary, null, 2)}\n`);
console.log(`\n${summary.ok ? 'all steps passed' : 'SOME STEPS FAILED'} · ${REL}/${tag}.json`);
for (const [name, s] of Object.entries(steps)) if (!s.ok) console.log(`  ${name}: ${[...(s.failures ?? []), ...(s.differences ?? [])].slice(0, 8).join('\n    ') || 'see the step output'}`);
process.exit(summary.ok ? 0 : 1);
