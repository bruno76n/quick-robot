// Ronda 12 · phase E (docs/mejoras/ronda-12.md §4, §7): «Usar lo de la última placa» in a new order and when putting it in production
// (case R7 in the interface): one click fills the batch with what the last plate gave each piece, and the cost per piece is the plate's.
import type { Locator } from '@playwright/test';
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api, seed, type Seed } from './support/order-helpers';
import { openNewOrder, openStartProduction } from './support/ronda10-doors';

const PIECE = 'Llavero de 4 colores';
const m2 = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money2 = (cents: number) => m2.format(cents / 100).replace('MX', '');

let server: LocalServer;
let s: Seed;
let piece = '';
let plateCents = 0;

test.beforeAll(async ({ request }) => {
  server = await startServer();
  s = await seed(request, server.url);
  const fils = (await api<{ items: { id: string; spoolCount: number; remainingGrams: number }[] }>(request, server.url, 'GET', '/filaments')).items.filter((x) => x.spoolCount > 0 && x.remainingGrams >= 300);
  const printer = (await api<{ items: { id: string }[] }>(request, server.url, 'GET', '/printers')).items[0]!.id;
  piece = (await api<{ id: string }>(request, server.url, 'POST', '/products', {
    name: PIECE, mode: 'value', priceCents: 3000, hours: 100 / 60, prepMinutes: 6, extrasCents: 0, tracksStock: true, printerId: printer,
    filaments: [{ filamentId: fils[0]!.id, grams: 45 }, { filamentId: fils[1]!.id, grams: 25 }], supplies: [],
  })).id;
  // R7: the last plate, 20 pieces in 3 h with 200 g.
  await api(request, server.url, 'POST', '/print-plates', { on: '2026-10-30', printerId: printer, rows: [{ productId: piece, qty: 20, reason: 'stock' }], real: { minutes: 180, grams: [{ filamentId: fils[0]!.id, grams: 130 }, { filamentId: fils[1]!.id, grams: 70 }] } });
  plateCents = (await api<{ realCost: { lastPlate: { costCents: number } } }>(request, server.url, 'GET', `/products/${piece}`)).realCost.lastPlate.costCents;
});
test.afterAll(async () => { await server.stop(); });

async function useLast(box: Locator) {
  const hint = box.getByTestId('batch-last');
  await expect(hint).toContainText('Usar lo de la última placa');
  await expect(hint).toContainText('30 oct · 20 piezas · 3 h · 200 g → 9 min y 10 g c/u');
  await box.screenshot({ path: test.info().outputPath('r12-lote-usar.png') });
  await hint.getByRole('button', { name: 'Usar' }).click(); // one click instead of «Poner los del laminador» and typing h, min and each filament's grams
  await expect(box.getByTestId('batch-h')).toHaveValue('3');
  await expect(box.getByTestId('batch-m')).toHaveValue('0');
  await expect(box.getByTestId('batch-g')).toHaveCount(2);
  await expect(box.getByTestId('batch-g').nth(0)).toHaveValue('130');
  await expect(box.getByTestId('batch-g').nth(1)).toHaveValue('70');
  await expect(box.getByRole('columnheader', { name: 'De la última placa' })).toBeVisible();
}

test('R7: a new order of 20 uses the last plate: 3 h and 200 g, and the cost per piece is the plate\'s', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openNewOrder(page, server.url, s.customerName, [PIECE]);
  const line = page.getByTestId('builder-line').first();
  await line.locator('[data-b=cant]').fill('20');
  await line.getByRole('textbox', { name: `Cantidad de ${PIECE} desde existencias` }).fill('0');
  const box = line.getByTestId('batch-box');
  await useLast(box);
  await expect(box.getByTestId('batch-cost')).toHaveText(money2(plateCents));
  await box.getByTestId('batch-g').nth(0).fill('140'); // it can be fixed, like a typed batch
  await expect(box.getByTestId('batch-cost')).not.toHaveText(money2(plateCents));
  await page.screenshot({ path: test.info().outputPath('r12-pedido-usar.png') });
});

test('putting an order in production offers it too', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const o = await api<{ id: string }>(request, server.url, 'POST', '/orders', {
    customerId: s.customerId, channelId: s.channelId, createdOn: '2026-10-31', dueOn: '2026-11-10', accepted: true,
    items: [{ kind: 'piece', productId: piece, qty: 20, priceCents: 3000, fromStock: { [piece]: 0 } }],
  });
  const dlg = await openStartProduction(page, server.url, o.id);
  await useLast(dlg.getByTestId('batch-box').first());
});
