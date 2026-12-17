// Ronda 10 · phase E (docs/mejoras/ronda-10.md §4, §4.5): «Cambiar filamento» in each row of «Registrar placa». A row in PETG Negro takes
// its grams by density and its pieces go to the PETG shelf; a row for an order item already in PETG prints in it without touching anything.
// With PLATE_SHOTS=<dir> it also keeps captures of the plate for review.
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api, isoDays, seed, type Seed } from './support/order-helpers';
import { option } from './support/picker';

interface Fil { id: string; material: string; color: string; remainingGrams: number }
let server: LocalServer;
let s: Seed;
test.beforeAll(async ({ request }) => { server = await startServer(); s = await seed(request, server.url); });
test.afterAll(async () => { await server.stop(); });
test.describe.configure({ mode: 'serial' });
test.setTimeout(90_000);

const shot = async (page: Page, name: string) => { if (process.env.PLATE_SHOTS) await page.waitForTimeout(600).then(() => page.screenshot({ path: join(process.env.PLATE_SHOTS, `${name}.png`), fullPage: true })); };
const filaments = async (request: Parameters<typeof api>[0]) => (await api<{ items: Fil[] }>(request, server.url, 'GET', '/filaments')).items;
const petgNegro = (list: readonly Fil[]) => list.find((f) => f.material === 'PETG' && f.color === 'Negro')!;
type Run = { reason?: string; productId: string; qty: number; plateId?: string; filamentOverrides?: { slot: number; filamentId: string; grams: number }[] };
const runs = async (request: Parameters<typeof api>[0]) => (await api<{ items: Run[] }>(request, server.url, 'GET', '/print-runs?pageSize=200')).items.filter((r) => r.plateId);

/** Producción › Registrar placa with a first piece, then «Agregar otra pieza a la placa». */
async function openPlate(page: Page, first: string) {
  await page.goto(`${server.url}/produccion`);
  await page.getByRole('button', { name: 'Registrar placa' }).first().click();
  const one = page.getByRole('dialog');
  await one.locator('select[name=prod]').selectOption({ label: first });
  await one.getByRole('button', { name: 'Agregar otra pieza a la placa' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByTestId('plate-row')).toHaveCount(2);
  return dlg;
}

test('a row in PETG Negro: grams by density, the PETG spool, its own shelf; the other row as always', async ({ page, request }) => {
  const hulk = s.products.get('Hulk · puño')!.id;
  const own = (await api<{ filaments: { filamentId: string; grams: number }[] }>(request, server.url, 'GET', `/products/${hulk}`)).filaments[0]!;
  const before = await filaments(request);
  const petg = petgNegro(before);
  const ownFil = before.find((f) => f.id === own.filamentId)!;
  await page.setViewportSize({ width: 1440, height: 900 });
  const dlg = await openPlate(page, 'Hulk · puño');
  const row = dlg.getByTestId('plate-row').nth(0);
  await row.getByRole('textbox', { name: 'Cantidad de Hulk · puño' }).fill('2');
  await expect(row.getByTestId('plate-fil')).toHaveText(new RegExp(`^${ownFil.material} ${ownFil.color}`));
  await row.getByRole('button', { name: /Cambiar filamento/ }).click();
  await page.getByRole('listbox').getByRole('option', { name: /PETG Negro/ }).click();
  await expect(row.getByTestId('plate-fil')).toContainText(`PETG Negro en lugar de ${ownFil.material} ${ownFil.color}`);
  // 40 g of PLA are 41 g of PETG (case R10.1): 2 × 41 g.
  await expect(row.getByTestId('fil-note')).toContainText(`${own.grams} g de la pieza son 41 g`);
  await expect(row).toContainText(/2 × .* · 41 g/);
  const second = dlg.getByTestId('plate-row').nth(1);
  await second.locator('.pkr-b').click();
  await option(page, 'Llavero con nombre').click();
  await expect(second.getByTestId('plate-fil')).not.toContainText('en lugar de');
  await expect(dlg.getByTestId('spool-use').filter({ hasText: 'PETG Negro' })).toHaveCount(1);
  await shot(page, 'placa-filamento-1440');
  for (const width of [820, 390]) { await page.setViewportSize({ width, height: 900 }); await shot(page, `placa-filamento-${width}`); }
  await page.setViewportSize({ width: 1440, height: 900 });
  await dlg.getByRole('button', { name: 'Registrar placa' }).click();
  await expect(page.getByText('Placa registrada.')).toBeVisible();

  const mine = (await runs(request)).filter((r) => r.productId === hulk);
  expect(mine.map((r) => [r.qty, r.filamentOverrides?.map((o) => [o.slot, o.filamentId, o.grams])])).toEqual([[2, [[0, petg.id, 41]]]]);
  const llavero = (await runs(request)).find((r) => r.productId === s.products.get('Llavero con nombre')!.id)!;
  expect(llavero.filamentOverrides ?? []).toEqual([]);
  const after = await filaments(request);
  expect(after.find((f) => f.id === own.filamentId)!.remainingGrams).toBeCloseTo(ownFil.remainingGrams, 6);
  expect(petgNegro(after).remainingGrams).toBeLessThanOrEqual(petg.remainingGrams - 82 + 1e-6);
  const shelf = await api<{ shelves?: { filKey: string; physical: number }[] }>(request, server.url, 'GET', `/stock/${hulk}`);
  expect(shelf.shelves?.find((x) => x.filKey === `0:${petg.id}`)?.physical).toBe(2);
});

test('a row for an order item in PETG Negro prints in PETG without touching «Cambiar»', async ({ page, request }) => {
  const hulk = s.products.get('Hulk · puño')!;
  const petg = petgNegro(await filaments(request));
  const order = await api<{ id: string; number: number; items: { id: string }[] }>(request, server.url, 'POST', '/orders', {
    customerId: s.customerId, channelId: s.channelId, createdOn: isoDays(0), dueOn: isoDays(5), accepted: true, note: '',
    items: [{ kind: 'piece', productId: hulk.id, qty: 3, priceCents: hulk.listCents, filamentOverrides: [{ slot: 0, filamentId: petg.id }] }],
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  const dlg = await openPlate(page, 'Hulk · puño');
  const row = dlg.getByTestId('plate-row').nth(0);
  await row.getByRole('textbox', { name: 'Cantidad de Hulk · puño' }).fill('3');
  await row.getByRole('combobox', { name: '¿Para qué? (Hulk · puño)' }).selectOption({ label: `Pedido #${order.number}` });
  await expect(row.getByTestId('plate-fil')).toContainText('PETG Negro en lugar de');
  await dlg.getByTestId('plate-row').nth(1).getByRole('button', { name: /Quitar/ }).click();
  await dlg.getByRole('button', { name: 'Registrar placa' }).click();
  await expect(page.getByText('Placa registrada.')).toBeVisible();
  // A good print for an order is not tied to it in the list (only failures are, ronda 6): it is the «order» row of this piece.
  const mine = (await runs(request)).filter((r) => r.reason === 'order' && r.productId === hulk.id);
  expect(mine.map((r) => [r.qty, r.filamentOverrides?.map((o) => o.filamentId)])).toEqual([[3, [petg.id]]]);
});
