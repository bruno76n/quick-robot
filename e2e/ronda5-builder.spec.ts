// Ronda 5 (docs/mejoras/ronda-5.md §5): the order builder with the slicer's time and grams and with order supplies.
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api, seed } from './support/order-helpers';

let server: LocalServer;
test.beforeAll(async () => { server = await startServer(); });
test.afterAll(async () => { await server.stop(); });

const num = (s: string | null) => Number((s ?? '').replace(/[^0-9.-]/g, ''));

test('new order: slicer batch lowers the cost, supplies add to it, and both are saved', async ({ page, request }) => {
  const s = await seed(request, server.url);
  await api(request, server.url, 'POST', '/supplies', { name: 'Cola loca', unit: 'frasco', costCents: 3800, minimum: 1, usedIn: 'order', initialStock: 3 });
  await page.goto(`${server.url}/armar?modo=pedido`);
  await page.locator('[data-b=cliente]').selectOption({ label: s.customerName });
  await page.getByTestId('pick-piece').filter({ hasText: 'Servilletero con logo' }).first().click();
  const line = page.getByTestId('builder-line').first();
  await line.locator('[data-b=cant]').fill('20');
  const box = line.getByTestId('batch-box');
  await expect(box).toContainText('Impresión de');
  await expect(box).toContainText('Con el tiempo y los gramos de la pieza.');
  const costBefore = num(await page.locator('#b-dyn .kv >> text=Costo').locator('..').locator('dd').first().textContent());

  await box.getByTestId('batch-put').click();
  await expect(box.getByTestId('batch-cost')).toBeVisible();
  // a short plate: 1 h in total is cheaper than the piece's own time × 20
  await box.getByTestId('batch-h').fill('1');
  await box.getByTestId('batch-m').fill('0');
  const costAfter = num(await page.locator('#b-dyn .kv >> text=Costo').locator('..').locator('dd').first().textContent());
  expect(costAfter).toBeLessThan(costBefore);
  await box.getByRole('button', { name: 'Cerrar' }).click();
  await expect(box).toContainText('Del laminador: 1 h');
  await expect(page.getByTestId('summary-batch')).toContainText('tiempo y gramos del laminador');

  // supplies of the order
  const sup = page.getByTestId('order-supplies');
  await sup.getByRole('button', { name: 'Agregar insumo' }).click();
  await page.getByRole('option', { name: 'Cola loca' }).click();
  await expect(sup).toContainText('hay 3 · quedan 2');
  await expect(page.getByTestId('summary-supplies')).toContainText('Incluye insumos del pedido: $38.00');
  await sup.getByTestId('order-supply-qty').fill('2.5');
  await expect(sup).toContainText('$95.00');

  // changing the quantity drops the batch with a notice
  await line.locator('[data-b=cant]').fill('21');
  await expect(page.locator('.toast')).toContainText('cambiaron de 20 a 21');
  await expect(box.getByTestId('batch-put')).toBeVisible();
  await line.locator('[data-b=cant]').fill('20');
  await box.getByTestId('batch-put').click();
  await box.getByTestId('batch-h').fill('1');
  await box.getByTestId('batch-m').fill('0');

  await page.getByRole('button', { name: 'Crear pedido' }).first().click();
  await expect(page).toHaveURL(/\/pedidos$/);
  const list = await api<{ items: { id: string; number: number }[] }>(request, server.url, 'GET', '/orders?pageSize=200');
  const newest = list.items.reduce((a, b) => (b.number > a.number ? b : a));
  const detail = await api<{ items: { printBatches: { minutes: number; n: number }[] }[]; supplies: { quantity: number; name: string }[]; suppliesCostCents: number }>(request, server.url, 'GET', `/orders/${newest.id}`);
  expect(detail.items[0]!.printBatches).toMatchObject([{ minutes: 60, n: 20 }]);
  expect(detail.supplies).toMatchObject([{ quantity: 2.5, name: 'Cola loca' }]);
  expect(detail.suppliesCostCents).toBe(9500);
});
