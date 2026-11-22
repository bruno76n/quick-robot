// Ronda 9 · phase B (docs/mejoras/ronda-9.md §2.1, §2.2 and §7): the menu of 12, Materiales (Filamentos · Insumos · Por comprar) with the
// switch of always, the old routes that redirect with their parameters, the side drawer that stays closed until a row is chosen,
// the badge, ⌘K and the g shortcuts. The seed has 7 filaments, 8 spools, supplies and suggested purchases.
import { expect, test, type Page } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api } from './support/order-helpers';

let server: LocalServer;
let ids: { filament: string; spool: string; supply: string; supplyName: string; filaments: number; supplies: number; purchases: number };
test.beforeAll(async ({ request }) => {
  server = await startServer();
  const filaments = await api<{ items: { id: string; spools: { id: string }[] }[] }>(request, server.url, 'GET', '/filaments?pageSize=200');
  const withSpool = filaments.items.find((f) => f.spools.length)!;
  const supplies = await api<{ items: { id: string; name: string }[] }>(request, server.url, 'GET', '/supplies?pageSize=200');
  const buy = await api<{ count: number }>(request, server.url, 'GET', '/purchases');
  ids = { filament: withSpool.id, spool: withSpool.spools[0]!.id, supply: supplies.items[0]!.id, supplyName: supplies.items[0]!.name, filaments: filaments.items.length, supplies: supplies.items.length, purchases: buy.count };
});
test.afterAll(async () => { await server.stop(); });

const switchOf = (page: Page) => page.getByRole('group', { name: 'Secciones de Materiales' });
const detail = (page: Page) => page.getByRole('complementary', { name: 'Detalle' });
const labels = (page: Page) => page.locator('.nav a > span').allTextContents();

