// Ronda 10 · phase D (docs/mejoras/ronda-10.md §3): «Opciones al vender». The piece page shows what the strap adds; selling, each line
// chooses its strap with «Otra correa» for another one (case O1) and a strap that does not reach is refused (case O2).
// With PLATE_SHOTS=<dir> it also keeps captures of the piece and of the sale for review.
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api } from './support/order-helpers';
import { openSellFromStock } from './support/ronda10-doors';

interface Fil { id: string; spoolCount: number; remainingGrams: number }
let server: LocalServer;
const ids: Record<string, string> = {};
const today = new Date().toISOString().slice(0, 10);
test.beforeAll(async ({ request }) => {
  server = await startServer();
  const [f] = (await api<{ items: Fil[] }>(request, server.url, 'GET', '/filaments')).items.filter((x) => x.spoolCount > 0 && x.remainingGrams >= 300);
  const supply = async (name: string, costCents: number, initialStock: number) => (await api<{ id: string }>(request, server.url, 'POST', '/supplies', { name, unit: 'pza', costCents, minimum: 0, note: '', initialStock })).id;
  ids.negra = await supply('Correa negra', 400, 8);
  ids.roja = await supply('Correa roja', 400, 3);
  ids.piel = await supply('Correa de piel', 1200, 5);
  ids.llavero = (await api<{ id: string }>(request, server.url, 'POST', '/products', {
    name: 'Llavero con switch', mode: 'value', priceCents: 12000, hours: 31 / 60, prepMinutes: 6, extrasCents: 0, tracksStock: true,
    filaments: [{ filamentId: f!.id, grams: 9 }], supplies: [],
    optionGroups: [{ name: 'Correa', required: true, options: [
      { name: 'Negra', supplyId: ids.negra, priceDeltaCents: 0 }, { name: 'Roja', supplyId: ids.roja, priceDeltaCents: 0 }, { name: 'De piel', supplyId: ids.piel, priceDeltaCents: 2000 },
    ] }],
  })).id;
  await api(request, server.url, 'POST', '/print-runs', { on: today, productId: ids.llavero, qty: 10, result: 'ok', hours: 31 / 6, reason: 'stock', filaments: [{ filamentId: f!.id, grams: 90 }] });
});
test.afterAll(async () => { await server.stop(); });
test.describe.configure({ mode: 'serial' });
test.setTimeout(90_000);

const shot = async (page: Page, name: string) => { if (process.env.PLATE_SHOTS) await page.waitForTimeout(600).then(() => page.screenshot({ path: join(process.env.PLATE_SHOTS, `${name}.png`), fullPage: true })); };
const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const stockOf = async (request: Parameters<typeof api>[0], id: string) => (await api<{ stock: number }>(request, server.url, 'GET', `/supplies/${id}`)).stock;

