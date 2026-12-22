// Ronda 11 · phase D (docs/mejoras/ronda-11.md §2–§3, reference/ronda-11/vender-*.html): selling and ordering with options that are
// products (cases M1, M2) and with a group of several picks with − and + (cases L1, L2); the sale, the order and Reportes say what left.
// With PLATE_SHOTS=<dir> it keeps captures at 1440, 820 and 390 for the visual comparison.
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api } from './support/order-helpers';

interface Fil { id: string; spoolCount: number; remainingGrams: number }
let server: LocalServer;
const ids: Record<string, string> = {};
let yellowKey = '';
let customer = '';
test.beforeAll(async ({ request }) => {
  server = await startServer();
  const [f, g] = (await api<{ items: Fil[] }>(request, server.url, 'GET', '/filaments')).items.filter((x) => x.spoolCount > 0 && x.remainingGrams >= 300);
  yellowKey = `0:${g!.id}`;
  const supply = async (name: string, costCents: number) => (await api<{ id: string }>(request, server.url, 'POST', '/supplies', { name, unit: 'pza', costCents, minimum: 0, note: '', initialStock: 20, usedIn: 'piece' })).id;
  const piece = async (name: string, priceCents: number, extra: Record<string, unknown> = {}) => (await api<{ id: string }>(request, server.url, 'POST', '/products', {
    name, mode: 'value', priceCents, hours: 1, extrasCents: 0, tracksStock: true, filaments: [{ filamentId: f!.id, grams: 20 }], supplies: [], ...extra,
  })).id;
  const color = await supply('Colgante de color', 300);
  const cadenita = await supply('Colgante de cadenita', 500);
  ids.base = await piece('Base de muñeco', 3000);
  ids.muneco = await piece('Muñeco', 8000, { optionGroups: [{ name: 'Base', required: false, options: [{ name: 'Con base', kind: 'product', productId: ids.base, priceDeltaCents: 2000 }] }] });
  ids.tecla = await piece('Tecla', 500, { hours: 0.25, filaments: [{ filamentId: f!.id, grams: 2 }] });
  ids.llavero = await piece('Llavero de teclas', 7900, { optionGroups: [
    { name: 'Llaveros', required: true, options: [{ name: 'De color', supplyId: color, priceDeltaCents: 0 }, { name: 'De cadenita', supplyId: cadenita, priceDeltaCents: 0 }] },
    { name: 'Teclas', required: true, pickCount: 3, allowRepeat: true, options: [
      { name: 'Letra negra', kind: 'product', productId: ids.tecla, priceDeltaCents: 0 },
      { name: 'Letra amarilla', kind: 'product', productId: ids.tecla, filKey: yellowKey, priceDeltaCents: 0 },
    ] },
  ] });
  const count = (id: string, value: number, filKey?: string) => api(request, server.url, 'POST', `/stock/${id}/adjust`, { mode: 'count', value, ...(filKey ? { filKey } : {}) });
  await count(ids.muneco, 10);
  await count(ids.base, 3);
  await count(ids.llavero, 5);
  await count(ids.tecla, 20);
  await count(ids.tecla, 20, yellowKey);
  customer = (await api<{ id: string }[]>(request, server.url, 'GET', '/customers'))[0]!.id;
});
test.afterAll(async () => { await server.stop(); });
test.describe.configure({ mode: 'serial' });
test.setTimeout(90_000);

const shots = async (page: Page, name: string) => {
  if (!process.env.PLATE_SHOTS) return;
  for (const width of [1440, 820, 390]) {
    await page.setViewportSize({ width, height: 900 }); await page.waitForTimeout(400);
    await page.screenshot({ path: join(process.env.PLATE_SHOTS, `${name}-${width}.png`), fullPage: true });
    await page.locator('#b-lines').screenshot({ path: join(process.env.PLATE_SHOTS, `${name}-lineas-${width}.png`) });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
};
/** «Vender» of a piece (the door of Productos and Existencias): the builder in sale mode with the piece as its only line. */
const sell = async (page: Page, id: string) => {
  await page.goto(`${server.url}/armar?pieza=${id}`);
  await expect(page.getByRole('heading', { name: 'Nueva venta' })).toBeVisible();
  await expect(page.getByTestId('builder-line')).toHaveCount(1);
};
const free = async (request: Parameters<typeof api>[0], id: string, filKey = '') => (await api<{ free: number }>(request, server.url, 'GET', `/stock/${id}${filKey ? `?filKey=${encodeURIComponent(filKey)}` : ''}`)).free;

test('caso M2: 4 muñecos with base and 3 bases is refused before saving', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await sell(page, ids.muneco!);
  const line = page.getByTestId('builder-line').first();
  await line.locator('[data-b=cant]').fill('4');
  await line.getByRole('radio', { name: 'Con base +$20 · 3' }).click();
  await page.getByRole('button', { name: 'Registrar venta' }).click();
  await expect(page.getByText('Solo hay 3 de «Con base».')).toBeVisible();
  await expect(page).toHaveURL(/\/armar/);
});

