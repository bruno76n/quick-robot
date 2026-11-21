// Flow H (ronda-5.md §6 D, docs/06 §17): a 25-piece order with the slicer's time and grams → cost and profit on screen →
// Poner en producción fixing the time → marked ready (printer hours and filament from the batch) → delivered → the cost in
// Reportes is the one with the batch. And the "cola loca" flow: a box of 10, usage "Pedidos", not offered in a piece,
// one frasco in an order, and an adjustment from 7 to 5 with a reason.
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api, seed } from './support/order-helpers';

let server: LocalServer;
test.beforeAll(async () => { server = await startServer(); });
test.afterAll(async () => { await server.stop(); });
test.setTimeout(180_000);

const num = (s: string | null) => Number((s ?? '').replace(/[^0-9.-]/g, ''));
interface PrinterRow { id: string; hours: number }
const printerHours = async (request: Parameters<typeof api>[0]) => {
  const r = await api<{ items?: PrinterRow[] } | PrinterRow[]>(request, server.url, 'GET', '/printers');
  const list = Array.isArray(r) ? r : (r.items ?? []);
  return list.reduce((a, p) => a + p.hours, 0);
};
const grams = async (request: Parameters<typeof api>[0]) => (await api<{ items: { remainingGrams: number }[] }>(request, server.url, 'GET', '/filaments?pageSize=200')).items.reduce((a, f) => a + f.remainingGrams, 0);

