// Ronda 11 · phase 0 (docs/mejoras/ronda-11.md §1 and §8, «los cuerpos de vender, armar pedido, aceptar y registrar placa sin usar lo nuevo»):
// the forms this round touches that ronda10-bodies and ronda10pv-bodies do not record WITH ronda 10's options: saving a piece that has option
// groups (only the name changed), selling it with a strap, a new order with a strap and its acceptance, and Registrar placa with two rows.
// Used without the new things (one per group, an option of a supply, one colour per row) they must send the same body.
// Compared with docs/mejoras/medidas-ronda11/cuerpos-base.json.
//   R11_WRITE_BASE=1            writes the baseline instead of comparing
//   R10_PHASE=a R10_WHEN=antes  also writes <MEASURE_DIR>/a-antes/cuerpos-r11.json
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api, seed, type Seed } from './support/order-helpers';
import { option } from './support/picker';
import { bodiesDiff, recordWrites, type RecordedForms } from './support/ronda9';
import { openNewOrder, openOrderNextStep, openSellFromStock } from './support/ronda10-doors';

const DIR = join(process.cwd(), 'docs/mejoras/medidas-ronda11');
const BASE = join(DIR, 'cuerpos-base.json');
const WRITING = process.env.R11_WRITE_BASE === '1';
const RUN_DIR = process.env.R10_PHASE && process.env.R10_WHEN ? join(process.cwd(), process.env.MEASURE_DIR ?? 'docs/mejoras/medidas-ronda11', `${process.env.R10_PHASE}-${process.env.R10_WHEN}`) : null;

interface Fil { id: string; spoolCount: number; remainingGrams: number }
let server: LocalServer;
let s: Seed;
const ids: Record<string, string> = {};
const forms: RecordedForms = {};
const FORMS = ['product-save-options', 'sale-options', 'order-create-options', 'order-accept-options', 'plate-two-rows'];
const writeJson = (p: string, v: unknown) => { mkdirSync(join(p, '..'), { recursive: true }); writeFileSync(p, `${JSON.stringify(v, null, 2)}\n`); };
const today = new Date().toISOString().slice(0, 10);

test.beforeAll(async ({ request }) => {
  server = await startServer();
  s = await seed(request, server.url);
  const [f] = (await api<{ items: Fil[] }>(request, server.url, 'GET', '/filaments')).items.filter((x) => x.spoolCount > 0 && x.remainingGrams >= 300);
  const supply = async (name: string, costCents: number, initialStock: number) => (await api<{ id: string }>(request, server.url, 'POST', '/supplies', { name, unit: 'pza', costCents, minimum: 0, note: '', initialStock })).id;
  const negra = await supply('Correa negra', 400, 20);
  const piel = await supply('Correa de piel', 1200, 10);
  ids.llavero = (await api<{ id: string }>(request, server.url, 'POST', '/products', {
    name: 'Llavero con correa', mode: 'value', priceCents: 12000, hours: 31 / 60, prepMinutes: 6, extrasCents: 0, tracksStock: true,
    filaments: [{ filamentId: f!.id, grams: 9 }], supplies: [],
    optionGroups: [
      { name: 'Correa', required: true, options: [{ name: 'Negra', supplyId: negra, priceDeltaCents: 0 }, { name: 'De piel', supplyId: piel, priceDeltaCents: 2000 }] },
      { name: 'Grabado', required: false, options: [{ name: 'Nombre', costCents: 150, priceDeltaCents: 3000 }] },
    ],
  })).id;
  await api(request, server.url, 'POST', '/print-runs', { on: today, productId: ids.llavero, qty: 10, result: 'ok', hours: 31 / 6, reason: 'stock', filaments: [{ filamentId: f!.id, grams: 90 }] });
});
test.afterAll(async () => {
  await server.stop();
  if (!FORMS.every((f) => forms[f])) return;
  if (WRITING) writeJson(BASE, forms);
  if (RUN_DIR) writeJson(join(RUN_DIR, 'cuerpos-r11.json'), forms);
});
test.describe.configure({ mode: 'serial' });
test.setTimeout(90_000);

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

test('product-save-options: the piece page of a piece with option groups › Guardar cambios with only the name changed', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${server.url}/productos/pieza?id=${ids.llavero}`);
  await expect(page.getByTestId('option-group')).toHaveCount(2);
  const name = page.getByLabel('Nombre', { exact: true });
  await expect(name).toHaveValue('Llavero con correa');
  await name.fill('Llavero con correa de medida');
  await sent(page, 'product-save-options', page.getByRole('button', { name: 'Guardar cambios' }).first(), 'Guardado en el catálogo');
});

test('sale-options: Productos › Vender with a strap and the engraving', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSellFromStock(page, server.url, 'Llavero con correa de medida');
  const line = page.getByTestId('builder-line').first();
  await expect(line.getByTestId('line-options')).toBeVisible();
  await line.locator('[data-b=cant]').fill('2');
  await line.getByRole('radio', { name: /^De piel/ }).click();
  await line.getByRole('radio', { name: /^Nombre/ }).click();
  await page.locator('[data-b=cobrado]').fill(await page.locator('#b-total').inputValue());
  await sent(page, 'sale-options', page.locator('.res-act').getByRole('button', { name: 'Registrar venta' }), 'Venta registrada.');
});

let orderId = '';
let orderNumber = 0;

test('order-create-options and order-accept-options: Nuevo pedido with a strap, then Cliente aceptó', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openNewOrder(page, server.url, s.customerName, ['Llavero con correa de medida']);
  const line = page.getByTestId('builder-line').first();
  await expect(line.getByTestId('line-options')).toBeVisible();
  await line.locator('[data-b=cant]').fill('3');
  await line.getByRole('radio', { name: /^Negra/ }).click();
  await sent(page, 'order-create-options', page.locator('.res-act').getByRole('button', { name: 'Crear pedido' }), /Pedido #\d+/);
  const list = await api<{ items: { id: string; number: number }[] }>(request, server.url, 'GET', '/orders?pageSize=200');
  const newest = list.items.reduce((a, b) => (b.number > a.number ? b : a));
  orderId = newest.id; orderNumber = newest.number;
  const next = await openOrderNextStep(page, server.url, orderId);
  await sent(page, 'order-accept-options', next, `Pedido #${orderNumber} aceptado.`);
});

test('plate-two-rows: Producción › Registrar placa with two pieces, each in its own colour', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${server.url}/produccion`);
  await page.getByRole('button', { name: 'Registrar placa' }).first().click();
  const one = page.getByRole('dialog');
  await one.locator('select[name=prod]').selectOption({ label: 'Llavero con correa de medida' });
  await one.locator('input[name=cant]').fill('4');
  await one.getByRole('button', { name: 'Agregar otra pieza a la placa' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByTestId('plate-row')).toHaveCount(2);
  const second = dlg.getByTestId('plate-row').nth(1);
  await second.locator('.pkr-b').click();
  await option(page, 'Hulk · puño').click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await second.getByRole('textbox', { name: 'Cantidad de Hulk · puño' }).fill('2');
  await expect(dlg.getByTestId('spool-use').first()).toBeVisible();
  await sent(page, 'plate-two-rows', dlg.getByRole('button', { name: 'Registrar placa' }), 'Placa registrada.');
  expect(Object.keys(forms)).toEqual(expect.arrayContaining(FORMS));
});
