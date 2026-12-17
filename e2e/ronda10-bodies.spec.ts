// Ronda 10 · phase 0 (docs/mejoras/ronda-10.md §6, «los cuerpos … sin cambiar el filamento»): drives the forms this round touches through
// their doors WITHOUT changing the filament and records the writes they send (method, path, body; ids as <id1>…, keys sorted).
// Each form is compared with docs/mejoras/medidas-ronda10/cuerpos-base.json: the same method, the same route and the same body.
//   R10_WRITE_BASE=1            writes the baseline instead of comparing
//   R10_PHASE=A R10_WHEN=antes  also writes docs/mejoras/medidas-ronda10/A-antes/cuerpos.json
// Doors: support/ronda10-doors.ts (and Registrar impresión in support/ronda9-doors.ts).
import { join } from 'node:path';
import { expect, test } from './support/test';
import type { Locator, Page } from '@playwright/test';
import { startServer, type LocalServer } from './support/server';
import { api, seed, type Seed } from './support/order-helpers';
import { bodiesDiff, recordWrites, saveBodies, type RecordedForms } from './support/ronda9';
import { openRegisterPrint, type PrintKind } from './support/ronda9-doors';
import { openAdjustStock, openNewOrder, openOrderNextStep, openSellFromStock, openStartProduction } from './support/ronda10-doors';

const DIR = join(process.cwd(), 'docs/mejoras/medidas-ronda10');
const BASE = join(DIR, 'cuerpos-base.json');
const WRITING = process.env.R10_WRITE_BASE === '1';
const RUN = process.env.R10_PHASE && process.env.R10_WHEN ? { phase: process.env.R10_PHASE, when: process.env.R10_WHEN } : null;

let server: LocalServer;
let s: Seed;
const forms: RecordedForms = {};
const FORMS = [
  'print-piece-stock-ok', 'print-piece-stock-fail', 'print-piece-order-fail',
  'order-create', 'order-accept', 'order-start-production', 'sale-from-stock', 'stock-adjust-gift', 'stock-adjust-count',
];
test.beforeAll(async ({ request }) => { server = await startServer(); s = await seed(request, server.url); });
test.afterAll(async () => {
  await server.stop();
  if (FORMS.every((f) => forms[f])) saveBodies(Object.fromEntries(FORMS.map((f) => [f, forms[f]!])), { file: BASE, dir: process.env.MEASURE_DIR ? join(process.cwd(), process.env.MEASURE_DIR) : DIR, writing: WRITING, run: RUN });
});
test.describe.configure({ mode: 'serial' });
test.setTimeout(60_000);

/** Clicks `submit`, waits for the toast and keeps what the click wrote under `form`; fails when it is not the baseline's. */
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

async function printRun(page: Page, form: string, kind: PrintKind, fill: (dlg: Locator) => Promise<void>) {
  const dlg = await openRegisterPrint(page, server.url, kind);
  await fill(dlg);
  await expect(dlg.getByTestId('spool-use').first()).toBeVisible(); // the piece's recipe has loaded
  await sent(page, form, dlg.getByRole('button', { name: 'Registrar impresión' }), /registrad[ao]/);
}
const piece = (name: string, qty: string) => async (dlg: Locator) => { await dlg.locator('select[name=prod]').selectOption({ label: name }); await dlg.locator('input[name=cant]').fill(qty); };

test('print-piece-stock-ok and -fail: Registrar impresión of a piece in its own filament', async ({ page }) => {
  await printRun(page, 'print-piece-stock-ok', { what: 'piece', why: 'stock', result: 'ok' }, piece('Hulk · puño', '3'));
  await printRun(page, 'print-piece-stock-fail', { what: 'piece', why: 'stock', result: 'fail' }, piece('Letrero de taquería', '1'));
});

let orderId = '';
let orderNumber = 0;

test('order-create: Nuevo pedido with a piece to print and a piece from the shelf (quoted)', async ({ page, request }) => {
  await openNewOrder(page, server.url, s.customerName, ['Servilletero con logo', 'Hulk · puño']);
  const lines = page.getByTestId('builder-line');
  await lines.nth(0).locator('[data-b=cant]').fill('2');
  await lines.nth(1).locator('[data-b=cant]').fill('2');
  await sent(page, 'order-create', page.locator('.res-act').getByRole('button', { name: 'Crear pedido' }), /Pedido #\d+/);
  const list = await api<{ items: { id: string; number: number }[] }>(request, server.url, 'GET', '/orders?pageSize=200');
  const newest = list.items.reduce((a, b) => (b.number > a.number ? b : a));
  orderId = newest.id; orderNumber = newest.number;
});

test('order-accept: Pedido › Cliente aceptó (reserves the shelf pieces)', async ({ page }) => {
  const next = await openOrderNextStep(page, server.url, orderId);
  await sent(page, 'order-accept', next, `Pedido #${orderNumber} aceptado.`);
});

test('order-start-production: Pedido › Poner en producción (fastest distribution, filament deducted)', async ({ page }) => {
  const dlg = await openStartProduction(page, server.url, orderId);
  await expect(dlg.getByTestId('deduct')).toBeChecked();
  await sent(page, 'order-start-production', dlg.getByRole('button', { name: 'Poner en producción' }), `Pedido #${orderNumber} en producción.`);
});

test('print-piece-order-fail: a failed print charged to the order in production', async ({ page }) => {
  await printRun(page, 'print-piece-order-fail', { what: 'piece', why: 'order', result: 'fail' }, async (dlg) => {
    await piece('Servilletero con logo', '1')(dlg);
    await dlg.getByTestId('order-pick').getByText(`#${orderNumber}`).click();
  });
});

test('sale-from-stock: Productos › Vender a piece in stock, paid in full', async ({ page }) => {
  await openSellFromStock(page, server.url, 'Llavero con nombre');
  await page.locator('[data-b=cobrado]').fill(await page.locator('#b-total').inputValue());
  await page.locator('[data-b=nota]').fill('Venta de medida');
  await sent(page, 'sale-from-stock', page.locator('.res-act').getByRole('button', { name: 'Registrar venta' }), 'Venta registrada.');
});

test('stock-adjust-*: Existencias › Ajustar a piece (one gift out, then a count)', async ({ page }) => {
  let dlg = await openAdjustStock(page, server.url, 'Llavero con nombre');
  await dlg.locator('input[name=n]').fill('1');
  await dlg.locator('input[name=nota]').fill('Regalo de medida');
  await sent(page, 'stock-adjust-gift', dlg.getByRole('button', { name: 'Registrar', exact: true }), 'Llavero con nombre');
  dlg = await openAdjustStock(page, server.url, 'Spider-Man · trepando');
  await dlg.getByRole('radio', { name: 'Conteo: total real' }).check();
  await dlg.locator('input[name=n]').fill('9');
  await sent(page, 'stock-adjust-count', dlg.getByRole('button', { name: 'Registrar', exact: true }), 'Spider-Man · trepando');
  expect(Object.keys(forms)).toEqual(expect.arrayContaining(FORMS));
});
