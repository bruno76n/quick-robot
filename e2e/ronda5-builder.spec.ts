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

test('order detail and Poner en producción: batch mark, supplies row, fixing the time and editing supplies', async ({ page, request }) => {
  const s = await seed(request, server.url);
  const supply = await api<{ id: string }>(request, server.url, 'POST', '/supplies', { name: 'Cinta de empaque', unit: 'rollo', costCents: 6200, minimum: 1, usedIn: 'order', initialStock: 4 });
  const p = s.products.get('Servilletero con logo')!;
  const detailP = await api<{ filaments: { filamentId: string; grams: number }[] }>(request, server.url, 'GET', `/products/${p.id}`);
  const order = await api<{ id: string; number: number }>(request, server.url, 'POST', '/orders', {
    customerId: s.customerId, channelId: s.channelId, createdOn: '2026-11-01', dueOn: '2026-11-10', accepted: true, note: '',
    items: [{ kind: 'piece', productId: p.id, qty: 10, priceCents: p.listCents, printBatches: [{ productId: p.id, minutes: 120, grams: detailP.filaments.map((f) => ({ filamentId: f.filamentId, grams: f.grams * 9 })) }] }],
    supplies: [{ supplyId: supply.id, quantity: 1 }],
  });
  await page.goto(`${server.url}/pedidos/pedido?id=${order.id}`);
  await expect(page.getByTestId('batch-mark')).toContainText('2 h');
  await expect(page.getByTestId('batch-mark')).toContainText('del laminador');
  await expect(page.getByTestId('order-supplies-row')).toContainText('Cinta de empaque · 1 rollo');
  await expect(page.getByTestId('order-supplies-row')).toContainText('$62');
  await page.getByRole('tab', { name: 'Producción' }).click();
  await expect(page.getByTestId('batch-time')).toContainText('2 h del laminador. Con el tiempo de la pieza serían');

  await page.getByTestId('next-step').click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByTestId('start-supplies')).toContainText('Cinta de empaque · 1 rollo');
  const box = dlg.getByTestId('batch-box').first();
  await expect(box).toContainText('Del laminador: 2 h');
  await box.getByTestId('batch-change').click();
  await box.getByTestId('batch-h').fill('1');
  await box.getByTestId('batch-m').fill('30');
  await box.getByRole('button', { name: 'Cerrar' }).click();
  await expect(box).toContainText('Del laminador: 1 h 30 min');
  await dlg.getByRole('button', { name: 'Poner en producción' }).click();
  await expect(page.locator('.chip').first()).toHaveText('En producción');
  const after = await api<{ items: { printBatches: { minutes: number }[] }[]; queue: { minutes: number }[] }>(request, server.url, 'GET', `/orders/${order.id}`);
  expect(after.items[0]!.printBatches[0]!.minutes).toBe(90);
  expect(after.queue[0]!.minutes).toBe(90);

  await page.getByTestId('edit-supplies').click();
  const sd = page.getByRole('dialog');
  await sd.getByTestId('order-supply-qty').fill('2');
  await sd.getByRole('button', { name: 'Guardar' }).click();
  await page.getByRole('tab', { name: 'Piezas' }).click();
  await expect(page.getByTestId('order-supplies-row')).toContainText('Cinta de empaque · 2 rollo');
});

test('Insumos: «Se usa en», filter, adjust with a reason; Gastos notice «¿Es un insumo?»', async ({ page, request }) => {
  await api(request, server.url, 'POST', '/supplies', { name: 'Pegamento rápido', unit: 'frasco', costCents: 3800, minimum: 2, usedIn: 'order', initialStock: 7 });
  await page.goto(`${server.url}/insumos`);
  await expect(page.getByText('Renta, servicios, herramientas que duran y mantenimiento (aceite, lubricante, boquillas) no son insumos: van en Gastos.')).toBeVisible();
  await page.getByRole('button', { name: /^Pedidos/ }).click();
  const rows = page.getByTestId('supply-card');
  await expect(rows.filter({ hasText: 'Pegamento rápido' })).toContainText('Pedidos');
  await expect(rows.filter({ hasText: 'Argolla' })).toHaveCount(0);
  await rows.filter({ hasText: 'Pegamento rápido' }).click();
  const drawer = page.getByRole('complementary', { name: 'Detalle' });
  await drawer.getByRole('button', { name: 'Ajustar existencias' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByRole('button', { name: 'Guardar ajuste' })).toBeDisabled();
  await expect(dlg.getByTestId('adjust-diff')).toContainText('No hay diferencia');
  await dlg.locator('input[name=n]').fill('5');
  await expect(dlg.getByTestId('adjust-diff')).toContainText('Faltan 2 frasco: la existencia queda en 5.');
  await dlg.getByRole('button', { name: 'Guardar ajuste' }).click();
  await expect(page.locator('.toast')).toContainText('Elegir la razón del ajuste.');
  await dlg.getByTestId('reason-unregistered_use').click();
  await dlg.getByRole('button', { name: 'Guardar ajuste' }).click();
  await expect(drawer).toContainText('Se usó sin registrarlo en un pedido');
  const list = await api<{ items: { name: string; stock: number; costCents: number }[] }>(request, server.url, 'GET', '/supplies?pageSize=200');
  expect(list.items.find((x) => x.name === 'Pegamento rápido')).toMatchObject({ stock: 5, costCents: 3800 });

  await page.goto(`${server.url}/gastos`);
  await page.getByRole('button', { name: 'Registrar gasto' }).first().click();
  const g = page.getByRole('dialog');
  await g.locator('input[name=concepto]').fill('pegamento RÁPIDO caja');
  await expect(g.getByTestId('expense-is-supply')).toContainText('Pegamento rápido está en Insumos');
  await g.locator('select[name=cat]').selectOption({ label: 'Herramientas' });
  await expect(g.getByTestId('expense-example')).toContainText('se compran una vez y duran');
});
