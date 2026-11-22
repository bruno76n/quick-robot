// Ronda 9 · phase 0: the DOORS. Where each form that this round moves or touches is opened today (phase B: Filamentos and Insumos are sections of Materiales;
// phase C: the corrections are the entries of «Cuadrar ▾» in Insumos).
// Phases B (Materiales), C (Cuadrar) and D (Producción, Registrar impresión) change only the function of the form they move;
// the specs ronda9-bodies and ronda9-shots call these and nothing else knows where a form lives.
import { expect, type Locator, type Page } from '@playwright/test';

const dialog = (page: Page) => page.getByRole('dialog');
const drawer = (page: Page) => page.getByRole('complementary', { name: 'Detalle' });
const settled = async (page: Page) => { await page.waitForLoadState('networkidle'); };

/** Materiales › Filamentos › Agregar rollo (the header button). */
export async function openAddSpool(page: Page, base: string): Promise<Locator> {
  await page.goto(`${base}/materiales?tab=filamentos`);
  await page.getByRole('button', { name: 'Agregar rollo' }).first().click();
  return dialog(page);
}

/** Materiales › Insumos › the supply's drawer › Registrar compra. */
export async function openBuySupply(page: Page, base: string, supplyName: string): Promise<Locator> {
  await page.goto(`${base}/materiales?tab=insumos`);
  await page.getByTestId('supply-card').filter({ hasText: supplyName }).click();
  await drawer(page).getByRole('button', { name: 'Registrar compra' }).click();
  return dialog(page);
}

/** The five entries of «Cuadrar ▾», by the name they have in the menu. */
export type CuadrarEntry = 'Contar lo que hay' | 'Los pedidos ya hechos gastaron otra cosa' | 'Un paquete traía piezas distintas' | 'Corregir un pedido' | 'Historial de correcciones';

/** Materiales › Insumos › Cuadrar ▾ › `entry`. It waits for the screen to be up before touching the menu (a click before hydration is lost). */
export async function openCuadrar(page: Page, base: string, entry: CuadrarEntry, path = '/materiales?tab=insumos'): Promise<Locator> {
  await page.goto(`${base}${path}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Materiales' })).toBeVisible();
  await page.getByRole('button', { name: 'Cuadrar' }).click();
  await page.getByRole('menuitem', { name: new RegExp(`^${entry}`) }).click();
  return dialog(page);
}

/** The picker that asks for one thing first (an insumo, a pedido): chooses it by value and goes on with «Siguiente». */
async function pickThenNext(dlg: Locator, name: 'insumo' | 'pedido', value: string) {
  await dlg.locator(`select[name=${name}]`).selectOption(value);
  await dlg.getByRole('button', { name: 'Siguiente' }).click();
}

/** Materiales › Insumos › Cuadrar ▾ › Contar lo que hay › the supply (by name) › «Ajustar existencias». */
export async function openAdjustSupply(page: Page, base: string, supplyName: string): Promise<Locator> {
  const dlg = await openCuadrar(page, base, 'Contar lo que hay');
  await dlg.locator('select[name=insumo]').selectOption({ label: supplyName });
  await dlg.getByRole('button', { name: 'Siguiente' }).click();
  await expect(dlg.getByRole('heading', { name: 'Ajustar existencias' })).toBeVisible();
  return dlg;
}

/** Materiales › Insumos › Cuadrar ▾ › Los pedidos ya hechos gastaron otra cosa (Recalcular lo gastado). */
export async function openRecalc(page: Page, base: string): Promise<Locator> {
  return openCuadrar(page, base, 'Los pedidos ya hechos gastaron otra cosa');
}

/** Materiales › Insumos › Cuadrar ▾ › Un paquete traía piezas distintas › the supply › «Dividir un insumo» (step 1). */
export async function openSplit(page: Page, base: string, supplyId: string): Promise<Locator> {
  const dlg = await openCuadrar(page, base, 'Un paquete traía piezas distintas');
  await pickThenNext(dlg, 'insumo', supplyId);
  await expect(dlg.locator('input[name=parte-0]')).toBeVisible();
  return dlg;
}

/** Cuadrar ▾ › Corregir un pedido › the order › «Corregir lo gastado» (also opens from the order: Pedido › Insumos gastados). */
export async function openFixSpent(page: Page, base: string, orderId: string): Promise<Locator> {
  const dlg = await openCuadrar(page, base, 'Corregir un pedido');
  await pickThenNext(dlg, 'pedido', orderId);
  await expect(dlg.getByRole('heading', { name: 'Corregir lo gastado' })).toBeVisible();
  return dlg;
}

/** Cuadrar ▾ › Historial de correcciones: the history rows (each has «Deshacer»). */
export async function openCorrections(page: Page, base: string): Promise<Locator> {
  await openCuadrar(page, base, 'Historial de correcciones');
  const rows = page.getByTestId('correction-row');
  await expect(rows.first()).toBeVisible();
  return rows;
}

/** Producción › En impresión › «Terminó este trabajo» of the first job of the first printer that has one (phase D: the queue left Impresoras). */
export async function openFinishJob(page: Page, base: string): Promise<Locator> {
  await page.goto(`${base}/produccion`);
  await settled(page);
  return page.getByTestId('queue-finish').first();
}

/** What the first two questions of Registrar impresión say, whatever the screen calls them. */
export type PrintKind =
  | { what: 'piece'; why: 'stock' | 'order' | 'test'; result: 'ok' | 'fail' }
  | { what: 'other'; type: 'test' | 'waste' | 'fail' };

/** Producción › Registrar impresión, with the questions answered (phase D: «¿Qué imprimiste?», then «¿Para qué?» and «¿Cómo salió?»). */
export async function openRegisterPrint(page: Page, base: string, kind: PrintKind): Promise<Locator> {
  await page.goto(`${base}/produccion`);
  await page.getByRole('button', { name: 'Registrar impresión' }).first().click();
  const dlg = dialog(page);
  if (kind.what === 'other') {
    await dlg.getByRole('radio', { name: 'Otra cosa' }).check();
    await dlg.getByRole('radio', { name: { test: 'Prueba', waste: 'Desperdicio', fail: 'Fallo' }[kind.type], exact: true }).check();
    return dlg;
  }
  await dlg.getByRole('radio', { name: { stock: 'Existencias', order: 'Pedido', test: 'Prueba' }[kind.why], exact: true }).check();
  if (kind.why !== 'order') await dlg.getByRole('radio', { name: kind.result === 'ok' ? 'Bien' : 'Falló', exact: true }).check();
  else await expect(dlg.getByRole('radio', { name: 'Falló' })).toBeChecked(); // for an order the result is always «Falló» today
  return dlg;
}

/** Gastos › Registrar gasto (today) / Nuevo gasto. */
export async function openNewExpense(page: Page, base: string): Promise<Locator> {
  await page.goto(`${base}/gastos`);
  await page.getByRole('button', { name: 'Registrar gasto' }).click();
  return dialog(page);
}
