// Ronda 10 · phase 0 (docs/mejoras/ronda-10.md §6, «capturas»): the dialogs and screens this round touches that ronda 9's shots do not take,
// at 1440, 820 and 390. With R10_PHASE and R10_WHEN they are saved in docs/mejoras/medidas-ronda10/capturas/<phase>-<when>/<name>-<width>.png.
// The screens of the menu (and the pixel identity of Productos, la pieza, Ventas, Pedidos, Existencias and Clientes) come from
// e2e/ronda9-shots.spec.ts run with MEASURE_DIR=docs/mejoras/medidas-ronda10 (the collector does it). Doors: support/ronda10-doors.ts.
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { createOrder, seed } from './support/order-helpers';
import { settle } from './support/ronda9';
import { openAdjustStock, openNewOrder, openSellFromStock, openStartProduction } from './support/ronda10-doors';

const DIR = join(process.cwd(), process.env.MEASURE_DIR ?? 'docs/mejoras/medidas-ronda10');
const RUN = process.env.R10_PHASE && process.env.R10_WHEN ? `${process.env.R10_PHASE}-${process.env.R10_WHEN}` : null;
const SIZES = [{ width: 1440, height: 900 }, { width: 820, height: 1180 }, { width: 390, height: 844 }];

let server: LocalServer;
let accepted: { id: string };
test.beforeAll(async ({ request }) => {
  server = await startServer();
  const s = await seed(request, server.url);
  accepted = await createOrder(request, server.url, s, { accepted: true, items: [{ name: 'Servilletero con logo', qty: 2 }, { name: 'Hulk · puño', qty: 1, fromStock: 1 }] });
});
test.afterAll(async () => { await server.stop(); });
test.setTimeout(60_000);

async function keep(page: Page, name: string, width: number) {
  if (!RUN) return;
  await page.screenshot({ path: join(DIR, 'capturas', RUN, `${name}-${width}.png`), animations: 'disabled', caret: 'hide' });
}

const views: { name: string; open: (page: Page) => Promise<Locator> }[] = [
  { name: 'vender', open: async (page) => { await openSellFromStock(page, server.url, 'Llavero con nombre'); return page.locator('#view'); } },
  { name: 'nuevo-pedido', open: async (page) => { await openNewOrder(page, server.url, 'Cafetería Alma', ['Servilletero con logo', 'Hulk · puño']); return page.locator('#view'); } },
  { name: 'poner-en-produccion', open: (page) => openStartProduction(page, server.url, accepted.id) },
  { name: 'ajustar-existencias-pieza', open: (page) => openAdjustStock(page, server.url, 'Llavero con nombre') },
  { name: 'cajon-existencias', open: async (page) => { await openAdjustStock(page, server.url, 'Llavero con nombre'); await page.keyboard.press('Escape'); return page.getByRole('complementary', { name: 'Detalle' }); } },
];

for (const size of SIZES) {
  test.describe(`${size.width}`, () => {
    test.beforeEach(async ({ page }) => { await page.setViewportSize(size); });
    for (const v of views) {
      test(`view ${v.name}`, async ({ page }) => {
        const el = await v.open(page);
        await expect(el.first()).toBeVisible();
        await settle(page);
        await keep(page, v.name, size.width);
      });
    }
  });
}
