// Ronda 9 · phase C (docs/mejoras/ronda-9.md §2.3): what each entry of «Cuadrar» opens. Each one leads to the dialog of before:
// «Contar lo que hay» to «Ajustar existencias», «Los pedidos ya hechos gastaron otra cosa» to «Recalcular lo gastado», «Un paquete traía piezas
// distintas» to «Dividir un insumo», «Corregir un pedido» to «Corregir lo gastado» (new: the order is chosen first) and the history to its list.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CorrectionsDialog } from './CorrectionsList';
import { CuadrarFlowDialog } from './CuadrarFlows';
import { isCorrectableOrder } from './rules';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const json = (data: unknown) => Promise.resolve(new Response(JSON.stringify({ data }), { status: 200, headers: { 'content-type': 'application/json' } }));
const order = (id: string, number: number, customer: string, status: string, items: { kind: string; productId: string | null }[]) => ({
  id, number, customer, status, itemsText: 'Llavero', totalCents: 1000, items: items.map((i) => ({ ...i, name: 'Llavero', qty: 1, parts: [] })),
});
const PIECE = { kind: 'piece', productId: 'p1' };
const ORDERS = [
  order('o3', 3, 'Ana Pérez', 'delivered', [PIECE]),
  order('o4', 4, 'Luis', 'cancelled', [PIECE]),
  order('o5', 5, 'Marta', 'accepted', [{ kind: 'set', productId: null }]),
  order('o6', 6, 'Rosa', 'in_production', [{ kind: 'piece', productId: null }]),
  order('o7', 7, 'Beto', 'quoted', [{ kind: 'set', productId: null }, PIECE]),
];
const supply = (id: string, name: string, usedIn: 'piece' | 'order') => ({ id, name, unit: 'pza', costCents: 22, stock: 120, minimum: 10, status: 'ok', note: '', usedIn, supplier: null });
const SUPPLIES = [supply('s1', 'Aro', 'piece'), supply('s2', 'Cinta', 'order')];

/** The API as the dialogs see it: lists, the detail of what was chosen and the previews each dialog asks for. */
function api(extra: Record<string, unknown> = {}) {
  const seen: string[] = [];
  vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
    const path = new URL(url, 'http://x').pathname.replace('/api/v1', '');
    seen.push(`${init?.method ?? 'GET'} ${path}`);
    const answers: Record<string, unknown> = {
      '/orders': { items: ORDERS, page: 1, pageSize: 200, total: ORDERS.length },
      '/orders/o3': { ...ORDERS[0], status: 'delivered', runsLogged: true, items: [{ id: 'i3', kind: 'piece', productId: 'p1', name: 'Llavero con nombre', qty: 20, priceCents: 1500, spentSupplies: [{ supplyId: 's1', name: 'Aro', unit: 'pza', quantity: 20 }] }] },
      '/supplies': { items: SUPPLIES, page: 1, pageSize: 200, total: 2 },
      '/supplies/s1': { ...SUPPLIES[0], movements: [], products: [] },
      '/supplies/recalc-consumption': { since: null, ordersTouched: 0, costChangedCents: 0, matching: [], supplies: [] },
      ...extra,
    };
    return path in answers ? json(answers[path]) : Promise.resolve(new Response(JSON.stringify({ code: 'NOT_FOUND', message: 'x' }), { status: 404, headers: { 'content-type': 'application/json' } }));
  }));
  return seen;
}
const mount = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const next = () => screen.getByRole('button', { name: 'Siguiente' }) as HTMLButtonElement;
const pick = (name: string, value: string) => fireEvent.change(document.querySelector(`select[name="${name}"]`)!, { target: { value } });
const never = () => { throw new Error('not expected'); };

describe('isCorrectableOrder (also the rule of «Insumos gastados» on the order)', () => {
  it('is any order that is not cancelled and has a piece with a product', () => {
    expect(ORDERS.map((o) => isCorrectableOrder(o as never))).toEqual([true, false, false, false, true]);
  });
});

