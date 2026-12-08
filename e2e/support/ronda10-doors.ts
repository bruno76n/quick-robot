// Ronda 10 · phase 0: the DOORS of the forms this round touches (docs/mejoras/ronda-10.md §6): armar pedido, aceptar, poner en producción,
// vender de existencias and ajustar existencias de una pieza. Registrar impresión keeps its door in support/ronda9-doors.ts.
// A phase that moves a form changes its function here; the specs ronda10-bodies and ronda10-shots call these and nothing else knows where a form lives.
import { expect, type Locator, type Page } from '@playwright/test';

const dialog = (page: Page) => page.getByRole('dialog');
const drawer = (page: Page) => page.getByRole('complementary', { name: 'Detalle' });

/** Productos › the piece's tile › «Vender»: the builder in sale mode with the piece as its only line. */
export async function openSellFromStock(page: Page, base: string, pieceName: string): Promise<Page> {
  await page.goto(`${base}/productos`);
  await page.getByTestId('product-tile').filter({ hasText: pieceName }).getByRole('button', { name: 'Vender', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nueva venta' })).toBeVisible();
  await expect(page.getByTestId('builder-line')).toHaveCount(1);
  return page;
}

/** Pedidos › Nuevo pedido: the builder in order mode, with the customer chosen and the pieces added (by name, in order). */
export async function openNewOrder(page: Page, base: string, customerName: string, pieces: readonly string[]): Promise<Page> {
  await page.goto(`${base}/armar?modo=pedido`);
  await expect(page.getByRole('heading', { name: 'Nuevo pedido' })).toBeVisible();
  await page.locator('[data-b=cliente]').selectOption({ label: customerName });
  for (const name of pieces) await page.getByTestId('pick-piece').filter({ hasText: name }).first().click();
  await expect(page.getByTestId('builder-line')).toHaveCount(pieces.length);
  return page;
}

/** The order page's main button (Cliente aceptó, Poner en producción, Marcar listo, Entregar): `next-step`. */
export async function openOrderNextStep(page: Page, base: string, orderId: string): Promise<Locator> {
  await page.goto(`${base}/pedidos/pedido?id=${orderId}`);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Pedido #');
  return page.getByTestId('next-step');
}

/** Pedido › «Poner en producción» (the next step of an accepted order with pieces to print): its dialog. */
export async function openStartProduction(page: Page, base: string, orderId: string): Promise<Locator> {
  await (await openOrderNextStep(page, base, orderId)).click();
  const dlg = dialog(page);
  await expect(dlg.getByRole('heading', { name: /^Poner en producción/ })).toBeVisible();
  return dlg;
}

/** Existencias › the piece's row › drawer › «Ajustar»: the dialog «Ajustar existencias · <pieza>». */
export async function openAdjustStock(page: Page, base: string, pieceName: string): Promise<Locator> {
  await page.goto(`${base}/existencias`);
  await page.getByTestId('stock-row').filter({ hasText: pieceName }).first().click();
  await drawer(page).getByRole('button', { name: 'Ajustar', exact: true }).click();
  const dlg = dialog(page);
  await expect(dlg.getByRole('heading', { name: new RegExp(`^Ajustar existencias`) })).toBeVisible();
  return dlg;
}
