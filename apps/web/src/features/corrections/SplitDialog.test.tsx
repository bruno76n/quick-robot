// «Dividir un insumo», step 1 (case 2.4a): the live sum message and the Siguiente button that waits for the parts to add up.
import type { SplitPreview } from '@app/contract';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SplitDialog } from './SplitDialog';

const preview: SplitPreview = {
  supplyId: 'pack', name: 'Llavero (paquete)', unit: 'pza', stock: 290, costCents: 44,
  purchases: [{ purchaseId: 'p1', on: '2026-10-01', qty: 360 }],
  items: [{ orderId: 'o5', number: 5, status: 'delivered', on: '2026-11-03', lineItemId: 'i5', name: 'Llavero con nombre', qty: 20, taken: 20 }], others: [],
};
beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: preview }), { status: 200, headers: { 'content-type': 'application/json' } })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const type = (name: string, value: string) => fireEvent.change(document.querySelector(`[name="${name}"]`)!, { target: { value } });
const next = () => screen.getByRole('button', { name: 'Siguiente' }) as HTMLButtonElement;

describe('SplitDialog · Partes', () => {
  it('says how much is missing or left over while typing and enables Siguiente only when it adds up', async () => {
    render(<QueryClientProvider client={new QueryClient()}><SplitDialog supplyId="pack" onClose={() => undefined} /></QueryClientProvider>);
    await screen.findByText(/una compra de 360 pza por \$158\.40/);
    expect(next().disabled).toBe(true);
    type('parte-0', 'Argolla'); type('cantidad-0', '120'); type('costo-0', '0.22');
    type('parte-1', 'Cadena'); type('cantidad-1', '120'); type('costo-1', '0.22');
    // 26.40 + 26.40 = 52.80 of 158.40 (360 × $0.44)
    expect(screen.getByTestId('split-sum').textContent).toBe('Suma $52.80 de $158.40: faltan $105.60.');
    expect(next().disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Agregar parte' }));
    type('parte-2', 'Pieza de encaje'); type('cantidad-2', '120'); type('costo-2', '0.885');
    // 26.40 + 26.40 + 106.20 = 159.00; the owner paid 159.00
    type('pagado-p1', '159');
    await waitFor(() => expect(screen.getByTestId('split-sum').textContent).toBe('Suma $159.00 de $159.00: cuadra con la compra.'));
    expect(next().disabled).toBe(false);
    type('costo-2', '1.2');
    expect(screen.getByTestId('split-sum').textContent).toBe('Suma $196.80 de $159.00: sobran $37.80.');
    expect(next().disabled).toBe(true);
  });

  it('step 2 lists the items that spent the supply, filled with what the system took', async () => {
    render(<QueryClientProvider client={new QueryClient()}><SplitDialog supplyId="pack" onClose={() => undefined} /></QueryClientProvider>);
    await screen.findByText(/una compra de 360/);
    type('parte-0', 'Argolla'); type('cantidad-0', '180'); type('costo-0', '0.44');
    type('parte-1', 'Cadena'); type('cantidad-1', '180'); type('costo-1', '0.44');
    type('pagado-p1', '158.4');
    fireEvent.click(next());
    await screen.findByText('Pedido #5 · Llavero con nombre');
    expect((document.querySelector('[name="g-i5-0"]') as HTMLInputElement).value).toBe('20');
    expect((document.querySelector('[name="g-i5-1"]') as HTMLInputElement).value).toBe('0');
  });

  it('step 3: «Corregir también el costo» is off, says the orders keep their cost, and the dry run and apply send the same value', async () => {
    const posts: { dryRun: boolean; correctCost: boolean }[] = [];
    const effect = { stock: [{ supplyId: 'pack', name: 'Llavero (paquete)', before: 290, after: 0 }, { supplyId: 'a', name: 'Argolla', before: 0, after: 120 }, { supplyId: 'c', name: 'Cadena', before: 0, after: 50 }], orders: [], profitDeltaCents: 0 };
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') { posts.push(JSON.parse(String(init.body))); return new Response(JSON.stringify({ data: { applied: false, correction: null, effect, costChanged: false } }), { status: 200, headers: { 'content-type': 'application/json' } }); }
      return new Response(JSON.stringify({ data: preview }), { status: 200, headers: { 'content-type': 'application/json' } });
    }));
    render(<QueryClientProvider client={new QueryClient()}><SplitDialog supplyId="pack" onClose={() => undefined} /></QueryClientProvider>);
    await screen.findByText(/una compra de 360/);
    type('parte-0', 'Argolla'); type('cantidad-0', '180'); type('costo-0', '0.44');
    type('parte-1', 'Cadena'); type('cantidad-1', '180'); type('costo-1', '0.44');
    type('pagado-p1', '158.4');
    fireEvent.click(next());
    await screen.findByText('Pedido #5 · Llavero con nombre');
    fireEvent.click(next());
    const box = (await screen.findByTestId('split-correct-cost')) as HTMLInputElement;
    expect(box.checked).toBe(false);
    expect(screen.getByTestId('split-cost-unchanged').textContent).toBe('El costo y la ganancia de los pedidos #5 no cambian. Solo cambian las existencias.');
    expect(screen.getByTestId('split-real-stock').textContent).toBe('El sistema decía 290 pza; en realidad quedan 170. Si no coincide con lo que tienes, se ajusta después con «Ajustar existencias».');
    expect(posts).toEqual([expect.objectContaining({ dryRun: true, correctCost: false })]);
    fireEvent.click(box);
    await waitFor(() => expect(posts).toHaveLength(2));
    expect(posts[1]).toMatchObject({ dryRun: true, correctCost: true });
    await waitFor(() => expect(screen.queryByTestId('split-cost-unchanged')).toBeNull());
  });
});

