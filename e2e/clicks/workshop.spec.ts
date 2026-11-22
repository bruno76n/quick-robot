// Click measurement · Existencias, Producción, Filamentos, Insumos and Compras (mejoras/ronda-2.md §11.2), at 1440
// with the development seed.
import { expect, test, type Page } from '../support/test';
import { startServer, type LocalServer } from '../support/server';
import { BUDGET } from './budget';
import { countedPage } from './counted';

let server: LocalServer;
test.beforeAll(async () => { server = await startServer(); });
test.afterAll(async () => { await server.stop(); });

const status = (page: Page) => page.locator('.toast[role=status]');
const stockRow = (page: Page, name: string) => page.getByTestId('stock-row').filter({ has: page.getByText(name, { exact: true }) });
const drawer = (page: Page) => page.getByRole('complementary', { name: 'Detalle' });

test('registrar impresión from Existencias (choose the piece, quantity 3)', async ({ page }) => {
  const c = await countedPage(page);
  await c.start(`${server.url}/existencias`);
  await page.getByRole('button', { name: 'Registrar impresión' }).first().click();
  const dlg = page.getByRole('dialog');
  await dlg.locator('select[name=prod]').selectOption({ label: 'Hulk · puño' });
  await c.fill(dlg.locator('input[name=cant]'), '3');
  await expect(dlg.getByTestId('spool-use').first()).toBeVisible();
  await dlg.getByRole('button', { name: 'Registrar impresión' }).click();
  await expect(status(page)).toContainText('Se sumaron 3 piezas a Existencias.');
  await c.expectBudget(BUDGET.printRun);
});

