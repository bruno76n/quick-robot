// Ronda 9 · phase 0 (docs/mejoras/ronda-9.md §6.1, «Cuerpos de las operaciones»): drives every form this round moves or touches
// through its OLD door and records the writes it sends (method, path, body; ids as <id1>, <id2>, timestamps hidden, keys sorted).
// Each form is compared with docs/mejoras/medidas-ronda9/cuerpos-base.json: the same method, the same route and the same body.
//   R9_WRITE_BASE=1           writes the baseline instead of comparing
//   R9_PHASE=B R9_WHEN=antes  also writes docs/mejoras/medidas-ronda9/B-antes/cuerpos.json
// The doors live in support/ronda9-doors.ts: a phase that moves a form changes the door, never the body it expects.
import { expect, test } from './support/test';
import type { Locator, Page } from '@playwright/test';
import { startServer, type LocalServer } from './support/server';
import { createOrder, seed } from './support/order-helpers';
import { bodiesDiff, deliveredWithSupply, recordWrites, saveBodies, type RecordedForms } from './support/ronda9';
import {
  openAddSpool, openAdjustSupply, openBuySupply, openCorrections, openFinishJob, openFixSpent, openNewExpense, openRecalc, openRegisterPrint, openSplit,
  type PrintKind,
} from './support/ronda9-doors';

let server: LocalServer;
const forms: RecordedForms = {};
const FORMS = [
  'add-spool', 'buy-supply', 'adjust-supply-count', 'recalc-spent', 'fix-order-spent', 'undo-correction', 'split-supply', 'split-supply-correct-cost', 'finish-job',
  'print-piece-stock-ok', 'print-piece-stock-fail', 'print-piece-order-fail', 'print-piece-test-ok', 'print-piece-test-fail', 'print-other-test', 'print-other-waste', 'print-other-fail',
  'new-expense', 'new-expense-monthly',
];
test.beforeAll(async () => { server = await startServer(); });
test.afterAll(async () => {
  await server.stop();
  if (FORMS.every((f) => forms[f])) saveBodies(Object.fromEntries(FORMS.map((f) => [f, forms[f]!])));
});
test.describe.configure({ mode: 'serial' });
test.setTimeout(60_000);

/** Clicks `submit`, waits for the toast and keeps what the click wrote under `form`; fails when it is not the baseline's. */
async function sent(page: Page, form: string, submit: Locator, toast: string | RegExp) {
  const rec = recordWrites(page);
  rec.begin();
  await submit.click();
  await expect(page.locator('.toast[role=status]')).toContainText(toast);
  forms[form] = rec.end();
  expect(forms[form]!.length, `${form}: nothing was written`).toBeGreaterThan(0);
  const diff = bodiesDiff(form, forms[form]!);
  expect(diff, `${form}: the request is not the baseline's\n${diff}`).toBe('');
}

