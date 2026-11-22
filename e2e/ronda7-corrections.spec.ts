// Ronda 7 (docs/mejoras/ronda-7.md §5): correct what a delivered order spent, see «Corregido», undo it from Cuadrar › Historial de correcciones;
// and divide a supply (dividir-1…3) with the live sum, the revision step and the real apply.
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api, isoDays, seed, type Seed } from './support/order-helpers';
import { openCorrections } from './support/ronda9-doors';
import type { APIRequestContext } from '@playwright/test';

let server: LocalServer;
test.beforeAll(async () => { server = await startServer(); });
test.afterAll(async () => { await server.stop(); });

/** A pack of 100 pieces at $0.50, a piece that uses 1 per unit, and a delivered order of 10 of them (spends 10). */
async function scenario(request: APIRequestContext, s: Seed, tag: string) {
  const printers = await api<{ items: { id: string }[] }>(request, server.url, 'GET', '/printers');
  const printerId = printers.items[0]!.id;
  const supply = await api<{ id: string; movements: { id: string }[] }>(request, server.url, 'POST', '/supplies', { name: `Paquete ${tag}`, unit: 'pza', costCents: 50, minimum: 5, note: '', initialStock: 100 });
  const product = await api<{ id: string }>(request, server.url, 'POST', '/products', { name: `Llavero ${tag}`, mode: 'value', priceCents: 1500, hours: 1, extrasCents: 90, tracksStock: false, printerId, filaments: [], supplies: [{ supplyId: supply.id, qty: 1 }] });
  const o = await api<{ id: string; number: number; items: { id: string }[] }>(request, server.url, 'POST', '/orders', {
    customerId: s.customerId, channelId: s.channelId, createdOn: isoDays(-3), dueOn: isoDays(5), accepted: true, note: '', items: [{ kind: 'piece', productId: product.id, qty: 10, priceCents: 1500 }],
  });
  await api(request, server.url, 'POST', `/orders/${o.id}/start-production`, { assignments: o.items.map((it) => ({ lineItemId: it.id, printerId })), deductFilament: true });
  await api(request, server.url, 'POST', `/orders/${o.id}/ready`);
  await api(request, server.url, 'POST', `/orders/${o.id}/deliver`, { on: isoDays(-1) });
  return { supply, product, order: o };
}

test('correct what a delivered order spent, see «Corregido» and undo it from Cuadrar › Historial de correcciones', async ({ page, request }) => {
  const s = await seed(request, server.url);
  const { supply, order } = await scenario(request, s, 'A');
  await page.goto(`${server.url}/pedidos/pedido?id=${order.id}`);
  await expect(page.getByRole('heading', { name: 'Insumos gastados' })).toBeVisible();
  await expect(page.getByTestId('revised-note')).toHaveCount(0);

  await page.getByTestId('fix-spent').click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByRole('heading', { name: 'Corregir lo gastado' })).toBeVisible();
  await expect(dlg.getByRole('button', { name: 'Guardar corrección' })).toBeDisabled();
  await dlg.locator(`input[name="real-${supply.id}"]`).fill('20');
  await dlg.locator('select[name=razon]').selectOption('count');
  // The server says what changes: 10 more pieces at $0.50 = $5.00 of cost → the profit goes down.
  await expect(dlg.getByTestId('consumption-effect')).toContainText('−$', { timeout: 15_000 });
  await dlg.getByRole('button', { name: 'Guardar corrección' }).click();
  await expect(page.getByRole('status')).toContainText('Corrección aplicada');

  await expect(page.getByTestId('revised-note')).toContainText('Corregido');
  await expect(page.getByTestId('revised-note')).toContainText('antes');
  await expect(page.getByTestId('profit-before')).toBeVisible();
  const detail = await api<{ items: { costRevised: boolean }[] }>(request, server.url, 'GET', `/orders/${order.id}`);
  expect(detail.items[0]!.costRevised).toBe(true);
  expect((await api<{ stock: number }>(request, server.url, 'GET', `/supplies/${supply.id}`)).stock).toBe(80);

  // Cuadrar › Historial de correcciones (it was Ajustes › Correcciones): the correction is the first row and «Deshacer» gives everything back.
  await openCorrections(page, server.url);
  const row = page.getByTestId('correction-row').first();
  await expect(row).toContainText(`Corregir lo gastado · Pedido #${order.number}`);
  await row.getByTestId('undo-correction').click();
  await expect(page.getByRole('status')).toContainText('Corrección deshecha');
  await expect(page.getByTestId('correction-row').first()).toContainText('Deshecha');
  expect((await api<{ stock: number }>(request, server.url, 'GET', `/supplies/${supply.id}`)).stock).toBe(90);
  await page.goto(`${server.url}/pedidos/pedido?id=${order.id}`);
  await expect(page.getByTestId('revised-note')).toHaveCount(0);
});

