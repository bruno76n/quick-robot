// Ronda 9 · phase C (docs/mejoras/ronda-9.md §2.3 and §7): «Cuadrar ▾» in Materiales › Insumos gathers the five doors of correction.
// Each entry opens the dialog of before and sends the same request (the exact bodies are compared by ronda9-bodies.spec.ts); the history left
// Ajustes and its old address redirects; «Ver la corrección» lands in the history; the menu is a menu (Esc, focus, arrows, outside click).
import type { APIRequestContext, Page } from '@playwright/test';
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api, createOrder, seed } from './support/order-helpers';
import { deliveredWithSupply, recordWrites } from './support/ronda9';
import { openCorrections, openCuadrar, openRecalc } from './support/ronda9-doors';

let server: LocalServer;
test.beforeAll(async () => { server = await startServer(); });
test.afterAll(async () => { await server.stop(); });
test.setTimeout(60_000);

const INSUMOS = '/materiales?tab=insumos';
const ENTRIES = ['Contar lo que hay', 'Los pedidos ya hechos gastaron otra cosa', 'Un paquete traía piezas distintas', 'Corregir un pedido', 'Historial de correcciones'];
const toast = (page: Page) => page.locator('.toast[role=status]');
const cuadrar = (page: Page) => page.getByRole('button', { name: 'Cuadrar' });
const menu = (page: Page) => page.getByRole('menu', { name: 'Cuadrar' });
const heading = (page: Page) => expect(page.getByRole('heading', { level: 1, name: 'Materiales' })).toBeVisible();

/** A delivered order that spent a supply, and one correction of what it spent (so the history has a row). */
async function correctedOrder(request: APIRequestContext, tag: string) {
  const s = await seed(request, server.url);
  const { supply, order } = await deliveredWithSupply(request, server.url, s, tag);
  const detail = await api<{ items: { id: string }[] }>(request, server.url, 'GET', `/orders/${order.id}`);
  await api(request, server.url, 'POST', `/orders/${order.id}/consumption`, { lineItemId: detail.items[0]!.id, supplies: [{ supplyId: supply.id, quantity: 20 }], reason: 'count', dryRun: false });
  return { supply, order };
}

test('«Cuadrar ▾» replaces the two buttons of the head: five entries in order, each with its line, and the pill with how many do not match', async ({ page, request }) => {
  const preview = await api<{ supplies: unknown[] }>(request, server.url, 'GET', '/supplies/recalc-consumption');
  expect(preview.supplies.length, 'the seed has supplies that do not match their orders').toBeGreaterThan(0);
  await page.goto(`${server.url}${INSUMOS}`);
  await heading(page);
  const head = page.locator('.ph-a');
  await expect(head.getByRole('button')).toHaveText(['Cuadrar ▾', 'Nuevo insumo']);
  await expect(head.getByRole('button', { name: 'Nuevo insumo' })).toHaveClass(/primary/);
  await expect(head.getByRole('button', { name: /Recalcular|Dividir/ })).toHaveCount(0);
  await expect(menu(page)).toHaveCount(0);
  await expect(cuadrar(page)).toHaveAttribute('aria-expanded', 'false');

  await cuadrar(page).click();
  await expect(cuadrar(page)).toHaveAttribute('aria-expanded', 'true');
  const items = menu(page).getByRole('menuitem');
  await expect(items).toHaveCount(5);
  for (const [n, title] of ENTRIES.entries()) await expect(items.nth(n).locator('b')).toContainText(title);
  await expect(items.nth(0)).toContainText('Pones la existencia de un insumo en lo que tienes en la mano. No cambia costos.');
  await expect(items.nth(1)).toContainText('Cuadra las existencias con la receta de hoy, pedido por pedido. No cambia costos.');
  await expect(items.nth(2)).toContainText('Lo separa en varios insumos sin perder el historial.');
  await expect(items.nth(3)).toContainText('Lo gastado en un artículo, aunque ya se entregó. Corrige existencias y costo.');
  await expect(items.nth(4)).toContainText('Cada una con «Deshacer».');
  // The pill belongs to the second entry only, and says how many supplies the notice under the table lists.
  await expect(menu(page).locator('.chip')).toHaveCount(1);
  await expect(items.nth(1).locator('.chip')).toHaveText(`${preview.supplies.length} ${preview.supplies.length === 1 ? 'no cuadra' : 'no cuadran'}`);
  // The drawer of a supply keeps its own buttons.
  await page.keyboard.press('Escape');
  await page.getByTestId('supply-card').first().click();
  const drawer = page.getByRole('complementary', { name: 'Detalle' });
  await expect(drawer.getByRole('button', { name: 'Ajustar existencias' })).toBeVisible();
  await expect(drawer.getByRole('button', { name: 'Dividir un insumo' })).toBeVisible();
});

