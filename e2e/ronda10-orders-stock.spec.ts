// Ronda 10 · phase D (docs/mejoras/ronda-10.md §2.2, §2.5): orders, sales and Existencias in another filament, through the screens.
// A cocodrilo with 3 in its own PLA and 2 in PETG Negro: Existencias shows it as a family of its filaments (case 10.3); selling
// asks «¿Cuál?» and takes from the one chosen (10.4); an order armed in PETG Negro reserves only PETG (10.5); «Cambiar filamento»
// of an order's item and «Ajustar» of a filament's drawer touch only that filament.
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api, isoDays, seed, type Seed } from './support/order-helpers';

interface Fil { id: string; material: string; color: string; hex: string }
type Shelf = { filKey: string; physical: number; reserved: number; free: number };
let server: LocalServer;
let s: Seed;
let croc = '';
let petg: Fil;
let petgKey = '';
test.beforeAll(async ({ request }) => {
  server = await startServer();
  s = await seed(request, server.url);
  const fils = (await api<{ items: Fil[] }>(request, server.url, 'GET', '/filaments')).items;
  const pla = fils.find((f) => f.material === 'PLA')!;
  petg = fils.find((f) => f.material === 'PETG' && f.color === 'Negro')!;
  petgKey = `0:${petg.id}`;
  croc = (await api<{ id: string }>(request, server.url, 'POST', '/products', { name: 'Cocodrilo articulado', mode: 'value', priceCents: 12000, hours: 2, extrasCents: 200, filaments: [{ filamentId: pla.id, grams: 50 }], supplies: [], tracksStock: true })).id;
  const print = (qty: number, filamentId: string, extra: object = {}) => api(request, server.url, 'POST', '/print-runs', { on: isoDays(0), productId: croc, qty, result: 'ok', hours: 2 * qty, reason: 'stock', filaments: [{ filamentId, grams: 51.2 * qty }], ...extra });
  await print(3, pla.id);
  await print(2, petg.id, { filamentOverrides: [{ slot: 0, filamentId: petg.id }] });
});
test.afterAll(async () => { await server.stop(); });
test.describe.configure({ mode: 'serial' });
test.setTimeout(60_000);

const shelves = async (request: Parameters<typeof api>[0]) => (await api<{ shelves: Shelf[] }>(request, server.url, 'GET', `/stock/${croc}`)).shelves.map((x) => [x.filKey, x.physical, x.reserved, x.free]);

test('case 10.3: Existencias shows the cocodrilo as a family of its filaments, «Stock bajo» (few) by the family rule; each filament has its drawer', async ({ page }) => {
  await page.goto(`${server.url}/existencias?vista=lista`);
  const row = page.getByTestId('stock-row').filter({ hasText: 'Cocodrilo articulado' });
  await expect(row).toContainText('2 filamentos');
  await expect(row.locator('.sk-row').first()).toHaveClass(/\bfew\b/);
  await expect(row.locator('.sk-row').first()).toContainText('Stock bajo');
  await expect(row.getByTestId('stock-total').first()).toHaveText('5');
  await row.getByRole('button', { name: 'Ver filamentos' }).click();
  const fils = row.getByTestId('stock-shelf');
  await expect(fils).toHaveCount(2);
  await expect(fils.nth(0)).toContainText('El de la pieza');
  await expect(fils.nth(0).getByTestId('stock-total')).toHaveText('3');
  await expect(fils.nth(1)).toContainText('PETG Negro');
  await expect(fils.nth(1).getByTestId('stock-total')).toHaveText('2');
  await fils.nth(1).click();
  const drawer = page.getByRole('complementary', { name: 'Detalle' });
  await expect(drawer.getByTestId('drawer-shelf')).toHaveText('PETG Negro');
  await expect(page).toHaveURL(new RegExp(`fil=${encodeURIComponent(petgKey).replace(/%3A/g, '(%3A|:)')}`));
});

