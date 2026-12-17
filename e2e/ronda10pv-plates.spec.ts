// Ronda 10 · phase C (docs/mejoras/ronda-10.md §2.3–2.5): «Registrar placa» from the dialog of one piece («Agregar otra pieza a la placa»),
// the plate of case P2 with its numbers, the slicer's total (case P3), the part that waits in «En partes» and the one that completes it (case P4).
// With PLATE_SHOTS=<dir> it also keeps captures of the dialog and of Producción for review.
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api } from './support/order-helpers';
import { option } from './support/picker';

interface Fil { id: string; material: string; color: string; spoolCount: number; remainingGrams: number }
let server: LocalServer;
const ids: Record<string, string> = {};
test.beforeAll(async ({ request }) => {
  server = await startServer();
  const fils = (await api<{ items: Fil[] }>(request, server.url, 'GET', '/filaments')).items.filter((f) => f.spoolCount > 0 && f.remainingGrams >= 300);
  const [a, b] = fils;
  const piece = (name: string, extra: Record<string, unknown>) => ({ name, mode: 'value', priceCents: 12000, hours: 1, extrasCents: 0, filaments: [], supplies: [], tracksStock: true, ...extra });
  const post = async (body: unknown) => (await api<{ id: string }>(request, server.url, 'POST', '/products', body)).id;
  ids.mono = await post(piece('Mono de nieve', { prepMinutes: 8, filaments: [{ filamentId: a!.id, grams: 22, minutes: 35 }, { filamentId: b!.id, grams: 4, minutes: 12 }] }));
  ids.llavero = await post(piece('Llavero con switch', { prepMinutes: 6, filaments: [{ filamentId: b!.id, grams: 9, minutes: 25 }] }));
  ids.servi = await post(piece('Servilletero de placa', { hours: 2.5, filaments: [{ filamentId: b!.id, grams: 45 }] }));
  ids.solo = await post(piece('Llavero de 45 g', { hours: 0.5, filaments: [{ filamentId: b!.id, grams: 45 }] }));
});
test.afterAll(async () => { await server.stop(); });
test.describe.configure({ mode: 'serial' });
test.setTimeout(90_000);

const shot = async (page: Page, name: string) => { if (process.env.PLATE_SHOTS) await page.screenshot({ path: join(process.env.PLATE_SHOTS, `${name}.png`), fullPage: true }); };

/** Chooses the piece of a row of the plate with its picker. */
async function pieceOf(page: Page, row: number, name: string) {
  const r = page.getByRole('dialog').getByTestId('plate-row').nth(row);
  await r.locator('.pkr-b').click();
  await option(page, name).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
  return r;
}

test('caso P2 on screen: the plate shows 8 min, 5 h 23 min and 5 h 31 min · 106 g, and the slicer adjusts it (caso P3)', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${server.url}/produccion`);
  await page.getByRole('button', { name: 'Registrar placa' }).first().click();
  const one = page.getByRole('dialog');
  await one.locator('select[name=prod]').selectOption({ label: 'Mono de nieve' });
  await one.getByRole('button', { name: 'Agregar otra pieza a la placa' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByTestId('plate-row')).toHaveCount(2);
  const mono = dlg.getByTestId('plate-row').nth(0);
  await mono.getByRole('combobox', { name: 'Parte de Mono de nieve' }).selectOption({ index: 2 });
  await mono.getByRole('textbox', { name: 'Cantidad de Mono de nieve' }).fill('4');
  await expect(mono).toContainText('4 × 12 min');
  const llav = await pieceOf(page, 1, 'Llavero con switch');
  await llav.getByRole('textbox', { name: 'Cantidad de Llavero con switch' }).fill('5');
  await dlg.getByRole('button', { name: 'Agregar pieza' }).click();
  await pieceOf(page, 2, 'Servilletero de placa');
  await expect(dlg.locator('.pl-sum')).toContainText('8 min');
  await expect(dlg.locator('.pl-sum')).toContainText('5 h 23 min');
  await expect(dlg.locator('.pl-sum')).toContainText('5 h 31 min · 106 g');
  await expect(dlg.locator('.pl-out')).toContainText('+5 × Llavero con switch a Existencias.');
  await expect(dlg.locator('.pl-out')).toContainText(/4 × Mono de nieve, parte \S+: falta parte /);
  await dlg.getByRole('textbox', { name: 'Horas del laminador' }).fill('5');
  await dlg.getByRole('textbox', { name: 'Minutos del laminador' }).fill('10');
  await dlg.getByRole('textbox', { name: /Gramos .*laminador/ }).last().fill('100');
  await expect(dlg).toContainText('Cada renglón tardó 6% menos y usó 6% menos filamento.');
  await shot(page, 'placa-1440');
  for (const width of [820, 390]) { await page.setViewportSize({ width, height: 900 }); await shot(page, `placa-${width}`); }
  await dlg.getByRole('button', { name: 'Registrar placa' }).click();
  await expect(page.getByText('Placa registrada.')).toBeVisible();

  const runs = (await api<{ items: { productId: string; qty: number; hours: number; plateId?: string; partSlot?: number }[] }>(request, server.url, 'GET', '/print-runs?pageSize=200')).items.filter((r) => r.plateId);
  expect(runs.length).toBe(3);
  const monoRun = runs.find((r) => r.productId === ids.mono)!;
  expect(monoRun.partSlot).toBe(1);
  // 4 × 11.52 min (case P3) is 0.77 h.
  expect(monoRun.hours).toBeCloseTo(0.77, 2);
});

test('the part waits in «En partes»; «Registrar placa» there completes 4 monos (caso P4)', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${server.url}/produccion`);
  const panel = page.getByRole('region', { name: 'En partes' }).or(page.locator('.en-partes'));
  await expect(panel.getByTestId('parts-row')).toContainText('4 × Mono de nieve');
  await expect(panel.getByTestId('parts-row')).toContainText(/Falta: parte /);
  await shot(page, 'produccion-partes-1440');
  const before = (await api<{ physical: number }>(request, server.url, 'GET', `/stock/${ids.mono}`)).physical;
  await panel.getByRole('button', { name: 'Registrar placa' }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.locator('.pl-out')).toContainText('+4 × Mono de nieve completos a Existencias.');
  await dlg.getByRole('button', { name: 'Registrar placa' }).click();
  await expect(page.getByText(/Se juntaron 4 piezas completas/)).toBeVisible();
  expect((await api<{ physical: number }>(request, server.url, 'GET', `/stock/${ids.mono}`)).physical).toBe(before + 4);
  await expect(page.locator('.en-partes')).toHaveCount(0);
});

