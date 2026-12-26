// Click measurement · Pedidos (mejoras/ronda-2.md §11.2): a new order with a new customer, then one order walked
// through its steps from the Tablero (accept, production, ready, deliver), a payment of an order and a job finished
// in Impresoras, at 1440 with the development seed. The orders the steps use are created through the API (setup is
// not part of the count).
import { expect, test, type Page } from '../support/test';
import { startServer, type LocalServer } from '../support/server';
import { api, createOrder, seed } from '../support/order-helpers';
import { BUDGET } from './budget';
import { countedPage } from './counted';

let server: LocalServer;
test.beforeAll(async () => { server = await startServer(); });
test.afterAll(async () => { await server.stop(); });
test.describe.configure({ mode: 'serial' });

const status = (page: Page) => page.locator('.toast[role=status]');
const card = (page: Page, folio: number) => page.getByTestId('order-card').filter({ hasText: new RegExp(`Pedido #${folio}(?!\\d)`) });
let folio = 0;
let paid = 0;

test('nuevo pedido con cliente nuevo (the visible "Nuevo cliente" link under the selector)', async ({ page }) => {
  const c = await countedPage(page);
  await c.start(`${server.url}/pedidos`);
  await page.getByRole('button', { name: 'Nuevo pedido' }).first().click();
  await expect(page.getByRole('heading', { name: 'Nuevo pedido' })).toBeVisible();
  // The option at the end of the selector stays.
  await expect(page.locator('[data-b=cliente] option', { hasText: '＋ Cliente nuevo…' })).toHaveCount(1);
  await page.locator('#b-cli-info').getByRole('button', { name: 'Nuevo cliente' }).click();
  const dlg = page.getByRole('dialog');
  await c.fill(dlg.locator('input[name=nombre]'), 'Florería Clics');
  await c.fill(dlg.locator('input[name=tel]'), '33 1234 5678');
  await dlg.getByRole('button', { name: 'Guardar cliente' }).click();
  await expect(page.locator('[data-b=cliente] option:checked')).toHaveText('Florería Clics');
  await page.getByTestId('pick-piece').filter({ hasText: 'Letrero de taquería' }).click();
  await page.locator('.res-act').getByRole('button', { name: 'Crear pedido' }).click();
  await expect(status(page)).toContainText('creado');
  await c.expectBudget(BUDGET.newOrderNewCustomer);
});

test('cliente aceptó (from the Tablero card)', async ({ page, request }) => {
  const s = await seed(request, server.url);
  folio = (await createOrder(request, server.url, s, { accepted: false, items: [{ name: 'Servilletero con logo', qty: 1 }], depositCents: 5000 })).number;
  const c = await countedPage(page);
  await c.start(`${server.url}/pedidos`);
  await card(page, folio).getByTestId('next-step').click();
  await expect(status(page)).toContainText(`Pedido #${folio} aceptado.`);
  await c.expectBudget(BUDGET.acceptOrder);
});

test('poner en producción (from the Tablero card)', async ({ page }) => {
  const c = await countedPage(page);
  await c.start(`${server.url}/pedidos`);
  await card(page, folio).getByTestId('next-step').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Poner en producción' }).click();
  await expect(status(page)).toContainText(`Pedido #${folio} en producción.`);
  await c.expectBudget(BUDGET.startProduction);
});

test('marcar listo (from the Tablero card)', async ({ page }) => {
  const c = await countedPage(page);
  await c.start(`${server.url}/pedidos`);
  await expect(card(page, folio).getByTestId('next-step')).toHaveText('Marcar listo');
  await card(page, folio).getByTestId('next-step').click();
  await expect(status(page)).toContainText(`Pedido #${folio} listo`);
  await c.expectBudget(BUDGET.markReady);
});

