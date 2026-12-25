// Ronda 12 · phase 0 (docs/mejoras/ronda-12.md §8, «capturas»): the screens this round touches, at 1440, 820 and 390 — the piece (its cost
// card), Existencias with the piece's drawer, selling it from Existencias, and a new order of 20 with its slicer box («lote»). The example is
// the round's: a piece of 4 colours printed alone and then in a plate of 20 whose slicer total makes each one cheaper.
// With R10_PHASE and R10_WHEN they are saved in <MEASURE_DIR>/capturas/<phase>-<when>/r12-<name>-<width>.png.
import { join, resolve } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api, seed, type Seed } from './support/order-helpers';
import { fitToContent, settle } from './support/ronda9';
import { openNewOrder, openSellFromStock } from './support/ronda10-doors';

const DIR = resolve(process.cwd(), process.env.MEASURE_DIR ?? 'docs/mejoras/medidas-ronda12');
const RUN = process.env.R10_PHASE && process.env.R10_WHEN ? `${process.env.R10_PHASE}-${process.env.R10_WHEN}` : null;
const SIZES = [{ width: 1440, height: 900 }, { width: 820, height: 1180 }, { width: 390, height: 844 }];
const PIECE = 'Llavero de 4 colores';

interface Fil { id: string; spoolCount: number; remainingGrams: number }
let server: LocalServer;
let s: Seed;
const ids: Record<string, string> = {};
const today = new Date().toISOString().slice(0, 10);
test.beforeAll(async ({ request }) => {
  server = await startServer();
  s = await seed(request, server.url);
  const fils = (await api<{ items: Fil[] }>(request, server.url, 'GET', '/filaments')).items.filter((x) => x.spoolCount > 0 && x.remainingGrams >= 300);
  const printer = (await api<{ items: { id: string }[] }>(request, server.url, 'GET', '/printers')).items[0]!.id;
  ids.piece = (await api<{ id: string }>(request, server.url, 'POST', '/products', {
    name: PIECE, mode: 'value', priceCents: 3000, hours: 100 / 60, prepMinutes: 6, extrasCents: 0, tracksStock: true, printerId: printer,
    filaments: [{ filamentId: fils[0]!.id, grams: 45 }, { filamentId: fils[1]!.id, grams: 25 }], supplies: [],
  })).id;
  // A plate of 20 whose slicer says 3 h and 200 g for all (cheaper than 20 printed alone), then one printed alone.
  await api(request, server.url, 'POST', '/print-plates', { on: today, printerId: printer, rows: [{ productId: ids.piece, qty: 20, reason: 'stock' }], real: { minutes: 180, grams: [{ filamentId: fils[0]!.id, grams: 130 }, { filamentId: fils[1]!.id, grams: 70 }] } });
  await api(request, server.url, 'POST', '/print-plates', { on: today, printerId: printer, rows: [{ productId: ids.piece, qty: 1, reason: 'stock' }] });
});
test.afterAll(async () => { await server.stop(); });
test.setTimeout(60_000);

async function keep(page: Page, name: string, width: number) {
  if (!RUN) return;
  await page.screenshot({ path: join(DIR, 'capturas', RUN, `r12-${name}-${width}.png`), animations: 'disabled', caret: 'hide' });
}

const views: { name: string; fit?: boolean; open: (page: Page) => Promise<Locator> }[] = [
  { name: 'pieza', fit: true, open: async (page) => { await page.goto(`${server.url}/productos/pieza?id=${ids.piece}`); await expect(page.getByRole('heading', { level: 1 })).toContainText(PIECE); return page.locator('#view'); } },
  { name: 'existencias', open: async (page) => {
    await page.goto(`${server.url}/existencias`);
    await page.getByTestId('stock-row').filter({ hasText: PIECE }).first().click();
    const d = page.getByRole('complementary', { name: 'Detalle' });
    await expect(d).toBeVisible();
    return d;
  } },
  { name: 'vender', open: async (page) => { await openSellFromStock(page, server.url, PIECE); return page.locator('#view'); } },
  { name: 'pedido-lote', open: async (page) => {
    await openNewOrder(page, server.url, s.customerName, [PIECE]);
    const line = page.getByTestId('builder-line').first();
    await line.locator('[data-b=cant]').fill('20');
    await line.getByRole('textbox', { name: `Cantidad de ${PIECE} desde existencias` }).fill('0'); // the 20 are printed
    const box = line.getByTestId('batch-box');
    await expect(box).toBeVisible();
    return box;
  } },
];

for (const size of SIZES) {
  test.describe(`${size.width}`, () => {
    test.beforeEach(async ({ page }) => { await page.setViewportSize(size); });
    for (const v of views) {
      test(`view ${v.name}`, async ({ page }) => {
        const el = await v.open(page);
        await expect(el.first()).toBeVisible();
        await settle(page);
        if (v.fit) await fitToContent(page);
        await keep(page, v.name, size.width);
      });
    }
  });
}
