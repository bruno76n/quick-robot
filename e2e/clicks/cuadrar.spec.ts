// Click measurement · Insumos › Cuadrar ▾ (ronda-9 §6.1 and §2.3), at 1440 with the development seed: the clicks to reach each of the five
// corrections from the screen of Insumos (a native select costs 2: open and choose). The drawer of a supply still reaches «Ajustar existencias»
// and «Dividir un insumo» in 2 clicks, and «Corregir lo gastado» still opens from the order.
import { expect, test } from '../support/test';
import { startServer, type LocalServer } from '../support/server';
import { seed } from '../support/order-helpers';
import { deliveredWithSupply } from '../support/ronda9';
import { BUDGET } from './budget';
import { countedPage, type CountedPage } from './counted';

let server: LocalServer;
test.beforeAll(async () => { server = await startServer(); });
test.afterAll(async () => { await server.stop(); });

/** Insumos with the menu open on the entry `name` (2 clicks: the button and the entry). */
async function entry(c: CountedPage, name: RegExp) {
  await c.start(`${server.url}/materiales?tab=insumos`);
  await c.page.getByRole('button', { name: 'Cuadrar' }).click();
  await c.page.getByRole('menuitem', { name }).click();
  return c.page.getByRole('dialog');
}

test('contar lo que hay: Cuadrar, the entry, the supply, Siguiente', async ({ page }) => {
  const c = await countedPage(page);
  const dlg = await entry(c, /^Contar lo que hay/);
  await dlg.locator('select[name=insumo]').selectOption({ label: 'Imán de base' });
  await dlg.getByRole('button', { name: 'Siguiente' }).click();
  await expect(dlg.getByRole('heading', { name: 'Ajustar existencias' })).toBeVisible();
  await c.expectBudget(BUDGET.cuadrarCount);
});

test('los pedidos ya hechos gastaron otra cosa: Cuadrar, the entry', async ({ page }) => {
  const c = await countedPage(page);
  const dlg = await entry(c, /^Los pedidos ya hechos gastaron otra cosa/);
  await expect(dlg.getByRole('heading', { name: 'Recalcular lo gastado' })).toBeVisible();
  await c.expectBudget(BUDGET.cuadrarRecalc);
});

test('un paquete traía piezas distintas: Cuadrar, the entry, the supply, Siguiente', async ({ page, request }) => {
  const { supply } = await deliveredWithSupply(request, server.url, await seed(request, server.url), 'Clics');
  const c = await countedPage(page);
  const dlg = await entry(c, /^Un paquete traía piezas distintas/);
  await dlg.locator('select[name=insumo]').selectOption(supply.id);
  await dlg.getByRole('button', { name: 'Siguiente' }).click();
  await expect(dlg.locator('input[name=parte-0]')).toBeVisible();
  await c.expectBudget(BUDGET.cuadrarSplit);
});

test('corregir un pedido: Cuadrar, the entry, the order, Siguiente', async ({ page, request }) => {
  const { order } = await deliveredWithSupply(request, server.url, await seed(request, server.url), 'Pedido clics');
  const c = await countedPage(page);
  const dlg = await entry(c, /^Corregir un pedido/);
  await dlg.locator('select[name=pedido]').selectOption(order.id);
  await dlg.getByRole('button', { name: 'Siguiente' }).click();
  await expect(dlg.getByRole('heading', { name: 'Corregir lo gastado' })).toBeVisible();
  await c.expectBudget(BUDGET.cuadrarOrder);
});

test('historial de correcciones: Cuadrar, the entry', async ({ page }) => {
  const c = await countedPage(page);
  const dlg = await entry(c, /^Historial de correcciones/);
  await expect(dlg.getByRole('heading', { name: 'Historial de correcciones' })).toBeVisible();
  await c.expectBudget(BUDGET.cuadrarHistory);
});
