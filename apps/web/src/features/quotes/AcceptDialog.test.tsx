// «Cliente aceptó»: an item that becomes a variant asks for its label, the customer is required when the quote has none.
import type { QuoteView } from '@app/contract';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AcceptDialog, acceptBlockers, acceptVariants } from './AcceptDialog';

const quote: QuoteView = {
  id: 'q5', number: 5, folio: 'C-5', customerId: null, customerName: 'Cafetería Alma', status: 'draft', expired: false, validUntil: '2026-12-05', note: null, orderId: null, orderNumber: null, createdOn: '2026-11-20', sentOn: null,
  items: [
    { id: 'i1', position: 0, productId: 'p1', name: 'Llavero de taza', quantity: 2, priceCents: 1500, totalCents: 3000, overrides: {}, colorHours: {}, hours: 1, costCents: 379, minPriceCents: 600, needsProduct: null, colorOptions: [] },
    { id: 'i2', position: 1, productId: 'p2', name: 'Llavero robot', quantity: 1, priceCents: 3000, totalCents: 3000, overrides: { filaments: [{ filamentId: 'neg', grams: 18 }] }, colorHours: {}, hours: 1.8, costCents: 1272, minPriceCents: 1900, needsProduct: 'variant', colorOptions: [] },
    { id: 'i3', position: 2, productId: null, name: 'Letrero', quantity: 1, priceCents: 9000, totalCents: 9000, overrides: {}, colorHours: {}, hours: 3, costCents: 2000, minPriceCents: 3000, needsProduct: 'product', colorOptions: [] },
  ],
  totalCents: 15000, costCents: 4000, profitCents: 11000, marginPct: 73,
};
const json = (data: unknown) => new Response(JSON.stringify({ data }), { status: 200, headers: { 'content-type': 'application/json' } });
const calls: { url: string; body: unknown }[] = [];
beforeEach(() => {
  calls.length = 0;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') { calls.push({ url, body: JSON.parse(String(init.body)) }); return json({ quote, order: { id: 'o12', number: 12 } }); }
    if (url.includes('/customers')) return json([{ id: 'c1', name: 'Cafetería Alma' }]);
    if (url.includes('/filaments')) return json({ items: [{ id: 'neg', material: 'PLA', color: 'Negro' }], page: 1, pageSize: 200, total: 1 });
    return json({});
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('acceptBlockers / acceptVariants', () => {
  it('a variant needs a typed label, an estimated piece does not, and the customer is required', () => {
    expect(acceptBlockers(quote, '', {})).toEqual({ needsCustomer: true, missingLabels: ['i2'] });
    expect(acceptBlockers(quote, 'c1', { i2: '  ' }).missingLabels).toEqual(['i2']);
    expect(acceptBlockers(quote, 'c1', { i2: 'Negro' })).toEqual({ needsCustomer: false, missingLabels: [] });
    expect(acceptVariants(quote, { i2: ' Negro ' })).toEqual([{ itemId: 'i2', label: 'Negro' }, { itemId: 'i3' }]);
  });
});

describe('AcceptDialog', () => {
  const renderIt = () => render(<QueryClientProvider client={new QueryClient()}><AcceptDialog quote={quote} onClose={() => undefined} /></QueryClientProvider>);
  it('says which items become a variant or a product and does not create the order without the label and the customer', async () => {
    renderIt();
    expect(screen.getByText('Se guarda como variante.', { exact: false })).toBeTruthy();
    expect(screen.getByText(/Se guarda como producto nuevo/)).toBeTruthy();
    expect(screen.getAllByTestId('accept-variant')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Crear pedido' }));
    expect(await screen.findByText('Escribir el nombre de la variante (por ejemplo, el color).')).toBeTruthy();
    expect(screen.getByText('Elegir el cliente para crear el pedido.')).toBeTruthy();
    expect(calls).toHaveLength(0);
  });
  it('with the label and the customer it sends the variants and the deposit', async () => {
    renderIt();
    await screen.findByRole('option', { name: 'Cafetería Alma' });
    fireEvent.change(document.querySelector('[name="cliente"]')!, { target: { value: 'c1' } });
    fireEvent.change(document.querySelector('[name="variante-i2"]')!, { target: { value: 'Negro' } });
    fireEvent.change(document.querySelector('[name="anticipo"]')!, { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear pedido' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]!.url).toContain('/quotes/q5/accept');
    expect(calls[0]!.body).toMatchObject({ customerId: 'c1', depositCents: 2000, variants: [{ itemId: 'i2', label: 'Negro' }, { itemId: 'i3' }] });
  });
});
