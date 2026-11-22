// Ronda 7 · ajuste (docs/mejoras/ronda-7-ajuste.md §2.1 y §5): «Recalcular lo gastado» on the shop's example (Aro, Cadenita, Arito,
// Clavito; orders made with the old recipes, then the recipes change). Stock moves, costs and Reportes do not; it can be undone.
import { expect, test, type Page } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api, isoDays, seed } from './support/order-helpers';
import { openCorrections } from './support/ronda9-doors';

let server: LocalServer;
test.beforeAll(async () => { server = await startServer(); });
test.afterAll(async () => { await server.stop(); });

type Stock = { items: { name: string; stock: number }[] };
/** Ronda 9 · C: «Recalcular lo gastado» is the second entry of «Cuadrar ▾» (it was a button of the head). */
const openRecalcDialog = async (page: Page) => { await page.getByRole('button', { name: 'Cuadrar' }).click(); await page.getByRole('menuitem', { name: /^Los pedidos ya hechos gastaron otra cosa/ }).click(); };

test('recalculate what was spent: uncheck one supply, apply, see the stock, undo it; costs and Reportes stay', async ({ page, request }) => {
  const s = await seed(request, server.url);
  const printers = await api<{ items: { id: string }[] }>(request, server.url, 'GET', '/printers');
  const printerId = printers.items[0]!.id;
  const mk = (name: string, initialStock: number) => api<{ id: string }>(request, server.url, 'POST', '/supplies', { name, unit: 'pza', costCents: 22, minimum: 5, note: '', initialStock });
  const aro = await mk('Aro', 300); const cadenita = await mk('Cadenita', 120); const arito = await mk('Arito', 120); await mk('Clavito', 120);
  const body = (name: string, supplies: { supplyId: string; qty: number }[]) => ({ name, mode: 'value', priceCents: 1500, hours: 1, extrasCents: 90, tracksStock: false, printerId, filaments: [], supplies });
  const nombre = await api<{ id: string }>(request, server.url, 'POST', '/products', body('Llavero con nombre', [{ supplyId: aro.id, qty: 1 }]));
  const taza = await api<{ id: string }>(request, server.url, 'POST', '/products', body('Llavero de taza', [{ supplyId: aro.id, qty: 1 }]));
  const deliver = async (productId: string, qty: number, daysAgo: number) => {
    const o = await api<{ id: string; number: number; items: { id: string }[] }>(request, server.url, 'POST', '/orders', {
      customerId: s.customerId, channelId: s.channelId, createdOn: isoDays(-daysAgo), dueOn: isoDays(5), accepted: true, note: '', items: [{ kind: 'piece', productId, qty, priceCents: 1500 }],
    });
    await api(request, server.url, 'POST', `/orders/${o.id}/start-production`, { assignments: o.items.map((it) => ({ lineItemId: it.id, printerId })), deductFilament: true });
    await api(request, server.url, 'POST', `/orders/${o.id}/ready`);
    await api(request, server.url, 'POST', `/orders/${o.id}/deliver`, { on: isoDays(-daysAgo + 1) });
    return o;
  };
  const o5 = await deliver(nombre.id, 20, 18); const o7 = await deliver(taza.id, 50, 9);
  // Today's recipes: «con nombre» 1 Aro + 1 Cadenita + 1 Arito; «de taza» 2 Aro + 1 Cadenita + 1 Arito.
  await api(request, server.url, 'PUT', `/products/${nombre.id}`, body('Llavero con nombre', [{ supplyId: aro.id, qty: 1 }, { supplyId: cadenita.id, qty: 1 }, { supplyId: arito.id, qty: 1 }]));
  await api(request, server.url, 'PUT', `/products/${taza.id}`, body('Llavero de taza', [{ supplyId: aro.id, qty: 2 }, { supplyId: cadenita.id, qty: 1 }, { supplyId: arito.id, qty: 1 }]));
  const stock = async () => Object.fromEntries((await api<Stock>(request, server.url, 'GET', '/supplies?pageSize=200')).items.map((i) => [i.name, i.stock]));
  expect(await stock()).toMatchObject({ Aro: 230, Cadenita: 120, Arito: 120, Clavito: 120 });
  // Costs only: what an order spent does change (that is the point), what it cost and what Reportes say does not.
  const orderCosts = async (id: string) => (await api<{ items: { costCents: number; costRevised: boolean; costBeforeCents: number | null }[] }>(request, server.url, 'GET', `/orders/${id}`)).items.map((i) => [i.costCents, i.costRevised, i.costBeforeCents]);
  const costs = async () => JSON.stringify([await orderCosts(o5.id), await orderCosts(o7.id), await api(request, server.url, 'GET', '/reports?period=all')]);
  const costsBefore = await costs();

  await page.goto(`${server.url}/insumos`);
  // The development seed has supplies of its own that do not match either: the notice lists them too.
  const notice = page.getByTestId('recalc-notice');
  for (const n of ['Aro', 'Cadenita', 'Arito']) await expect(notice).toContainText(n);
  await expect(notice).toContainText('no cuadran con los pedidos ya hechos');
  await openRecalcDialog(page);
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByRole('heading', { name: 'Recalcular lo gastado' })).toBeVisible();
  await expect(dlg.getByTestId('recalc-match').filter({ hasText: 'Clavito' })).toContainText('Cuadra');
  await expect(dlg.getByTestId('recalc-orders').first()).toBeVisible();
  const ours = ['Aro', 'Cadenita', 'Arito'];
  const rows = dlg.getByTestId('recalc-supply');
  const total = await rows.count();
  // Keep only the shop's three (and none of the seed's): the button counts the checked ones.
  for (let i = 0; i < total; i++) {
    const row = rows.nth(i);
    const name = (await row.locator('label b').textContent()) ?? '';
    if (!ours.includes(name)) await row.getByRole('checkbox').uncheck();
  }
  await expect(dlg.getByRole('button', { name: 'Aplicar a 3 insumos' })).toBeEnabled();
  await expect(dlg.getByTestId('recalc-orders').filter({ hasText: `Pedido #${o7.number} · Llavero de taza` }).first()).toBeVisible();
  // Uncheck Arito: its rows dim, «Quedaría» goes back to «Hoy» and the button counts two.
  await dlg.getByRole('checkbox', { name: 'Cuadrar Arito' }).uncheck();
  const arow = dlg.getByTestId('recalc-supply').filter({ has: page.getByRole('checkbox', { name: 'Cuadrar Arito' }) });
  await expect(arow).toHaveAttribute('data-on', 'false');
  await expect(arow.locator('td').nth(3)).toContainText('120');
  await expect(dlg.getByRole('button', { name: 'Aplicar a 2 insumos' })).toBeEnabled();
  await dlg.getByRole('button', { name: 'Aplicar a 2 insumos' }).click();
  await expect(page.getByRole('status')).toContainText('Recalculado');
  expect(await stock()).toMatchObject({ Aro: 180, Cadenita: 50, Arito: 120, Clavito: 120 });
  await expect(page.getByTestId('recalc-notice')).toContainText('Arito');
  expect(await costs()).toBe(costsBefore);

  await openCorrections(page, server.url);
  const row = page.getByTestId('correction-row').first();
  await expect(row).toContainText('Recalcular lo gastado');
  await expect(row).toContainText('Aro y Cadenita');
  await expect(row).toContainText('Sin efecto en la ganancia');
  await row.getByTestId('undo-correction').click();
  await expect(page.getByRole('status')).toContainText('Corrección deshecha');
  expect(await stock()).toMatchObject({ Aro: 230, Cadenita: 120, Arito: 120, Clavito: 120 });
  expect(await costs()).toBe(costsBefore);

  // Apply everything this time: it all matches and Insumos says what is left to do.
  await page.goto(`${server.url}/insumos`);
  await openRecalcDialog(page);
  await page.getByRole('dialog').getByRole('button', { name: /^Aplicar a \d+ insumos$/ }).click();
  await expect(page.getByTestId('recalc-done-note')).toContainText('Todo cuadra con los pedidos');
  expect(await stock()).toMatchObject({ Aro: 180, Cadenita: 50, Arito: 50, Clavito: 120 });
  await expect(page.getByTestId('recalc-notice')).toHaveCount(0);
  await openRecalcDialog(page);
  await expect(page.getByTestId('recalc-all-match')).toContainText('No hay nada que recalcular');
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
  expect(await costs()).toBe(costsBefore);
});
