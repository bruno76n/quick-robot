// Ronda 10 · phase E (docs/mejoras/ronda-10.md §2.7): a variant with another filament in one step. «+ Variante» asks «¿Qué cambia?»
// (Solo el filamento · Más cosas) and saves the piece's copy in PETG Negro; a good print in another filament can save its variant
// («Guardar también como variante»); and when the family already has one with those filaments the screens say «Ya tienes la variante»
// with «Usarla» (no duplicates): in «+ Variante», in Registrar impresión and in the lines of an order.
import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api, seed, type Seed } from './support/order-helpers';
import { openRegisterPrint } from './support/ronda9-doors';

interface Fil { id: string; material: string; color: string }
interface Piece { id: string; priceCents: number; hours: number; printerId: string | null; extrasCents: number; filaments: { filamentId: string; grams: number }[]; supplies: { supplyId: string; qty: number }[] }
let server: LocalServer;
let s: Seed;
let petg: Fil;
test.beforeAll(async ({ request }) => {
  server = await startServer();
  s = await seed(request, server.url);
  petg = (await api<{ items: Fil[] }>(request, server.url, 'GET', '/filaments')).items.find((f) => f.material === 'PETG' && f.color === 'Negro')!;
});
test.afterAll(async () => { await server.stop(); });
test.describe.configure({ mode: 'serial' });
test.setTimeout(60_000);

const tile = (page: Page, name: string) => page.getByTestId('product-tile').filter({ has: page.locator('.pt-n', { hasText: new RegExp(`^${name}$`) }) });
const toast = (page: Page) => page.locator('.toast[role=status]');
const sameVariant = async (request: Parameters<typeof api>[0], id: string) =>
  (await api<{ variant: { id: string; label: string } | null }>(request, server.url, 'GET', `/products/${id}/variant-by-filaments?filKey=${encodeURIComponent(`0:${petg.id}`)}`)).variant;

test('«+ Variante» › Solo el filamento: the list is born open, the name fills itself, and the copy keeps everything but the filament', async ({ page, request }) => {
  const llavero = s.products.get('Llavero con nombre')!.id;
  const own = await api<Piece>(request, server.url, 'GET', `/products/${llavero}`);
  await page.goto(`${server.url}/productos`);
  await tile(page, 'Llavero con nombre').getByRole('button', { name: 'Variante', exact: true }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByText('¿Qué cambia?')).toBeVisible();
  await expect(dlg.getByRole('button', { name: 'Solo el filamento' })).toHaveAttribute('aria-pressed', 'true');
  await expect(dlg.getByRole('button', { name: 'Guardar variante' })).toBeDisabled();
  await dlg.getByRole('listbox').getByRole('option', { name: /PETG Negro/ }).click();
  await expect(dlg.getByTestId('variant-name')).toHaveValue('PETG Negro');
  await expect(dlg.getByTestId('fil-note')).toBeVisible();
  await expect(dlg.locator('.pt-k')).toContainText('Ganancia');
  await dlg.getByRole('button', { name: 'Guardar variante' }).click();
  await expect(toast(page)).toHaveText('Variante guardada en el catálogo');
  await expect(page).toHaveURL(new RegExp(`/productos\\?abierta=${llavero}`));

  const v = (await sameVariant(request, llavero))!;
  expect(v.label).toBe('PETG Negro');
  const copy = await api<Piece>(request, server.url, 'GET', `/products/${v.id}`);
  expect([copy.priceCents, copy.hours, copy.printerId, copy.extrasCents, copy.supplies]).toEqual([own.priceCents, own.hours, own.printerId, own.extrasCents, own.supplies]);
  expect(copy.filaments.map((f) => f.filamentId)).toEqual([petg.id]);
});

