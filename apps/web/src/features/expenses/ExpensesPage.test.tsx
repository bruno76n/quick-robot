// Ronda 9 · E (docs/mejoras/ronda-9.md §2.6, reference/ronda-9/gastos.html): Gastos is all the money that goes out. The strip says Salidas ·
// Gastos de operación · Compra de material; the rows of material say «Material»; the side shows the operating expenses by category and,
// below, the purchases of material. With no material expense everything is what it was before except the labels.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExpensesPage } from './ExpensesPage';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const item = (id: string, concept: string, category: string, amountCents: number, o: { recurring?: boolean; material?: boolean } = {}) => ({
  id, on: '2026-11-01', concept, category, amountCents, recurring: o.recurring ?? false, endsOn: null, inPeriodCents: amountCents, material: o.material ?? false,
});
const RENT = item('e1', 'Renta del local', 'Renta o espacio', 150000, { recurring: true });
const AD = item('e2', 'Publicidad en Facebook', 'Publicidad', 20000);
const PETG = item('e3', '2 rollos PETG Naranja', 'Compra de filamento', 52000, { material: true });
const BAGS = item('e4', 'Aros, argollas y bolsas', 'Compra de insumos', 68000, { material: true });

interface Fixture { items: ReturnType<typeof item>[]; operating: number; material: number; byCategory: { category: string; cents: number }[]; materialByCategory: { category: string; cents: number }[]; fixed: number }
const list = (f: Fixture) => ({
  items: f.items, page: 1, pageSize: 200, total: f.items.length, periodTotalCents: f.operating, fixedPerMonthCents: f.fixed,
  operatingExpensesCents: f.operating, materialPurchasesCents: f.material, outflowsCents: f.operating + f.material, byCategory: f.byCategory, materialByCategory: f.materialByCategory,
});
const WITH_MATERIAL: Fixture = {
  items: [RENT, PETG, AD, BAGS], operating: 170000, material: 120000, fixed: 150000,
  byCategory: [{ category: 'Renta o espacio', cents: 150000 }, { category: 'Publicidad', cents: 20000 }],
  materialByCategory: [{ category: 'Compra de insumos', cents: 68000 }, { category: 'Compra de filamento', cents: 52000 }],
};
const NO_MATERIAL: Fixture = { items: [RENT, AD], operating: 170000, material: 0, fixed: 150000, byCategory: WITH_MATERIAL.byCategory, materialByCategory: [] };
const EMPTY: Fixture = { items: [], operating: 0, material: 0, fixed: 0, byCategory: [], materialByCategory: [] };

function mount(f: Fixture) {
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    const path = new URL(url, 'http://x').pathname.replace('/api/v1', '');
    const data = path === '/expenses' ? list(f)
      : path === '/reports' ? { totals: { incomeCents: 600000, profitCents: 400000 } }
        : path === '/supplies' ? { items: [] } : { settings: {}, catalogs: { expenseCategories: [] } };
    return Promise.resolve(new Response(JSON.stringify({ data, warnings: [] }), { status: 200, headers: { 'content-type': 'application/json' } }));
  }));
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ExpensesPage /></QueryClientProvider>);
}
const strip = async () => {
  const dl = (await screen.findByTestId('expenses-summary')).querySelector('dl')!;
  return [...dl.querySelectorAll('.kp')].map((k) => [k.querySelector('dt')!.textContent, k.querySelector('dd')!.firstChild!.textContent, k.querySelector('small')?.textContent]);
};
/** The rows of the table once the list has loaded. */
const rows = async () => { await screen.findByText('Renta del local'); return within(screen.getByTestId('expense-list')).getAllByRole('row').slice(1); };