test('the piece editor shows Preparación, the time of each colour and that it can be printed in parts', async ({ page }) => {
  for (const width of [1440, 820, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${server.url}/productos/pieza?id=${ids.mono}`);
    await expect(page.getByText('Se puede imprimir en 2 partes, una por color.')).toBeVisible();
    await expect(page.getByText(/Tiempo por pieza = la suma de sus colores \(35 min \+ 12 min\)\. Una pieza sola tarda 8 min \+ 47 min = 55 min\./)).toBeVisible();
    await shot(page, `pieza-partes-${width}`);
  }
});

test('the grams of the plate are written in each filament card, with two models and after taking one out', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${server.url}/produccion`);
  await page.getByRole('button', { name: 'Registrar placa' }).first().click();
  const one = page.getByRole('dialog');
  await one.locator('select[name=prod]').selectOption({ label: 'Llavero de 45 g' });
  await one.locator('input[name=cant]').fill('10');
  await one.getByRole('button', { name: 'Agregar otra pieza a la placa' }).click();
  const dlg = page.getByRole('dialog');
  await pieceOf(page, 1, 'Llavero con switch');
  // Two models: the grams are in the filament's card, written with what was computed (10 × 45 + 9 = 459 g), and editable.
  const grams = dlg.getByTestId('spool-use').getByRole('textbox', { name: /Gramos .*laminador/ });
  await expect(grams).toHaveCount(1);
  await expect(grams).toHaveValue('459');
  // Taking a model out keeps them; what the slicer says for the plate (100 g for 10 llaveros) splits in proportion.
  await dlg.getByTestId('plate-row').nth(1).getByRole('button', { name: /Quitar/ }).click();
  await expect(dlg.getByTestId('plate-row')).toHaveCount(1);
  await expect(grams).toHaveValue('450');
  await grams.fill('100');
  await expect(dlg).toContainText('usó 78% menos filamento');
  await expect(dlg.getByTestId('plate-row').first()).toContainText('10 × 30 min · 10 g');
  await grams.scrollIntoViewIfNeeded();
  await page.screenshot({ path: process.env.PLATE_SHOTS ? join(process.env.PLATE_SHOTS, 'placa-gramos-1440.png') : undefined });
  await page.setViewportSize({ width: 390, height: 900 });
  await grams.scrollIntoViewIfNeeded();
  await page.screenshot({ path: process.env.PLATE_SHOTS ? join(process.env.PLATE_SHOTS, 'placa-gramos-390.png') : undefined });
  await dlg.getByRole('button', { name: 'Registrar placa' }).click();
  await expect(page.getByText(/Placa registrada|Impresión registrada/)).toBeVisible();
  const runs = (await api<{ items: { productId: string; qty: number; filaments: { grams: number }[] }[] }>(request, server.url, 'GET', '/print-runs?pageSize=200')).items.filter((r) => r.productId === ids.solo);
  expect(runs.length).toBe(1);
  expect(runs[0]!.qty).toBe(10);
  expect(runs[0]!.filaments.reduce((a, f) => a + f.grams, 0)).toBeCloseTo(100, 1);
});