test('«+ Variante» with the filaments of a variant it already has: «Ya tienes la variante», no save, and «Usarla» opens it', async ({ page, request }) => {
  const llavero = s.products.get('Llavero con nombre')!.id;
  const v = (await sameVariant(request, llavero))!;
  await page.goto(`${server.url}/productos`);
  await tile(page, 'Llavero con nombre').getByRole('button', { name: 'Variante', exact: true }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('listbox').getByRole('option', { name: /PETG Negro/ }).click();
  await expect(dlg.getByTestId('has-variant')).toHaveText('Ya tienes la variante «PETG Negro». Usarla');
  await expect(dlg.getByRole('button', { name: 'Guardar variante' })).toBeDisabled();
  await dlg.getByRole('button', { name: 'Usarla' }).click();
  await expect(page).toHaveURL(new RegExp(`/productos/pieza\\?id=${v.id}`));
});

test('«Más cosas» is the calculator copy of always', async ({ page }) => {
  await page.goto(`${server.url}/productos`);
  await tile(page, 'Llavero con nombre').getByRole('button', { name: 'Variante', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Más cosas' }).click();
  await expect(page).toHaveURL(/\/productos\/pieza\?variante=/);
  await expect(page.getByRole('heading', { name: /^Nueva variante de / })).toBeVisible();
});

test('Registrar impresión in PETG Negro, «Guardar también como variante»: the variant is saved and its pieces are its own', async ({ page, request }) => {
  const hulk = s.products.get('Hulk · puño')!.id;
  expect(await sameVariant(request, hulk)).toBeNull();
  const dlg = await openRegisterPrint(page, server.url, { what: 'piece', why: 'stock', result: 'ok' });
  await dlg.locator('select[name=prod]').selectOption({ label: 'Hulk · puño' });
  await dlg.locator('input[name=cant]').fill('2');
  await expect(dlg.getByTestId('save-as-variant')).toHaveCount(0);
  await dlg.getByRole('button', { name: /Cambiar filamento/ }).click();
  await dlg.getByRole('listbox').getByRole('option', { name: /PETG Negro/ }).click();
  const box = dlg.getByTestId('save-as-variant');
  await expect(box).not.toBeChecked();
  await expect(dlg.getByText('Guardar también como variante «PETG Negro»')).toBeVisible();
  await box.check();
  await dlg.getByRole('button', { name: 'Registrar impresión' }).click();
  await expect(toast(page)).toContainText('Se guardó la variante «PETG Negro».');
  const v = (await sameVariant(request, hulk))!;
  expect(v.label).toBe('PETG Negro');
  expect((await api<{ physical: number }>(request, server.url, 'GET', `/stock/${v.id}`)).physical).toBe(2);
});

test('Registrar impresión again in PETG Negro: «Ya tienes la variante», no box, and «Usarla» prints that piece', async ({ page, request }) => {
  const v = (await sameVariant(request, s.products.get('Hulk · puño')!.id))!;
  const dlg = await openRegisterPrint(page, server.url, { what: 'piece', why: 'stock', result: 'ok' });
  await dlg.locator('select[name=prod]').selectOption({ label: 'Hulk · puño' });
  await dlg.getByRole('button', { name: /Cambiar filamento/ }).click();
  await dlg.getByRole('listbox').getByRole('option', { name: /PETG Negro/ }).click();
  await expect(dlg.getByTestId('has-variant')).toContainText('Ya tienes la variante «PETG Negro».');
  await expect(dlg.getByTestId('save-as-variant')).toHaveCount(0);
  await dlg.getByRole('button', { name: 'Usarla' }).click();
  await expect(dlg.locator('select[name=prod]')).toHaveValue(v.id);
  await expect(dlg.getByText(/en lugar de/)).toHaveCount(0);
});

test('an order line in PETG Negro of a piece that has that variant: «Usarla» puts the variant in the line', async ({ page, request }) => {
  const llavero = s.products.get('Llavero con nombre')!.id;
  const v = (await sameVariant(request, llavero))!;
  await page.goto(`${server.url}/armar?modo=pedido&pieza=${llavero}`);
  const line = page.getByTestId('builder-line');
  await line.getByRole('button', { name: /Cambiar filamento/ }).click();
  await page.getByRole('listbox').getByRole('option', { name: /PETG Negro/ }).click();
  await expect(line.getByTestId('has-variant')).toContainText('Ya tienes la variante «PETG Negro».');
  await line.getByRole('button', { name: 'Usarla' }).click();
  await expect(line.getByText(/en lugar de/)).toHaveCount(0);
  await expect(line.getByTestId('has-variant')).toHaveCount(0);
  await expect(line).toContainText('PETG Negro');
  await page.locator('[data-b=cliente]').selectOption({ label: s.customerName });
  await page.getByRole('button', { name: 'Crear pedido' }).click();
  await expect(toast(page)).toContainText(/Pedido #/);
  const orders = await api<{ items: { id: string }[] }>(request, server.url, 'GET', '/orders?pageSize=200');
  const items = (await Promise.all(orders.items.map((o) => api<{ items: { productId: string | null; filamentOverrides?: unknown[] }[] }>(request, server.url, 'GET', `/orders/${o.id}`)))).flatMap((o) => o.items);
  const mine = items.find((it) => it.productId === v.id)!;
  expect(mine.filamentOverrides ?? []).toEqual([]);
});