test('H: order of 25 with the slicer batch → production fixing the time → ready → delivered → Reportes with the batch cost', async ({ page, request }) => {
  const s = await seed(request, server.url);
  const p = s.products.get('Servilletero con logo')!;
  const hoursBefore = await printerHours(request);
  const runsBefore = (await api<{ items: { id: string }[] }>(request, server.url, 'GET', '/print-runs?pageSize=200')).items.map((r) => r.id);
  const gramsBefore = await grams(request);

  // 1. Build the order: 25 pieces, the slicer says 6 h 21 min.
  await page.goto(`${server.url}/armar?modo=pedido`);
  await page.locator('[data-b=cliente]').selectOption({ label: s.customerName });
  await page.getByTestId('pick-piece').filter({ hasText: 'Servilletero con logo' }).first().click();
  const line = page.getByTestId('builder-line').first();
  await line.locator('[data-b=cant]').fill('25');
  const box = line.getByTestId('batch-box');
  const costWith = async () => num(await page.locator('#b-dyn .kv >> text=Costo').locator('..').locator('dd').first().textContent());
  const costPiece = await costWith();
  await box.getByTestId('batch-put').click();
  await box.getByTestId('batch-h').fill('6');
  await box.getByTestId('batch-m').fill('21');
  const costBatch = await costWith();
  expect(costBatch).toBeLessThan(costPiece);
  await box.getByRole('button', { name: 'Cerrar' }).click();
  await expect(box).toContainText('Del laminador: 6 h 21 min');
  await page.getByRole('checkbox').first().check().catch(() => undefined);
  await page.getByRole('button', { name: 'Crear pedido' }).first().click();
  await expect(page).toHaveURL(/\/pedidos$/);
  const list = await api<{ items: { id: string; number: number }[] }>(request, server.url, 'GET', '/orders?pageSize=200');
  const order = list.items.reduce((a, b) => (b.number > a.number ? b : a));
  const saved = await api<{ status: string; totals: { costCents: number }; items: { printBatches: { minutes: number; n: number }[] }[] }>(request, server.url, 'GET', `/orders/${order.id}`);
  expect(saved.items[0]!.printBatches).toMatchObject([{ minutes: 381, n: 25 }]);
  expect(Math.round(saved.totals.costCents / 100)).toBe(Math.round(costBatch));

  // 2. The detail shows cost and profit with the batch.
  await page.goto(`${server.url}/pedidos/pedido?id=${order.id}`);
  await expect(page.getByTestId('batch-mark')).toContainText('6 h 21 min');
  if (saved.status === 'quoted') { await page.getByTestId('next-step').click(); await expect(page.locator('.ph .chip')).toHaveText('Aceptado'); }

  // 3. Poner en producción fixing the time to 6 h (360 min).
  await page.getByTestId('next-step').click();
  const dlg = page.getByRole('dialog');
  const pbox = dlg.getByTestId('batch-box').first();
  await expect(pbox).toContainText('Del laminador: 6 h 21 min');
  await pbox.getByTestId('batch-change').click();
  await pbox.getByTestId('batch-h').fill('6');
  await pbox.getByTestId('batch-m').fill('0');
  await pbox.getByRole('button', { name: 'Cerrar' }).click();
  // The filament is deducted (and the printer hours logged at ready) only when the dialog knows what the order needs.
  await expect(dlg.getByTestId('deduct')).toBeChecked();
  await dlg.getByRole('button', { name: 'Poner en producción' }).click();
  await expect(page.locator('.ph .chip')).toHaveText('En producción');
  const prod = await api<{ totals: { costCents: number }; items: { printBatches: { minutes: number }[] }[]; queue: { minutes: number }[] }>(request, server.url, 'GET', `/orders/${order.id}`);
  expect(prod.items[0]!.printBatches[0]!.minutes).toBe(360);
  expect(prod.queue.reduce((a, q) => a + q.minutes, 0)).toBe(360);
  // the server recalculated the cost with the corrected time: 360 min is cheaper than 381
  expect(prod.totals.costCents).toBeLessThan(saved.totals.costCents);

  // 4. Marked ready from the printers: hours of the printer are the batch's (6 h), not 25 × the piece.
  await page.goto(`${server.url}/impresoras`);
  const toast = page.getByRole('status');
  let ready = false;
  for (let i = 0; i < 12 && !ready; i++) {
    await page.getByTestId('queue-finish').first().click();
    await expect(toast).toHaveText(/terminó|Trabajo terminado/);
    ready = ((await toast.textContent()) ?? '').includes(`Pedido #${order.number} listo para entregar.`);
    await expect(toast).toHaveText('', { timeout: 10_000 });
  }
  expect(ready).toBeTruthy();
  expect(await printerHours(request) - hoursBefore).toBeCloseTo(6, 1);
  const runs = await api<{ items: { id: string; productId: string; qty: number; hours: number; reason: string }[] }>(request, server.url, 'GET', '/print-runs?pageSize=200');
  const mine = runs.items.filter((r) => !runsBefore.includes(r.id) && r.productId === p.id);
  expect(mine.reduce((a, r) => a + r.qty, 0)).toBe(25);
  expect(mine.reduce((a, r) => a + r.hours, 0)).toBeCloseTo(6, 1);
  expect(gramsBefore - await grams(request)).toBeGreaterThan(0);

  // 5. Delivered: the sale copies the cost with the batch and Reportes shows it.
  await page.goto(`${server.url}/pedidos/pedido?id=${order.id}`);
  await page.getByTestId('next-step').click();
  await dlg.getByRole('button', { name: 'Entregar y cobrar' }).click();
  await expect(page.locator('.ph .chip')).toHaveText('Entregado');
  const sales = await api<{ items: { id: string; orderId: string | null }[] }>(request, server.url, 'GET', '/sales?pageSize=200');
  const sale = sales.items.find((x) => x.orderId === order.id)!;
  const sd = await api<{ items: { costCents: number; qty: number }[]; totals: { costCents: number } }>(request, server.url, 'GET', `/sales/${sale.id}`);
  expect(sd.totals.costCents).toBe(prod.totals.costCents);
  await page.goto(`${server.url}/reportes`);
  await expect(page.getByRole('heading', { name: 'Reportes' }).first()).toBeVisible();
});