test('divide a supply with «Corregir también el costo»: the sum is checked while typing and the order that spent it is corrected', async ({ page, request }) => {
  const s = await seed(request, server.url);
  const { supply, order } = await scenario(request, s, 'B');
  await page.goto(`${server.url}/insumos?i=${supply.id}`);
  await page.getByTestId('split-supply').click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByRole('heading', { name: 'Dividir un insumo' })).toBeVisible();
  // 100 pieces at $0.50 = $50.00: 60 argollas at $0.30 = $18.00 and 40 cadenas at $0.50 = $20.00 do not add up yet.
  await dlg.locator('input[name=parte-0]').fill('Argolla'); await dlg.locator('input[name=cantidad-0]').fill('60'); await dlg.locator('input[name=costo-0]').fill('0.30');
  await dlg.locator('input[name=parte-1]').fill('Cadena'); await dlg.locator('input[name=cantidad-1]').fill('40'); await dlg.locator('input[name=costo-1]').fill('0.50');
  await expect(dlg.getByTestId('split-sum')).toHaveText('Suma $38.00 de $50.00: faltan $12.00.');
  await expect(dlg.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
  await dlg.locator('input[name=costo-0]').fill('0.50'); // 30 + 20 = 50
  await expect(dlg.getByTestId('split-sum')).toHaveText('Suma $50.00 de $50.00: cuadra con la compra.');
  await dlg.getByRole('button', { name: 'Siguiente' }).click();

  // Lo ya gastado: the order took 10; 4 were argollas and 6 cadenas.
  await expect(dlg.getByTestId('split-item')).toContainText(`Pedido #${order.number}`);
  await dlg.locator(`input[name^="g-"][name$="-0"]`).fill('4');
  await dlg.locator(`input[name^="g-"][name$="-1"]`).fill('6');
  await dlg.getByRole('button', { name: 'Siguiente' }).click();

  // Revisar: the cost box is off by default (ajuste §2.2): only the stock changes until the person turns it on.
  await expect(dlg.getByText('Se aplica todo junto')).toBeVisible();
  await expect(dlg.getByTestId('split-correct-cost')).not.toBeChecked();
  await expect(dlg.getByTestId('split-cost-unchanged')).toContainText(`#${order.number} no cambian`);
  await expect(dlg.getByTestId('split-order')).toHaveCount(0);
  await dlg.getByTestId('split-correct-cost').check();
  await expect(dlg.getByTestId('split-order')).toContainText(`Pedido #${order.number}`);
  await expect(dlg.getByText('archivado')).toBeVisible();
  await dlg.getByRole('button', { name: 'Aplicar corrección' }).click();
  await expect(page.getByRole('status')).toContainText('Corrección aplicada');

  const list = await api<{ items: { name: string; stock: number }[] }>(request, server.url, 'GET', '/supplies?pageSize=200');
  expect(list.items.find((x) => x.name === 'Argolla')!.stock).toBe(56);
  expect(list.items.find((x) => x.name === 'Cadena')!.stock).toBe(34);
  await openCorrections(page, server.url);
  await expect(page.getByTestId('correction-row').first()).toContainText('Dividir «Paquete B»');
  const detail = await api<{ items: { costRevised: boolean }[] }>(request, server.url, 'GET', `/orders/${order.id}`);
  expect(detail.items[0]!.costRevised).toBe(true);
});