test('caso M1: 7 with base and 3 without: $940.00; 10 muñecos and 7 bases leave; Reportes says «usadas en opciones»', async ({ page, request }) => {
  await api(request, server.url, 'POST', `/stock/${ids.base}/adjust`, { mode: 'count', value: 10 });
  await page.setViewportSize({ width: 1440, height: 900 });
  await sell(page, ids.muneco!);
  const lines = page.getByTestId('builder-line');
  await lines.first().locator('[data-b=cant]').fill('7');
  await lines.first().getByRole('radio', { name: 'Con base +$20 · 10' }).click();
  await expect(lines.first().locator('[data-b=unit]')).toHaveValue('100');
  await lines.first().getByRole('button', { name: 'Otra línea' }).click();
  await lines.nth(1).locator('[data-b=cant]').fill('3');
  await expect(page.locator('#b-total')).toHaveValue('940');
  await expect(page.getByTestId('option-products')).toHaveText('Salen de Existencias para las opciones: 7 Base de muñeco.');
  await shots(page, 'vender-muneco');
  await page.getByRole('button', { name: 'Registrar venta' }).click();
  await expect(page).toHaveURL(/\/ventas/);
  expect([await free(request, ids.muneco), await free(request, ids.base)]).toEqual([0, 3]);
  await page.getByRole('row').filter({ hasText: 'Muñeco' }).first().click();
  await expect(page.getByTestId('item-options').first()).toHaveText('Base: Con base');
  await page.goto(`${server.url}/reportes`);
  await expect(page.getByTestId('used-in-options')).toContainText('7 Base de muñeco');
});

test('casos L2 y L1: the teclas with − and +, «Elige 3 · llevas 2» is refused; with 3 each tecla leaves its own filament', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await sell(page, ids.llavero!);
  const line = page.getByTestId('builder-line').first();
  await line.getByRole('radio', { name: 'De cadenita · 20' }).click();
  const teclas = line.getByTestId('option-many');
  await expect(teclas.getByTestId('option-tally')).toHaveText('Elige 3 · llevas 0');
  await teclas.getByRole('button', { name: 'Una más de Letra negra' }).click();
  await teclas.getByRole('button', { name: 'Una más de Letra negra' }).click();
  await teclas.getByRole('button', { name: 'Una más de Letra amarilla' }).click();
  await teclas.getByRole('button', { name: 'Una menos de Letra amarilla' }).click();
  await expect(teclas.getByTestId('option-tally')).toHaveText('Elige 3 · llevas 2');
  await page.getByRole('button', { name: 'Registrar venta' }).click();
  await expect(page.getByText('Falta 1 de Teclas: el llavero lleva 3.')).toBeVisible();
  await teclas.getByRole('button', { name: 'Una más de Letra amarilla' }).click();
  await expect(teclas.getByTestId('option-tally')).toHaveText('Elige 3 · llevas 3');
  await expect(teclas.getByRole('button', { name: 'Una más de Letra negra' })).toBeDisabled();
  await shots(page, 'vender-llavero');
  await page.getByRole('button', { name: 'Registrar venta' }).click();
  await expect(page).toHaveURL(/\/ventas/);
  expect([await free(request, ids.llavero), await free(request, ids.tecla), await free(request, ids.tecla, yellowKey)]).toEqual([4, 18, 19]);
  await page.getByRole('row').filter({ hasText: 'Llavero de teclas' }).first().click();
  await expect(page.getByTestId('item-options').first()).toHaveText('Llaveros: De cadenita · Teclas: 2 Letra negra, 1 Letra amarilla');
});

test('caso M2 en pedido: 100 with base reserves the 3 bases and prints 97; the order shows them «Para las opciones de Muñeco»', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // Pedidos › Nuevo pedido with the customer and the piece (the picker would also find «Base de muñeco» by its name).
  await page.goto(`${server.url}/armar?modo=pedido&cliente=${customer}&pieza=${ids.muneco}`);
  await expect(page.getByRole('heading', { name: 'Nuevo pedido' })).toBeVisible();
  const line = page.getByTestId('builder-line').first();
  await line.locator('[data-b=cant]').fill('100');
  await line.getByRole('radio', { name: 'Con base +$20 · 3' }).click();
  await expect(page.getByTestId('option-products')).toHaveText('Para las opciones: 100 Base de muñeco; lo que no hay se imprime.');
  await page.locator('[data-b=acept]').check();
  await page.getByRole('button', { name: 'Crear pedido' }).first().click();
  await expect(page).toHaveURL(/\/pedidos/);
  type Detail = { id: string; items: { productId: string; qty: number; toPrint: number; optionOf?: string }[] };
  const list = await api<{ items: { id: string }[] }>(request, server.url, 'GET', '/orders?pageSize=200');
  const details = await Promise.all(list.items.map((x) => api<Detail>(request, server.url, 'GET', `/orders/${x.id}`)));
  const order = details.find((d) => d.items.some((it) => it.productId === ids.muneco))!;
  expect(order.items.map((it) => [it.productId, it.qty, it.toPrint, Boolean(it.optionOf)])).toEqual([[ids.muneco, 100, 100, false], [ids.base, 100, 97, true]]);
  await page.goto(`${server.url}/pedidos/pedido?id=${order.id}`);
  await expect(page.getByTestId('option-of')).toHaveText('Para las opciones de Muñeco');
  // «Poner en producción»: the bases print, but with no slicer numbers of their own (the server would refuse them); production starts.
  await page.getByTestId('next-step').filter({ hasText: 'Poner en producción' }).first().click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.locator('.jobrow')).toHaveCount(2);
  await expect(dlg.locator('.jobrow').nth(0).getByTestId('batch-box')).toHaveCount(1);
  await expect(dlg.locator('.jobrow').nth(1).getByTestId('batch-box')).toHaveCount(0);
  await dlg.locator('.jobrow').nth(0).getByTestId('batch-put').click();
  await dlg.getByRole('button', { name: 'Poner en producción' }).click();
  await expect(dlg).toHaveCount(0);
  expect((await api<{ status: string }>(request, server.url, 'GET', `/orders/${order.id}`)).status).toBe('in_production');
});
