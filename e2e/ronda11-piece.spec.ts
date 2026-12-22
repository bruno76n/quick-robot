// Ronda 11 · phase C (docs/mejoras/ronda-11.md §2–§3, reference/ronda-11/pieza-*.html, grupo.html, existencias.html): the piece with an
// option that uses a product (the muñeco's base), a group of «Varias» with repeats made from the piece page, and Existencias saying where
// a product goes as an option.
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api } from './support/order-helpers';

interface Fil { id: string; spoolCount: number; remainingGrams: number }
let server: LocalServer;
const ids: Record<string, string> = {};
test.beforeAll(async ({ request }) => {
  server = await startServer();
  const [f] = (await api<{ items: Fil[] }>(request, server.url, 'GET', '/filaments')).items.filter((x) => x.spoolCount > 0 && x.remainingGrams >= 300);
  const piece = (name: string, priceCents: number, extra: Record<string, unknown> = {}) => api<{ id: string }>(request, server.url, 'POST', '/products', {
    name, mode: 'value', priceCents, hours: 1, extrasCents: 0, tracksStock: true, filaments: [{ filamentId: f!.id, grams: 20 }], supplies: [], ...extra,
  });
  ids.base = (await piece('Base de muñeco', 3000)).id;
  ids.tecla = (await piece('Tecla', 500)).id;
  ids.muneco = (await piece('Muñeco', 8000, { optionGroups: [{ name: 'Base', required: false, options: [{ name: 'Con base', kind: 'product', productId: ids.base, priceDeltaCents: 2000 }] }] })).id;
  ids.llavero = (await piece('Llavero de teclas', 7900)).id;
  await api(request, server.url, 'POST', `/stock/${ids.base}/adjust`, { mode: 'count', value: 3 });
});
test.afterAll(async () => { await server.stop(); });
test.describe.configure({ mode: 'serial' });
test.setTimeout(90_000);

// With PLATE_SHOTS=<dir> it keeps captures at 1440, 820 and 390 for the visual comparison.
const shots = async (page: Page, name: string) => {
  if (!process.env.PLATE_SHOTS) return;
  for (const width of [1440, 820, 390]) { await page.setViewportSize({ width, height: 900 }); await page.waitForTimeout(400); await page.screenshot({ path: join(process.env.PLATE_SHOTS, `${name}-${width}.png`), fullPage: true });
    const group = page.getByTestId('option-group').last();
    if (name.startsWith('pieza') && await group.isVisible()) await group.screenshot({ path: join(process.env.PLATE_SHOTS, `${name}-grupo-${width}.png`) });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
};
const money = (cents: number) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

test('the muñeco: «Base» is optional, «Con base» uses the product, costs a base and the profit says «con base»', async ({ page, request }) => {
  const m = await api<{ costCents: number; optionRange: { maxProfitCents: number; minProfitCents: number } }>(request, server.url, 'GET', `/products/${ids.muneco}`);
  const b = await api<{ costCents: number }>(request, server.url, 'GET', `/products/${ids.base}`);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${server.url}/productos/pieza?id=${ids.muneco}`);
  const group = page.getByTestId('option-group');
  await expect(group).toContainText('Opcional · hasta 1');
  await expect(group.locator('tbody tr').first()).toContainText('Producto · Base de muñeco · 1');
  await expect(group.locator('tbody tr').first()).toContainText(money(b.costCents));
  await expect(group.locator('tbody tr').first().locator('td').last()).toHaveText('3');
  await expect(group).toContainText('«Base de muñeco» sigue siendo su propio producto');
  await expect(page.getByTestId('option-range')).toHaveText(`Con base: costo ${money(m.costCents + b.costCents)} y se cobra $100.00.`);
  // Profit with the base, as the server says (±0.01: the page rounds its own preview).
  const withBase = page.locator('.pz-k .g dd small');
  await expect(withBase).toContainText(/^con base: \$[\d.,]+$/);
  const shown = Number(((await withBase.textContent()) ?? '').replace(/[^\d.]/g, ''));
  expect(Math.abs(Math.round(shown * 100) - m.optionRange.maxProfitCents)).toBeLessThanOrEqual(1);
  await shots(page, 'pieza-muneco');
});

test('a group of «Varias» that repeat, with options of a product, is made from the piece and saved with it', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${server.url}/productos/pieza?id=${ids.llavero}`);
  await page.getByRole('button', { name: 'Agregar grupo de opciones' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByRole('textbox', { name: 'Nombre del grupo' }).fill('Teclas');
  await dlg.getByRole('group', { name: '¿Cuántas se eligen?' }).getByRole('button', { name: 'Varias' }).click();
  await dlg.getByRole('textbox', { name: 'Cuántas se eligen por llavero' }).fill('3');
  await dlg.getByRole('checkbox', { name: 'Se pueden repetir' }).check();
  await expect(dlg.getByTestId('group-rule')).toHaveText('Al vender hay que elegir exactamente 3.');
  await dlg.getByRole('textbox', { name: 'Nombre de la opción' }).fill('Letra negra');
  await dlg.getByRole('combobox', { name: '¿Qué usa Letra negra?' }).selectOption({ label: 'Tecla' });
  await expect(dlg.getByTestId('option-product')).toContainText('Sale de las existencias de Tecla');
  await shots(page, 'grupo');
  await dlg.getByRole('button', { name: 'Listo' }).click();
  await expect(page.getByTestId('option-group')).toContainText('Obligatorio · elige 3 · se pueden repetir');
  await shots(page, 'pieza-teclas');
  await page.getByRole('button', { name: 'Guardar cambios' }).first().click();
  await expect.poll(async () => (await api<{ optionGroups?: { name: string; pickCount?: number; allowRepeat?: boolean; options: { kind?: string; productId?: string }[] }[] }>(request, server.url, 'GET', `/products/${ids.llavero}`)).optionGroups
    ?.map((g) => [g.name, g.pickCount, g.allowRepeat, g.options.map((o) => [o.kind, o.productId])]))
    .toEqual([['Teclas', 3, true, [['product', ids.tecla]]]]);
});

test('Existencias: the base «Va como opción en Muñeco»', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${server.url}/existencias`);
  const row = page.getByTestId('stock-row').filter({ hasText: 'Base de muñeco' });
  await expect(row).toContainText('Va como opción en Muñeco');
  await shots(page, 'existencias');
  await expect(page.getByTestId('stock-row').filter({ has: page.getByText('Tecla', { exact: true }) })).toContainText('Va como opción en Llavero de teclas');
});
