// Ronda 12 · phase C (docs/mejoras/ronda-12.md §2, §7): Existencias with the average cost and value of a piece, its movements with their
// cost, selling from Existencias at the average, and a cancelled sale that comes back at the cost it left with (cases R1, R2 and R5).
import type { APIRequestContext, Page } from '@playwright/test';
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api, seed } from './support/order-helpers';
import { openSellFromStock } from './support/ronda10-doors';

const PIECE = 'Llavero de 4 colores';
const m2 = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money2 = (cents: number) => m2.format(cents / 100).replace('MX', '');

interface Move { kind: string; qty: number; unitCostCents?: number; after?: number; avgCents?: number }
interface Shelf { physical: number; avgCostCents: number; valueCents: number; costCents: number; movements: Move[] }
let server: LocalServer;
let piece = '';
let printer = '';
const today = '2026-10-30'; // before the test server's fixed clock (2026-11-01), where the sale and its deletion land
const shelf = (request: APIRequestContext) => api<Shelf>(request, server.url, 'GET', `/stock/${piece}`);

test.beforeAll(async ({ request }) => {
  server = await startServer();
  await seed(request, server.url);
  const fils = (await api<{ items: { id: string; spoolCount: number; remainingGrams: number }[] }>(request, server.url, 'GET', '/filaments')).items.filter((x) => x.spoolCount > 0 && x.remainingGrams >= 300);
  printer = (await api<{ items: { id: string }[] }>(request, server.url, 'GET', '/printers')).items[0]!.id;
  piece = (await api<{ id: string }>(request, server.url, 'POST', '/products', {
    name: PIECE, mode: 'value', priceCents: 3000, hours: 100 / 60, prepMinutes: 6, extrasCents: 0, tracksStock: true, printerId: printer,
    filaments: [{ filamentId: fils[0]!.id, grams: 45 }, { filamentId: fils[1]!.id, grams: 25 }], supplies: [],
  })).id;
  // R1: a plate of 20 whose slicer says 3 h and 200 g for all: each one costs much less than one printed alone.
  await api(request, server.url, 'POST', '/print-plates', { on: today, printerId: printer, rows: [{ productId: piece, qty: 20, reason: 'stock' }], real: { minutes: 180, grams: [{ filamentId: fils[0]!.id, grams: 130 }, { filamentId: fils[1]!.id, grams: 70 }] } });
});
test.afterAll(async () => { await server.stop(); });

async function openDrawer(page: Page) {
  await page.goto(`${server.url}/existencias`);
  await page.getByTestId('stock-row').filter({ hasText: PIECE }).first().click();
  const d = page.getByRole('complementary', { name: 'Detalle' });
  await expect(d).toBeVisible();
  return d;
}
const avgLine = (s: Shelf) => `Costo promedio ${money2(s.avgCostCents)} c/u · valor ${money2(s.valueCents)}`;

test('R1: the plate enters at its real cost; the row and the drawer show the average and the value, the movement its cost', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const s = await shelf(request);
  expect(s.physical).toBe(20);
  expect(s.avgCostCents).toBeLessThan(s.costCents);
  await page.goto(`${server.url}/existencias`);
  await expect(page.getByTestId('stock-row').filter({ hasText: PIECE }).getByTestId('stock-avg')).toHaveText(avgLine(s));
  const d = await openDrawer(page);
  await expect(d.getByTestId('drawer-avg')).toHaveText(avgLine(s));
  const row = d.getByRole('row').filter({ hasText: '+20' });
  await expect(row).toContainText(money2(s.movements[0]!.unitCostCents!));
  await expect(row.getByRole('cell').nth(4)).toHaveText('20');
  await expect(d.getByText('Las que salen (ventas, opciones, pérdidas) salen al promedio y no lo cambian.', { exact: false })).toBeVisible();
});

test('R2: one printed alone moves the average to the weighted one; selling 1 costs the average and says so', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const before = await shelf(request);
  await api(request, server.url, 'POST', '/print-plates', { on: today, printerId: printer, rows: [{ productId: piece, qty: 1, reason: 'stock' }] });
  const s = await shelf(request);
  const alone = s.movements.find((m) => m.qty === 1)!.unitCostCents!;
  expect(s.physical).toBe(21);
  expect(Math.abs(s.avgCostCents - (20 * before.avgCostCents + alone) / 21)).toBeLessThanOrEqual(1);
  const d = await openDrawer(page);
  await expect(d.getByTestId('drawer-avg')).toHaveText(avgLine(s));

  await openSellFromStock(page, server.url, PIECE);
  const line = page.getByTestId('builder-line').first();
  await line.locator('[data-b=unit]').fill('30');
  const summary = page.locator('#b-dyn');
  await expect(summary).toContainText(money2(s.avgCostCents));
  await expect(summary).toContainText('promedio de las 21 en existencias');
  await expect(summary).toContainText(money2(3000 - s.avgCostCents));
  await page.getByRole('button', { name: 'Registrar venta' }).click();
  await expect(page).toHaveURL(/\/ventas/);
  const sales = await api<{ items: { id: string }[] }>(request, server.url, 'GET', '/sales');
  const sale = await api<{ totals: { costCents: number; profitCents: number } }>(request, server.url, 'GET', `/sales/${sales.items[0]!.id}`);
  expect(Math.abs(sale.totals.costCents - s.avgCostCents)).toBeLessThanOrEqual(1);
  const after = await shelf(request);
  expect([after.physical, after.avgCostCents]).toEqual([20, s.avgCostCents]);
});

test('R5: a deleted sale comes back at the cost it left with and the average stays', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const s = await shelf(request);
  const sales = await api<{ items: { id: string }[] }>(request, server.url, 'GET', '/sales');
  expect((await request.delete(`${server.url}/api/v1/sales/${sales.items[0]!.id}`)).status()).toBe(204);
  const after = await shelf(request);
  expect([after.physical, after.avgCostCents]).toEqual([21, s.avgCostCents]);
  const d = await openDrawer(page);
  await expect(d.getByTestId('drawer-avg')).toHaveText(avgLine(after));
  const back = d.getByRole('row').filter({ hasText: 'Venta eliminada' });
  await expect(back).toContainText(money2(s.avgCostCents));
  await expect(back.getByRole('cell').nth(4)).toHaveText('21');
});
