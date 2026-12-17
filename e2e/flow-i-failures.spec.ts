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
  await page.getByRole('button', { name: 'Registrar placa' }).first().click();
  let dlg = page.getByRole('dialog');
  await expect(dlg.getByTestId('spool-use').first()).toBeVisible();
  await expect(dlg.getByTestId('failure-cost')).toHaveCount(0);
  await dlg.getByRole('radio', { name: 'Pedido', exact: true }).check();
  await expect(dlg.getByRole('radio', { name: 'Falló' })).toBeChecked();
  await expect(dlg.getByRole('radio', { name: 'Bien' })).toBeDisabled();
  await dlg.getByTestId('order-pick').getByText('Todavía sin pedido').click();
  const total = num(await dlg.getByTestId('failure-total').textContent());
  expect(total).toBeGreaterThan(0);
  await expect(dlg.getByTestId('failure-effect')).toContainText('Sin pedido: la pérdida de');
  // the cost recalculates as the hours are typed
  await dlg.locator('input[name=horas]').fill('10');
  await dlg.locator('input[name=horas-min]').fill('0');
  expect(num(await dlg.getByTestId('failure-total').textContent())).toBeGreaterThan(total);
  await dlg.locator('input[name=horas]').fill('2');
  await dlg.locator('input[name=horas-min]').fill('30');
  await dlg.getByRole('button', { name: 'Registrar placa' }).click();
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
  await expect(page.getByTestId('brief')).toContainText('de pérdidas sin pedido');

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

