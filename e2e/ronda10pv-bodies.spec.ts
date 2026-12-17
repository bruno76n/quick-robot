// Ronda 10 «producir y vender» · phase 0 (docs/mejoras/ronda-10.md §8, «los cuerpos de las operaciones de siempre sin usar lo nuevo»): the forms
// this round touches that ronda10-bodies.spec.ts does not record. Saving a piece without preparation, colour times or options must send the
// same body; Registrar placa with one row is Registrar impresión (recorded in ronda10-bodies).
// Compared with docs/mejoras/medidas-ronda10pv/cuerpos-base.json.
//   R10PV_WRITE_BASE=1          writes the baseline instead of comparing
//   R10_PHASE=a R10_WHEN=antes  also writes <MEASURE_DIR>/a-antes/cuerpos-pv.json
import { join } from 'node:path';
import { expect, test } from './support/test';
import type { Locator, Page } from '@playwright/test';
import { startServer, type LocalServer } from './support/server';
import { seed, type Seed } from './support/order-helpers';
import { bodiesDiff, recordWrites, type RecordedForms } from './support/ronda9';
import { mkdirSync, writeFileSync } from 'node:fs';

const DIR = join(process.cwd(), 'docs/mejoras/medidas-ronda10pv');
const BASE = join(DIR, 'cuerpos-base.json');
const WRITING = process.env.R10PV_WRITE_BASE === '1';
const RUN_DIR = process.env.R10_PHASE && process.env.R10_WHEN ? join(process.cwd(), process.env.MEASURE_DIR ?? 'docs/mejoras/medidas-ronda10pv', `${process.env.R10_PHASE}-${process.env.R10_WHEN}`) : null;

let server: LocalServer;
let s: Seed;
const forms: RecordedForms = {};
const FORMS = ['product-save'];
const writeJson = (p: string, v: unknown) => { mkdirSync(join(p, '..'), { recursive: true }); writeFileSync(p, `${JSON.stringify(v, null, 2)}\n`); };
test.beforeAll(async ({ request }) => { server = await startServer(); s = await seed(request, server.url); });
test.afterAll(async () => {
  await server.stop();
  if (!FORMS.every((f) => forms[f])) return;
  if (WRITING) writeJson(BASE, forms);
  if (RUN_DIR) writeJson(join(RUN_DIR, 'cuerpos-pv.json'), forms);
});
test.describe.configure({ mode: 'serial' });
test.setTimeout(60_000);

async function sent(page: Page, form: string, submit: Locator, toast: string | RegExp) {
  const rec = recordWrites(page);
  rec.begin();
  await submit.click();
  await expect(page.locator('.toast[role=status]')).toContainText(toast);
  forms[form] = rec.end();
  expect(forms[form]!.length, `${form}: nothing was written`).toBeGreaterThan(0);
  const diff = bodiesDiff(form, forms[form]!, BASE, WRITING);
  expect(diff, `${form}: the request is not the baseline's\n${diff}`).toBe('');
}

test('product-save: the piece page › Guardar cambios with only the name changed', async ({ page }) => {
  const p = s.products.get('Hulk · puño')!;
  await page.goto(`${server.url}/productos/pieza?id=${p.id}`);
  const name = page.getByLabel('Nombre', { exact: true });
  await expect(name).toHaveValue('Hulk · puño');
  await name.fill('Hulk · puño de medida');
  await sent(page, 'product-save', page.getByRole('button', { name: 'Guardar cambios' }), 'Guardado en el catálogo');
});
