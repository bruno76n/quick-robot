// «Cancelar pedido» (case 2.6a): the three choices for the deposit and the live effect on the profit.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CancelDialog, cancelNumbers } from './CancelDialog';

const order = {
  id: 'o11', number: 11, status: 'in_production', customer: { name: 'Taquería Los Compadres' }, items: [], stockReserved: null, filamentDeducted: true, suggestedLossCents: 1707,
  totals: { totalCents: 50000, paidCents: 20000, owedCents: 30000 },
};
let sent: unknown;
beforeEach(() => {
  sent = undefined;
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'POST') { sent = JSON.parse(String(init.body)); return new Response(JSON.stringify({ data: { ...order, number: 11 } }), { status: 200, headers: { 'content-type': 'application/json' } }); }
    return new Response(JSON.stringify({ data: order }), { status: 200, headers: { 'content-type': 'application/json' } });
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const show = () => render(<QueryClientProvider client={new QueryClient()}><CancelDialog id="o11" onClose={() => undefined} /></QueryClientProvider>);
const t = (id: string) => screen.getByTestId(id).textContent;

describe('cancelNumbers', () => {
  it('case 2.6a: refunded $80 → retained $120 and effect $102.93; all refunded → −$17.07; kept → $182.93', () => {
    const part = cancelNumbers(20000, 'part', '80', '17.07', 1707);
    expect(part.refundCents).toBe(8000);
    expect(part.retained).toBeCloseTo(120, 6);
    expect(part.profitEffect).toBeCloseTo(102.93, 6);
    expect(cancelNumbers(20000, 'all', '', '17.07', 1707).profitEffect).toBeCloseTo(-17.07, 6);
    expect(cancelNumbers(20000, 'none', '', '17.07', 1707).profitEffect).toBeCloseTo(182.93, 6);
  });
  it('a partial amount must be strictly between 0 and what was paid; loss 0 is allowed', () => {
    expect(cancelNumbers(20000, 'part', '0', '0', 1707).refundCents).toBeNull();
    expect(cancelNumbers(20000, 'part', '200', '0', 1707).refundCents).toBeNull();
    expect(cancelNumbers(20000, 'part', '80', '0', 1707).profitEffect).toBeCloseTo(120, 6);
    expect(cancelNumbers(0, 'all', '', '', 0)).toMatchObject({ refundCents: 0, profitEffect: 0 });
  });
});

describe('CancelDialog', () => {
  it('shows the proposed loss and the effect of each choice live', async () => {
    show();
    await screen.findByText('¿Qué pasó con el anticipo de $200.00?');
    expect((document.querySelector('[name="perdida"]') as HTMLInputElement).value).toBe('17.07');
    expect(t('cancel-net')).toMatch(/17\.07/);
    fireEvent.click(screen.getByLabelText(/Me lo quedé/));
    expect(t('cancel-kept')).toBe('$200.00');
    expect(t('cancel-net')).toBe('$182.93');
    fireEvent.change(document.querySelector('[name="devuelto"]')!, { target: { value: '80' } });
    expect((screen.getByLabelText(/Devolví una parte/) as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByLabelText(/Devolví una parte/));
    expect(t('cancel-refund')).toBe('$80.00');
    expect(t('cancel-kept')).toBe('$120.00');
    expect(t('cancel-net')).toBe('$102.93');
    fireEvent.change(document.querySelector('[name="perdida"]')!, { target: { value: '0' } });
    expect(t('cancel-net')).toBe('$120.00');
  });

  it('sends the refund and the loss', async () => {
    show();
    await screen.findByText('Se devolvió todo');
    fireEvent.click(screen.getByLabelText(/Devolví una parte/));
    fireEvent.change(document.querySelector('[name="devuelto"]')!, { target: { value: '80' } });
    fireEvent.change(document.querySelector('[name="motivo"]')!, { target: { value: 'No lo quiso' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Cancelar pedido' }).at(-1)!);
    await vi.waitFor(() => expect(sent).toEqual({ reason: 'No lo quiso', refundCents: 8000, lossCents: 1707 }));
  });
});