describe('Gastos · the strip of three figures', () => {
  it('says Salidas del periodo · Gastos de operación (fixed per month) · Compra de material, from the new fields', async () => {
    mount(WITH_MATERIAL);
    expect(await strip()).toEqual([
      ['Salidas del periodo', '$2,900', 'todo el dinero que salió'],
      ['Gastos de operación', '$1,700', 'se restan de la ganancia · fijos $1,500 al mes'],
      ['Compra de material', '$1,200', 'ya va en el costo de cada pieza'],
    ]);
  });

  it('with no purchases of material the first two figures are the same number and the third is $0', async () => {
    mount(NO_MATERIAL);
    expect((await strip()).map((k) => k[1])).toEqual(['$1,700', '$1,700', '$0']);
  });

  it('the subtitle is «Todo el dinero que sale del negocio · {range}» (the last 30 days of the strip)', async () => {
    mount(WITH_MATERIAL);
    await screen.findByTestId('expenses-summary');
    expect(document.querySelector('.ph .sub')!.textContent).toMatch(/^Todo el dinero que sale del negocio · .+ al .+$/);
  });

  it('with no expense at all the empty state stays, with the subtitle but no range', async () => {
    mount(EMPTY);
    expect(await screen.findByText('Registrar el primer gasto')).toBeTruthy();
    expect(document.querySelector('.ph .sub')!.textContent).toBe('Todo el dinero que sale del negocio');
    expect(screen.queryByTestId('expenses-summary')).toBeNull();
  });
});

describe('Gastos · the table', () => {
  it('«Tipo» says «Material» for a purchase of material and Fijo mensual or Variable for the rest', async () => {
    mount(WITH_MATERIAL);
    const tipo = (await rows()).map((r) => [within(r).getByRole('cell', { name: /^(Material|Fijo mensual|Variable)$/ }).textContent, within(r).getByText(/^(Renta del local|Publicidad en Facebook|2 rollos PETG Naranja|Aros, argollas y bolsas)$/).textContent]);
    expect(tipo.sort()).toEqual([['Fijo mensual', 'Renta del local'], ['Material', '2 rollos PETG Naranja'], ['Material', 'Aros, argollas y bolsas'], ['Variable', 'Publicidad en Facebook']].sort());
  });

  it('without purchases of material there is no «Material» tag', async () => {
    mount(NO_MATERIAL);
    await rows();
    expect(screen.queryByText('Material')).toBeNull();
  });

  it('«Total del periodo» is the sum of the rows listed (everything that went out); the fixed ones are operating', async () => {
    mount(WITH_MATERIAL);
    expect((await screen.findByTestId('expenses-period')).textContent).toBe('Total del periodo: $2,900 · Fijos al mes: $1,500');
  });
});

describe('Gastos · the side panels', () => {
  it('«Gastos de operación» by category, and below «Compra de material» by category with why it is not subtracted twice', async () => {
    mount(WITH_MATERIAL);
    await rows();
    const op = screen.getByRole('heading', { name: 'Gastos de operación' }).closest('section')!;
    expect(within(op).getByText('por categoría')).toBeTruthy();
    expect([...op.querySelectorAll('.hbl li')].map((li) => li.textContent)).toEqual(['Renta o espacio$1,500', 'Publicidad$200']);
    const mat = screen.getByRole('heading', { name: 'Compra de material' }).closest('section')!;
    expect(within(mat).getByText('no se resta otra vez')).toBeTruthy();
    expect([...mat.querySelectorAll('.hbl li')].map((li) => li.textContent)).toEqual(['Compra de insumos$680', 'Compra de filamento$520']);
    expect(within(mat).getByText('Lo que pagas por filamento e insumos sale del dinero, pero en la ganancia ya se cuenta pieza por pieza, por lo que usa cada una.')).toBeTruthy();
    // The panel of material sits below the operating one; the break-even stays.
    expect(op.compareDocumentPosition(mat) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Punto de equilibrio' })).toBeTruthy();
  });

  it('without purchases of material there is no panel of material', async () => {
    mount(NO_MATERIAL);
    await rows();
    expect(screen.getByRole('heading', { name: 'Gastos de operación' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Compra de material' })).toBeNull();
    expect(screen.queryByText('no se resta otra vez')).toBeNull();
  });
});