test('case 10.4: selling asks «¿Cuál?»; 1 of PETG Negro leaves PETG with 1 and the PLA untouched', async ({ page, request }) => {
  await page.goto(`${server.url}/armar?modo=venta&pieza=${croc}`);
  const which = page.getByTestId('which-shelf');
  await expect(which.getByTestId('which-option')).toHaveCount(2);
  await expect(which.getByTestId('which-option').nth(0)).toHaveAttribute('aria-pressed', 'true');
  await which.getByTestId('which-option').filter({ hasText: 'PETG Negro' }).click();
  await expect(which.getByTestId('which-option').filter({ hasText: 'PETG Negro' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Registrar venta' }).click();
  await expect(page.locator('.toast[role=status]')).toContainText(/venta/i);
  expect(await shelves(request)).toEqual([['', 3, 0, 3], [petgKey, 1, 0, 1]]);
  const sales = await api<{ items: { id: string }[] }>(request, server.url, 'GET', '/sales?pageSize=5');
  const sale = await api<{ items: { filamentOverrides?: { slot: number; filamentId: string }[] }[] }>(request, server.url, 'GET', `/sales/${sales.items[0]!.id}`);
  expect(sale.items[0]!.filamentOverrides?.map((x) => [x.slot, x.filamentId])).toEqual([[0, petg.id]]);
});

test('case 10.5: an order armed in PETG Negro, accepted, reserves only PETG (1 free) and prints the other 1 in PETG', async ({ page, request }) => {
  await page.goto(`${server.url}/armar?modo=pedido&pieza=${croc}`);
  await page.locator('[data-b=cliente]').selectOption({ label: s.customerName });
  const line = page.getByTestId('builder-line');
  await line.getByRole('button', { name: /Cambiar filamento/ }).click();
  await page.getByRole('listbox').getByRole('option', { name: /PETG Negro/ }).click();
  await expect(line.getByText(/en lugar de/)).toBeVisible();
  await line.locator('[data-b=cant]').fill('2');
  await page.locator('[data-b=acept]').check();
  await page.getByRole('button', { name: 'Crear pedido' }).click();
  await expect(page.locator('.toast[role=status]')).toContainText(/Pedido #/);
  expect(await shelves(request)).toEqual([['', 3, 0, 3], [petgKey, 1, 1, 0]]);
  const orders = await api<{ items: { id: string }[] }>(request, server.url, 'GET', '/orders?pageSize=200');
  const ids = orders.items.map((o) => o.id);
  const mine = (await Promise.all(ids.map((id) => api<{ items: { productId: string | null; toPrint: number; filamentOverrides?: { filamentId: string }[] }[] }>(request, server.url, 'GET', `/orders/${id}`)))).flatMap((o) => o.items).find((it) => it.productId === croc)!;
  expect(mine.filamentOverrides?.map((x) => x.filamentId)).toEqual([petg.id]);
  expect(mine.toPrint).toBe(1);
});

test('«Cambiar filamento» of a quoted order\'s item, with its price: the item in PETG Negro, its own filament named', async ({ page, request }) => {
  const o = await api<{ id: string }>(request, server.url, 'POST', '/orders', {
    customerId: s.customerId, channelId: s.channelId, createdOn: isoDays(0), dueOn: isoDays(5), accepted: false, note: '', items: [{ kind: 'piece', productId: croc, qty: 1, priceCents: 12000 }],
  });
  await page.goto(`${server.url}/pedidos/pedido?id=${o.id}`);
  await page.getByTestId('item-filament-change').click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('button', { name: /Cambiar filamento/ }).click();
  await dlg.getByRole('listbox').getByRole('option', { name: /PETG Negro/ }).click();
  await dlg.getByTestId('item-price').fill('150');
  await dlg.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.locator('.toast[role=status]')).toContainText(/actualizado/);
  await expect(page.getByTestId('item-filaments')).toContainText(/PETG Negro · en lugar de PLA .* · 51\.2 g por pieza/);
  const it = (await api<{ items: { priceCents: number; filamentOverrides?: { slot: number; filamentId: string; grams: number }[] }[] }>(request, server.url, 'GET', `/orders/${o.id}`)).items[0]!;
  expect(it).toMatchObject({ priceCents: 15000, filamentOverrides: [{ slot: 0, filamentId: petg.id, grams: 51.2 }] });
});

test('«Ajustar» from the PETG Negro drawer counts only that filament', async ({ page, request }) => {
  await page.goto(`${server.url}/existencias?vista=lista&p=${croc}&fil=${petgKey}`);
  const drawer = page.getByRole('complementary', { name: 'Detalle' });
  await drawer.getByRole('button', { name: 'Ajustar', exact: true }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByRole('heading')).toHaveText(/Ajustar existencias · Cocodrilo articulado · PETG Negro/);
  await dlg.getByRole('radio', { name: 'Piezas sin registrar (sumar)' }).check();
  await dlg.locator('input[name=n]').fill('2');
  await dlg.getByRole('button', { name: 'Registrar', exact: true }).click();
  await expect(page.locator('.toast[role=status]')).toBeVisible();
  expect(await shelves(request)).toEqual([['', 3, 0, 3], [petgKey, 3, 1, 2]]);
});
