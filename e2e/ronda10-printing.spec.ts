// Ronda 10 · phase C (docs/mejoras/ronda-10.md §2.2, §2.3, §2.6): «Cambiar filamento» in Registrar impresión and in Poner en producción.
// A print of Hulk · puño in PETG Negro takes from the PETG Negro spool, never from its own filament, and its pieces get their own shelf;
// an order item changed in «Poner en producción» is saved in that filament and Producción shows the job with its color.
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api, createOrder, seed, type Seed } from './support/order-helpers';
import { openRegisterPrint } from './support/ronda9-doors';
import { openStartProduction } from './support/ronda10-doors';

interface Fil { id: string; material: string; color: string; hex: string; remainingGrams: number }
let server: LocalServer;
let s: Seed;
test.beforeAll(async ({ request }) => { server = await startServer(); s = await seed(request, server.url); });
test.afterAll(async () => { await server.stop(); });
test.describe.configure({ mode: 'serial' });
test.setTimeout(60_000);

const filaments = async (request: Parameters<typeof api>[0]) => (await api<{ items: Fil[] }>(request, server.url, 'GET', '/filaments')).items;
const petgNegro = (list: readonly Fil[]) => list.find((f) => f.material === 'PETG' && f.color === 'Negro')!;

test('Registrar impresión in PETG Negro: grams by density, the PETG spool, and a shelf of its own', async ({ page, request }) => {
  const hulk = s.products.get('Hulk · puño')!.id;
  const own = (await api<{ filaments: { filamentId: string; grams: number }[] }>(request, server.url, 'GET', `/products/${hulk}`)).filaments[0]!;
  const before = await filaments(request);
  const petg = petgNegro(before);
  const ownFil = before.find((f) => f.id === own.filamentId)!;
  const physical0 = (await api<{ physical: number }>(request, server.url, 'GET', `/stock/${hulk}`)).physical;

  const dlg = await openRegisterPrint(page, server.url, { what: 'piece', why: 'stock', result: 'ok' });
  await dlg.locator('select[name=prod]').selectOption({ label: 'Hulk · puño' });
  await dlg.locator('input[name=cant]').fill('2');
  await expect(dlg.getByTestId('spool-use')).toBeVisible();
  await expect(dlg.getByText(/en lugar de/)).toHaveCount(0);
  await dlg.getByRole('button', { name: /Cambiar filamento/ }).click();
  await expect(dlg.getByRole('listbox').getByRole('option').first()).toContainText('El de la pieza');
  await dlg.getByRole('listbox').getByRole('option', { name: /PETG Negro/ }).click();
  await expect(dlg.getByText(`en lugar de ${ownFil.material} ${ownFil.color}`)).toBeVisible();
  // 40 g of PLA are 41 g of PETG (40 × 1.27 ÷ 1.24 = 40.97, case R10.1).
  await expect(dlg.getByTestId('fil-note')).toHaveText(`El PETG pesa un poco más que el ${ownFil.material}: ${own.grams} g de la pieza son 41 g. Si tu laminador dice otra cosa, corrígelo.`);
  await expect(dlg.getByRole('textbox', { name: 'Gramos usados de PETG Negro' })).toHaveValue('82');
  await dlg.getByRole('button', { name: 'Registrar impresión' }).click();
  await expect(page.locator('.toast[role=status]')).toContainText(/registrad/);

  const after = await filaments(request);
  expect(after.find((f) => f.id === own.filamentId)!.remainingGrams).toBeCloseTo(ownFil.remainingGrams, 6);
  expect(petgNegro(after).remainingGrams).toBeLessThanOrEqual(petg.remainingGrams - 82 + 1e-6);
  expect((await api<{ physical: number }>(request, server.url, 'GET', `/stock/${hulk}`)).physical).toBe(physical0);
  const row = (await api<{ items: { productId: string; members: { productId: string; shelves?: { filKey: string; physical: number }[] }[]; shelves?: { filKey: string; physical: number }[] }[] }>(request, server.url, 'GET', '/stock?pageSize=200')).items
    .flatMap((x) => [x, ...x.members]).find((x) => x.productId === hulk && x.shelves)!;
  expect(row.shelves!.map((x) => [x.filKey, x.physical])).toEqual([['', physical0], [`0:${petg.id}`, 2]]);
});

test('Poner en producción in PETG Negro: the item is saved in it and Producción shows the job with its color', async ({ page, request }) => {
  const o = await createOrder(request, server.url, s, { accepted: true, items: [{ name: 'Doctor Doom · busto', qty: 1 }] });
  const petg = petgNegro(await filaments(request));
  const dlg = await openStartProduction(page, server.url, o.id);
  const slot = dlg.getByTestId('fil-slot');
  await expect(slot).toHaveCount(1);
  await slot.getByRole('button', { name: /Cambiar filamento/ }).click();
  await dlg.getByRole('listbox').getByRole('option', { name: /PETG Negro/ }).click();
  await expect(slot.getByText(/en lugar de/)).toBeVisible();
  await expect(slot.getByText('PETG Negro', { exact: true })).toBeVisible();
  await dlg.getByRole('button', { name: 'Poner en producción' }).click();
  await expect(page.locator('.toast[role=status]')).toContainText(/producción/i);

  const order = await api<{ status: string; items: { filamentOverrides?: { slot: number; filamentId: string }[] }[] }>(request, server.url, 'GET', `/orders/${o.id}`);
  expect(order.status).toBe('in_production');
  expect(order.items[0]!.filamentOverrides?.map((x) => [x.slot, x.filamentId])).toEqual([[0, petg.id]]);
  const job = (await api<{ items: { queue: { orderId: string; hexes?: string[] }[] }[] }>(request, server.url, 'GET', '/printers')).items.flatMap((p) => p.queue).find((q) => q.orderId === o.id)!;
  expect(job.hexes).toEqual([petg.hex]);
  await page.goto(`${server.url}/produccion`);
  await expect(page.getByTestId('job-swatches').first()).toBeVisible();
});