test('Contar lo que hay: asks which supply, opens «Ajustar existencias» and writes the same count', async ({ page }) => {
  const dlg = await openCuadrar(page, server.url, 'Contar lo que hay');
  await expect(dlg.getByRole('heading', { name: 'Contar lo que hay' })).toBeVisible();
  await expect(dlg.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
  await dlg.locator('select[name=insumo]').selectOption({ label: 'Imán de base' });
  await dlg.getByRole('button', { name: 'Siguiente' }).click();
  await expect(dlg.getByRole('heading', { name: 'Ajustar existencias' })).toBeVisible();
  await dlg.locator('input[name=n]').fill('13');
  await dlg.getByTestId('reason-count').click();
  const rec = recordWrites(page);
  rec.begin();
  await dlg.getByRole('button', { name: 'Guardar ajuste' }).click();
  await expect(toast(page)).toContainText('Movimiento');
  const writes = rec.end();
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({ method: 'POST', path: expect.stringMatching(/^\/supplies\/<id1>\/movements$/), body: { kind: 'adjustment', mode: 'count', value: 13, reason: 'count' } });
});

test('Los pedidos ya hechos gastaron otra cosa: «Recalcular lo gastado»; applying says «Todo cuadra» and «Ver la corrección» opens the history', async ({ page }) => {
  const dlg = await openRecalc(page, server.url);
  await expect(dlg.getByRole('heading', { name: 'Recalcular lo gastado' })).toBeVisible();
  const rec = recordWrites(page);
  rec.begin();
  await dlg.getByRole('button', { name: /^Aplicar a \d+ insumos?$/ }).click();
  await expect(toast(page)).toContainText('Recalculado');
  const writes = rec.end();
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({ method: 'POST', path: '/supplies/recalc-consumption', body: { supplyIds: expect.any(Array) } });
  const note = page.getByTestId('recalc-done-note');
  await expect(note).toContainText('Todo cuadra con los pedidos');
  await expect(menu(page)).toHaveCount(0);
  await note.getByRole('button', { name: 'Ver la corrección' }).click();
  await expect(page).toHaveURL(new RegExp(`${INSUMOS.replace('?', '\\?')}&cuadrar=historial$`));
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Historial de correcciones' })).toBeVisible();
  await expect(page.getByTestId('correction-row').first()).toContainText('Recalcular lo gastado');
  // The pill goes away: nothing is left that does not match.
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
  await cuadrar(page).click();
  await expect(menu(page).locator('.chip')).toHaveCount(0);
});

test('Un paquete traía piezas distintas: asks for the supply (only those used in pieces) and opens «Dividir un insumo»', async ({ page, request }) => {
  const s = await seed(request, server.url);
  const { supply } = await deliveredWithSupply(request, server.url, s, 'Dividir');
  await api(request, server.url, 'POST', '/supplies', { name: 'Cinta de pedido', unit: 'pza', costCents: 100, minimum: 1, note: '', initialStock: 5, usedIn: 'order' });
  const dlg = await openCuadrar(page, server.url, 'Un paquete traía piezas distintas');
  await expect(dlg.getByRole('heading', { name: 'Dividir un insumo' })).toBeVisible();
  const options = await dlg.locator('select[name=insumo] option').allTextContents();
  expect(options).toContain('Paquete Dividir');
  expect(options).not.toContain('Cinta de pedido');
  await dlg.locator('select[name=insumo]').selectOption(supply.id);
  await dlg.getByRole('button', { name: 'Siguiente' }).click();
  await expect(dlg.locator('input[name=parte-0]')).toBeVisible();
  await expect(dlg.getByRole('list', { name: 'Pasos' })).toContainText('Lo ya gastado');
  // With a supply open in its drawer, the picker comes with it chosen.
  await dlg.getByRole('button', { name: 'Cancelar' }).click();
  await page.goto(`${server.url}${INSUMOS}&i=${supply.id}`);
  await heading(page);
  // (The drawer covers the button for a mouse, so this one goes by keyboard.)
  await cuadrar(page).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog').locator('select[name=insumo]')).toHaveValue(supply.id);
});

test('Corregir un pedido: lists only the orders whose items can be corrected, then opens «Corregir lo gastado» for the chosen one', async ({ page, request }) => {
  const s = await seed(request, server.url);
  const { supply, order } = await deliveredWithSupply(request, server.url, s, 'Pedido');
  const cancelled = await createOrder(request, server.url, s, { accepted: true, items: [{ name: 'Servilletero con logo', qty: 1 }] });
  await api(request, server.url, 'POST', `/orders/${cancelled.id}/cancel`, { reason: 'Ya no lo quiso' });
  const list = await api<{ items: { number: number; customer: string; status: string; items: { kind: string; productId: string | null }[] }[] }>(request, server.url, 'GET', '/orders?pageSize=200');
  const STATUS: Record<string, string> = { quoted: 'Cotizado', accepted: 'Aceptado', in_production: 'En producción', ready: 'Listo', delivered: 'Entregado', cancelled: 'Cancelado' };
  const expected = list.items.filter((o) => o.status !== 'cancelled' && o.items.some((i) => i.kind === 'piece' && i.productId !== null)).sort((a, b) => b.number - a.number).map((o) => `#${o.number} · ${o.customer} · ${STATUS[o.status]}`);
  expect(list.items.some((o) => o.number === cancelled.number && o.status === 'cancelled')).toBe(true);

  const dlg = await openCuadrar(page, server.url, 'Corregir un pedido');
  await expect(dlg.getByRole('heading', { name: 'Corregir un pedido' })).toBeVisible();
  await expect.poll(async () => (await dlg.locator('select[name=pedido] option').allTextContents()).slice(1)).toEqual(expected);
  expect(expected.some((l) => l.startsWith(`#${cancelled.number} `))).toBe(false);
  await dlg.locator('select[name=pedido]').selectOption(order.id);
  await dlg.getByRole('button', { name: 'Siguiente' }).click();
  await expect(dlg.getByRole('heading', { name: 'Corregir lo gastado' })).toBeVisible();
  await expect(dlg.getByText(`Pedido #${order.number}`)).toBeVisible();
  await dlg.locator(`input[name="real-${supply.id}"]`).fill('20');
  await dlg.locator('select[name=razon]').selectOption('count');
  await expect(dlg.getByTestId('consumption-effect')).toContainText('−$', { timeout: 15_000 });
  const rec = recordWrites(page);
  rec.begin();
  await dlg.getByRole('button', { name: 'Guardar corrección' }).click();
  await expect(toast(page)).toContainText('Corrección aplicada');
  const writes = rec.end();
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({ method: 'POST', path: '/orders/<id1>/consumption', body: { reason: 'count', supplies: [{ quantity: 20, supplyId: expect.stringMatching(/^<id\d+>$/) }] } });
  // And from the order, as always.
  await page.goto(`${server.url}/pedidos/pedido?id=${order.id}`);
  await page.getByTestId('fix-spent').click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Corregir lo gastado' })).toBeVisible();
});

test('Historial de correcciones: lists the corrections with «Deshacer»; undoing gives the stock back; «Cerrar» leaves the address clean', async ({ page, request }) => {
  const { supply, order } = await correctedOrder(request, 'Historial');
  expect((await api<{ stock: number }>(request, server.url, 'GET', `/supplies/${supply.id}`)).stock).toBe(80);
  const rows = await openCorrections(page, server.url);
  await expect(page).toHaveURL(new RegExp(`${INSUMOS.replace('?', '\\?')}&cuadrar=historial$`));
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Historial de correcciones' })).toBeVisible();
  await expect(rows.first()).toContainText(`Corregir lo gastado · Pedido #${order.number}`);
  await rows.first().getByTestId('undo-correction').click();
  await expect(toast(page)).toContainText('Corrección deshecha');
  await expect(rows.first()).toContainText('Deshecha');
  expect((await api<{ stock: number }>(request, server.url, 'GET', `/supplies/${supply.id}`)).stock).toBe(90);
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`${INSUMOS.replace('?', '\\?')}$`));
});