test('the piece page: the strap adds $4.00 to $12.00 and the profit is a range «según la correa»', async ({ page, request }) => {
  const detail = await api<{ optionRange: { minProfitCents: number; maxProfitCents: number }; costCents: number; refCostCents?: number }>(request, server.url, 'GET', `/products/${ids.llavero}`);
  // Ronda 12 §3: the page profits with the reference cost (its llaveros entered from prints with their real cost); the server's range is one alone's.
  const shift = detail.costCents - (detail.refCostCents ?? detail.costCents);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${server.url}/productos/pieza?id=${ids.llavero}`);
  const group = page.getByTestId('option-group');
  await expect(group).toContainText('Correa');
  await expect(group).toContainText('Obligatorio · elige 1');
  await expect(group.locator('tbody tr')).toHaveCount(3);
  await expect(group).toContainText('+$20.00');
  await expect(page.getByTestId('option-range')).toHaveText('Más la correa: de $4.00 a $12.00. Con correa de piel se cobra $140.00.');
  // Profit at the ends, as the server says with the reference cost (±0.01: the page rounds its own preview).
  const gain = page.locator('.pz-k .g dd');
  await expect(gain).toContainText(/^\$[\d.,]+a \$[\d.,]+ según la correa$/);
  const [lo, hi] = ((await gain.textContent()) ?? '').match(/[\d,]+\.\d\d/g)!.map((x) => Number(x.replace(/,/g, '')));
  expect(Math.abs(Math.round(lo! * 100) - (detail.optionRange.minProfitCents + shift))).toBeLessThanOrEqual(1);
  expect(Math.abs(Math.round(hi! * 100) - (detail.optionRange.maxProfitCents + shift))).toBeLessThanOrEqual(1);
  await shot(page, 'pieza-opciones-1440');
  for (const width of [820, 390]) { await page.setViewportSize({ width, height: 900 }); await shot(page, `pieza-opciones-${width}`); }
  if (process.env.PLATE_SHOTS) await group.screenshot({ path: join(process.env.PLATE_SHOTS, 'pieza-grupo-390.png') });
});

test('a group is added from the piece and saved with it', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${server.url}/productos/pieza?id=${ids.llavero}`);
  await page.getByRole('button', { name: 'Agregar grupo de opciones' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('textbox', { name: 'Nombre del grupo' }).fill('Empaque');
  await dlg.getByRole('button', { name: 'Opcional' }).click();
  await dlg.getByRole('textbox', { name: 'Nombre de la opción' }).fill('Regalo');
  await dlg.getByRole('textbox', { name: 'Costo de Regalo' }).fill('5');
  await dlg.getByRole('textbox', { name: 'Precio extra de Regalo' }).fill('15');
  await shot(page, 'grupo-1440');
  await dlg.getByRole('button', { name: 'Listo' }).click();
  await expect(page.getByTestId('option-group')).toHaveCount(2);
  await expect(page.getByTestId('option-group').nth(1)).toContainText('Opcional · hasta 1');
  await page.getByRole('button', { name: 'Guardar cambios' }).first().click();
  await expect.poll(async () => (await api<{ optionGroups?: { name: string; required: boolean; options: { name: string; costCents: number; priceDeltaCents: number }[] }[] }>(request, server.url, 'GET', `/products/${ids.llavero}`)).optionGroups?.map((g) => [g.name, g.required, g.options.length]))
    .toEqual([['Correa', true, 3], ['Empaque', false, 1]]);
  // Back as it was, so the sale below is the case's (saving goes back to Productos).
  await expect(page).toHaveURL(/\/productos$/);
  await page.goto(`${server.url}/productos/pieza?id=${ids.llavero}`);
  await page.getByRole('button', { name: 'Editar grupo Empaque' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Quitar grupo' }).click();
  await page.getByRole('button', { name: 'Guardar cambios' }).first().click();
  await expect.poll(async () => (await api<{ optionGroups?: unknown[] }>(request, server.url, 'GET', `/products/${ids.llavero}`)).optionGroups?.length).toBe(1);
});

test('caso O2: a line without a strap, and 4 red ones when there are 3, are refused', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSellFromStock(page, server.url, 'Llavero con switch');
  const line = page.getByTestId('builder-line').first();
  await expect(line.getByTestId('line-options')).toBeVisible();
  await line.locator('[data-b=cant]').fill('4');
  await page.getByRole('button', { name: 'Registrar venta' }).click();
  await expect(page.getByText('Falta elegir la correa.')).toBeVisible();
  await line.getByRole('radio', { name: 'Roja · 3' }).click();
  await page.getByRole('button', { name: 'Registrar venta' }).click();
  await expect(page.getByText('Solo hay 3 de «Roja».')).toBeVisible();
  await expect(page).toHaveURL(/\/armar/);
});

test('caso O1: 6 with the black strap and 4 in leather: $1,280.00, and 10 llaveros and their straps leave', async ({ page, request }) => {
  // Ronda 12: the 10 leave Existencias at the shelf's average (they entered from print runs with their real cost); the bar shows it too.
  const cost = (await api<{ avgCostCents: number }>(request, server.url, 'GET', `/stock/${ids.llavero}`)).avgCostCents / 100;
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSellFromStock(page, server.url, 'Llavero con switch');
  const lines = page.getByTestId('builder-line');
  await expect(lines.first().getByTestId('line-options')).toBeVisible();
  await lines.first().locator('[data-b=cant]').fill('6');
  await lines.first().getByRole('radio', { name: 'Negra · 8' }).click();
  await lines.first().getByRole('button', { name: 'Otra correa' }).click();
  await expect(lines).toHaveCount(2);
  await lines.nth(1).locator('[data-b=cant]').fill('4');
  await lines.nth(1).getByRole('radio', { name: 'De piel +$20 · 5' }).click();
  await expect(lines.nth(1).locator('[data-b=unit]')).toHaveValue('140');
  await expect(page.locator('#b-total')).toHaveValue('1280');
  await expect(page.getByTestId('option-supplies')).toHaveText('Salen de Insumos: 6 Correa negra y 4 Correa de piel.');
  // Ganancia in whole pesos in the bar (the exact cents are checked on the sale below).
  await expect(page.locator('#b-mini')).toContainText('Ganancia' + money(Math.round(1280 - (10 * cost + 72))).replace('.00', ''));
  await shot(page, 'vender-opciones-1440');
  for (const width of [820, 390]) { await page.setViewportSize({ width, height: 900 }); await shot(page, `vender-opciones-${width}`); }
  if (process.env.PLATE_SHOTS) await lines.first().screenshot({ path: join(process.env.PLATE_SHOTS, 'vender-linea-390.png') });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('button', { name: 'Registrar venta' }).click();
  await expect(page).toHaveURL(/\/ventas/);

  const sales = await api<{ items: { id: string }[] }>(request, server.url, 'GET', '/sales');
  const sale = await api<{ items: { qty: number; priceCents: number; options?: { name: string }[] }[]; totals: { grossCents: number; costCents: number } }>(request, server.url, 'GET', `/sales/${sales.items[0]!.id}`);
  expect(sale.items.map((it) => [it.qty, it.priceCents, it.options?.map((o) => o.name)])).toEqual([[6, 12000, ['Negra']], [4, 14000, ['De piel']]]);
  expect(sale.totals.grossCents).toBe(128000);
  expect(Math.abs(sale.totals.costCents - Math.round((10 * cost + 72) * 100))).toBeLessThanOrEqual(5);
  expect((await api<{ free: number }>(request, server.url, 'GET', `/stock/${ids.llavero}`)).free).toBe(0);
  expect(await stockOf(request, ids.negra)).toBe(2);
  expect(await stockOf(request, ids.piel)).toBe(1);
  expect(await stockOf(request, ids.roja)).toBe(3);
  // The sale shows what was chosen.
  await page.getByRole('row').filter({ hasText: 'Llavero con switch' }).first().click();
  await expect(page.getByTestId('item-options').first()).toHaveText('Correa: Negra');
});
