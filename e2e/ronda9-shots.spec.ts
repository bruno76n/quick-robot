// Ronda 9 · phase 0 (docs/mejoras/ronda-9.md §6.1, «Capturas»): every screen of the menu and every dialog this round touches, at 1440, 820 and 390.
// (a) With R9_PHASE and R9_WHEN (for example B and antes) the captures are saved in docs/mejoras/medidas-ronda9/capturas/<phase>-<when>/<screen>-<width>.png.
// (b) Always: the screens that must never change (Productos, una pieza, Ventas, Pedidos, Existencias, Clientes) are compared pixel by pixel
//     with docs/mejoras/medidas-ronda9/base-png/ (0 pixels of difference; the menu and the top bar are the only thing masked).
//     The baseline is made with `pnpm e2e e2e/ronda9-shots.spec.ts --update-snapshots`.
// Phase B moved Filamentos, Insumos and Compras into Materiales (`?tab=`); the captures keep their names so the phases compare. Doors: support/ronda9-doors.ts.
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api, seed } from './support/order-helpers';
import { deliveredWithSupply, fitToContent, R9_DIR, r9Run, settle } from './support/ronda9';
import { openAddSpool, openAdjustSupply, openCuadrar, openFixSpent, openNewExpense, openRecalc, openRegisterPrint, openSplit } from './support/ronda9-doors';

const SIZES = [{ width: 1440, height: 900 }, { width: 820, height: 1180 }, { width: 390, height: 844 }];
/** The screens of the menu, by the file name of their capture. `identical` ones are compared with their baseline. */
const SCREENS: { name: string; path: string | ((ids: Ids) => string); identical?: true }[] = [
  { name: 'inicio', path: '/inicio' },
  { name: 'productos', path: '/productos', identical: true },
  { name: 'pieza', path: (ids) => `/productos/pieza?id=${ids.product}`, identical: true },
  { name: 'ventas', path: '/ventas', identical: true },
  { name: 'pedidos', path: '/pedidos', identical: true },
  { name: 'pedido', path: (ids) => `/pedidos/pedido?id=${ids.order}` },
  { name: 'filamentos', path: '/materiales?tab=filamentos' },
  { name: 'insumos', path: '/materiales?tab=insumos' },
  { name: 'impresoras', path: '/impresoras' },
  { name: 'produccion', path: '/produccion' },
  { name: 'existencias', path: '/existencias', identical: true },
  { name: 'compras', path: '/materiales?tab=comprar' },
  { name: 'clientes', path: '/clientes', identical: true },
  { name: 'gastos', path: '/gastos' },
  { name: 'reportes', path: '/reportes' },
  { name: 'ajustes', path: '/ajustes' },
];
interface Ids { product: string; order: string; supply: string }

let server: LocalServer;
let spent: LocalServer; // a second server where an order that spent a supply exists (Corregir lo gastado needs it)
let ids: Ids;
let fix: { orderId: string };
test.beforeAll(async ({ request }) => {
  server = await startServer();
  const products = await api<{ items: { id: string; name: string }[] }>(request, server.url, 'GET', '/products');
  const orders = await api<{ items: { id: string; number: number }[] }>(request, server.url, 'GET', '/orders?pageSize=200');
  const supplies = await api<{ items: { id: string; name: string }[] }>(request, server.url, 'GET', '/supplies?pageSize=200');
  ids = { product: products.items.find((p) => p.name === 'Llavero con nombre')!.id, order: orders.items.find((o) => o.number === 3)!.id, supply: supplies.items.find((s) => s.name === 'Argolla de llavero')!.id };
  spent = await startServer();
  fix = { orderId: (await deliveredWithSupply(request, spent.url, await seed(request, spent.url), 'Medida')).order.id };
});
test.afterAll(async () => { await server.stop(); await spent.stop(); });
test.setTimeout(60_000);

/** Saves the capture for the phase when asked (unmasked, as a person sees it). */
async function keep(page: Page, name: string, width: number) {
  if (!r9Run) return;
  await page.screenshot({ path: join(R9_DIR, 'capturas', `${r9Run.phase}-${r9Run.when}`, `${name}-${width}.png`), animations: 'disabled', caret: 'hide' });
}

for (const size of SIZES) {
  test.describe(`${size.width}`, () => {
    test.beforeEach(async ({ page }) => { await page.setViewportSize(size); });

    for (const screen of SCREENS) {
      test(`screen ${screen.name}${screen.identical ? ' (identical to the baseline)' : ''}`, async ({ page }) => {
        await page.goto(`${server.url}${typeof screen.path === 'function' ? screen.path(ids) : screen.path}`);
        await settle(page);
        await fitToContent(page);
        await keep(page, screen.name, size.width);
        if (screen.identical) {
          await expect(page).toHaveScreenshot(`${screen.name}-${size.width}.png`, { maxDiffPixels: 0, mask: [page.locator('#side'), page.locator('.topbar')], animations: 'disabled', caret: 'hide' });
        }
      });
    }

    const dialogs: { name: string; open: (page: Page) => Promise<Locator>; base?: () => string }[] = [
      { name: 'registrar-impresion', open: (page) => openRegisterPrint(page, server.url, { what: 'piece', why: 'stock', result: 'ok' }) },
      { name: 'nuevo-gasto', open: (page) => openNewExpense(page, server.url) },
      { name: 'agregar-rollo', open: (page) => openAddSpool(page, server.url) },
      { name: 'ajustar-existencias', open: (page) => openAdjustSupply(page, server.url, 'Imán de base') },
      { name: 'recalcular-gastado', open: (page) => openRecalc(page, server.url) },
      { name: 'dividir-insumo', open: (page) => openSplit(page, server.url, ids.supply) },
      { name: 'corregir-gastado', open: (page) => openFixSpent(page, spent.url, fix.orderId) },
      // Ronda 9 · C: the menu itself (open, as the mockup shows it) and the history it opens.
      { name: 'cuadrar-menu', open: async (page) => { await page.goto(`${spent.url}/materiales?tab=insumos`); await page.getByRole('button', { name: 'Cuadrar' }).click(); return page.getByRole('menu', { name: 'Cuadrar' }); } },
      { name: 'historial-correcciones', open: (page) => openCuadrar(page, spent.url, 'Historial de correcciones') },
    ];
    for (const d of dialogs) {
      test(`dialog ${d.name}`, async ({ page }) => {
        const dlg = await d.open(page);
        await expect(dlg.first()).toBeVisible();
        await settle(page);
        await keep(page, d.name, size.width);
      });
    }
  });
}
