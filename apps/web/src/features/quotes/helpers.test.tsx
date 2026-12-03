// Quote helpers (ronda 7 §2.7, case 2.7b): state labels, filters, the live total and what the customer sees (never cost or profit).
import type { QuoteView } from '@app/contract';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Sheet, type Business } from '../../components/DocumentSheet';
import { es } from '../../i18n/es';
import { countOf, customerDoc, customerText, draftOf, draftValid, estimatedItem, liveTotals, matches, productItem, setColorHours, stateOf, swapFilament, toInput } from './helpers';

const item = (over: Partial<QuoteView['items'][number]>): QuoteView['items'][number] => ({
  id: 'i1', position: 0, productId: 'p1', name: 'Llavero de taza', quantity: 2, priceCents: 1500, totalCents: 3000, overrides: {}, colorHours: {}, hours: 1, costCents: 379, minPriceCents: 600, needsProduct: null, colorOptions: [], ...over,
});
// Case 2.7b: 2 llaveros de taza at $15 (cost $3.7895) and 1 llavero robot in black at $30 (cost $12.7168): total $60, cost $20.2958.
const quote: QuoteView = {
  id: 'q5', number: 5, folio: 'C-5', customerId: null, customerName: 'Cafetería Alma', status: 'draft', expired: false, validUntil: '2026-12-05', note: null, orderId: null, orderNumber: null, createdOn: '2026-11-20', sentOn: null,
  items: [item({}), item({ id: 'i2', position: 1, name: 'Llavero robot', quantity: 1, priceCents: 3000, totalCents: 3000, costCents: 1272, overrides: { filaments: [{ filamentId: 'neg', grams: 18 }] }, hours: 1.8, needsProduct: 'variant' })],
  totalCents: 6000, costCents: 2030, profitCents: 3970, marginPct: 66.2,
};
const business: Business = { name: 'Eje Z', trade: 'Impresión 3D', phone: '555', email: '', city: '', quoteValidDays: 15, footer: '' };
afterEach(cleanup);

describe('quote states and filters', () => {
  it('«Vencida» is a sent quote whose validity passed; the other states keep their name', () => {
    expect(stateOf({ status: 'sent', expired: true })).toBe('expired');
    expect(stateOf({ status: 'sent', expired: false })).toBe('sent');
    expect(stateOf({ status: 'draft', expired: true })).toBe('draft');
    expect(stateOf({ status: 'lost', expired: true })).toBe('lost');
    expect([es.screens.quotes.state.draft, es.screens.quotes.state.sent, es.screens.quotes.state.accepted, es.screens.quotes.state.lost, es.screens.quotes.state.expired]).toEqual(['Borrador', 'Enviada', 'Aceptada', 'No aceptada', 'Vencida']);
  });
  it('filters Todas · Borrador · Enviadas · Aceptadas · No aceptadas count by status (an expired one is still «Enviadas»)', () => {
    const all = [{ status: 'draft' }, { status: 'sent' }, { status: 'sent' }, { status: 'accepted' }, { status: 'lost' }] as const;
    expect(['all', 'draft', 'sent', 'accepted', 'lost'].map((f) => countOf(all, f as 'all'))).toEqual([5, 1, 2, 1, 1]);
    expect(matches({ status: 'sent' }, 'draft')).toBe(false);
  });
});

describe('the quote while typing', () => {
  it('case 2.7b: total $60.00, cost $20.30, profit $39.70 (66.2 %) from the costs per piece in cents', () => {
    const d = draftOf(quote);
    const t = liveTotals(d, [379, 1272]);
    expect(t.total).toBeCloseTo(60, 6);
    expect(t.cost).toBeCloseTo(20.3, 6);
    expect(t.profit).toBeCloseTo(39.7, 6);
    expect(t.marginPct).toBeCloseTo(66.2, 1);
  });
  it('a new price moves the total and the profit at once; an empty quantity makes the draft invalid', () => {
    const d = draftOf(quote);
    d.items[1] = { ...d.items[1]!, price: 40 };
    expect(liveTotals(d, [379, 1272]).total).toBe(70);
    d.items[0] = { ...d.items[0]!, qty: 0 };
    expect(draftValid(d)).toBe(false);
  });
  it('grams typed with the two decimals of the slicer are sent with one, the only form the server takes', () => {
    const d = draftOf(quote);
    d.items[1] = { ...d.items[1]!, overrides: { filaments: [{ filamentId: 'neg', grams: 18.26 }] } };
    expect(toInput(d).items[1]!.overrides!.filaments).toEqual([{ filamentId: 'neg', grams: 18.3 }]);
    expect(toInput(d).items[0]!.overrides).not.toHaveProperty('filaments');
  });
  it('swapping a color keeps the grams and takes the hours typed for that color; hours typed for the color in use are the item hours', () => {
    const base = productItem({ id: 'p2', displayName: 'Llavero robot', listCents: 3000, hours: 1.5 });
    const own = [{ filamentId: 'bla', grams: 18 }];
    const typed = setColorHours(base, 'neg', 1.8, 'bla');
    expect(typed.hours).toBe(1.5);
    const black = swapFilament(typed, own, 0, 'neg');
    expect(black.overrides.filaments).toEqual([{ filamentId: 'neg', grams: 18 }]);
    expect(black.hours).toBe(1.8);
    expect(setColorHours(black, 'neg', 2, 'neg').hours).toBe(2);
    const body = toInput({ customerId: '', customerName: ' Cafetería Alma ', validUntil: '2026-12-05', note: '', items: [black, { ...estimatedItem(), name: 'Letrero' }] });
    expect(body.customerName).toBe('Cafetería Alma');
    expect(body.items[0]).toMatchObject({ productId: 'p2', quantity: 1, priceCents: 3000, colorHours: { neg: 1.8 } });
    expect(body.items[1]).toMatchObject({ productId: null, name: 'Letrero' });
  });
});

describe('what the customer sees', () => {
  const FORBIDDEN = [/costo/i, /ganancia/i, /margen/i, /20\.30/, /39\.70/, /3\.79/, /12\.72/, /66\.2/];
  it('the text for the customer has the pieces, quantities, prices, total and validity, and no cost or profit', () => {
    const text = customerText(quote, business);
    expect(text).toContain('Eje Z · Cotización C-5');
    expect(text).toContain('Cliente: Cafetería Alma');
    expect(text).toContain('2 × Llavero de taza — $15 c/u = $30');
    expect(text).toContain('1 × Llavero robot — $30 c/u = $30');
    expect(text).toContain('Total: $60');
    expect(text).toContain('Válida hasta el');
    for (const f of FORBIDDEN) expect(text).not.toMatch(f);
  });
  it('the printable sheet carries no cost or profit either, and says the quote folio and validity', () => {
    const { container } = render(<Sheet kind="quote" d={customerDoc(quote)} b={business} phone="" />);
    const text = container.textContent ?? '';
    expect(text).toContain('C-5');
    expect(text).toContain('Válida hasta');
    expect(text).toContain('$60');
    for (const f of FORBIDDEN) expect(text).not.toMatch(f);
  });
});
