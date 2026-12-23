// Ronda 11 · phase E (docs/mejoras/ronda-11.md §4, reference/ronda-11/placa-colores.html): «Varios colores» in a row of «Registrar placa».
// Case C1: a Tecla with 20 in each of three letter colours takes 6 + 60 × 14 = 846 min and is saved as three rows of the piece, each colour
// to its own shelf of Existencias. With PLATE_SHOTS=<dir> it keeps captures at 1440, 820 and 390.
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api } from './support/order-helpers';
import { pick } from './support/picker';

interface Fil { id: string; material: string; color: string; spoolCount: number; remainingGrams: number }
let server: LocalServer;
let fils: Fil[] = [];
let tecla = '';
test.beforeAll(async ({ request }) => {
  server = await startServer();
  fils = (await api<{ items: Fil[] }>(request, server.url, 'GET', '/filaments')).items.filter((x) => x.spoolCount > 0 && x.remainingGrams >= 300).slice(0, 4);
  tecla = (await api<{ id: string }>(request, server.url, 'POST', '/products', {
    name: 'Tecla', mode: 'value', priceCents: 500, hours: 14 / 60, prepMinutes: 6, // 12 + 2 min by colour: 14 min each extrasCents: 0, tracksStock: true, supplies: [],
    filaments: [{ filamentId: fils[0]!.id, grams: 2, minutes: 12 }, { filamentId: fils[1]!.id, grams: 0.3, minutes: 2 }],
  })).id;
});
test.afterAll(async () => { await server.stop(); });
test.setTimeout(90_000);

const name = (f: Fil) => `${f.material} ${f.color}`;
const shots = async (page: Page) => {
  if (!process.env.PLATE_SHOTS) return;
  for (const width of [1440, 820, 390]) { await page.setViewportSize({ width, height: 900 }); await page.waitForTimeout(400); await page.screenshot({ path: join(process.env.PLATE_SHOTS, `placa-colores-${width}.png`), fullPage: true }); }
  await page.setViewportSize({ width: 1440, height: 900 });
};

test('caso C1: 20 of each letter colour in one row: 14 h 6 min, three rows of Tecla and +20 on each shelf', async ({ page, request }) => {
  const [, letter, second, third] = fils;
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${server.url}/produccion`);
  await page.getByRole('button', { name: 'Registrar placa' }).first().click();
  await page.getByRole('dialog').locator('select[name=prod]').selectOption({ label: 'Tecla' });
  await page.getByRole('dialog').getByRole('button', { name: 'Agregar otra pieza a la placa' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByTestId('plate-row').nth(1).getByRole('button', { name: /Quitar/ }).click();
  const row = dlg.getByTestId('plate-row').first();
  const many = row.getByRole('group', { name: 'Colores de Tecla' }).getByRole('button', { name: 'Varios colores' });
  await many.focus();
  await page.keyboard.press('Enter');
  await expect(row.getByRole('combobox', { name: 'Qué filamento cambia en Tecla' })).toHaveValue('1');
  const colours = row.getByTestId('plate-colour');
  await expect(colours.first()).toContainText('el de la pieza');
  await colours.first().getByRole('textbox', { name: `Piezas en ${name(letter!)}` }).fill('20');
  await pick(page, colours.nth(1).locator('.pkr-b'), name(second!));
  await colours.nth(1).getByRole('textbox', { name: `Piezas en ${name(second!)}` }).fill('20');
  await row.getByRole('button', { name: 'Otro color' }).click();
  await pick(page, colours.nth(2).locator('.pkr-b'), name(third!));
  await colours.nth(2).getByRole('textbox', { name: `Piezas en ${name(third!)}` }).fill('20');
  await expect(row.getByTestId('plate-colours-total')).toHaveText('60 pza');
  await expect(dlg).toContainText('14 h 6 min');
  await expect(dlg).toContainText(`+20 × Tecla en ${name(second!)} a Existencias.`);
  // The switch and the colour lines: no serious or critical axe violation, and the switch works with the keyboard (§9).
  const axe = await new AxeBuilder({ page }).include('[data-testid=plate-colours]').include('[data-testid=plate-colours-switch]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([]);
  await expect(row.getByRole('button', { name: 'Varios colores' })).toHaveAttribute('aria-pressed', 'true');
  await shots(page);
  await dlg.getByRole('button', { name: 'Registrar placa' }).click();
  await expect(dlg).toHaveCount(0);

  type Run = { productId: string; qty: number; plateId?: string; filamentOverrides?: { slot: number; filamentId: string }[] };
  const runs = (await api<{ items: Run[] }>(request, server.url, 'GET', '/print-runs?pageSize=200')).items.filter((r) => r.plateId && r.productId === tecla);
  expect(runs.map((r) => [r.qty, (r.filamentOverrides ?? []).map((o) => `${o.slot}:${o.filamentId}`).join()]).sort()).toEqual(
    [[20, ''], [20, `1:${second!.id}`], [20, `1:${third!.id}`]].sort(),
  );
  const shelf = async (filKey: string) => (await api<{ physical: number }>(request, server.url, 'GET', `/stock/${tecla}${filKey ? `?filKey=${encodeURIComponent(filKey)}` : ''}`)).physical;
  expect([await shelf(''), await shelf(`1:${second!.id}`), await shelf(`1:${third!.id}`)]).toEqual([20, 20, 20]);
});

test('with one piece: «Varios colores» is there too and opens the rows with the piece in its own colour and the amount typed', async ({ page }) => {
  const [, letter, second] = fils;
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${server.url}/produccion`);
  await page.getByRole('button', { name: 'Registrar placa' }).first().click();
  const dlg = page.getByRole('dialog');
  await dlg.locator('select[name=prod]').selectOption({ label: 'Tecla' });
  await dlg.locator('input[name=cant]').fill('12');
  const one = dlg.getByRole('group', { name: 'Colores de Tecla' });
  await expect(one.getByRole('button', { name: 'Un color' })).toHaveAttribute('aria-pressed', 'true');
  await one.getByRole('button', { name: 'Varios colores' }).click();
  const row = dlg.getByTestId('plate-row');
  await expect(row).toHaveCount(1);
  await expect(row.getByRole('button', { name: 'Varios colores' })).toHaveAttribute('aria-pressed', 'true');
  const colours = row.getByTestId('plate-colour');
  await expect(colours).toHaveCount(2);
  await expect(colours.first()).toContainText('el de la pieza');
  await expect(colours.first().getByRole('textbox', { name: `Piezas en ${name(letter!)}` })).toHaveValue('12');
  await pick(page, colours.nth(1).locator('.pkr-b'), name(second!));
  await colours.nth(1).getByRole('textbox', { name: `Piezas en ${name(second!)}` }).fill('8');
  await expect(row.getByTestId('plate-colours-total')).toHaveText('20 pza');
  await expect(dlg).toContainText(`+12 × Tecla en ${name(letter!)} a Existencias.`);
  await expect(dlg).toContainText(`+8 × Tecla en ${name(second!)} a Existencias.`);
});
