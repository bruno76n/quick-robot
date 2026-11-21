// «Recalcular lo gastado»: the differences state (checkboxes dim rows, count and disable the button) and the «Todo cuadra» state.
import type { RecalcPreview } from '@app/contract';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RecalcDialog } from './RecalcDialog';

const row = (orderId: string, n: number, product: string, should: number, deducted: number, lessThanTaken = false) => ({ orderId, orderNumber: n, lineItemId: `${orderId}-i`, product, pieces: 20, should, deducted, diff: should - deducted, spentOn: '2026-11-03', lessThanTaken });
const sup = (supplyId: string, name: string, before: number, after: number, rows: ReturnType<typeof row>[]) => ({ supplyId, name, unit: 'pza', stockBefore: before, stockAfter: after, deltaQty: after - before, negative: after < 0, rows });
const withDiffs: RecalcPreview = {
  since: null, ordersTouched: 2, costChangedCents: 0, matching: [{ supplyId: 'cla', name: 'Clavito', unit: 'pza', stock: 120 }],
  supplies: [sup('aro', 'Aro', 230, 180, [row('o7', 7, 'Llavero de taza', 100, 50)]), sup('ari', 'Arito', 120, -5, [row('o5', 5, 'Llavero con nombre', 20, 0), row('o7', 7, 'Llavero de taza', 50, 0, true)])],
};
const allMatch: RecalcPreview = { since: null, ordersTouched: 0, costChangedCents: 0, matching: [], supplies: [] };
const posts: unknown[] = [];
function mount(preview: RecalcPreview) {
  vi.stubGlobal('fetch', vi.fn(async (_u: string, init?: RequestInit) => {
    if (init?.method === 'POST') { posts.push(JSON.parse(String(init.body))); return new Response(JSON.stringify({ data: { ...preview, applied: true, correctionId: 'c1' } }), { status: 200, headers: { 'content-type': 'application/json' } }); }
    return new Response(JSON.stringify({ data: preview }), { status: 200, headers: { 'content-type': 'application/json' } });
  }));
  render(<QueryClientProvider client={new QueryClient()}><RecalcDialog onClose={() => undefined} onApplied={() => undefined} /></QueryClientProvider>);
}
afterEach(() => { cleanup(); vi.unstubAllGlobals(); posts.length = 0; });

describe('RecalcDialog', () => {
  it('lists the supplies with a checkbox, «Cuadra» without one, and the lessThanTaken mark', async () => {
    mount(withDiffs);
    await screen.findByRole('heading', { name: 'Recalcular lo gastado' });
    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
    expect(within(screen.getByTestId('recalc-match')).getByText('Cuadra')).toBeTruthy();
    expect(screen.getByText('La receta de hoy gasta menos de lo que se descontó')).toBeTruthy();
    expect(screen.getByText('Quedaría en negativo: ajustar después.')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Aplicar a 2 insumos' }) as HTMLButtonElement).disabled).toBe(false);
  });
  it('groups «Por pedido» by order, each with its supplies, per-piece quantity and «—» where nothing is missing', async () => {
    mount({ ...withDiffs, supplies: [...withDiffs.supplies, sup('cad', 'Cadenita', 120, 120, [row('o5', 5, 'Llavero con nombre', 20, 20)])] });
    await screen.findByRole('heading', { name: 'Recalcular lo gastado' });
    const cards = screen.getAllByTestId('recalc-orders');
    expect(cards).toHaveLength(2);
    expect(within(cards[0]!).getByText('Pedido #5 · Llavero con nombre')).toBeTruthy();
    expect(within(cards[0]!).getByText('20 piezas · 3 nov')).toBeTruthy();
    expect(within(cards[0]!).getAllByText('1 por pieza')).toHaveLength(2);
    expect(within(cards[0]!).getByText('—')).toBeTruthy();
    expect(within(cards[1]!).getByText('Pedido #7 · Llavero de taza')).toBeTruthy();
  });
  it('unchecking dims the supply, counts the checked ones and disables the button with none', async () => {
    mount(withDiffs);
    await screen.findByRole('heading', { name: 'Recalcular lo gastado' });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Cuadrar Arito' }));
    const arito = screen.getAllByTestId('recalc-supply')[1]!;
    expect(arito.getAttribute('data-on')).toBe('false');
    const rowsOf = (id: string) => [...document.querySelectorAll(`[data-supply="${id}"]`)];
    expect(rowsOf('ari').map((r) => r.getAttribute('data-on'))).toEqual(['false', 'false']);
    expect(rowsOf('aro').map((r) => r.getAttribute('data-on'))).toEqual(['true']);
    expect(screen.queryByText('Quedaría en negativo: ajustar después.')).toBeNull();
    expect(screen.getByRole('button', { name: 'Aplicar a 1 insumo' })).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Cuadrar Aro' }));
    expect((screen.getByRole('button', { name: 'Aplicar a 0 insumos' }) as HTMLButtonElement).disabled).toBe(true);
  });
  it('applies only the checked supplies', async () => {
    mount(withDiffs);
    await screen.findByRole('heading', { name: 'Recalcular lo gastado' });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Cuadrar Arito' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar a 1 insumo' }));
    await waitFor(() => expect(posts).toEqual([{ supplyIds: ['aro'] }]));
  });
  it('says «Todo cuadra» with only «Cerrar» when there is nothing to recalculate', async () => {
    mount(allMatch);
    expect((await screen.findByTestId('recalc-all-match')).textContent).toBe('Lo que gastaron los pedidos ya hechos coincide con la receta de hoy. No hay nada que recalcular.');
    expect(screen.getByRole('heading', { name: 'Recalcular lo gastado' })).toBeTruthy();
    expect(screen.getByText('Todo cuadra.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Aplicar/ })).toBeNull();
  });
});