test('add-spool: Filamentos › Agregar rollo (two new spools of PLA Negro)', async ({ page }) => {
  const dlg = await openAddSpool(page, server.url);
  await dlg.locator('select[name=material]').selectOption('PLA');
  await dlg.locator('select[name=color]').selectOption('Negro');
  await dlg.locator('input[name=cantidad]').fill('2');
  await dlg.locator('input[name=costo]').fill('360');
  await dlg.locator('input[name=envio]').fill('10');
  await sent(page, 'add-spool', dlg.getByRole('button', { name: 'Agregar 2 rollos' }), /Rollos #\d+ y #\d+ agregados a PLA Negro/);
});

test('buy-supply: Insumos › drawer › Registrar compra (100 for $150, with a note)', async ({ page }) => {
  const dlg = await openBuySupply(page, server.url, 'Argolla de llavero');
  await dlg.locator('input[name=n]').fill('100');
  await dlg.locator('input[name=tot]').fill('150');
  await dlg.locator('input[name=nota]').fill('Compra de prueba');
  await sent(page, 'buy-supply', dlg.getByRole('button', { name: 'Registrar', exact: true }), 'Compra registrada');
});

test('adjust-supply-count: Insumos › drawer › Ajustar existencias (counted 13, reason «Conteo físico»)', async ({ page }) => {
  const dlg = await openAdjustSupply(page, server.url, 'Imán de base');
  await dlg.locator('input[name=n]').fill('13');
  await dlg.getByTestId('reason-count').click();
  await dlg.locator('input[name=nota]').fill('Conteo del taller');
  await sent(page, 'adjust-supply-count', dlg.getByRole('button', { name: 'Guardar ajuste' }), 'Movimiento');
});

test('recalc-spent: Insumos › Recalcular lo gastado (everything that does not match, applied)', async ({ page }) => {
  const dlg = await openRecalc(page, server.url);
  await expect(dlg.getByRole('heading', { name: 'Recalcular lo gastado' })).toBeVisible();
  await sent(page, 'recalc-spent', dlg.getByRole('button', { name: /^Aplicar a \d+ insumos?$/ }), 'Recalculado');
});

test('fix-order-spent and undo-correction: a delivered order, Corregir lo gastado, then Cuadrar › Historial › Deshacer', async ({ page, request }) => {
  const s = await seed(request, server.url);
  const { supply, order } = await deliveredWithSupply(request, server.url, s, 'A');
  const dlg = await openFixSpent(page, server.url, order.id);
  await dlg.locator(`input[name="real-${supply.id}"]`).fill('20');
  await dlg.locator('select[name=razon]').selectOption('count');
  await expect(dlg.getByTestId('consumption-effect')).toContainText('−$', { timeout: 15_000 });
  await sent(page, 'fix-order-spent', dlg.getByRole('button', { name: 'Guardar corrección' }), 'Corrección aplicada');
  const rows = await openCorrections(page, server.url);
  await sent(page, 'undo-correction', rows.filter({ hasText: `Corregir lo gastado · Pedido #${order.number}` }).getByTestId('undo-correction'), 'Corrección deshecha');
});

test('split-supply: Dividir un insumo, the cost box off (the default) and on', async ({ page, request }) => {
  const s = await seed(request, server.url);
  for (const costOn of [false, true]) {
    const { supply, order } = await deliveredWithSupply(request, server.url, s, costOn ? 'C' : 'B');
    const dlg = await openSplit(page, server.url, supply.id);
    const parts = costOn ? ['Anillo', 'Eslabón'] : ['Argolla', 'Cadena'];
    await dlg.locator('input[name=parte-0]').fill(parts[0]!); await dlg.locator('input[name=cantidad-0]').fill('60'); await dlg.locator('input[name=costo-0]').fill('0.50');
    await dlg.locator('input[name=parte-1]').fill(parts[1]!); await dlg.locator('input[name=cantidad-1]').fill('40'); await dlg.locator('input[name=costo-1]').fill('0.50');
    await dlg.getByRole('button', { name: 'Siguiente' }).click();
    await expect(dlg.getByTestId('split-item')).toContainText(`Pedido #${order.number}`);
    await dlg.locator('input[name^="g-"][name$="-0"]').fill('4');
    await dlg.locator('input[name^="g-"][name$="-1"]').fill('6');
    await dlg.getByRole('button', { name: 'Siguiente' }).click();
    await expect(dlg.getByText('Se aplica todo junto')).toBeVisible();
    if (costOn) await dlg.getByTestId('split-correct-cost').check();
    await sent(page, costOn ? 'split-supply-correct-cost' : 'split-supply', dlg.getByRole('button', { name: 'Aplicar corrección' }), 'Corrección aplicada');
  }
});

test('finish-job: Impresoras › Terminó este trabajo (the first job of the queue)', async ({ page }) => {
  const finish = await openFinishJob(page, server.url);
  await sent(page, 'finish-job', finish, /terminó|Trabajo terminado/);
});

/** Registrar impresión: the questions answered through the door, the rest typed here, then the dialog's own button. */
async function printRun(page: Page, form: string, kind: PrintKind, fill: (dlg: Locator) => Promise<void>) {
  const dlg = await openRegisterPrint(page, server.url, kind);
  await fill(dlg);
  await expect(dlg.getByTestId('spool-use').first()).toBeVisible(); // the piece's recipe has loaded: until then the dialog ignores the button
  await sent(page, form, dlg.getByRole('button', { name: 'Registrar impresión' }), /registrad[ao]/);
}
const piece = (name: string, qty: string) => async (dlg: Locator) => { await dlg.locator('select[name=prod]').selectOption({ label: name }); await dlg.locator('input[name=cant]').fill(qty); };
const materialTest = async (dlg: Locator) => { await dlg.locator('input[name=texto]').fill('Torre de temperatura'); await dlg.locator('input[name=gt]').fill('40'); await dlg.locator('input[name=horas]').fill('1.5'); };
const noPiece = (name: string, grams: string, hours: string) => async (dlg: Locator) => { await dlg.locator('input[name=np-nombre]').fill(name); await dlg.locator('input[name=np-gramos-0]').fill(grams); await dlg.locator('input[name=np-horas]').fill(hours); };

test('print-piece-stock-ok: one piece · Existencias · Bien', async ({ page }) => {
  await printRun(page, 'print-piece-stock-ok', { what: 'piece', why: 'stock', result: 'ok' }, piece('Hulk · puño', '3'));
});

test('print-piece-stock-fail: one piece · Existencias · Falló', async ({ page }) => {
  await printRun(page, 'print-piece-stock-fail', { what: 'piece', why: 'stock', result: 'fail' }, piece('Hulk · puño', '2'));
});

test('print-piece-order-fail: one piece · Pedido · Falló, charged to an open order (Bien is not offered for an order today)', async ({ page, request }) => {
  const s = await seed(request, server.url);
  const order = await createOrder(request, server.url, s, { accepted: false, items: [{ name: 'Servilletero con logo', qty: 1 }] });
  await printRun(page, 'print-piece-order-fail', { what: 'piece', why: 'order', result: 'fail' }, async (dlg) => {
    await piece('Servilletero con logo', '1')(dlg);
    await expect(dlg.getByRole('radio', { name: 'Correcta' })).toBeDisabled();
    await dlg.getByTestId('order-pick').getByText(`#${order.number}`).click();
  });
});

test('print-piece-test-ok: Prueba de material · Bien', async ({ page }) => {
  await printRun(page, 'print-piece-test-ok', { what: 'piece', why: 'test', result: 'ok' }, materialTest);
});

test('print-piece-test-fail: Prueba de material · Falló', async ({ page }) => {
  await printRun(page, 'print-piece-test-fail', { what: 'piece', why: 'test', result: 'fail' }, materialTest);
});

test('print-other-*: Sin pieza · Prueba, Desperdicio and Fallo', async ({ page }) => {
  await printRun(page, 'print-other-test', { what: 'other', type: 'test' }, noPiece('Llavero robot, prueba en blanco', '18', '1.5'));
  await printRun(page, 'print-other-waste', { what: 'other', type: 'waste' }, noPiece('Soporte que se desperdició', '25', '0.5'));
  await printRun(page, 'print-other-fail', { what: 'other', type: 'fail' }, noPiece('Placa que se despegó', '60', '2'));
});

async function newExpense(page: Page, form: string, concept: string, category: string, amount: string, monthly: boolean) {
  const dlg = await openNewExpense(page, server.url);
  await dlg.locator('input[name=concepto]').fill(concept);
  await dlg.locator('select[name=cat]').selectOption(category);
  await dlg.locator('input[name=monto]').fill(amount);
  if (monthly) await dlg.locator('input[name=rec]').check();
  await sent(page, form, dlg.getByRole('button', { name: 'Guardar' }), 'Gasto guardado');
}

test('new-expense: Gastos › Registrar gasto, once and every month', async ({ page }) => {
  await newExpense(page, 'new-expense', 'Lija y pegamento', 'Herramientas', '180', false);
  await newExpense(page, 'new-expense-monthly', 'Suscripción del laminador', 'Servicios', '250', true);
  expect(Object.keys(forms)).toEqual(expect.arrayContaining(FORMS));
});
