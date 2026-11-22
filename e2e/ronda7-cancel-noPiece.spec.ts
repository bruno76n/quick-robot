// Ronda 7 · fase D parte 3 (docs/mejoras/ronda-7.md §2.6, §2.8, §5): cancel an order keeping the deposit → «Anticipos retenidos» in Reportes;
// log a test without a piece charged to an order → it shows with its name and type, and the order sees it.
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api, createOrder, seed } from './support/order-helpers';

let server: LocalServer;
test.beforeAll(async () => { server = await startServer(); });
test.afterAll(async () => { await server.stop(); });
test.setTimeout(180_000);

test('cancel with a deposit choosing «Me lo quedé» → Anticipos retenidos in Reportes', async ({ page, request }) => {
  const s = await seed(request, server.url);
  const order = await createOrder(request, server.url, s, { accepted: true, items: [{ name: 'Letrero de taquería', qty: 1 }], depositCents: 20000 });

  await page.goto(`${server.url}/pedidos/pedido?id=${order.id}&tab=datos`);
  await page.getByTestId('cancel-order').click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByText('¿Qué pasó con el anticipo de $200.00?')).toBeVisible();
  await expect(dlg.getByLabel(/Se devolvió todo/)).toBeChecked();
  await expect(dlg.getByTestId('cancel-net')).toHaveText('$0.00');
  await dlg.getByText('Me lo quedé', { exact: true }).click();
  await expect(dlg.getByTestId('cancel-kept')).toHaveText('$200.00');
  await expect(dlg.getByTestId('cancel-net')).toHaveText('$200.00');
  await dlg.locator('input[name=motivo]').fill('El cliente ya no lo quiso');
  await dlg.getByRole('button', { name: 'Cancelar pedido' }).click();
  await expect(page.getByRole('status')).toHaveText(`Pedido #${order.number} cancelado.`);
  await expect(page.getByText(/Se quedaron \$200 del anticipo \(anticipo retenido\)\./)).toBeVisible();

  const d = await api<{ cancellation: { refundCents: number; retainedCents: number } }>(request, server.url, 'GET', `/orders/${order.id}`);
  expect(d.cancellation.refundCents).toBe(0);
  expect(d.cancellation.retainedCents).toBe(20000);

  await page.goto(`${server.url}/reportes?periodo=all`);
  await expect(page.getByTestId('report-retained')).toContainText('$200');
  await expect(page.getByRole('heading', { name: 'Anticipos retenidos' })).toBeVisible();
  await expect(page.getByTestId('brief')).toContainText('con $200 de anticipos retenidos');
});

test('a test without a piece charged to an order shows with its name and type', async ({ page, request }) => {
  const s = await seed(request, server.url);
  const order = await createOrder(request, server.url, s, { accepted: false, items: [{ name: 'Servilletero con logo', qty: 1 }] });

  await page.goto(`${server.url}/produccion`);
  await page.getByRole('button', { name: 'Registrar impresión' }).first().click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('radio', { name: 'Otra cosa' }).check();
  await expect(dlg.getByText('Descuenta el filamento del rollo y suma las horas a la impresora. No toca Existencias ni insumos porque no hay pieza.')).toBeVisible();
  // nothing to save without a name
  await dlg.getByRole('button', { name: 'Registrar impresión' }).click();
  await expect(page.getByRole('status')).toContainText('Falta describir');
  await dlg.locator('input[name=np-nombre]').fill('Llavero robot, prueba en blanco');
  await dlg.locator('input[name=np-gramos-0]').fill('18');
  await dlg.locator('input[name=np-horas]').fill('1.5');
  await expect(dlg.getByTestId('failure-total')).not.toHaveText('$0');
  await expect(dlg.getByTestId('failure-effect')).toContainText('resta a la ganancia neta');
  await dlg.getByTestId('order-pick').getByText(`#${order.number}`).click();
  await expect(dlg.getByTestId('failure-effect')).toContainText(`Va al pedido #${order.number}`);
  await dlg.getByRole('button', { name: 'Registrar impresión' }).click();
  await expect(page.getByRole('status')).toContainText('Impresión registrada');

  const row = page.getByTestId('print-run-row').filter({ hasText: 'Llavero robot, prueba en blanco' });
  await expect(row).toContainText('Prueba');
  await expect(row).toContainText(`Pedido #${order.number}`);
  const runs = await api<{ items: { text: string; kind: string | null; productId: string | null; orderId: string | null; result: string; lossCents: number | null }[] }>(request, server.url, 'GET', '/print-runs?pageSize=200');
  const run = runs.items.find((r) => r.text === 'Llavero robot, prueba en blanco')!;
  expect(run).toMatchObject({ kind: 'test', productId: null, orderId: order.id, result: 'fail' });
  expect(run.lossCents).toBeGreaterThan(0);
  const o = await api<{ failures: { lossCents: number }[] }>(request, server.url, 'GET', `/orders/${order.id}`);
  expect(o.failures).toHaveLength(1);
});
