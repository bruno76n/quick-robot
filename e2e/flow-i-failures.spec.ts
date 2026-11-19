// Flow I (ronda-6.md §6 D, docs/06 §17): a failed print without an order → the order is created → the failure is linked → the
// profit of the order goes down by what passes the reserve → Reportes shows the real cost against the reserve.
// The screens of ronda 6 are checked on the way (cost of the failure, effect notice, Pérdida column, link dialog, panels).
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api, createOrder, seed } from './support/order-helpers';

let server: LocalServer;
test.beforeAll(async () => { server = await startServer(); });
test.afterAll(async () => { await server.stop(); });
test.setTimeout(180_000);

const num = (s: string | null) => Number((s ?? '').replace(/[^0-9.-]/g, ''));

test('I: failure without an order → order → link → profit goes down → Reportes', async ({ page, request }) => {
  const s = await seed(request, server.url);

  // 1. Register a failed print «para un pedido» that has no order yet.
  await page.goto(`${server.url}/produccion`);
  await page.getByRole('button', { name: 'Registrar impresión' }).first().click();
  let dlg = page.getByRole('dialog');
  await expect(dlg.getByTestId('spool-use').first()).toBeVisible();
  await expect(dlg.getByTestId('failure-cost')).toHaveCount(0);
  await dlg.getByRole('radio', { name: 'Pedido', exact: true }).check();
  await expect(dlg.getByRole('radio', { name: 'Fallida' })).toBeChecked();
  await expect(dlg.getByRole('radio', { name: 'Correcta' })).toBeDisabled();
  await dlg.getByTestId('order-pick').getByText('Todavía no hay pedido').click();
  const total = num(await dlg.getByTestId('failure-total').textContent());
  expect(total).toBeGreaterThan(0);
  await expect(dlg.getByTestId('failure-effect')).toContainText('Sin pedido: la pérdida de');
  // the cost recalculates as the hours are typed
  await dlg.locator('input[name=horas]').fill('10');
  expect(num(await dlg.getByTestId('failure-total').textContent())).toBeGreaterThan(total);
  await dlg.locator('input[name=horas]').fill('2.5');
  await dlg.getByRole('button', { name: 'Registrar impresión' }).click();
  await expect(page.getByRole('status')).toContainText('Impresión registrada');

  // 2. Producción: the loss, the «Fallidas» filter and «Ligar a un pedido».
  await page.goto(`${server.url}/produccion?resultado=fallidas`);
  const row = page.getByTestId('print-run-row').first();
  await expect(row).toContainText('Sin pedido');
  await expect(row.getByRole('button', { name: 'Ligar a un pedido' })).toBeVisible();
  const runs = await api<{ items: { id: string; result: string; lossCents: number | null; orderId: string | null }[] }>(request, server.url, 'GET', '/print-runs?pageSize=200');
  const failed = runs.items.filter((r) => r.result === 'fail' && r.lossCents && !r.orderId)[0]!;
  expect(failed).toBeTruthy();

  // Reportes: the failure has no order, so it comes off the net profit and the reserve charged (none yet) fell short.
  await page.goto(`${server.url}/reportes?periodo=all`);
  await expect(page.getByTestId('report-failures')).toContainText('Costo real de los fallos');
  await expect(page.getByTestId('report-failures')).toContainText('Faltó');
  await expect(page.getByTestId('brief')).toContainText('de fallos sin pedido');

  // 3. A quote is created and the failure is linked from Producción.
  const order = await createOrder(request, server.url, s, { accepted: false, items: [{ name: 'Servilletero con logo', qty: 1 }] });
  const before = await api<{ totals: { profitCents: number }; failureExcessCents: number }>(request, server.url, 'GET', `/orders/${order.id}`);
  expect(before.failureExcessCents).toBe(0);
  await page.goto(`${server.url}/produccion?resultado=fallidas`);
  await page.getByTestId('print-run-row').first().getByRole('button', { name: 'Ligar a un pedido' }).click();
  dlg = page.getByRole('dialog');
  await dlg.getByTestId('order-pick').getByText(`#${order.number}`).click();
  await expect(dlg.getByTestId('link-effect')).toContainText('Baja la ganancia');
  await dlg.getByRole('button', { name: 'Ligar al pedido' }).click();
  await expect(page.getByRole('status')).toContainText(`Fallo ligado al pedido #${order.number}`);
  const after = await api<{ totals: { profitCents: number }; failureExcessCents: number; failureReserveCents: number; failures: { lossCents: number }[] }>(request, server.url, 'GET', `/orders/${order.id}`);
  expect(after.failures).toHaveLength(1);
  expect(after.failureExcessCents).toBe(Math.max(0, after.failures[0]!.lossCents - after.failureReserveCents));
  expect(after.totals.profitCents).toBe(before.totals.profitCents - after.failureExcessCents);

  // 4. The order shows the failure in «Costo y ganancia» and in its own panel; it can be unlinked.
  await page.goto(`${server.url}/pedidos/pedido?id=${order.id}`);
  await expect(page.getByTestId('order-failure-row')).toContainText('Fallos de impresión (1)');
  await expect(page.getByTestId('order-failures')).toContainText('Cambiar de pedido');
  await page.getByTestId('order-failures').getByRole('button', { name: 'Desligar' }).click();
  await expect(page.getByRole('status')).toContainText('Fallo desligado del pedido.');
  await expect(page.getByTestId('order-failures')).toHaveCount(0);
  const unlinked = await api<{ failureExcessCents: number }>(request, server.url, 'GET', `/orders/${order.id}`);
  expect(unlinked.failureExcessCents).toBe(0);

  // 5. The detail of the run offers «Ligar a un pedido» again, with its loss.
  await page.goto(`${server.url}/produccion?resultado=fallidas`);
  await page.getByTestId('print-run-row').first().click();
  dlg = page.getByRole('dialog').first();
  await expect(dlg.getByTestId('run-loss')).toBeVisible();
  await expect(dlg.getByTestId('run-order')).toContainText('Sin pedido');
});