describe('Corregir un pedido', () => {
  it('lists only the orders whose items can be corrected, as «#folio · cliente · estado», the latest first', async () => {
    api();
    mount(<CuadrarFlowDialog flow="order" onClose={never} onRecalcApplied={never} />);
    expect(await screen.findByRole('heading', { name: 'Corregir un pedido' })).toBeTruthy();
    const select = await waitFor(() => { const s = document.querySelector('select[name="pedido"]') as HTMLSelectElement; expect(s.options.length).toBeGreaterThan(1); return s; });
    expect([...select.options].map((o) => o.textContent)).toEqual(['Elegir pedido', '#7 · Beto · Cotizado', '#3 · Ana Pérez · Entregado']);
    expect(next().disabled).toBe(true);
  });

  it('says so when no order has items that spend supplies', async () => {
    api({ '/orders': { items: [ORDERS[1], ORDERS[2]], page: 1, pageSize: 200, total: 2 } });
    mount(<CuadrarFlowDialog flow="order" onClose={never} onRecalcApplied={never} />);
    expect(await screen.findByText('No hay pedidos con artículos que gasten insumos.')).toBeTruthy();
    expect(document.querySelector('select[name="pedido"]')).toBeNull();
  });

  it('after choosing the order, opens «Corregir lo gastado» for it', async () => {
    const seen = api();
    mount(<CuadrarFlowDialog flow="order" onClose={never} onRecalcApplied={never} />);
    await waitFor(() => expect((document.querySelector('select[name="pedido"]') as HTMLSelectElement).options.length).toBe(3));
    pick('pedido', 'o3');
    fireEvent.click(next());
    expect(await screen.findByRole('heading', { name: 'Corregir lo gastado' })).toBeTruthy();
    expect(seen).toContain('GET /orders/o3');
    expect(await screen.findByText('Llavero con nombre × 20 · Pedido #3 · Entregado · $300')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Corregir un pedido' })).toBeNull();
  });
});

describe('Contar lo que hay', () => {
  it('asks which supply (all of them) and opens «Ajustar existencias» for it', async () => {
    const seen = api();
    mount(<CuadrarFlowDialog flow="count" onClose={never} onRecalcApplied={never} />);
    expect(await screen.findByRole('heading', { name: 'Contar lo que hay' })).toBeTruthy();
    const select = await waitFor(() => { const s = document.querySelector('select[name="insumo"]') as HTMLSelectElement; expect(s.options.length).toBe(3); return s; });
    expect([...select.options].map((o) => o.textContent)).toEqual(['Elegir insumo', 'Aro', 'Cinta']);
    expect(next().disabled).toBe(true);
    pick('insumo', 's1');
    fireEvent.click(next());
    expect(await screen.findByRole('heading', { name: 'Ajustar existencias' })).toBeTruthy();
    expect(seen).toContain('GET /supplies/s1');
    expect(screen.getByText('Aro · en el sistema: 120 pza')).toBeTruthy();
  });
});

describe('the other two entries', () => {
  it('«Los pedidos ya hechos gastaron otra cosa» opens «Recalcular lo gastado»', async () => {
    api();
    mount(<CuadrarFlowDialog flow="recalc" onClose={never} onRecalcApplied={never} />);
    expect(await screen.findByRole('heading', { name: 'Recalcular lo gastado' })).toBeTruthy();
  });

  it('the supply open in the drawer comes already chosen, when the entry can use it (Dividir only takes the ones used in pieces)', async () => {
    api();
    mount(<CuadrarFlowDialog flow="split" supplyId="s1" onClose={never} onRecalcApplied={never} />);
    await waitFor(() => expect((document.querySelector('select[name="insumo"]') as HTMLSelectElement).value).toBe('s1'));
    expect(next().disabled).toBe(false);
    cleanup();
    mount(<CuadrarFlowDialog flow="count" supplyId="s2" onClose={never} onRecalcApplied={never} />);
    await waitFor(() => expect((document.querySelector('select[name="insumo"]') as HTMLSelectElement).value).toBe('s2'));
    cleanup();
    mount(<CuadrarFlowDialog flow="split" supplyId="s2" onClose={never} onRecalcApplied={never} />); // s2 is used in orders: not an option, nothing is chosen
    await waitFor(() => expect((document.querySelector('select[name="insumo"]') as HTMLSelectElement).options.length).toBe(2));
    expect((document.querySelector('select[name="insumo"]') as HTMLSelectElement).value).toBe('');
    expect(next().disabled).toBe(true);
  });

  it('«Un paquete traía piezas distintas» asks for the supply (only the ones used in pieces) and goes on to «Dividir un insumo»', async () => {
    api({ '/supplies/s1/split-preview': { supplyId: 's1', name: 'Aro', unit: 'pza', stock: 120, costCents: 22, purchases: [{ purchaseId: 'p1', on: '2026-10-01', qty: 120 }], items: [], others: [] } });
    mount(<CuadrarFlowDialog flow="split" onClose={never} onRecalcApplied={never} />);
    expect(await screen.findByRole('heading', { name: 'Dividir un insumo' })).toBeTruthy();
    const select = await waitFor(() => { const s = document.querySelector('select[name="insumo"]') as HTMLSelectElement; expect(s.options.length).toBe(2); return s; });
    expect([...select.options].map((o) => o.textContent)).toEqual(['Elegir insumo', 'Aro']);
    pick('insumo', 's1');
    fireEvent.click(next());
    expect(await screen.findByText(/una compra de 120 pza/)).toBeTruthy();
  });
});

describe('Historial de correcciones', () => {
  const correction = (id: string, n: number, extra: Record<string, unknown> = {}) => ({
    id, kind: 'order_consumption', reason: 'count', note: null, createdAt: '2026-11-21T10:00:00.000Z', createdBy: 'u', undoneAt: null, canUndo: true, profitDeltaCents: -500,
    summary: { orderNumber: n, itemName: 'Llavero' }, ...extra,
  });

  it('lists the corrections, the latest first, each with «Deshacer»; the one that was undone says «Deshecha»', async () => {
    api({ '/corrections': { items: [correction('c2', 9), correction('c1', 3, { undoneAt: '2026-11-22T10:00:00.000Z', canUndo: false })] } });
    mount(<CorrectionsDialog onClose={never} />);
    expect(await screen.findByRole('heading', { name: 'Historial de correcciones' })).toBeTruthy();
    const rows = await screen.findAllByTestId('correction-row');
    expect(rows).toHaveLength(2);
    expect(rows[0]!.textContent).toContain('Corregir lo gastado · Pedido #9');
    expect(within(rows[0]!).getByTestId('undo-correction')).toBeTruthy();
    expect(within(rows[1]!).queryByTestId('undo-correction')).toBeNull();
    expect(within(rows[1]!).getByText('Deshecha')).toBeTruthy();
  });

  it('«Deshacer» undoes that correction', async () => {
    const seen = api({ '/corrections': { items: [correction('c2', 9)] }, '/corrections/c2/undo': correction('c2', 9, { undoneAt: '2026-11-22T10:00:00.000Z', canUndo: false }) });
    mount(<CorrectionsDialog onClose={never} />);
    fireEvent.click(await screen.findByTestId('undo-correction'));
    await waitFor(() => expect(seen).toContain('POST /corrections/c2/undo'));
  });

  it('says so when there is none, and «Cerrar» closes it', async () => {
    api({ '/corrections': { items: [] } });
    const onClose = vi.fn();
    mount(<CorrectionsDialog onClose={onClose} />);
    expect(await screen.findByText('Todavía no hay correcciones.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(onClose).toHaveBeenCalled();
  });
});