test('divide a supply with the cost box off: the order keeps its cost, no «Corregido», the history says «Sin efecto en la ganancia»', async ({ page, request }) => {
  const s = await seed(request, server.url);
  const { supply, order } = await scenario(request, s, 'D');
  const before = await api<{ items: { costCents: number }[] }>(request, server.url, 'GET', `/orders/${order.id}`);
  await page.goto(`${server.url}/insumos?i=${supply.id}`);
  await page.getByTestId('split-supply').click();
  const dlg = page.getByRole('dialog');
  await dlg.locator('input[name=parte-0]').fill('Anillo'); await dlg.locator('input[name=cantidad-0]').fill('60'); await dlg.locator('input[name=costo-0]').fill('0.50');
  await dlg.locator('input[name=parte-1]').fill('Eslabón'); await dlg.locator('input[name=cantidad-1]').fill('40'); await dlg.locator('input[name=costo-1]').fill('0.50');
  await dlg.getByRole('button', { name: 'Siguiente' }).click();
  await dlg.locator(`input[name^="g-"][name$="-0"]`).fill('4');
  await dlg.locator(`input[name^="g-"][name$="-1"]`).fill('6');
  await dlg.getByRole('button', { name: 'Siguiente' }).click();
  await expect(dlg.getByTestId('split-cost-unchanged')).toContainText('Solo cambian las existencias.');
  await dlg.getByRole('button', { name: 'Aplicar corrección' }).click();
  await expect(page.getByRole('status')).toContainText('Corrección aplicada');

  const after = await api<{ items: { costCents: number; costRevised: boolean }[] }>(request, server.url, 'GET', `/orders/${order.id}`);
  expect(after.items[0]!.costCents).toBe(before.items[0]!.costCents);
  expect(after.items[0]!.costRevised).toBe(false);
  await page.goto(`${server.url}/pedidos/pedido?id=${order.id}`);
  await expect(page.getByRole('heading', { name: 'Insumos gastados' })).toBeVisible();
  await expect(page.getByTestId('revised-note')).toHaveCount(0);
  await openCorrections(page, server.url);
  const row = page.getByTestId('correction-row').first();
  await expect(row).toContainText('Dividir «Paquete D»');
  await expect(row).toContainText('Sin efecto en la ganancia');
});

test('changing a recipe asks about the orders it touches and corrects the done ones', async ({ page, request }) => {
  const s = await seed(request, server.url);
  const { supply, product, order } = await scenario(request, s, 'C');
  await page.goto(`${server.url}/productos/pieza?id=${product.id}`);
  await page.getByLabel('Cantidad por pieza').fill('3');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByRole('heading', { name: 'Este cambio toca pedidos ya hechos' })).toBeVisible();
  // «Solo hacia adelante» is the default: nothing of what is done changes until the person chooses.
  await expect(dlg.getByTestId('recipe-forward')).toHaveAttribute('aria-pressed', 'true');
  await dlg.getByTestId('recipe-also').click();
  await expect(dlg.getByTestId('recipe-done')).toContainText(`Pedido #${order.number}`);
  await dlg.getByRole('button', { name: 'Guardar y corregir' }).click();
  await expect(page.getByRole('status')).toContainText('Corrección aplicada');
  const detail = await api<{ items: { costRevised: boolean }[] }>(request, server.url, 'GET', `/orders/${order.id}`);
  expect(detail.items[0]!.costRevised).toBe(true);
  // 10 pieces now spent 3 each: 30 instead of 10.
  expect((await api<{ stock: number }>(request, server.url, 'GET', `/supplies/${supply.id}`)).stock).toBe(70);
});
