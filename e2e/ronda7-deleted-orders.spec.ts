// «Pedidos eliminados»: delete an order without pressing «Deshacer», find it in Pedidos › Eliminados and restore it
// with its filament still deducted (docs/06 §5, docs/12 §7).
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api, createOrder, seed } from './support/order-helpers';

let server: LocalServer;
test.beforeAll(async () => { server = await startServer(); });
test.afterAll(async () => { await server.stop(); });
test.setTimeout(180_000);

test('a deleted order is listed in Eliminados and Restaurar brings it back to Pedidos', async ({ page, request }) => {
  const s = await seed(request, server.url);
  const order = await createOrder(request, server.url, s, { accepted: true, items: [{ name: 'Letrero de taquería', qty: 1 }] });

  await page.goto(`${server.url}/pedidos/pedido?id=${order.id}&tab=datos`);
  const del = page.getByRole('button', { name: 'Eliminar pedido' });
  await del.click();
  await page.getByRole('button', { name: 'Toca de nuevo para eliminar' }).click();
  await expect(page.getByRole('status')).toContainText(`Pedido #${order.number} eliminado.`);
  await expect(page).toHaveURL(/\/pedidos$/);

  await page.getByRole('button', { name: 'Eliminados' }).click();
  await expect(page).toHaveURL(/\/pedidos\/eliminados$/);
  await expect(page.getByRole('heading', { name: 'Pedidos eliminados' })).toBeVisible();
  const row = page.getByTestId('deleted-order-row').filter({ hasText: `#${order.number}` });
  await expect(row).toBeVisible();
  await expect(row).toContainText(s.customerName);

  await row.getByRole('button', { name: `Restaurar el pedido #${order.number}` }).click();
  await expect(page.getByRole('status')).toHaveText(`Pedido #${order.number} restaurado.`);
  await expect(page.getByText('No hay pedidos eliminados.')).toBeVisible();

  const back = await api<{ status: string }>(request, server.url, 'GET', `/orders/${order.id}`);
  expect(back.status).toBe('accepted');
  await page.getByRole('button', { name: 'Pedidos', exact: true }).click();
  await expect(page.getByText(`#${order.number}`).first()).toBeVisible();
});

test('with nothing deleted the view says so', async ({ page }) => {
  await page.goto(`${server.url}/pedidos/eliminados`);
  await expect(page.getByText('No hay pedidos eliminados.')).toBeVisible();
});
