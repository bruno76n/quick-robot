// Ronda 11 · phase 0 (docs/mejoras/ronda-11.md §8, «capturas»): the screens this round touches with ronda 10's options, at 1440, 820 and
// 390 — the piece with option groups, its group dialog, selling it, a new order with it, the order, Registrar placa with two rows,
// Existencias and Reportes. With R10_PHASE and R10_WHEN they are saved in <MEASURE_DIR>/capturas/<phase>-<when>/r11-<name>-<width>.png.
// The menu screens and the pixel identity of Productos come from e2e/ronda9-shots.spec.ts (the collector runs both).
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api, seed, type Seed } from './support/order-helpers';
import { fitToContent, settle } from './support/ronda9';
import { openNewOrder, openSellFromStock } from './support/ronda10-doors';

const DIR = join(process.cwd(), process.env.MEASURE_DIR ?? 'docs/mejoras/medidas-ronda11');
const RUN = process.env.R10_PHASE && process.env.R10_WHEN ? `${process.env.R10_PHASE}-${process.env.R10_WHEN}` : null;
const SIZES = [{ width: 1440, height: 900 }, { width: 820, height: 1180 }, { width: 390, height: 844 }];

interface Fil { id: string; spoolCount: number; remainingGrams: number }
let server: LocalServer;
let s: Seed;
const ids: Record<string, string> = {};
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
  type Groups = { optionGroups: { options: { id: string; name: string }[] }[] };
  const optionId = async (name: string): Promise<string> => {
    const d = await api<Groups>(request, server.url, 'GET', `/products/${ids.llavero}`);
    const o = d.optionGroups.flatMap((g) => g.options).find((x) => x.name === name);
    return o ? o.id : '';
  };
  const channel = s.channelId;
  await api(request, server.url, 'POST', '/sales', { on: today, channelId: channel, items: [{ kind: 'piece', productId: ids.llavero, qty: 2, priceCents: 14000, options: [await optionId('De piel')] }] });
  const customer = s.customerId;
  ids.order = (await api<{ id: string }>(request, server.url, 'POST', '/orders', {
    customerId: customer, channelId: channel, createdOn: today, dueOn: today, accepted: true,
    items: [{ kind: 'piece', productId: ids.llavero, qty: 4, priceCents: 15000, fromStock: { [ids.llavero]: 2 }, options: [await optionId('Negra'), await optionId('Nombre')] }],
  })).id;
});
test.afterAll(async () => { await server.stop(); });
test.setTimeout(60_000);

async function keep(page: Page, name: string, width: number) {
  if (!RUN) return;
  await page.screenshot({ path: join(DIR, 'capturas', RUN, `r11-${name}-${width}.png`), animations: 'disabled', caret: 'hide' });
}

const views: { name: string; fit?: boolean; open: (page: Page) => Promise<Locator> }[] = [
  { name: 'pieza-opciones', fit: true, open: async (page) => { await page.goto(`${server.url}/productos/pieza?id=${ids.llavero}`); await expect(page.getByTestId('option-group')).toHaveCount(2); return page.locator('#view'); } },
  { name: 'grupo', open: async (page) => {
    await page.goto(`${server.url}/productos/pieza?id=${ids.llavero}`);
    await page.getByRole('button', { name: 'Editar grupo Correa' }).click();
    return page.getByRole('dialog');
  } },
  { name: 'vender-opciones', open: async (page) => { await openSellFromStock(page, server.url, 'Llavero con correa'); await expect(page.getByTestId('line-options').first()).toBeVisible(); return page.locator('#view'); } },
  { name: 'pedido-nuevo-opciones', open: async (page) => { await openNewOrder(page, server.url, s.customerName, ['Llavero con correa']); await expect(page.getByTestId('line-options').first()).toBeVisible(); return page.locator('#view'); } },
  { name: 'pedido-opciones', fit: true, open: async (page) => { await page.goto(`${server.url}/pedidos/pedido?id=${ids.order}`); await expect(page.getByRole('heading', { level: 1 })).toContainText('Pedido #'); return page.locator('#view'); } },
  { name: 'placa', open: async (page) => {
    await page.goto(`${server.url}/produccion`);
    await page.getByRole('button', { name: 'Registrar placa' }).first().click();
    const one = page.getByRole('dialog');
    await one.locator('select[name=prod]').selectOption({ label: 'Llavero con correa' });
    await one.getByRole('button', { name: 'Agregar otra pieza a la placa' }).click();
    await expect(page.getByRole('dialog').getByTestId('plate-row')).toHaveCount(2);
    return page.getByRole('dialog');
  } },
  { name: 'existencias', open: async (page) => { await page.goto(`${server.url}/existencias`); return page.locator('#view'); } },
  { name: 'reportes', fit: true, open: async (page) => { await page.goto(`${server.url}/reportes`); return page.locator('#view'); } },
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
