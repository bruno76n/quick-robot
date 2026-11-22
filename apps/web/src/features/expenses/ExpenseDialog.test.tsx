// Ronda 9 · E (docs/mejoras/ronda-9.md §2.6, reference/ronda-9/gasto-nuevo.html): the dialog of an expense tells, by the category chosen, whether it
// is money that went out and is not subtracted from the profit again (a purchase of material) or it is subtracted. The fields are the ones of always.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { es } from '../../i18n/es';
import { ExpenseDialog } from './ExpenseDialog';
import type { ExpenseView } from './api';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const CATEGORIES = [
  ...['Renta o espacio', 'Servicios', 'Mantenimiento y refacciones', 'Herramientas', 'Publicidad', 'Envíos', 'Sueldo propio'].map((name) => ({ name, hex: null, isMaterialPurchase: false })),
  ...['Compra de filamento', 'Compra de insumos', 'Compra de equipo'].map((name) => ({ name, hex: null, isMaterialPurchase: true })),
  { name: 'Otros', hex: null, isMaterialPurchase: false },
];
const MATERIAL_NOTICE = 'Compra de material. Cuenta como dinero que salió. No se resta otra vez de la ganancia: el costo del filamento ya va en cada pieza que vendes.';
const OPERATING_NOTICE = 'Se resta de la ganancia del periodo.';
const ROLLS_LINE = 'Los rollos se siguen agregando en Materiales para saber el costo por gramo; agregarlos no es un gasto.';

function mount(expense: ExpenseView | null = null, categories = CATEGORIES) {
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    const path = new URL(url, 'http://x').pathname.replace('/api/v1', '');
    const data = path === '/supplies' ? { items: [] } : { settings: {}, catalogs: { expenseCategories: categories } };
    return Promise.resolve(new Response(JSON.stringify({ data, warnings: [] }), { status: 200, headers: { 'content-type': 'application/json' } }));
  }));
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ExpenseDialog expense={expense} onClose={() => undefined} /></QueryClientProvider>);
}
/** The select of the category once the catalogs have loaded (its options are in). */
const category = async () => { await screen.findByRole('option', { name: 'Servicios' }); return document.querySelector('select[name=cat]') as HTMLSelectElement; };
const choose = async (name: string) => { fireEvent.change(await category(), { target: { value: name } }); };
const notice = () => screen.getByTestId('expense-notice');

describe('the notice of the category', () => {
  it('a purchase of material says it counts as money out and is not subtracted again', async () => {
    mount();
    await choose('Compra de filamento');
    expect(notice().textContent).toBe(MATERIAL_NOTICE);
    expect(notice().querySelector('b')!.textContent).toBe('Compra de material.');
    expect(screen.queryByText(OPERATING_NOTICE)).toBeNull();
    await choose('Compra de insumos');
    expect(notice().textContent).toBe(MATERIAL_NOTICE);
    await choose('Compra de equipo');
    expect(notice().textContent).toBe(MATERIAL_NOTICE);
  });

  it('any other category says it is subtracted from the profit of the period, and the notice changes back and forth', async () => {
    mount();
    await choose('Publicidad');
    expect(notice().textContent).toBe(OPERATING_NOTICE);
    await choose('Compra de filamento');
    expect(notice().textContent).toBe(MATERIAL_NOTICE);
    await choose('Otros');
    expect(notice().textContent).toBe(OPERATING_NOTICE);
  });

  it('the first category of the list (not of material) starts with the operating notice', async () => {
    mount();
    await category();
    expect(notice().textContent).toBe(OPERATING_NOTICE);
  });

  it('under the notice, always, the line that spools are added in Materiales and are not an expense', async () => {
    mount();
    await choose('Publicidad');
    expect(screen.getByText(ROLLS_LINE)).toBeTruthy();
    await choose('Compra de filamento');
    expect(screen.getByText(ROLLS_LINE)).toBeTruthy();
    expect(notice().compareDocumentPosition(screen.getByText(ROLLS_LINE)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('editing an expense that is a purchase of material opens with the material notice', async () => {
    mount({ id: 'e1', on: '2026-11-05', concept: 'Rollo PLA Gris', category: 'Compra de filamento', amountCents: 30000, recurring: false, endsOn: null, inPeriodCents: 30000, material: true });
    expect((await category()).value).toBe('Compra de filamento');
    expect(notice().textContent).toBe(MATERIAL_NOTICE);
  });

  it('a category that is no longer in the list keeps what the server said of the expense', async () => {
    mount({ id: 'e1', on: '2026-11-05', concept: 'Rollo', category: 'Filamento viejo', amountCents: 30000, recurring: false, endsOn: null, inPeriodCents: 30000, material: true });
    await category();
    expect(notice().textContent).toBe(MATERIAL_NOTICE);
  });
});

describe('the example of each category', () => {
  it('the three categories of material have theirs, in the style of the others', () => {
    const examples = es.screens.expenses.categoryExamples as Record<string, string>;
    for (const name of ['Compra de filamento', 'Compra de insumos', 'Compra de equipo', 'Herramientas', 'Mantenimiento y refacciones']) expect(examples[name], name).toBeTruthy();
  });

  it('a purchase of filament shows its example', async () => {
    mount();
    await choose('Compra de filamento');
    expect(screen.getByTestId('expense-example').textContent).toBe(`Compra de filamento: ${es.screens.expenses.categoryExamples['Compra de filamento' as never]}.`);
  });
});

describe('the fields are the ones of always', () => {
  it('Concepto, Categoría, Monto, Fecha, Hasta and «Se repite cada mes»', async () => {
    mount();
    await category();
    for (const name of ['concepto', 'cat', 'monto', 'fecha', 'fin', 'rec']) expect(document.querySelector(`[name=${name}]`), name).toBeTruthy();
  });
});
