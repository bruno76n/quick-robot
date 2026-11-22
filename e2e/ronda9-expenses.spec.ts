// Ronda 9 · phase E (docs/mejoras/ronda-9.md §2.6 and §10): Gastos is all the money that goes out. A «Compra de filamento» is money out (Salidas goes up) that the
// profit does not subtract again (Gastos de operación and Ganancia neta stay), Reportes shows «Dinero que entró y salió» apart from the profit, and adding a spool
// in Materiales is not an expense. The browser clock and the server's are frozen at 2026-11-01, so the expense of «today» is inside both periods.
import { expect, test, type Locator, type Page } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api } from './support/order-helpers';
import { openAddSpool, openNewExpense } from './support/ronda9-doors';

let server: LocalServer;
test.beforeAll(async () => { server = await startServer(); });
test.afterAll(async () => { await server.stop(); });

const MATERIAL_NOTICE = 'Compra de material. Cuenta como dinero que salió. No se resta otra vez de la ganancia: el costo del filamento ya va en cada pieza que vendes.';
const OPERATING_NOTICE = 'Se resta de la ganancia del periodo.';

/** "$1,693", "+$1,693" and "−$320" as pesos. */
const pesos = (text: string) => Number(text.replace('−', '-').replace(/[^0-9.+-]/g, ''));
/** The figure of a strip (the text of its <dd> before the small line). */
const figure = (page: Page, strip: Locator, label: string) => strip.locator('.kp', { has: page.getByText(label, { exact: true }) }).locator('dd').evaluate((dd) => dd.firstChild!.textContent!).then(pesos);
const gastos = (page: Page) => page.getByTestId('expenses-summary');

async function gastosFigures(page: Page) {
  await page.goto(`${server.url}/gastos`);
  await expect(page.getByRole('heading', { level: 1, name: 'Gastos' })).toBeVisible();
  await expect(gastos(page)).toBeVisible();
  const s = gastos(page);
  return { out: await figure(page, s, 'Salidas del periodo'), operating: await figure(page, s, 'Gastos de operación'), material: await figure(page, s, 'Compra de material') };
}

async function reportFigures(page: Page) {
  await page.goto(`${server.url}/reportes?periodo=30`);
  await expect(page.getByRole('heading', { level: 1, name: 'Reportes' })).toBeVisible();
  await expect(page.getByTestId('cash')).toBeVisible();
  const five = page.getByTestId('brief');
  const cash = page.getByTestId('cash');
  return {
    expenses: await figure(page, five, 'Gastos de operación'), net: await figure(page, five, 'Ganancia neta'),
    collected: await figure(page, cash, 'Cobrado'), out: await figure(page, cash, 'Salidas'), diff: await figure(page, cash, 'Diferencia'),
  };
}

test('Registrar gasto: the notice says whether the expense is subtracted from the profit or it is a purchase of material', async ({ page }) => {
  const dlg = await openNewExpense(page, server.url);
  const notice = dlg.getByTestId('expense-notice');
  const category = dlg.locator('select[name=cat]');
  await expect(notice).toHaveText(OPERATING_NOTICE);
  await category.selectOption('Compra de filamento');
  await expect(notice).toHaveText(MATERIAL_NOTICE);
  await category.selectOption('Publicidad');
  await expect(notice).toHaveText(OPERATING_NOTICE);
  for (const name of ['Compra de insumos', 'Compra de equipo']) {
    await category.selectOption(name);
    await expect(notice).toHaveText(MATERIAL_NOTICE);
  }
  await category.selectOption('Otros');
  await expect(notice).toHaveText(OPERATING_NOTICE);
  await expect(dlg.getByText('Los rollos se siguen agregando en Materiales para saber el costo por gramo; agregarlos no es un gasto.')).toBeVisible();
});

test('a «Compra de filamento» raises Salidas, not Gastos de operación nor Ganancia neta; Reportes shows what came in and went out apart', async ({ page }) => {
  // The seed has no purchase of material: nothing of it is drawn and the figures of operation and outflows are the same.
  const g0 = await gastosFigures(page);
  expect(g0.material).toBe(0);
  expect(g0.out).toBe(g0.operating);
  await expect(page.getByRole('heading', { name: 'Compra de material' })).toHaveCount(0);
  await expect(page.getByTestId('expense-list').getByText('Material', { exact: true })).toHaveCount(0);
  const r0 = await reportFigures(page);
  expect(r0.out).toBe(r0.expenses);
  expect(Math.abs(r0.diff - (r0.collected - r0.out))).toBeLessThanOrEqual(1); // each figure is rounded to whole pesos

  const dlg = await openNewExpense(page, server.url);
  await dlg.locator('input[name=concepto]').fill('Rollo PLA Gris para el taller');
  await dlg.locator('select[name=cat]').selectOption('Compra de filamento');
  await dlg.locator('input[name=monto]').fill('500');
  await dlg.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.locator('.toast[role=status]')).toHaveText('Gasto guardado');

  // Gastos: Salidas and Compra de material go up by $500; Gastos de operación stays. The row says «Material» and the side lists the purchase.
  await expect(gastos(page).locator('.kp', { has: page.getByText('Compra de material', { exact: true }) }).locator('dd')).toContainText('$500');
  const g1 = { out: await figure(page, gastos(page), 'Salidas del periodo'), operating: await figure(page, gastos(page), 'Gastos de operación'), material: await figure(page, gastos(page), 'Compra de material') };
  expect(g1).toEqual({ out: g0.out + 500, operating: g0.operating, material: 500 });
  const row = page.getByTestId('expense-list').locator('tbody tr', { hasText: 'Rollo PLA Gris para el taller' });
  await expect(row).toContainText('Compra de filamento');
  await expect(row.getByText('Material', { exact: true })).toBeVisible();
  const panel = page.getByRole('heading', { name: 'Compra de material' }).locator('xpath=ancestor::section[1]');
  await expect(panel).toContainText('Compra de filamento');
  await expect(panel).toContainText('$500');
  await expect(panel).toContainText('Lo que pagas por filamento e insumos sale del dinero');

  // Reportes: the profit does not move; the outflows go up by $500 and the difference goes down by $500; what was collected is the same.
  const r1 = await reportFigures(page);
  expect(r1).toEqual({ ...r0, out: r0.out + 500, diff: r0.diff - 500 });
  await expect(page.getByTestId('cash')).toContainText('de material');
  await expect(page.getByTestId('cash')).toContainText('No es la ganancia');
});

test('adding a spool in Materiales › Filamentos is not an expense: Gastos does not change', async ({ page, request }) => {
  const before = await api<{ total: number; outflowsCents: number }>(request, server.url, 'GET', '/expenses?pageSize=200');
  const g0 = await gastosFigures(page);
  const dlg = await openAddSpool(page, server.url);
  await dlg.locator('select[name=material]').selectOption('PLA');
  await dlg.locator('select[name=color]').selectOption('Negro');
  await dlg.locator('input[name=cantidad]').fill('1');
  await dlg.locator('input[name=costo]').fill('360');
  await dlg.getByRole('button', { name: /^Agregar rollo #\d+$/ }).click();
  await expect(page.locator('.toast[role=status]')).toContainText('agregado');

  const after = await api<{ total: number; outflowsCents: number }>(request, server.url, 'GET', '/expenses?pageSize=200');
  expect(after).toMatchObject({ total: before.total, outflowsCents: before.outflowsCents });
  expect(await gastosFigures(page)).toEqual(g0);
});
