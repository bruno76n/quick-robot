// Ronda 9 · phase D (docs/mejoras/ronda-9.md §2.4, §2.5): the queue lives in Producción («Terminó este trabajo», «Sigue:», «Libre»), Impresoras keeps the
// machines and says where the queue is, and «Registrar impresión» asks two questions. The bodies are compared with the baseline in ronda9-bodies.spec.ts;
// here it is what the person sees and what the server keeps: each row of §2.5, a failure charged to an order, and «Cambiar rollo».
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api, createOrder, seed } from './support/order-helpers';
import { openFinishJob, openRegisterPrint, type PrintKind } from './support/ronda9-doors';

let server: LocalServer;
test.beforeAll(async () => { server = await startServer(); });
test.afterAll(async () => { await server.stop(); });
test.setTimeout(120_000);

const status = (page: Page) => page.locator('.toast[role=status]');
const job = (page: Page, printer: string) => page.getByTestId('printer-job').filter({ hasText: printer });

interface Run { name: string; text: string; qty: number; reason: string; result: string; kind: string | null; orderId: string | null; lossCents: number | null }
const runs = (request: Parameters<typeof api>[0]) => api<{ items: Run[] }>(request, server.url, 'GET', '/print-runs?pageSize=200').then((r) => r.items);
const orderStatus = (request: Parameters<typeof api>[0], id: string) => api<{ status: string }>(request, server.url, 'GET', `/orders/${id}`).then((o) => o.status);

