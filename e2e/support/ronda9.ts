// Ronda 9 · phase 0 (docs/mejoras/ronda-9.md §6.1): what the measuring specs share: where the measures live, the recorder of the
// writes a form sends (stable: ids and timestamps replaced, keys sorted) and a delivered order that spent a supply.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { api, type Seed } from './order-helpers';
import { diffJson, formatDiffs } from './r9-diff';

// MEASURE_DIR lets a later round (ronda 10) keep its captures in its own folder with the same specs.
export const R9_DIR = join(process.cwd(), process.env.MEASURE_DIR ?? 'docs/mejoras/medidas-ronda9');
/** R9_PHASE + R9_WHEN (for example `B` and `antes`) say where the collector wants the measure of this run. */
export const r9Run = process.env.R9_PHASE && process.env.R9_WHEN ? { phase: process.env.R9_PHASE, when: process.env.R9_WHEN } : null;
export const writingBase = process.env.R9_WRITE_BASE === '1';

export interface RecordedRequest { method: string; path: string; body: unknown }
export type RecordedForms = Record<string, RecordedRequest[]>;

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const TIMESTAMP = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g;

const sortKeys = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (typeof v !== 'object' || v === null) return v;
  return Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, sortKeys(x)]));
};

/** Method, path and body of a write with its ids as `<id1>`, `<id2>`… (per request, in order of appearance: path first, then body). */
export function normalizeRequest(method: string, url: string, postData: string | null): RecordedRequest {
  const u = new URL(url);
  const ids = new Map<string, string>();
  const hide = (s: string) => s.replace(UUID, (id) => { if (!ids.has(id)) ids.set(id, `<id${ids.size + 1}>`); return ids.get(id)!; }).replace(TIMESTAMP, '<timestamp>');
  const path = hide(`${u.pathname.replace(/^\/api\/v1/, '')}${u.search}`);
  let body: unknown = null;
  if (postData) {
    try { body = JSON.parse(hide(JSON.stringify(sortKeys(JSON.parse(postData))))); } catch { body = '<not json>'; }
  }
  return { method, path, body };
}

/**
 * Records every write (POST, PUT, PATCH, DELETE) the page sends to the API between `begin()` and `end()`.
 * A `dryRun: true` body is a preview that writes nothing and fires whenever the form recomputes (its count depends on timing), so it is left out.
 */
export function recordWrites(page: Page) {
  let current: RecordedRequest[] | null = null;
  page.on('request', (req) => {
    if (!current || req.method() === 'GET' || !req.url().includes('/api/v1/')) return;
    const write = normalizeRequest(req.method(), req.url(), req.postData());
    if ((write.body as { dryRun?: unknown } | null)?.dryRun !== true) current.push(write);
  });
  return {
    begin() { current = []; },
    end(): RecordedRequest[] { const out = current ?? []; current = null; return out; },
  };
}

export const BODIES_BASE = join(R9_DIR, 'cuerpos-base.json');
const writeJson = (p: string, v: unknown) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, `${JSON.stringify(v, null, 2)}\n`); };

/** Differences of one form against the baseline (empty when R9_WRITE_BASE=1: the baseline is being written). */
export function bodiesDiff(form: string, got: RecordedRequest[], file = BODIES_BASE, writing = writingBase): string {
  if (writing) return '';
  if (!existsSync(file)) return `There is no baseline (${file}); create it with R9_WRITE_BASE=1 (ronda 10: R10_WRITE_BASE=1).`;
  const base = JSON.parse(readFileSync(file, 'utf8')) as RecordedForms;
  return formatDiffs(diffJson(base[form] ?? null, got, `$.${form}`));
}

/** Saves the recorded forms where this run asks: the baseline, or `<phase>-<when>/cuerpos.json`. */
export function saveBodies(forms: RecordedForms, opts: { file?: string; dir?: string; writing?: boolean; run?: { phase: string; when: string } | null } = {}) {
  if (opts.writing ?? writingBase) writeJson(opts.file ?? BODIES_BASE, forms);
  const run = opts.run === undefined ? r9Run : opts.run;
  if (run) writeJson(join(opts.dir ?? R9_DIR, `${run.phase}-${run.when}`, 'cuerpos.json'), forms);
}

/** A day `n` days from 2026-11-01, the day the dev server's clock is fixed at (the real date would put dates in the screenshots). */
export const fixedDay = (n: number) => new Date(Date.UTC(2026, 10, 1) + n * 864e5).toISOString().slice(0, 10);

/** A pack of 100 pieces at $0.50, a piece that uses 1 per unit, and a delivered order of 10 of them (spends 10). */
export async function deliveredWithSupply(request: APIRequestContext, base: string, s: Seed, tag: string) {
  const printers = await api<{ items: { id: string }[] }>(request, base, 'GET', '/printers');
  const printerId = printers.items[0]!.id;
  const supply = await api<{ id: string }>(request, base, 'POST', '/supplies', { name: `Paquete ${tag}`, unit: 'pza', costCents: 50, minimum: 5, note: '', initialStock: 100 });
  const product = await api<{ id: string }>(request, base, 'POST', '/products', { name: `Llavero ${tag}`, mode: 'value', priceCents: 1500, hours: 1, extrasCents: 90, tracksStock: false, printerId, filaments: [], supplies: [{ supplyId: supply.id, qty: 1 }] });
  const order = await api<{ id: string; number: number; items: { id: string }[] }>(request, base, 'POST', '/orders', {
    customerId: s.customerId, channelId: s.channelId, createdOn: fixedDay(-3), dueOn: fixedDay(5), accepted: true, note: '', items: [{ kind: 'piece', productId: product.id, qty: 10, priceCents: 1500 }],
  });
  await api(request, base, 'POST', `/orders/${order.id}/start-production`, { assignments: order.items.map((it) => ({ lineItemId: it.id, printerId })), deductFilament: true });
  await api(request, base, 'POST', `/orders/${order.id}/ready`);
  await api(request, base, 'POST', `/orders/${order.id}/deliver`, { on: fixedDay(-1) });
  return { supply, product, order };
}

/** The page is quiet: the view has drawn, nothing is loading, the fonts are in and two frames have passed. */
export async function settle(page: Page) {
  await expect(page.locator('#view')).not.toBeEmpty();
  await page.waitForLoadState('networkidle');
  await expect(page.getByTestId('loading-skeleton')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));
}

/** Grows the viewport to the whole content of the screen (the work area scrolls on its own, so a full-page capture would cut it). */
export async function fitToContent(page: Page, maxHeight = 4000) {
  const { width, height } = page.viewportSize()!;
  const extra = await page.evaluate(() => { const m = document.querySelector('.main'); return m ? m.scrollHeight - m.clientHeight : 0; });
  if (extra > 0) { await page.setViewportSize({ width, height: Math.min(height + extra, maxHeight) }); await settle(page); }
}