test('registrar pago de un pedido (card → Registrar pago under Saldo, any tab)', async ({ page }) => {
  const c = await countedPage(page);
  await c.start(`${server.url}/pedidos`);
  await card(page, folio).locator('.kc-h').click();
  await expect(page.getByRole('tab', { name: 'Piezas', selected: true })).toBeVisible();
  await page.getByRole('region', { name: 'Resumen del pedido' }).getByRole('button', { name: 'Registrar pago' }).click();
  const dlg = page.getByRole('dialog');
  await c.fill(dlg.locator('input[name=monto]'), '50');
  await dlg.getByRole('button', { name: 'Registrar pago' }).click();
  await expect(status(page)).toContainText('Pago registrado');
  paid = 1;
  await c.expectBudget(BUDGET.orderPayment);
});

test('entregar y cobrar (from the Tablero card, the balance is proposed)', async ({ page }) => {
  expect(paid).toBe(1);
  const c = await countedPage(page);
  await c.start(`${server.url}/pedidos`);
  await card(page, folio).getByTestId('next-step').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Entregar y cobrar' }).click();
  await expect(status(page)).toHaveText(`Pedido #${folio} entregado. La venta se registró sola.`);
  await c.expectBudget(BUDGET.deliverAndCharge);
});

test('terminó este trabajo (Producción, first job of the queue)', async ({ page }) => {
  const c = await countedPage(page);
  await c.start(`${server.url}/produccion`);
  await page.getByTestId('queue-finish').first().click();
  await expect(status(page)).toHaveText(/terminó|Trabajo terminado/);
  await c.expectBudget(BUDGET.finishJob);
});

// Ronda 12 §4 (case R7): the slicer box of an order of 50 of a piece whose last plate is known, typed and with «Usar lo de la última placa».
test.describe('lote de un pedido (ronda 12)', () => {
  const PIECE = 'Llavero con nombre';
  test.beforeAll(async ({ request }) => {
    const products = (await api<{ items: { id: string; name: string; variants: unknown[] }[] }>(request, server.url, 'GET', '/products?pageSize=200')).items;
    const piece = (await api<{ id: string; printerId: string | null; filaments: { filamentId: string }[] }>(request, server.url, 'GET', `/products/${products.find((p) => p.name === PIECE)!.id}`));
    const printer = piece.printerId ?? (await api<{ items: { id: string }[] }>(request, server.url, 'GET', '/printers')).items[0]!.id;
    await api(request, server.url, 'POST', '/print-plates', { on: '2026-10-30', printerId: printer, rows: [{ productId: piece.id, qty: 20, reason: 'stock' }], real: { minutes: 120, grams: [{ filamentId: piece.filaments[0]!.filamentId, grams: 100 }] } });
  });
  const openBox = async (page: Page) => {
    await page.getByTestId('pick-piece').filter({ hasText: PIECE }).first().click();
    return page.getByTestId('builder-line').first();
  };
  test('escrito a mano', async ({ page }) => {
    const c = await countedPage(page);
    await c.start(`${server.url}/armar?modo=pedido`);
    const line = await openBox(page);
    await c.fill(line.locator('[data-b=cant]'), '50');
    const box = line.getByTestId('batch-box');
    await box.getByTestId('batch-put').click();
    await c.fill(box.getByTestId('batch-h'), '1');
    await c.fill(box.getByTestId('batch-m'), '24');
    await c.fill(box.getByTestId('batch-g').first(), '70');
    await expect(box.getByTestId('batch-cost')).toBeVisible();
    await c.expectBudget(BUDGET.orderBatchTyped);
  });
  test('con «Usar lo de la última placa»', async ({ page }) => {
    const c = await countedPage(page);
    await c.start(`${server.url}/armar?modo=pedido`);
    const line = await openBox(page);
    await c.fill(line.locator('[data-b=cant]'), '50');
    const box = line.getByTestId('batch-box');
    await box.getByTestId('batch-use-last').click();
    await expect(box.getByTestId('batch-cost')).toBeVisible();
    await c.expectBudget(BUDGET.orderBatchFromLast);
  });
});
