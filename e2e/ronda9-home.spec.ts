// Ronda 9 · phase F (docs/mejoras/ronda-9.md §2.7): Inicio warns when supplies do not match the orders already made, and its button leads to
// «Cuadrar › Recalcular lo gastado». The seed has three supplies that do not match (the same ones Insumos names).
import { expect, test } from './support/test';
import { startServer, type LocalServer } from './support/server';

let server: LocalServer;
test.beforeAll(async () => { server = await startServer(); });
test.afterAll(async () => { await server.stop(); });
test.setTimeout(60_000);

test('Inicio says how many supplies do not match, in «Para revisar», and «Cuadrar» opens Recalcular lo gastado', async ({ page }) => {
  await page.goto(`${server.url}/inicio`);
  const row = page.getByTestId('attentions').locator('li').filter({ hasText: 'no cuadran con los pedidos ya hechos' });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('3 insumos no cuadran con los pedidos ya hechos.');
  // It can wait: it sits in the group of what is for review, with the backup, not in the urgent ones.
  await expect(page.getByTestId('attentions').locator('[data-severity=review]').filter({ hasText: 'Para revisar' }).locator('li').filter({ hasText: 'no cuadran con los pedidos ya hechos' })).toHaveCount(1);
  await row.getByRole('link', { name: 'Cuadrar' }).click();
  await expect(page).toHaveURL(/\/materiales\?tab=insumos&cuadrar=recalcular$/);
  const dlg = page.getByRole('dialog', { name: 'Recalcular lo gastado' });
  await expect(dlg).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  await expect(page).toHaveURL(/\/materiales\?tab=insumos$/);
});