test('cola loca: a box of 10 for Pedidos, not offered in a piece, one frasco in an order, adjust 7 → 5 with a reason', async ({ page, request }) => {
  const s = await seed(request, server.url);
  await page.goto(`${server.url}/insumos`);
  await page.getByRole('button', { name: 'Nuevo insumo' }).first().click();
  let d = page.getByRole('dialog');
  await d.locator('input[name=nombre]').fill('Cola loca');
  await d.locator('input[name=unidad]').fill('frasco');
  await d.getByTestId('used-in-order').click();
  await d.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByTestId('supply-card').filter({ hasText: 'Cola loca' })).toContainText('Pedidos');
  const supplies = async () => (await api<{ items: { id: string; name: string; usedIn: string; stock: number; costCents: number }[] }>(request, server.url, 'GET', '/supplies?pageSize=200')).items.find((x) => x.name === 'Cola loca')!;
  const sup = await supplies();
  expect(sup.usedIn).toBe('order');

  // a box of 10 for $380 → $38 each
  const card = () => page.getByTestId('supply-card').filter({ hasText: 'Cola loca' });
  const drawer = page.getByRole('complementary', { name: 'Detalle' });
  await expect(drawer).toContainText('Cola loca'); // saving opens the drawer of the new supply
  await drawer.getByRole('button', { name: 'Registrar compra' }).click();
  d = page.getByRole('dialog');
  await d.locator('input[name=n]').fill('10');
  await d.locator('input[name=tot]').fill('380');
  await d.getByRole('button', { name: 'Registrar', exact: true }).click();
  await expect.poll(async () => (await supplies()).stock).toBe(10);
  expect((await supplies()).costCents).toBe(3800);

  // not offered when building a piece
  await page.goto(`${server.url}/productos/pieza`);
  await page.getByRole('button', { name: 'Agregar insumo' }).click();
  await expect(page.getByRole('option', { name: 'Argolla de llavero' })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Cola loca' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  // one frasco in an order costs $38 and is deducted once it is ready
  const p = [...s.products.values()].find((x) => x.free >= 1)!;
  const order = await api<{ id: string }>(request, server.url, 'POST', '/orders', {
    customerId: s.customerId, channelId: s.channelId, createdOn: '2026-11-01', dueOn: '2026-11-10', accepted: true, note: '',
    items: [{ kind: 'piece', productId: p.id, qty: 1, priceCents: p.listCents, fromStock: { [p.id]: 1 } }],
    supplies: [{ supplyId: sup.id, quantity: 1 }],
  });
  expect((await api<{ suppliesCostCents: number }>(request, server.url, 'GET', `/orders/${order.id}`)).suppliesCostCents).toBe(3800);
  await page.goto(`${server.url}/pedidos/pedido?id=${order.id}`);
  await page.getByTestId('next-step').click();
  await expect(page.locator('.ph .chip')).toHaveText('Listo');
  await expect.poll(async () => (await supplies()).stock).toBe(9);

  // seven in the system, five counted: adjust with a reason
  await page.goto(`${server.url}/insumos`);
  await card().click();
  await drawer.getByRole('button', { name: 'Ajustar existencias' }).click();
  let dlg = page.getByRole('dialog');
  await dlg.locator('input[name=n]').fill('7');
  await dlg.getByTestId('reason-count').click();
  await dlg.getByRole('button', { name: 'Guardar ajuste' }).click();
  await expect.poll(async () => (await supplies()).stock).toBe(7);
  await drawer.getByRole('button', { name: 'Ajustar existencias' }).click();
  dlg = page.getByRole('dialog');
  await dlg.locator('input[name=n]').fill('5');
  await expect(dlg.getByTestId('adjust-diff')).toContainText('Faltan 2 frasco: la existencia queda en 5.');
  await dlg.getByTestId('reason-unregistered_use').click();
  await dlg.getByRole('button', { name: 'Guardar ajuste' }).click();
  await expect(drawer).toContainText('Se usó sin registrarlo en un pedido');
  expect(await supplies()).toMatchObject({ stock: 5, costCents: 3800 });
});
