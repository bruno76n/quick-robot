// Ronda 9 · phase 0: the DOORS. Where each form that this round moves or touches is opened today (phase B: Filamentos and Insumos are sections of Materiales).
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

/** Materiales › Insumos › the supply's drawer › Ajustar existencias. */
export async function openAdjustSupply(page: Page, base: string, supplyName: string): Promise<Locator> {
  await page.goto(`${base}/materiales?tab=insumos`);
  await page.getByTestId('supply-card').filter({ hasText: supplyName }).click();
  await drawer(page).getByRole('button', { name: 'Ajustar existencias' }).click();
  return dialog(page);
}

/** Materiales › Insumos › Recalcular lo gastado. */
export async function openRecalc(page: Page, base: string): Promise<Locator> {
  await page.goto(`${base}/materiales?tab=insumos`);
  await page.getByTestId('recalc-open').click();
  return dialog(page);
}

/** Materiales › Insumos › the supply's drawer › Dividir un insumo. */
export async function openSplit(page: Page, base: string, supplyId: string): Promise<Locator> {
  await page.goto(`${base}/materiales?tab=insumos&i=${supplyId}`);
  await page.getByTestId('split-supply').click();
  return dialog(page);
}

/** Pedido › Insumos gastados › Corregir lo gastado. */
export async function openFixSpent(page: Page, base: string, orderId: string): Promise<Locator> {
  await page.goto(`${base}/pedidos/pedido?id=${orderId}`);
  await page.getByTestId('fix-spent').click();
  return dialog(page);
}

/** Ajustes › Correcciones: the history rows (each has «Deshacer»). */
export async function openCorrections(page: Page, base: string): Promise<Locator> {
  await page.goto(`${base}/ajustes`);
  const rows = page.getByTestId('correction-row');
  await expect(rows.first()).toBeVisible();
  return rows;
}

/** Impresoras › «Terminó este trabajo» of the first job of the first printer that has one. */
export async function openFinishJob(page: Page, base: string): Promise<Locator> {
  await page.goto(`${base}/impresoras`);
  await settled(page);
  return page.getByTestId('queue-finish').first();
}

/** What the first two questions of Registrar impresión say, whatever the screen calls them. */
export type PrintKind =
  | { what: 'piece'; why: 'stock' | 'order' | 'test'; result: 'ok' | 'fail' }
  | { what: 'other'; type: 'test' | 'waste' | 'fail' };

/** Producción › Registrar impresión, with the questions answered (today: three radio groups; phase D: two questions). */
export async function openRegisterPrint(page: Page, base: string, kind: PrintKind): Promise<Locator> {
  await page.goto(`${base}/produccion`);
  await page.getByRole('button', { name: 'Registrar impresión' }).first().click();
  const dlg = dialog(page);
  if (kind.what === 'other') {
    await dlg.getByRole('radio', { name: 'Sin pieza' }).check();
    await dlg.getByRole('radio', { name: { test: 'Prueba', waste: 'Desperdicio', fail: 'Fallo' }[kind.type], exact: true }).check();
    return dlg;
  }
  await dlg.getByRole('radio', { name: { stock: 'Para existencias', order: 'Pedido', test: 'Prueba de material' }[kind.why], exact: true }).check();
  if (kind.why !== 'order') await dlg.getByRole('radio', { name: kind.result === 'ok' ? 'Correcta' : 'Fallida', exact: true }).check();
  else await expect(dlg.getByRole('radio', { name: 'Fallida' })).toBeChecked(); // for an order the result is always «Fallida» today
  return dlg;
}

/** Gastos › Registrar gasto (today) / Nuevo gasto. */
export async function openNewExpense(page: Page, base: string): Promise<Locator> {
  await page.goto(`${base}/gastos`);
  await page.getByRole('button', { name: 'Registrar gasto' }).click();
  return dialog(page);
}