test('Producción: each printer shows its job, what follows and «Terminó este trabajo»; the free one says «Libre»', async ({ page, request }) => {
  await page.goto(`${server.url}/produccion`);
  await expect(page.getByRole('heading', { level: 1, name: 'Producción' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'En impresión' })).toBeVisible();
  const p1s = job(page, 'Bambu Lab P1S');
  await expect(p1s).toContainText('3 × Letrero de taquería');
  await expect(p1s.getByRole('link', { name: 'Pedido #3' })).toBeVisible();
  await expect(p1s).toContainText('Tiempo restante:');
  await expect(p1s).toContainText('Sin cola');
  const ender = job(page, 'Ender 3 V3 SE');
  await expect(ender).toContainText('Sigue: 50 × Llavero con nombre, Pedido #4');
  await expect(page.getByTestId('queue-finish')).toHaveCount(2);
  // The page keeps its figures, filters and log.
  await expect(page.getByText('Impresiones', { exact: true })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Filtrar por motivo' })).toBeVisible();
  await expect(page.getByTestId('print-run-row').first()).toBeVisible();

  // A printer with no job: a new one has nothing to do.
  await api(request, server.url, 'POST', '/printers', { name: 'Prusa MK4', costCents: 1800000, lifeHours: 5000, maintenanceCentsPerHour: 0, kw: 0.15 });
  await page.reload();
  const free = job(page, 'Prusa MK4');
  await expect(free).toContainText('Libre');
  await expect(free).toContainText('Sin trabajo ni cola');
  await expect(free.getByRole('button')).toHaveCount(0);
  await expect(page.getByText('2 de 3 impresoras · aquí se termina cada trabajo')).toBeVisible();
});

test('«Terminó este trabajo» in Producción: the next job starts and, with nothing of the order left in any printer, the order is ready', async ({ page, request }) => {
  const order = (await api<{ items: { id: string; number: number }[] }>(request, server.url, 'GET', '/orders?pageSize=200')).items.find((o) => o.number === 3)!;
  expect(await orderStatus(request, order.id)).toBe('in_production');
  const finish = await openFinishJob(page, server.url);
  await expect(page.getByRole('heading', { name: 'En impresión' })).toBeVisible();
  // Bambu Lab P1S has the Letrero of #3 and nothing behind it: the Servilletero of #3 still prints on the Ender, so the order is not ready yet.
  await expect(finish).toBeVisible();
  await job(page, 'Bambu Lab P1S').getByTestId('queue-finish').click();
  await expect(status(page)).toHaveText('Trabajo terminado. El pedido #3 aún tiene trabajos en Ender 3 V3 SE.'); // the warning of always replaces «terminó»
  await expect(job(page, 'Bambu Lab P1S')).toContainText('Libre');
  expect(await orderStatus(request, order.id)).toBe('in_production');
  // The last job of #3: the order is ready and the Ender starts the next one, the Llavero of #4.
  await job(page, 'Ender 3 V3 SE').getByTestId('queue-finish').click();
  await expect(status(page)).toHaveText('Ender 3 V3 SE terminó: 10 × Servilletero con logo. Pedido #3 listo para entregar. En impresión: 50 × Llavero con nombre.');
  expect(await orderStatus(request, order.id)).toBe('ready');
  await expect(job(page, 'Ender 3 V3 SE')).toContainText('50 × Llavero con nombre');
  await expect(job(page, 'Ender 3 V3 SE')).toContainText('Sin cola');
});

test('Impresoras keeps the machines, has no job and no queue, and says where they are', async ({ page }) => {
  await page.goto(`${server.url}/impresoras`);
  const cards = page.getByTestId('printer-card');
  await expect(cards.first()).toBeVisible();
  for (const card of await cards.all()) {
    await expect(card.getByText('Mantenimiento', { exact: true })).toBeVisible();
    await expect(card.getByText('Inversión recuperada')).toBeVisible();
    await expect(card.getByText('Costo por hora')).toBeVisible();
    await expect(card.getByText('Su trabajo y su cola están en Producción.')).toBeVisible();
  }
  await expect(page.getByTestId('queue-finish')).toHaveCount(0);
  await expect(page.getByText('Terminó este trabajo')).toHaveCount(0);
  await expect(page.getByText('Imprimiendo ahora')).toHaveCount(0);
  await expect(page.getByText('Cola vacía.')).toHaveCount(0);
  await cards.first().getByRole('link', { name: 'Producción' }).click();
  await expect(page).toHaveURL(/\/produccion$/);
  await expect(page.getByRole('heading', { name: 'En impresión' })).toBeVisible();
});

/** Fills what the questions left open, then sends. The recipe of the piece must have loaded before (the dialog ignores the button until then). */
async function register(page: Page, kind: PrintKind, fill: (dlg: Locator) => Promise<void>) {
  const dlg = await openRegisterPrint(page, server.url, kind);
  await fill(dlg);
  await expect(dlg.getByTestId('spool-use').first()).toBeVisible();
  await dlg.getByRole('button', { name: 'Registrar placa' }).click();
  await expect(status(page)).toContainText(/registrad[ao]/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
}
const piece = (name: string, qty: string) => async (dlg: Locator) => { await dlg.locator('select[name=prod]').selectOption({ label: name }); await dlg.locator('input[name=cant]').fill(qty); };
const test_ = (text: string) => async (dlg: Locator) => { await dlg.locator('input[name=texto]').fill(text); await dlg.locator('input[name=gt]').fill('40'); await dlg.locator('input[name=horas]').fill('1.5'); };
const other = (name: string) => async (dlg: Locator) => { await dlg.locator('input[name=np-nombre]').fill(name); await dlg.locator('input[name=np-gramos-0]').fill('18'); await dlg.locator('input[name=np-horas]').fill('1.5'); };

test('every answer of «¿Qué imprimiste?», «¿Para qué?» and «¿Cómo salió?» registers what it says, and Producción lists it', async ({ page, request }) => {
  const s = await seed(request, server.url);
  const open = await createOrder(request, server.url, s, { accepted: false, items: [{ name: 'Servilletero con logo', qty: 1 }] });

  await register(page, { what: 'piece', why: 'stock', result: 'ok' }, piece('Hulk · puño', '2'));
  await expect(status(page)).toContainText('Se sumaron 2 piezas a Existencias.');
  await register(page, { what: 'piece', why: 'stock', result: 'fail' }, piece('Llavero con nombre', '3'));
  await expect(status(page)).toContainText('No suma piezas porque falló.');
  await register(page, { what: 'piece', why: 'order', result: 'fail' }, async (dlg) => {
    await piece('Servilletero con logo', '1')(dlg);
    await dlg.getByTestId('order-pick').getByText(`#${open.number}`).click();
  });
  await register(page, { what: 'piece', why: 'test', result: 'ok' }, test_('Torre bien'));
  await register(page, { what: 'piece', why: 'test', result: 'fail' }, test_('Torre mal'));
  await register(page, { what: 'other', type: 'test' }, other('Otra prueba'));
  await register(page, { what: 'other', type: 'waste' }, other('Otro desperdicio'));
  await register(page, { what: 'other', type: 'fail' }, other('Otro fallo'));

  const all = await runs(request);
  const mine = (f: (r: Run) => boolean) => all.find(f)!;
  expect(mine((r) => r.name === 'Hulk · puño' && r.qty === 2)).toMatchObject({ reason: 'stock', result: 'ok', kind: null, orderId: null, lossCents: null });
  expect(mine((r) => r.name === 'Llavero con nombre' && r.qty === 3)).toMatchObject({ reason: 'stock', result: 'fail', orderId: null });
  expect(mine((r) => r.name === 'Llavero con nombre' && r.qty === 3).lossCents).toBeGreaterThan(0);
  expect(mine((r) => r.orderId === open.id)).toMatchObject({ name: 'Servilletero con logo', reason: 'order', result: 'fail' });
  expect(mine((r) => r.text === 'Torre bien')).toMatchObject({ reason: 'test', result: 'ok', kind: null });
  expect(mine((r) => r.text === 'Torre mal')).toMatchObject({ reason: 'test', result: 'fail', kind: null });
  for (const [text, kind] of [['Otra prueba', 'test'], ['Otro desperdicio', 'waste'], ['Otro fallo', 'fail']] as const) {
    expect(mine((r) => r.text === text), text).toMatchObject({ kind, result: 'fail', reason: 'test', orderId: null });
  }

  await page.goto(`${server.url}/produccion`);
  const row = (text: string) => page.getByTestId('print-run-row').filter({ hasText: text });
  await expect(row('2 × Hulk · puño')).toContainText('Para existencias');
  await expect(row('2 × Hulk · puño')).toContainText('Correcta');
  await expect(row('3 × Llavero con nombre')).toContainText('Fallida');
  await expect(row('Servilletero con logo').filter({ hasText: `Pedido #${open.number}` })).toContainText('Fallida');
  await expect(row('Torre bien')).toContainText('Correcta');
  await expect(row('Torre mal')).toContainText('Fallida');
  // Without a piece and without an order the row offers «Ligar a un pedido»; the type (Prueba · Desperdicio · Fallo) is in the saved run (above).
  for (const text of ['Otra prueba', 'Otro desperdicio', 'Otro fallo']) {
    await expect(row(text)).toContainText('Sin pedido · Ligar a un pedido');
    await expect(row(text)).toContainText('Fallida');
  }
});

test('«Se carga a»: a failure under Existencias charged to an open order lands on that order (it is «Ligar a un pedido»)', async ({ page, request }) => {
  const s = await seed(request, server.url);
  const order = await createOrder(request, server.url, s, { accepted: false, items: [{ name: 'Letrero de taquería', qty: 1 }] });
  const before = await api<{ failures: unknown[] }>(request, server.url, 'GET', `/orders/${order.id}`);
  expect(before.failures).toHaveLength(0);

  const dlg = await openRegisterPrint(page, server.url, { what: 'piece', why: 'stock', result: 'fail' });
  await dlg.locator('select[name=prod]').selectOption({ label: 'Letrero de taquería' });
  await expect(dlg.getByTestId('spool-use').first()).toBeVisible();
  // Until an order is chosen the failure is loose.
  await expect(dlg.getByText('Se carga a', { exact: true })).toBeVisible();
  await expect(dlg.getByTestId('failure-effect')).toContainText('Sin pedido: la pérdida de');
  await dlg.getByTestId('order-pick').getByText(`#${order.number}`).click();
  await expect(dlg.getByTestId('failure-effect')).toContainText(`Va al pedido #${order.number}: su reserva por fallos`);
  await dlg.getByRole('button', { name: 'Registrar placa' }).click();
  await expect(status(page)).toContainText('Impresión registrada');

  const run = (await runs(request)).find((r) => r.orderId === order.id)!;
  expect(run).toMatchObject({ name: 'Letrero de taquería', reason: 'order', result: 'fail' });
  const after = await api<{ failures: { lossCents: number }[] }>(request, server.url, 'GET', `/orders/${order.id}`);
  expect(after.failures).toHaveLength(1);
  expect(after.failures[0]!.lossCents).toBe(run.lossCents);
  await page.goto(`${server.url}/pedidos/pedido?id=${order.id}`);
  await expect(page.getByTestId('order-failure-row')).toContainText('Fallos de impresión (1)');
});

test('grams with the two decimals of the slicer are saved with one, and a notice shows in front of the dialog', async ({ page, request }) => {
  const s = await seed(request, server.url);
  const order = await createOrder(request, server.url, s, { accepted: false, items: [{ name: 'Letrero de taquería', qty: 1 }] });
  const dlg = await openRegisterPrint(page, server.url, { what: 'piece', why: 'order', result: 'fail' });
  await dlg.locator('select[name=prod]').selectOption({ label: 'Letrero de taquería' });
  await dlg.getByTestId('order-pick').getByText(`#${order.number}`).click();
  await dlg.getByRole('textbox', { name: /^Gramos usados de/ }).first().fill('12.37');
  // A rejected field: the notice names it and nothing covers it (the dialog and its backdrop are in the browser's top layer).
  await dlg.locator('input[name=horas]').fill('1250');
  await dlg.locator('input[name=horas-min]').fill('0');
  await dlg.getByRole('button', { name: 'Registrar placa' }).click();
  await expect(status(page)).toHaveText('El tiempo debe ser de 1000 horas como máximo.');
  const popover = await page.evaluate(() => {
    const el = document.querySelector('.toast')!;
    const box = el.getBoundingClientRect();
    const buttons = document.querySelector('dialog[open] .dlg-f')!.getBoundingClientRect();
    return { inTopLayer: el.matches(':popover-open'), coversButtons: box.bottom > buttons.top, fullWidth: box.width > 700 };
  });
  expect(popover).toEqual({ inTopLayer: true, coversButtons: false, fullWidth: false });
  await dlg.locator('input[name=horas]').fill('2');
  await dlg.locator('input[name=horas-min]').fill('9');
  await dlg.getByRole('button', { name: 'Registrar placa' }).click();
  await expect(status(page)).toContainText('Impresión registrada');
  const run = (await api<{ items: { orderId: string | null; result: string; filaments: { grams: number }[] }[] }>(request, server.url, 'GET', '/print-runs?pageSize=200')).items.find((r) => r.orderId === order.id)!;
  expect(run.result).toBe('fail');
  expect(run.filaments[0]!.grams).toBe(12.4);
});

test('«Cambiar rollo»: the suggested spool is one line; the choice opens on request and the print takes from the spool chosen', async ({ page, request }) => {
  type Spool = { number: number; remainingGrams: number };
  const spools = async () => (await api<{ items: { material: string; color: string; spools: Spool[] }[] }>(request, server.url, 'GET', '/filaments?pageSize=200')).items.find((f) => f.material === 'PLA' && f.color === 'Blanco')!.spools;
  const before = await spools();
  const dlg = await openRegisterPrint(page, server.url, { what: 'piece', why: 'stock', result: 'ok' });
  await dlg.locator('select[name=prod]').selectOption({ label: 'Hulk · puño' }); // PLA Blanco: two live spools
  const sec = dlg.getByTestId('spool-use').first();
  await expect(sec).toContainText(/Sale del rollo #\d+ \(el sugerido/);
  await expect(sec.getByRole('radio')).toHaveCount(0);
  const grams = dlg.getByRole('textbox', { name: /^Gramos usados de/ }).first();
  await expect(grams).toBeVisible();
  await sec.getByRole('button', { name: 'Cambiar rollo' }).click();
  const radios = sec.getByRole('radio');
  await expect(radios.first()).toBeChecked(); // the suggested one
  const count = await radios.count();
  expect(count).toBeGreaterThan(1);
  const other = radios.nth(1);
  const number = Number((await other.locator('xpath=ancestor::label').locator('.rnum').textContent())!.replace('#', ''));
  await other.check();
  await expect(sec).toContainText(new RegExp(`Sale del rollo #${number}`));
  await dlg.getByRole('button', { name: 'Registrar placa' }).click();
  await expect(status(page)).toContainText('Impresión registrada');
  const after = await spools();
  const was = (n: number) => before.find((s) => s.number === n)!.remainingGrams;
  const now = (n: number) => after.find((s) => s.number === n)!.remainingGrams;
  expect(now(number)).toBeLessThan(was(number));
  for (const s of before.filter((x) => x.number !== number)) expect(now(s.number), `#${s.number} did not change`).toBe(was(s.number));
});
