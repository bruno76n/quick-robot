// Ronda 10 · phase F (docs/mejoras/ronda-10.md §4.6): in a row of «Registrar placa» in another filament, «Guardar también como variante»
// saves the variant and its pieces go to it; the next plate in that filament says «Ya tienes la variante» and «Usarla» prints the variant.
// With PLATE_SHOTS=<dir> it also keeps captures of the plate for review.
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api, seed, type Seed } from './support/order-helpers';

interface Listed { id: string; parentId: string | null; variantLabel: string | null; displayName: string }
let server: LocalServer;
let s: Seed;
test.beforeAll(async ({ request }) => { server = await startServer(); s = await seed(request, server.url); });
test.afterAll(async () => { await server.stop(); });
test.describe.configure({ mode: 'serial' });
test.setTimeout(90_000);

const shot = async (page: Page, name: string) => { if (process.env.PLATE_SHOTS) await page.waitForTimeout(600).then(() => page.screenshot({ path: join(process.env.PLATE_SHOTS, `${name}.png`), fullPage: true })); };
const variantOf = async (request: Parameters<typeof api>[0], parentId: string) => (await api<{ items: Listed[] }>(request, server.url, 'GET', '/products/options')).items.find((p) => p.parentId === parentId && p.variantLabel === 'PETG Negro');

/** Producción › Registrar placa with Hulk · puño and another row, Hulk in PETG Negro. */
async function plateInPetg(page: Page, qty: string) {
  await page.goto(`${server.url}/produccion`);
  await page.getByRole('button', { name: 'Registrar placa' }).first().click();
  const one = page.getByRole('dialog');
  await one.locator('select[name=prod]').selectOption({ label: 'Hulk · puño' });
  await one.getByRole('button', { name: 'Agregar otra pieza a la placa' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByTestId('plate-row').nth(1).getByRole('button', { name: /Quitar/ }).click();
  const row = dlg.getByTestId('plate-row').first();
  await row.getByRole('textbox', { name: 'Cantidad de Hulk · puño' }).fill(qty);
  await row.getByRole('button', { name: /Cambiar filamento/ }).click();
  await page.getByRole('listbox').getByRole('option', { name: /PETG Negro/ }).click();
  return { dlg, row };
}

test('«Guardar también como variante «PETG Negro»»: the variant is saved and the 2 printed are its own', async ({ page, request }) => {
  const hulk = s.products.get('Hulk · puño')!.id;
  expect(await variantOf(request, hulk)).toBeUndefined();
  const physical0 = (await api<{ physical: number }>(request, server.url, 'GET', `/stock/${hulk}`)).physical;
  await page.setViewportSize({ width: 1440, height: 900 });
  const { dlg, row } = await plateInPetg(page, '2');
  const box = row.getByTestId('save-as-variant');
  await expect(box).not.toBeChecked();
  await expect(row).toContainText('Guardar también como variante «PETG Negro»');
  await box.check();
  await expect(dlg.locator('.pl-out')).toContainText('Hulk · puño · PETG Negro (variante nueva)');
  await shot(page, 'placa-variante-1440');
  await dlg.getByRole('button', { name: 'Registrar placa' }).click();
  await expect(page.locator('.toast[role=status]')).toContainText('Se guardó la variante «PETG Negro».');

  const v = (await variantOf(request, hulk))!;
  expect(v.displayName).toBe('Hulk · puño · PETG Negro');
  expect((await api<{ physical: number }>(request, server.url, 'GET', `/stock/${v.id}`)).physical).toBe(2);
  expect((await api<{ physical: number; shelves?: unknown[] }>(request, server.url, 'GET', `/stock/${hulk}`)).physical).toBe(physical0);
});

test('the next plate in PETG Negro: «Ya tienes la variante», no box, and «Usarla» prints the variant', async ({ page, request }) => {
  const hulk = s.products.get('Hulk · puño')!.id;
  const v = (await variantOf(request, hulk))!;
  await page.setViewportSize({ width: 1440, height: 900 });
  const { dlg, row } = await plateInPetg(page, '1');
  await expect(row.getByTestId('has-variant')).toHaveText('Ya tienes la variante «PETG Negro». Usarla');
  await expect(row.getByTestId('save-as-variant')).toHaveCount(0);
  await row.getByRole('button', { name: 'Usarla' }).click();
  await expect(row.getByRole('textbox', { name: 'Cantidad de Hulk · puño · PETG Negro' })).toBeVisible();
  await expect(row.getByTestId('plate-fil')).not.toContainText('en lugar de');
  await dlg.getByRole('button', { name: 'Registrar placa' }).click();
  await expect(page.getByText('Placa registrada.')).toBeVisible();
  expect((await api<{ physical: number }>(request, server.url, 'GET', `/stock/${v.id}`)).physical).toBe(3);
  // Only one variant in PETG Negro: nothing was duplicated.
  expect((await api<{ items: Listed[] }>(request, server.url, 'GET', '/products/options')).items.filter((p) => p.parentId === hulk && p.variantLabel === 'PETG Negro')).toHaveLength(1);
});