test('`?cuadrar=historial` opens the history on arrival and Esc closes it, keeping the supply open behind', async ({ page, request }) => {
  const supplies = await api<{ items: { id: string; name: string }[] }>(request, server.url, 'GET', '/supplies?pageSize=200');
  const id = supplies.items[0]!.id;
  await page.goto(`${server.url}${INSUMOS}&i=${id}&cuadrar=historial`);
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Historial de correcciones' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`${INSUMOS.replace('?', '\\?')}&i=${id}$`));
  await expect(page.getByRole('complementary', { name: 'Detalle' })).toBeVisible();
  // Only that exact value counts.
  await page.goto(`${server.url}${INSUMOS}&cuadrar=otro`);
  await heading(page);
  await expect(cuadrar(page)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('Ajustes no longer has Correcciones; its old address lands on the history; «Ver la corrección» of an order does too', async ({ page, request }) => {
  await page.goto(`${server.url}/ajustes`);
  await expect(page.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeVisible();
  await expect(page.locator('.set-nav').getByRole('button')).toHaveText(['Costos del taller', 'Canales de venta', 'Documentos', 'Copia de seguridad', 'Exportar a Excel', 'Datos']);
  await expect(page.getByRole('heading', { name: 'Correcciones' })).toHaveCount(0);
  await expect(page.getByTestId('correction-row')).toHaveCount(0);

  await page.goto(`${server.url}/ajustes#set-corrections`);
  await expect(page).toHaveURL(new RegExp(`${INSUMOS.replace('?', '\\?')}&cuadrar=historial$`));
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Historial de correcciones' })).toBeVisible();

  const { order } = await correctedOrder(request, 'Enlace');
  await page.goto(`${server.url}/pedidos/pedido?id=${order.id}`);
  await page.getByTestId('spent-revision').getByRole('button', { name: 'Ver la corrección' }).click();
  await expect(page).toHaveURL(new RegExp(`${INSUMOS.replace('?', '\\?')}&cuadrar=historial$`));
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Historial de correcciones' })).toBeVisible();
  await expect(page.getByTestId('correction-row').first()).toContainText(`Pedido #${order.number}`);
});

test('the menu is a menu: Enter opens it on the first entry, arrows move, Esc closes it and gives the focus back, and a click outside closes it', async ({ page }) => {
  await page.goto(`${server.url}${INSUMOS}`);
  await heading(page);
  await cuadrar(page).focus();
  await page.keyboard.press('Enter');
  const items = menu(page).getByRole('menuitem');
  await expect(items.first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(items.nth(1)).toBeFocused();
  await page.keyboard.press('End');
  await expect(items.nth(4)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(items.first()).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(items.nth(4)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);
  await expect(cuadrar(page)).toBeFocused();
  await cuadrar(page).click();
  await expect(menu(page)).toBeVisible();
  await page.getByRole('heading', { level: 1, name: 'Materiales' }).click();
  await expect(menu(page)).toHaveCount(0);
  // Choosing an entry by keyboard (ArrowDown opens it, End goes to the last, Enter chooses) opens its dialog.
  await cuadrar(page).focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Historial de correcciones' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('Esc on the menu closes only the menu: the drawer of the supply stays open', async ({ page, request }) => {
  const supplies = await api<{ items: { id: string }[] }>(request, server.url, 'GET', '/supplies?pageSize=200');
  await page.goto(`${server.url}${INSUMOS}&i=${supplies.items[0]!.id}`);
  await heading(page);
  const drawer = page.getByRole('complementary', { name: 'Detalle' });
  await expect(drawer).toBeVisible();
  await cuadrar(page).focus();
  await page.keyboard.press('Enter');
  await expect(menu(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu(page)).toHaveCount(0);
  await expect(drawer).toBeVisible();
  await page.keyboard.press('Escape'); // the next one is the drawer's
  await expect(drawer).toBeHidden();
});

test('on a phone the menu opens aligned to the left of the button and fits the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${server.url}${INSUMOS}`);
  await heading(page);
  await cuadrar(page).click();
  const box = await menu(page).boundingBox();
  const button = await cuadrar(page).boundingBox();
  expect(box).not.toBeNull();
  expect(Math.abs(box!.x - button!.x)).toBeLessThanOrEqual(1);
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  await expect(menu(page).getByRole('menuitem')).toHaveCount(5);
});
