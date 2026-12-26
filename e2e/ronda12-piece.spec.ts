// Ronda 12 · phase D (docs/mejoras/ronda-12.md §3, §7): the piece's «Costo real · de lo que ya imprimiste» and the profit, margin and floor
// with the real cost (case R6 in the interface); Productos shows the reference cost «con el costo real»; a piece never printed is as before.
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';
import { api, seed } from './support/order-helpers';

const PIECE = 'Llavero de 4 colores';
const m2 = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money2 = (cents: number) => m2.format(cents / 100).replace('MX', '');
/** The interface's money(): whole pesos without cents. */
const money = (cents: number) => (cents % 100 === 0 ? money2(cents).replace('.00', '') : money2(cents));

interface Real { stock: { pieces: number; avgCents: number } | null; lastPlate: { costCents: number } | null; singleCents: number }
let server: LocalServer;
let piece = '';
let never = '';

test.beforeAll(async ({ request }) => {
  server = await startServer();
  await seed(request, server.url);
  const fils = (await api<{ items: { id: string; spoolCount: number; remainingGrams: number }[] }>(request, server.url, 'GET', '/filaments')).items.filter((x) => x.spoolCount > 0 && x.remainingGrams >= 300);
  const printer = (await api<{ items: { id: string }[] }>(request, server.url, 'GET', '/printers')).items[0]!.id;
  const body = (name: string) => ({
    name, mode: 'value', priceCents: 3000, hours: 100 / 60, prepMinutes: 6, extrasCents: 0, tracksStock: true, printerId: printer,
    filaments: [{ filamentId: fils[0]!.id, grams: 45 }, { filamentId: fils[1]!.id, grams: 25 }], supplies: [],
  });
  piece = (await api<{ id: string }>(request, server.url, 'POST', '/products', body(PIECE))).id;
  never = (await api<{ id: string }>(request, server.url, 'POST', '/products', body('Llavero nunca impreso'))).id;
  // A plate of 20 whose slicer says 3 h and 200 g for all (R6: 10 g and 9 min each).
  await api(request, server.url, 'POST', '/print-plates', { on: '2026-10-30', printerId: printer, rows: [{ productId: piece, qty: 20, reason: 'stock' }], real: { minutes: 180, grams: [{ filamentId: fils[0]!.id, grams: 130 }, { filamentId: fils[1]!.id, grams: 70 }] } });
});
test.afterAll(async () => { await server.stop(); });

test('R6: the piece shows «Costo real» and its profit, margin and floor with the real cost', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const p = await api<{ realCost: Real; refCostCents: number }>(request, server.url, 'GET', `/products/${piece}`);
  const avg = p.realCost.stock!.avgCents;
  expect(p.refCostCents).toBe(avg);
  await page.goto(`${server.url}/productos/pieza?id=${piece}`);
  const block = page.getByTestId('real-cost');
  await expect(block).toContainText('Costo realde lo que ya imprimiste');
  await expect(block.locator('dl > div').nth(0)).toHaveText(`En existencias 20 piezas · promedio${money2(avg)}`);
  await expect(block.locator('dl > div').nth(1)).toHaveText(`Última placa 30 oct · 20 piezas · 10 g y 9 min c/u${money2(p.realCost.lastPlate!.costCents)}`);
  // «Una sola» is the breakdown's cost above it (the live one of the form).
  const single = (await page.locator('.pz-cost b').textContent())!.trim();
  await expect(block.locator('dl > div').nth(2)).toHaveText(`Una sola lo de arriba, si se imprime sola${single.includes('.') ? single : `${single}.00`}`);
  await expect(page.getByTestId('with-real')).toHaveText(`con el costo real (${money2(avg)})`);
  await expect(page.locator('.pz-k .g dd')).toContainText(money(3000 - avg));
  await expect(page.locator('.pz-k > div').nth(1).locator('dd')).toHaveText(`${(Math.round(((3000 - avg) / 3000) * 1000) / 10).toFixed(1)}%`);
  await expect(page.locator('.pz-st')).toContainText('sobre el costo real');
  // The «Precio mínimo» shortcut stays at one alone's cost and says so (ronda 12 adjustment).
  await expect(page.locator('.refs .ref').first().locator('small')).toHaveText(/^Precio mínimo · una sola · costo \+ /);
  await page.screenshot({ path: test.info().outputPath('r12-pieza.png'), fullPage: true });
});

test('a piece never printed shows the page as before; Productos says «con el costo real» only where it uses it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${server.url}/productos/pieza?id=${never}`);
  await expect(page.locator('.pz-st')).toBeVisible();
  await expect(page.getByTestId('real-cost')).toHaveCount(0);
  await expect(page.getByTestId('with-real')).toHaveCount(0);
  await expect(page.locator('.refs .ref').first().locator('small')).toHaveText(/^Precio mínimo · costo \+ /);
  await page.goto(`${server.url}/productos`);
  const lista = page.getByRole('button', { name: 'Lista' });
  if (await lista.count()) await lista.first().click();
  await expect(page.getByTestId('family-row').filter({ hasText: PIECE }).getByTestId('real-cost-line')).toHaveText('con el costo real');
  await expect(page.getByTestId('family-row').filter({ hasText: 'Llavero nunca impreso' }).getByTestId('real-cost-line')).toHaveCount(0);
});
