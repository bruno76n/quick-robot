// Ronda 7 · cotizaciones (docs/mejoras/ronda-7.md §2.7 y §5): quote a product in another color with its own hours, see the
// totals and the colors table, mark it sent, look at the sheet for the customer (no cost, no profit), accept it and land on the order.
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api, seed } from './support/order-helpers';

let server: LocalServer;
test.beforeAll(async () => { server = await startServer(); });
test.afterAll(async () => { await server.stop(); });

interface Quote { id: string; status: string; orderId: string | null; totalCents: number; costCents: number; items: { name: string; colorOptions: { name: string; costCents: number; current: boolean }[]; overrides: { filaments?: { filamentId: string }[]; hours?: number } }[] }

test('quote a product in black with other hours, send it, accept it and land on the new order', async ({ page, request }) => {
  const s = await seed(request, server.url);
  const printers = await api<{ items: { id: string }[] }>(request, server.url, 'GET', '/printers');
  const spool = (color: string) => api<{ filament: { id: string } }>(request, server.url, 'POST', '/spools', { filament: { material: 'PLAQ', color }, brand: 'Genérica', costCents: 38000, shippingCents: 0, grams: 1000, purchasedOn: '2026-11-01' });
  const white = (await spool('Blanco Q')).filament.id;
  await spool('Negro Q');
  await api(request, server.url, 'POST', '/products', { name: 'Llavero robot Q', mode: 'value', priceCents: 2500, hours: 1.5, extrasCents: 0, tracksStock: false, printerId: printers.items[0]!.id, filaments: [{ filamentId: white, grams: 18 }], supplies: [] });

  // Pedidos › Cotizaciones › Nueva cotización
  await page.goto(`${server.url}/pedidos`);
  await page.getByRole('button', { name: 'Cotizaciones', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Cotizaciones' })).toBeVisible();
  await page.getByRole('button', { name: 'Nueva cotización' }).first().click();
  await expect(page.getByRole('heading', { name: 'Nueva cotización' })).toBeVisible();
  await expect(page.getByText('Una cotización no aparta existencias, no gasta filamento ni cuenta en Reportes.')).toBeVisible();

  await page.locator('select[name="agregar-producto"]').selectOption({ label: 'Llavero robot Q' });
  await expect(page).toHaveURL(/\/pedidos\/cotizacion\?id=/, { timeout: 15_000 });
  const item = page.getByTestId('quote-item');
  await expect(item.getByTestId('item-cost')).not.toHaveText('—', { timeout: 15_000 });
  await expect(page.getByTestId('quote-total')).toHaveText('$25.00');

  // Other color (only for this quote), its hours and the price.
  await item.locator('select[name="filamento-0-0"]').selectOption({ label: 'PLAQ Negro Q' });
  await item.locator('input[name="horas-0"]').fill('1.8');
  await item.locator('input[name="precio-0"]').fill('30');
  await page.locator('select[name="cliente"]').selectOption({ label: s.customerName });
  await expect(page.getByTestId('quote-total')).toHaveText('$30.00');
  await expect(page.getByTestId('save-state')).toHaveText('Guardado', { timeout: 15_000 });

  // The colors table comes from the server: black is the one in use.
  await expect(page.getByRole('heading', { name: 'Comparar colores' })).toBeVisible();
  const rows = page.getByTestId('color-row');
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ hasText: 'Negro Q' })).toContainText('En uso');
  const id = new URL(page.url()).searchParams.get('id')!;
  const saved = await api<Quote>(request, server.url, 'GET', `/quotes/${id}`);
  expect(saved.items[0]!.overrides.hours).toBe(1.8);
  expect(saved.items[0]!.overrides.filaments![0]!.filamentId).not.toBe(white);
  expect(saved.totalCents).toBe(3000);
  const money = (c: number) => `$${(c / 100).toFixed(2)}`;
  await expect(page.getByTestId('quote-cost')).toHaveText(money(saved.costCents));
  await expect(page.getByTestId('quote-profit')).toHaveText(money(saved.totalCents - saved.costCents));
  expect(saved.status).toBe('draft');

  // Nothing of a quote reaches the orders.
  const orders = await api<{ items: unknown[] }>(request, server.url, 'GET', '/orders?pageSize=200');
  expect(orders.items.some((o) => JSON.stringify(o).includes('Llavero robot Q'))).toBe(false);

  // Mark it sent.
  await page.getByRole('button', { name: 'Marcar como enviada' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'marcada como enviada' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Cotización C-\d+/ }).locator('.chip')).toHaveText('Enviada');

  // The sheet for the customer: pieces, prices and total; never cost or profit.
  await page.getByRole('button', { name: 'Hoja para el cliente' }).click();
  const sheet = page.getByRole('dialog').getByTestId('document');
  await expect(sheet).toContainText('Llavero robot Q');
  await expect(sheet).toContainText('$30');
  await expect(sheet).not.toContainText(/costo|ganancia/i);
  await page.keyboard.press('Escape');

  // The list says «Enviada».
  await page.goto(`${server.url}/pedidos/cotizaciones`);
  await expect(page.getByTestId('quote-row').first()).toContainText('Enviada');

  // Cliente aceptó: the other color becomes a variant; the order is created and shown.
  await page.getByTestId('quote-row').first().click();
  await page.getByRole('button', { name: 'Cliente aceptó' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByText('Se guarda como variante.')).toBeVisible();
  await dlg.getByRole('button', { name: 'Crear pedido' }).click();
  await expect(dlg.getByText('Escribir el nombre de la variante (por ejemplo, el color).')).toBeVisible();
  await dlg.locator('input[name^="variante-"]').fill('Negro');
  await dlg.locator('input[name="anticipo"]').fill('10');
  await dlg.getByRole('button', { name: 'Crear pedido' }).click();
  await expect(page).toHaveURL(/\/pedidos\/pedido\?id=/, { timeout: 20_000 });
  const done = await api<Quote>(request, server.url, 'GET', `/quotes/${id}`);
  expect(done.status).toBe('accepted');
  expect(done.orderId).toBeTruthy();
  const order = await api<{ id: string; status: string; totals: { totalCents: number; paidCents: number }; items: { name: string }[] }>(request, server.url, 'GET', `/orders/${done.orderId}`);
  expect(page.url()).toContain(order.id);
  expect(order.status).toBe('accepted');
  expect(order.totals.totalCents).toBe(3000);
  expect(order.totals.paidCents).toBe(1000);
  expect(order.items[0]!.name).toContain('Negro');
});