test('I2: a failure charged to an order → accept, deliver → the sale keeps its cost → Reportes shows the server figures (real cost, reserve, Faltó/Sobró, net profit)', async ({ page, request }) => {
  const s = await seed(request, server.url);
  const p = s.products.get('Llavero con nombre')!;
  const detail = await api<{ filaments: { filamentId: string; grams: number }[] }>(request, server.url, 'GET', `/products/${p.id}`);
  const order = await createOrder(request, server.url, s, { accepted: true, items: [{ name: 'Llavero con nombre', qty: 2, fromStock: 2 }] });
  const range = (await api<{ range: { from: string; to: string } }>(request, server.url, 'GET', '/reports?period=all')).range;
  const from = range.from;
  const today = range.to; // the server's own today (its clock is fixed in the dev seed)
  const run = (b: object) => api<{ id: string; lossCents: number }>(request, server.url, 'POST', '/print-runs', { on: today, productId: p.id, qty: 1, result: 'fail', hours: 2.5, filaments: detail.filaments.map((f) => ({ filamentId: f.filamentId, grams: 30 })), ...b });
  const linked = await run({ reason: 'order', orderId: order.id });
  const loose = await run({ reason: 'test' });

  // the order: profit goes down by what passes its reserve (never by the whole failure)
  type OrderView = { status: string; totals: { totalCents: number; costCents: number; profitCents: number }; failureReserveCents: number; failureExcessCents: number; failures: { lossCents: number }[] };
  const open = await api<OrderView>(request, server.url, 'GET', `/orders/${order.id}`);
  expect(open.failures.map((f) => f.lossCents)).toEqual([linked.lossCents]);
  expect(open.failureExcessCents).toBe(Math.max(0, linked.lossCents - open.failureReserveCents));
  expect(open.failureExcessCents).toBeLessThan(linked.lossCents);
  expect(open.totals.profitCents).toBe(open.totals.totalCents - open.totals.costCents);

  // Reportes before the delivery: the linked failure of an open order does not count yet, the loose one is a loss
  const num = (t: string | null) => Number((t ?? '').replace(/[^0-9.-]/g, ''));
  type Rep = { totals: { profitCents: number }; expensesCents: number; netProfitCents: number; failures: { realCents: number; reserveChargedCents: number; withoutOrderCents: number; inOrdersCents: number; openOrdersCents: number } };
  const rep = () => api<Rep>(request, server.url, 'GET', '/reports?period=all');
  const runs = async () => (await api<{ items: { on: string; result: string; lossCents: number | null; orderId: string | null }[] }>(request, server.url, 'GET', '/print-runs?pageSize=200')).items.filter((r) => r.result === 'fail' && r.lossCents && r.on >= from && r.on <= today);
  const r0 = await rep();
  expect(r0.failures.openOrdersCents).toBe(linked.lossCents);
  const withoutOrder0 = (await runs()).filter((r) => !r.orderId).reduce((a, r) => a + r.lossCents!, 0);
  expect(r0.failures.withoutOrderCents).toBe(withoutOrder0);
  expect(withoutOrder0).toBeGreaterThanOrEqual(loose.lossCents);
  expect(r0.netProfitCents).toBe(r0.totals.profitCents - r0.expensesCents - withoutOrder0);

  // accept → ready → delivered from the screen
  await page.goto(`${server.url}/pedidos/pedido?id=${order.id}`);
  await page.getByRole('tab', { name: 'Producción' }).click();
  await page.getByTestId('next-step').click();
  await expect(page.locator('.ph .chip')).toHaveText('Listo');
  await page.getByTestId('next-step').click();
  const dlg = page.getByRole('dialog');
  await dlg.locator('input[name=cobro]').fill(String(open.totals.totalCents / 100));
  await dlg.getByRole('button', { name: 'Entregar y cobrar' }).click();
  await expect(page.locator('.ph .chip')).toHaveText('Entregado');
  const sales = await api<{ items: { id: string; orderId: string | null }[] }>(request, server.url, 'GET', '/sales?pageSize=200');
  const sale = sales.items.find((x) => x.orderId === order.id)!;
  const sd = await api<{ totals: { costCents: number; profitCents: number } }>(request, server.url, 'GET', `/sales/${sale.id}`);
  expect(sd.totals.costCents).toBe(open.totals.costCents); // the sale copied the cost with the excess of the failure
  expect(sd.totals.profitCents).toBe(open.totals.profitCents);

  // Reportes after: the failure of the delivered order is in its cost (inOrders), the loose ones are still losses
  const r1 = await rep();
  const all = await runs();
  const real = all.reduce((a, r) => a + r.lossCents!, 0);
  expect(r1.failures.realCents).toBe(real);
  expect(r1.failures.openOrdersCents).toBe(0);
  expect(r1.failures.withoutOrderCents).toBe(all.filter((r) => !r.orderId).reduce((a, r) => a + r.lossCents!, 0));
  expect(r1.failures.reserveChargedCents).toBeGreaterThanOrEqual(open.failureReserveCents);
  expect(r1.netProfitCents).toBe(r1.totals.profitCents - r1.expensesCents - r1.failures.withoutOrderCents);

  // the screen shows exactly those figures
  await page.goto(`${server.url}/reportes?periodo=all`);
  const panel = page.getByTestId('report-failures');
  const gap = r1.failures.realCents - r1.failures.reserveChargedCents;
  await expect(panel.locator('dl > div').nth(0).locator('dd')).toContainText(String(Math.round(r1.failures.realCents / 100)));
  expect(num(await panel.locator('dl > div').nth(0).locator('dd').textContent())).toBeCloseTo(r1.failures.realCents / 100, 2);
  expect(num(await panel.locator('dl > div').nth(1).locator('dd').textContent())).toBeCloseTo(r1.failures.reserveChargedCents / 100, 2);
  expect(num(await panel.locator('dl > div').nth(2).locator('dd').textContent())).toBeCloseTo(Math.abs(gap) / 100, 2);
  await expect(panel.locator('dl > div').nth(2).locator('dt')).toHaveText(gap > 0 ? 'Faltó' : 'Sobró');
  await expect(page.getByTestId('brief')).toContainText('de pérdidas sin pedido');
});