test('registrar impresión from the drawer of a piece (the piece comes chosen)', async ({ page }) => {
  const c = await countedPage(page);
  await c.start(`${server.url}/existencias`);
  await stockRow(page, 'Soporte de celular PETG').click();
  await drawer(page).getByRole('button', { name: 'Registrar impresión' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByTestId('spool-use').first()).toBeVisible();
  await expect(dlg.locator('input[name=cant]')).toBeFocused(); // T1: the dialog focuses the marked field
  await c.fill(dlg.locator('input[name=cant]'), '2');
  await dlg.getByRole('button', { name: 'Registrar impresión' }).click();
  await expect(status(page)).toContainText('Se sumaron 2 piezas a Existencias.');
  await c.expectBudget(BUDGET.printRunFromPiece);
});

test('ajustar existencias (one damaged piece, with a note)', async ({ page }) => {
  const c = await countedPage(page);
  await c.start(`${server.url}/existencias`);
  await stockRow(page, 'Llavero con nombre').click();
  await drawer(page).getByRole('button', { name: 'Ajustar' }).click();
  const dlg = page.getByRole('dialog');
  // D8: the four reasons at sight; one tap. The focus is on the quantity (T1), already 1.
  await expect(dlg.getByRole('radiogroup', { name: 'Motivo' }).getByRole('radio')).toHaveCount(4);
  await expect(dlg.locator('input[name=n]')).toBeFocused();
  await dlg.getByRole('radio', { name: 'Dañada o defectuosa' }).check();
  await c.fill(dlg.locator('input[name=nota]'), 'Se rompió');
  await dlg.getByRole('button', { name: 'Registrar' }).click();
  await expect(status(page)).toContainText('Existencias de Llavero con nombre: total');
  await c.expectBudget(BUDGET.adjustStock);
});

test('llevar existencias a una pieza (initial count 4)', async ({ page }) => {
  const c = await countedPage(page);
  await c.start(`${server.url}/existencias`);
  await page.getByRole('button', { name: 'Llevar existencias de otra pieza' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.locator('select[name=prod]').selectOption({ label: 'Servilletero con logo' });
  await c.fill(dlg.locator('input[name=n]'), '4');
  await dlg.getByRole('button', { name: 'Llevar existencias' }).click();
  await expect(status(page)).toHaveText('Servilletero con logo ahora lleva existencias: total 4.');
  await c.expectBudget(BUDGET.enableStock);
});

test('agregar rollo of a filament that exists (from its row)', async ({ page }) => {
  const c = await countedPage(page);
  await c.start(`${server.url}/filamentos`);
  await page.getByTestId('filament-row').filter({ hasText: 'PLA Blanco' }).click();
  await drawer(page).getByRole('button', { name: 'Agregar rollo de PLA Blanco' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.locator('input[name=costo]')).toBeFocused(); // T1: the dialog focuses the marked field
  await c.fill(dlg.locator('input[name=costo]'), '350');
  await dlg.getByRole('button', { name: 'Agregar rollo' }).click();
  await expect(status(page)).toContainText(/Rollo #\d+ agregado a PLA Blanco\./);
  await c.expectBudget(BUDGET.addSpoolExisting);
});

test('agregar rollo from the header (material and color to choose; the brand of its last spool is proposed)', async ({ page }) => {
  const c = await countedPage(page);
  await c.start(`${server.url}/filamentos`);
  await page.getByRole('button', { name: 'Agregar rollo' }).first().click();
  const dlg = page.getByRole('dialog');
  await dlg.locator('select[name=material]').selectOption('PLA');
  await dlg.locator('select[name=color]').selectOption('Negro');
  // D3: PLA Negro exists; its last spool is eSUN, proposed in Marca (still editable).
  await expect(dlg.locator('select[name=marca]')).toHaveValue('eSUN');
  await c.fill(dlg.locator('input[name=costo]'), '380');
  await dlg.getByRole('button', { name: 'Agregar rollo' }).click();
  await expect(status(page)).toContainText(/Rollo #\d+ agregado a PLA Negro\./);
  await c.expectBudget(BUDGET.addSpoolHeader);
});

test('registrar movimiento de filamento (a failure of 25 g)', async ({ page }) => {
  const c = await countedPage(page);
  await c.start(`${server.url}/filamentos`);
  await page.getByTestId('filament-row').filter({ hasText: 'PLA Rojo' }).click();
  await drawer(page).getByRole('button', { name: 'Registrar movimiento' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.locator('select[name=tipo]').selectOption({ index: 1 });
  await c.fill(dlg.locator('input[name=g]'), '25');
  await dlg.getByRole('button', { name: 'Registrar' }).click();
  await expect(status(page)).toHaveText('Movimiento registrado');
  await c.expectBudget(BUDGET.filamentMovement);
});

test('nuevo insumo with its cost, initial stock and supplier', async ({ page }) => {
  const c = await countedPage(page);
  await c.start(`${server.url}/insumos`);
  await page.getByRole('button', { name: 'Nuevo insumo' }).click();
  const dlg = page.getByRole('dialog');
  await c.fill(dlg.locator('input[name=nombre]'), 'Cadena de llavero');
  await c.fill(dlg.locator('input[name=costo]'), '3');
  await c.fill(dlg.locator('input[name=inicial]'), '50');
  await dlg.locator('select[name=prov]').selectOption({ index: 1 });
  await dlg.getByRole('button', { name: 'Guardar' }).click();
  await expect(status(page)).toHaveText('Insumo guardado');
  await c.expectBudget(BUDGET.newSupply);
});

test('registrar compra de un insumo (Insumos: card → drawer → Registrar compra)', async ({ page }) => {
  const c = await countedPage(page);
  await c.start(`${server.url}/insumos`);
  await page.getByTestId('supply-card').filter({ hasText: 'Argolla de llavero' }).click();
  await drawer(page).getByRole('button', { name: 'Registrar compra' }).click();
  const dlg = page.getByRole('dialog');
  await c.fill(dlg.locator('input[name=n]'), '100');
  await c.fill(dlg.locator('input[name=tot]'), '150');
  await dlg.getByRole('button', { name: 'Registrar' }).click();
  await expect(status(page)).toHaveText('Compra registrada');
  await c.expectBudget(BUDGET.supplyPurchase);
});

test('registrar compra from Compras (the purchase opens directly, its drawer behind)', async ({ page }) => {
  const c = await countedPage(page);
  await c.start(`${server.url}/compras`);
  await page.getByTestId('purchase-line').filter({ hasText: 'Caja de regalo' }).getByRole('button', { name: 'Registrar compra' }).click();
  await expect(page).toHaveURL(/\/materiales\?tab=insumos&i=[^&]+&compra=1$/);
  const dlg = page.getByRole('dialog');
  await expect(dlg).toContainText('Caja de regalo');
  await expect(dlg.locator('input[name=n]')).toBeFocused();
  await c.fill(dlg.locator('input[name=n]'), '20');
  await c.fill(dlg.locator('input[name=tot]'), '200');
  await dlg.getByRole('button', { name: 'Registrar' }).click();
  await expect(status(page)).toHaveText('Compra registrada');
  await c.expectBudget(BUDGET.supplyPurchaseFromPurchases);
});

test('usar o ajustar un insumo (use 5)', async ({ page }) => {
  const c = await countedPage(page);
  await c.start(`${server.url}/insumos`);
  await page.getByTestId('supply-card').filter({ hasText: 'Imán de base' }).click();
  await drawer(page).getByRole('button', { name: 'Usar o ajustar' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.locator('input[name=n]')).toBeFocused(); // T1: the dialog focuses the marked field
  await c.fill(dlg.locator('input[name=n]'), '5');
  await dlg.getByRole('button', { name: 'Guardar' }).click();
  await expect(status(page)).toContainText('Movimiento');
  await c.expectBudget(BUDGET.supplyUse);
});

// Ronda 9 · D: registering a failed print of a piece (Producción › Registrar impresión › «Falló»). Measured with the dialog of before (3 clicks) and
// kept: the two questions must not cost more.
test('registrar un fallo de una pieza (Producción)', async ({ page }) => {
  const c = await countedPage(page);
  await c.start(`${server.url}/produccion`);
  await page.getByRole('button', { name: 'Registrar impresión' }).first().click();
  const dlg = page.getByRole('dialog');
  await dlg.locator('input[name=res][value=fallo]').check();
  await expect(dlg.getByTestId('spool-use').first()).toBeVisible();
  await dlg.getByRole('button', { name: 'Registrar impresión' }).click();
  await expect(status(page)).toContainText('No suma piezas porque falló.');
  await c.expectBudget(BUDGET.printFail);
});

// Registering something that is not a piece (a test, waste or a failure with its own name): the first question says «Otra cosa».
test('registrar otra cosa, sin pieza (Producción)', async ({ page }) => {
  const c = await countedPage(page);
  await c.start(`${server.url}/produccion`);
  await page.getByRole('button', { name: 'Registrar impresión' }).first().click();
  const dlg = page.getByRole('dialog');
  await dlg.locator('input[name=que][value=sin-pieza]').check();
  await c.fill(dlg.locator('input[name=np-nombre]'), 'Llavero robot, prueba en blanco');
  await c.fill(dlg.locator('input[name=np-gramos-0]'), '12');
  await dlg.getByRole('button', { name: 'Registrar impresión' }).click();
  await expect(status(page)).toContainText('registrad');
  await c.expectBudget(BUDGET.printOther);
});

// A failed print charged to the order that has the piece (the suggested order is already chosen).
test('registrar un fallo para un pedido (Producción, el pedido sugerido)', async ({ page }) => {
  const c = await countedPage(page);
  await c.start(`${server.url}/produccion`);
  await page.getByRole('button', { name: 'Registrar impresión' }).first().click();
  const dlg = page.getByRole('dialog');
  await dlg.locator('input[name=motivo][value=pedido]').check();
  await expect(dlg.getByTestId('spool-use').first()).toBeVisible();
  await dlg.getByRole('button', { name: 'Registrar impresión' }).click();
  await expect(status(page)).toContainText('No suma piezas porque falló.');
  await c.expectBudget(BUDGET.printFailOrder);
});