test('the menu has 12 entries and Materiales (with the badge of Compras) replaces Filamentos, Insumos and Compras', async ({ page }) => {
  await page.goto(`${server.url}/inicio`);
  expect(await labels(page)).toEqual(['Inicio', 'Productos', 'Ventas', 'Pedidos', 'Materiales', 'Impresoras', 'Producción', 'Existencias', 'Clientes', 'Gastos', 'Reportes', 'Ajustes']);
  await expect(page.locator('.nav .ngl')).toHaveText(['Vender', 'Taller', 'Negocio']);
  expect(ids.purchases).toBeGreaterThan(0);
  const badge = page.locator('.nav a', { hasText: 'Materiales' }).locator('.cnt');
  await expect(badge.locator('[aria-hidden]')).toHaveText(String(ids.purchases));
  await expect(badge.locator('.sr')).toContainText('por comprar');
  await expect(page.locator('.nav a', { hasText: 'Pedidos' }).locator('.cnt')).toBeVisible(); // Pedidos keeps its own
  await page.locator('.nav a', { hasText: 'Materiales' }).click();
  await expect(page).toHaveURL(/\/materiales$/);
  await expect(page.locator('.nav a[aria-current="page"]')).toHaveText(/Materiales/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Materiales');
  await expect(page.locator('.ph .sub')).toHaveText('Filamentos, insumos y lo que hay que comprar');
  // The switch counts each section; the count of Por comprar is the badge of the menu.
  await expect(switchOf(page).getByRole('button')).toHaveText([new RegExp(`^Filamentos\\s*${ids.filaments}$`), new RegExp(`^Insumos\\s*${ids.supplies}$`), new RegExp(`^Por comprar\\s*${ids.purchases}$`)]);
  await expect(switchOf(page).getByRole('button', { name: /^Filamentos/ })).toHaveAttribute('aria-pressed', 'true');
});

test('the old routes redirect to their section with their parameters', async ({ page }) => {
  await page.goto(`${server.url}/filamentos?f=${ids.filament}`);
  await expect(page).toHaveURL(new RegExp(`/materiales\\?tab=filamentos&f=${ids.filament}$`));
  await expect(detail(page).getByRole('heading', { level: 2 })).toBeVisible(); // that filament's drawer is open
  await expect(switchOf(page).getByRole('button', { name: /^Filamentos/ })).toHaveAttribute('aria-pressed', 'true');

  await page.goto(`${server.url}/filamentos?r=${ids.spool}&a=pesar`);
  await expect(page).toHaveURL(new RegExp(`/materiales\\?tab=filamentos&r=${ids.spool}&a=pesar$`));
  await expect(detail(page)).toContainText('Pesar en báscula');

  await page.goto(`${server.url}/insumos?i=${ids.supply}&compra=1`);
  await expect(page).toHaveURL(new RegExp(`/materiales\\?tab=insumos&i=${ids.supply}&compra=1$`));
  await expect(switchOf(page).getByRole('button', { name: /^Insumos/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('dialog')).toContainText(ids.supplyName); // the purchase of that supply is open, its drawer behind
  await expect(page.getByRole('dialog').locator('input[name=n]')).toBeFocused();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
  await expect(page).toHaveURL(new RegExp(`/materiales\\?tab=insumos&i=${ids.supply}$`));
  await expect(detail(page).getByRole('heading', { name: ids.supplyName })).toBeVisible();

  await page.goto(`${server.url}/insumos`);
  await expect(page).toHaveURL(/\/materiales\?tab=insumos$/);
  await expect(page.getByRole('button', { name: 'Nuevo insumo' }).first()).toBeVisible();

  await page.goto(`${server.url}/compras`);
  await expect(page).toHaveURL(/\/materiales\?tab=comprar$/);
  await expect(switchOf(page).getByRole('button', { name: /^Por comprar/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Nuevo proveedor' })).toBeVisible();
  await expect(page.getByTestId('purchase-group').first()).toBeVisible();

  // Invalid parameters are dropped, like before.
  await page.goto(`${server.url}/filamentos?f=nada&a=otra`);
  await expect(page).toHaveURL(/\/materiales\?tab=filamentos$/);
});

test('each section keeps the buttons of its old screen in the one header', async ({ page }) => {
  await page.goto(`${server.url}/materiales`);
  const acts = page.locator('.ph-a');
  await expect(acts.getByRole('button')).toHaveText(['Agregar rollo']);
  await switchOf(page).getByRole('button', { name: /^Insumos/ }).click();
  await expect(page).toHaveURL(/\/materiales\?tab=insumos$/);
  await expect(acts.getByRole('button')).toHaveText(['Cuadrar ▾', 'Nuevo insumo']); // phase C: the two buttons of the head are entries of «Cuadrar ▾»
  await switchOf(page).getByRole('button', { name: /^Por comprar/ }).click();
  await expect(page).toHaveURL(/\/materiales\?tab=comprar$/);
  await expect(acts.getByRole('button')).toHaveText(['Nuevo proveedor']);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
});

test('the switch works with the keyboard (Tab, Enter, Space) and drops the parameters of the other section', async ({ page }) => {
  await page.goto(`${server.url}/materiales?tab=filamentos&f=${ids.filament}`);
  await expect(detail(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(detail(page)).toHaveCount(0);
  const buttons = switchOf(page).getByRole('button');
  await buttons.first().focus();
  await page.keyboard.press('Tab');
  await expect(buttons.nth(1)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/materiales\?tab=insumos$/);
  await expect(buttons.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await buttons.nth(1).focus();
  await page.keyboard.press('Tab');
  await expect(buttons.nth(2)).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page).toHaveURL(/\/materiales\?tab=comprar$/);
  // From a section with its own parameters to another: they do not travel.
  await page.goto(`${server.url}/materiales?tab=insumos&i=${ids.supply}`);
  await expect(detail(page)).toBeVisible();
  await buttons.first().focus(); // (the dimmed page covers the switch: the keyboard still reaches it)
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/materiales\?tab=filamentos$/);
  await expect(detail(page)).toHaveCount(0);
});

for (const section of [
  { name: 'Filamentos', tab: 'filamentos', row: '[data-testid=filament-row]', title: '.fg-n b', param: 'f', own: /\/materiales\?tab=filamentos$/ },
  { name: 'Insumos', tab: 'insumos', row: '[data-testid=supply-card]', title: '.ins-n', param: 'i', own: /\/materiales\?tab=insumos$/ },
] as const) {
  test(`${section.name}: the drawer is not there on entry, opens with the chosen row and closes with Esc, × and a click outside`, async ({ page }) => {
    await page.goto(`${server.url}/materiales?tab=${section.tab}`);
    const rows = page.locator(section.row);
    await expect(rows.first()).toBeVisible();
    // Closed on entry: the list uses the whole width and nothing is shown on a side.
    await expect(detail(page)).toHaveCount(0);
    await expect(page.locator('aside.drw.on')).toHaveCount(0);
    await expect(page.locator('.drw-sc.on')).toHaveCount(0);
    const wide = await page.locator('#view').evaluate((el) => el.getBoundingClientRect().width);
    expect(wide).toBeGreaterThan(800);

    const nameOf = async (i: number) => ((await rows.nth(i).locator(section.title).first().innerText()) ?? '').trim();
    const openRow = async (i: number) => {
      const name = await nameOf(i);
      await rows.nth(i).click();
      await expect(page).toHaveURL(new RegExp(`[?&]${section.param}=[0-9a-f-]{36}$`));
      await expect(detail(page).getByRole('heading', { level: 2 })).toHaveText(name); // the data of THAT row
      return name;
    };

    // Esc
    await openRow(1);
    await page.keyboard.press('Escape');
    await expect(detail(page)).toHaveCount(0);
    await expect(page).toHaveURL(section.own);
    // The ×
    const second = await openRow(2);
    expect(second).not.toBe(await nameOf(1));
    await detail(page).getByRole('button', { name: 'Cerrar el detalle' }).click();
    await expect(detail(page)).toHaveCount(0);
    await expect(page).toHaveURL(section.own);
    // A click outside (the dimmed part of the page)
    await openRow(0);
    await page.locator('.drw-sc.on').click({ position: { x: 120, y: 300 } });
    await expect(detail(page)).toHaveCount(0);
    await expect(page).toHaveURL(section.own);
  });
}

test('⌘K lands each result in its section, and by name', async ({ page }) => {
  await page.goto(`${server.url}/inicio`);
  await expect(page.getByRole('heading', { name: 'Inicio' })).toBeVisible(); // the app is up: the keys are listened to
  await page.keyboard.press('Control+k');
  const box = page.getByRole('dialog').getByRole('combobox').or(page.getByRole('dialog').getByRole('textbox'));
  await box.first().fill(ids.supplyName);
  await page.getByRole('dialog').getByText(ids.supplyName, { exact: true }).first().click();
  await expect(page).toHaveURL(new RegExp(`/materiales\\?tab=insumos&i=${ids.supply}$`));
  await expect(detail(page).getByRole('heading', { name: ids.supplyName })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.keyboard.press('Control+k');
  await box.first().fill('PLA Negro');
  await page.getByRole('dialog').getByText('PLA Negro', { exact: true }).first().click();
  await expect(page).toHaveURL(/\/materiales\?tab=filamentos&f=[0-9a-f-]{36}$/);
  await expect(detail(page).getByRole('heading', { name: 'PLA Negro' })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.keyboard.press('Control+k');
  await box.first().fill('por comprar');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/materiales\?tab=comprar$/);
});

test('the g shortcuts keep their letters: f, n and o open their section of Materiales', async ({ page }) => {
  await page.goto(`${server.url}/inicio`);
  await expect(page.getByRole('heading', { name: 'Inicio' })).toBeVisible(); // the app is up: the keys are listened to
  for (const [key, url, button] of [['n', /\/materiales\?tab=insumos$/, /^Insumos/], ['o', /\/materiales\?tab=comprar$/, /^Por comprar/], ['f', /\/materiales\?tab=filamentos$/, /^Filamentos/]] as const) {
    await page.keyboard.press('g');
    await page.keyboard.press(key);
    await expect(page).toHaveURL(url);
    await expect(switchOf(page).getByRole('button', { name: button })).toHaveAttribute('aria-pressed', 'true');
  }
  await page.keyboard.press('g');
  await page.keyboard.press('d');
  await expect(page).toHaveURL(/\/pedidos$/);
  await page.keyboard.press('?');
  const list = page.getByRole('dialog');
  for (const name of ['Materiales · Filamentos', 'Materiales · Insumos', 'Materiales · Por comprar']) await expect(list).toContainText(name);
  await expect(list).not.toContainText('Compras');
});

test('on a phone the switch fits on one line and the page does not scroll sideways, in each section', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const tab of ['filamentos', 'insumos', 'comprar']) {
    await page.goto(`${server.url}/materiales?tab=${tab}`);
    const sw = switchOf(page);
    await expect(sw.getByRole('button')).toHaveCount(3);
    await expect(sw.getByRole('button').nth(2)).toContainText(/\d/); // the counts are loaded
    const box = await sw.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    const tops = await sw.getByRole('button').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    expect(new Set(tops).size, `${tab}: the three options share one line`).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});
