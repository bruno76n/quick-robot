// Ronda 9 · phase B (docs/mejoras/ronda-9.md §2.2): the menu of 12, Materiales with its sections in the address, the old addresses that
// redirect with their parameters, the switch (the gray one of Productos) and the `g` shortcuts.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRootRoute, createRoute, createRouter, parseSearchWith, RouterProvider, stringifySearchWith } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { router } from '../../app/router';
import { NAV } from '../../components/AppShell';
import { filterItems, localItems, usePalette } from '../../components/CommandPalette';
import { CommandLayer, GOTO, installShortcuts } from '../../components/Shortcuts';
import { isTab, LEGACY, materialsHref, materialsSearch, TABS, validateMaterialsSearch } from '../../lib/materials';
import { setNavigator } from '../../lib/nav';
import { MaterialsPage } from './MaterialsPage';

const F = '0191d3a0-1111-7000-8000-000000000001';
const S = '0191d3a0-2222-7000-8000-000000000002';
const went: string[] = [];
beforeEach(() => { went.length = 0; setNavigator(async (href) => { went.push(href); }); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); usePalette.getState().set({ palette: false, shortcuts: false }); });

describe('the menu of 12 (ronda-9 §2.2)', () => {
  it('has exactly 12 entries, in the order of the table, with Materiales in Taller', () => {
    const entries = NAV.flatMap(([group, items]) => items.map((i) => [group, i.label, i.to]));
    expect(entries).toEqual([
      [null, 'Inicio', '/inicio'], ['Vender', 'Productos', '/productos'], ['Vender', 'Ventas', '/ventas'], ['Vender', 'Pedidos', '/pedidos'],
      ['Taller', 'Materiales', '/materiales'], ['Taller', 'Impresoras', '/impresoras'], ['Taller', 'Producción', '/produccion'], ['Taller', 'Existencias', '/existencias'],
      ['Negocio', 'Clientes', '/clientes'], ['Negocio', 'Gastos', '/gastos'], ['Negocio', 'Reportes', '/reportes'], ['Negocio', 'Ajustes', '/ajustes'],
    ]);
  });
});

describe('the addresses of Materiales', () => {
  it('materialsHref: the section always goes in `tab`, then only the parameters of that section, in a fixed order', () => {
    expect(materialsHref('filamentos')).toBe('/materiales?tab=filamentos');
    expect(materialsHref('filamentos', { f: F })).toBe(`/materiales?tab=filamentos&f=${F}`);
    expect(materialsHref('filamentos', { r: S, a: 'pesar' })).toBe(`/materiales?tab=filamentos&r=${S}&a=pesar`);
    expect(materialsHref('insumos', { i: S, compra: '1' })).toBe(`/materiales?tab=insumos&i=${S}&compra=1`);
    expect(materialsHref('comprar')).toBe('/materiales?tab=comprar');
    // Another section's parameters are dropped.
    expect(materialsHref('insumos', { f: F, i: S })).toBe(`/materiales?tab=insumos&i=${S}`);
    expect(materialsHref('comprar', { f: F, i: S, compra: '1' })).toBe('/materiales?tab=comprar');
    expect(materialsHref('filamentos', { i: S, compra: '1' })).toBe('/materiales?tab=filamentos');
  });

  it('the old addresses map to their section; the validators keep the valid parameters of that section and drop the rest', () => {
    expect(LEGACY).toEqual({ '/filamentos': 'filamentos', '/insumos': 'insumos', '/compras': 'comprar' });
    expect(materialsSearch('filamentos', { f: F, r: S, a: 'movimientos', i: S, compra: '1' })).toEqual({ f: F, r: S, a: 'movimientos' });
    expect(materialsSearch('filamentos', { f: 'not-an-id', a: 'borrar' })).toEqual({});
    expect(materialsSearch('insumos', { i: S, compra: '1', f: F })).toEqual({ i: S, compra: '1' });
    expect(materialsSearch('insumos', { i: S, compra: 'yes' })).toEqual({ i: S });
    expect(materialsSearch('comprar', { f: F, i: S, p: '1' })).toEqual({});
    expect(isTab('insumos')).toBe(true);
    expect(isTab('gastos')).toBe(false);
    expect([...TABS]).toEqual(['filamentos', 'insumos', 'comprar']);
  });

  it('`cuadrar=historial` (ronda-9 §2.3) is a parameter of Insumos only: it opens the history of corrections on arrival', () => {
    expect(materialsHref('insumos', { cuadrar: 'historial' })).toBe('/materiales?tab=insumos&cuadrar=historial');
    expect(materialsHref('insumos', { i: S, cuadrar: 'historial' })).toBe(`/materiales?tab=insumos&i=${S}&cuadrar=historial`);
    expect(materialsHref('filamentos', { cuadrar: 'historial' })).toBe('/materiales?tab=filamentos');
    expect(materialsHref('comprar', { cuadrar: 'historial' })).toBe('/materiales?tab=comprar');
    expect(materialsSearch('insumos', { cuadrar: 'historial' })).toEqual({ cuadrar: 'historial' });
    expect(materialsSearch('insumos', { i: S, compra: '1', cuadrar: 'historial' })).toEqual({ i: S, compra: '1', cuadrar: 'historial' });
    // Any other value is dropped, like the rest.
    expect(materialsSearch('insumos', { cuadrar: 'otro' })).toEqual({});
    expect(materialsSearch('insumos', { cuadrar: '1' })).toEqual({});
    expect(materialsSearch('filamentos', { cuadrar: 'historial' })).toEqual({});
    expect(validateMaterialsSearch({ tab: 'insumos', cuadrar: 'historial' })).toEqual({ tab: 'insumos', cuadrar: 'historial' });
    expect(validateMaterialsSearch({ tab: 'insumos', cuadrar: 'borrar' })).toEqual({ tab: 'insumos' });
    expect(validateMaterialsSearch({ tab: 'comprar', cuadrar: 'historial' })).toEqual({ tab: 'comprar' });
  });

  it('/materiales: a bad or missing `tab` is dropped (Filamentos opens) and only that section\'s parameters stay', () => {
    expect(validateMaterialsSearch({})).toEqual({});
    expect(validateMaterialsSearch({ tab: 'insumos', i: S, compra: '1', f: F })).toEqual({ tab: 'insumos', i: S, compra: '1' });
    expect(validateMaterialsSearch({ tab: 'nope', f: F })).toEqual({ f: F });
    expect(validateMaterialsSearch({ tab: 'comprar', f: F })).toEqual({ tab: 'comprar' });
  });
});

describe('the old routes redirect with their parameters (through the real router)', () => {
  const landing = async (href: string) => {
    await act(async () => { await router.navigate({ href }); });
    return `${router.state.location.pathname}${router.state.location.searchStr}`;
  };
  const stub = () => vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({ data: {} }), { status: 200, headers: { 'content-type': 'application/json' } }))));

  it.each([
    [`/filamentos?f=${F}`, `/materiales?tab=filamentos&f=${F}`],
    [`/filamentos?r=${S}&a=pesar`, `/materiales?tab=filamentos&r=${S}&a=pesar`],
    [`/filamentos?r=${S}&a=movimientos`, `/materiales?tab=filamentos&r=${S}&a=movimientos`],
    ['/filamentos', '/materiales?tab=filamentos'],
    [`/insumos?i=${S}`, `/materiales?tab=insumos&i=${S}`],
    [`/insumos?i=${S}&compra=1`, `/materiales?tab=insumos&i=${S}&compra=1`],
    ['/insumos', '/materiales?tab=insumos'],
    ['/compras', '/materiales?tab=comprar'],
    // Invalid parameters are dropped, like before.
    ['/filamentos?f=zzz&a=nope', '/materiales?tab=filamentos'],
    [`/insumos?compra=1&i=${F}&otro=1`, `/materiales?tab=insumos&i=${F}&compra=1`],
    ['/compras?f=1', '/materiales?tab=comprar'],
    // Ronda 9 · phase C: Correcciones left Ajustes; its old address lands on the history in Materiales › Insumos.
    ['/ajustes#set-corrections', '/materiales?tab=insumos&cuadrar=historial'],
    [`/insumos?i=${S}&cuadrar=historial`, `/materiales?tab=insumos&i=${S}&cuadrar=historial`],
  ])('%s → %s', async (from, to) => {
    stub();
    expect(await landing(from)).toBe(to);
  });
});

describe('Ajustes after Correcciones left (ronda-9 §2.3)', () => {
  it('only the old address of Correcciones redirects; Ajustes and its other sections stay where they are', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({ data: {} }), { status: 200, headers: { 'content-type': 'application/json' } }))));
    for (const href of ['/ajustes', '/ajustes#set-backup', '/ajustes#set-costs']) {
      await act(async () => { await router.navigate({ href }); });
      expect(router.state.location.pathname, href).toBe('/ajustes');
    }
  });
});

describe('the switch of Materiales', () => {
  const json = (data: unknown) => Promise.resolve(new Response(JSON.stringify({ data }), { status: 200, headers: { 'content-type': 'application/json' } }));
  const answer = (url: string) => {
    const path = new URL(url, 'http://x').pathname.replace('/api/v1', '');
    if (path === '/filaments') return json({ items: [{ id: 'a', material: 'PLA', color: 'Negro', hex: '#000', remainingGrams: 0, spools: [], spoolCount: 0, activeSpools: 0, noCostSpools: 0, brands: [], status: 'no_spools', valueCents: 0, costPerGram: 0 }, { id: 'b', material: 'PETG', color: 'Rojo', hex: '#c00', remainingGrams: 0, spools: [], spoolCount: 0, activeSpools: 0, noCostSpools: 0, brands: [], status: 'no_spools', valueCents: 0, costPerGram: 0 }], page: 1, pageSize: 200, total: 2, nextSpoolNumber: 1 });
    if (path === '/supplies') return json({ items: [], page: 1, pageSize: 200, total: 0 });
    if (path === '/purchases') return json({ groups: [], estimatedCents: 0, count: 4, urgent: 0, recent: [] });
    if (path === '/suppliers') return json([]);
    if (path === '/corrections/recalc-consumption' || path === '/supplies/recalc-consumption') return json({ supplies: [], orders: 0 });
    // Anything else (the drawer of a supply asked by `?i=`) does not exist for this stub: the screen shows what it shows for a missing id.
    return Promise.resolve(new Response(JSON.stringify({ code: 'NOT_FOUND', message: 'not found' }), { status: 404, headers: { 'content-type': 'application/json' } }));
  };
  /** The page as the router mounts it, with the same search handling as the app. */
  const mount = async (at: string) => {
    vi.stubGlobal('fetch', vi.fn((url: string) => answer(url)));
    const root = createRootRoute();
    const mat = createRoute({ getParentRoute: () => root, path: '/materiales', component: MaterialsPage, validateSearch: validateMaterialsSearch });
    const r = createRouter({ routeTree: root.addChildren([mat]), history: createMemoryHistory({ initialEntries: [at] }), parseSearch: parseSearchWith((v) => v), stringifySearch: stringifySearchWith((v) => String(v)) });
    setNavigator((href, replace) => r.navigate({ href, replace }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><RouterProvider router={r} /></QueryClientProvider>);
    await screen.findByRole('heading', { level: 1 });
    return r;
  };
  const group = () => screen.getByRole('group', { name: 'Secciones de Materiales' });

  it('one header (Materiales and its fixed line) and the gray switch with a count per section', async () => {
    await mount('/materiales?tab=filamentos');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Materiales');
    expect(document.querySelector('.ph .sub')?.textContent).toBe('Filamentos, insumos y lo que hay que comprar');
    expect(group().className).toBe('seg');
    await waitFor(() => expect(within(group()).getAllByRole('button').map((b) => b.textContent)).toEqual(['Filamentos 2', 'Insumos 0', 'Por comprar 4']));
  });

  it('the section of the address is the one pressed (Filamentos by default) and its own buttons are in the header', async () => {
    await mount('/materiales');
    expect(within(group()).getByRole('button', { name: /Filamentos/ }).getAttribute('aria-pressed')).toBe('true');
    expect(within(group()).getByRole('button', { name: /Insumos/ }).getAttribute('aria-pressed')).toBe('false');
    expect(within(document.querySelector<HTMLElement>('.ph-a')!).getByRole('button', { name: 'Agregar rollo' })).toBeTruthy();
    cleanup();
    await mount('/materiales?tab=insumos');
    expect(within(group()).getByRole('button', { name: /Insumos/ }).getAttribute('aria-pressed')).toBe('true');
    expect(within(document.querySelector<HTMLElement>('.ph-a')!).getByRole('button', { name: 'Nuevo insumo' })).toBeTruthy();
    cleanup();
    await mount('/materiales?tab=comprar');
    expect(within(group()).getByRole('button', { name: /Por comprar/ }).getAttribute('aria-pressed')).toBe('true');
    expect(within(document.querySelector<HTMLElement>('.ph-a')!).getByRole('button', { name: 'Nuevo proveedor' })).toBeTruthy();
  });

  it('each option is a real button in the tab order (Tab moves, Enter and Space press it)', async () => {
    await mount('/materiales?tab=filamentos');
    for (const b of within(group()).getAllByRole('button')) {
      expect(b.tagName).toBe('BUTTON');
      expect(b.getAttribute('type')).toBe('button');
      expect(b.hasAttribute('disabled')).toBe(false);
      expect(b.getAttribute('tabindex')).toBeNull();
    }
  });

  it('pressing a section changes `tab` and drops the parameters of the other one', async () => {
    const r = await mount(`/materiales?tab=filamentos&r=${S}&a=pesar`);
    fireEvent.click(within(group()).getByRole('button', { name: /Insumos/ }));
    await waitFor(() => expect(r.state.location.searchStr).toBe('?tab=insumos'));
    expect(within(group()).getByRole('button', { name: /Insumos/ }).getAttribute('aria-pressed')).toBe('true');
    await act(async () => { await r.navigate({ href: `/materiales?tab=insumos&i=${S}&compra=1` }); });
    fireEvent.click(within(group()).getByRole('button', { name: /Por comprar/ }));
    await waitFor(() => expect(r.state.location.searchStr).toBe('?tab=comprar'));
    fireEvent.click(within(group()).getByRole('button', { name: /Filamentos/ }));
    await waitFor(() => expect(r.state.location.searchStr).toBe('?tab=filamentos'));
    expect(went).toEqual([]);
  });
});

describe('the g shortcuts and the search', () => {
  it('keeps the letters of before; f, n and o open their section of Materiales', () => {
    expect(Object.keys(GOTO).sort()).toEqual(['a', 'c', 'd', 'e', 'f', 'g', 'i', 'n', 'o', 'p', 'r', 'v']);
    expect(GOTO.f).toEqual(['/materiales?tab=filamentos', 'Materiales · Filamentos']);
    expect(GOTO.n).toEqual(['/materiales?tab=insumos', 'Materiales · Insumos']);
    expect(GOTO.o).toEqual(['/materiales?tab=comprar', 'Materiales · Por comprar']);
    expect(GOTO.d![0]).toBe('/pedidos');
    expect(GOTO.a![0]).toBe('/ajustes');
  });

  it('G then F, N or O goes to the section, query included', () => {
    const off = installShortcuts();
    for (const k of ['f', 'n', 'o']) { fireEvent.keyDown(document, { key: 'g' }); fireEvent.keyDown(document, { key: k }); }
    expect(went).toEqual(['/materiales?tab=filamentos', '/materiales?tab=insumos', '/materiales?tab=comprar']);
    off();
  });

  it('the list of shortcuts (?) names the sections', () => {
    render(<QueryClientProvider client={new QueryClient()}><CommandLayer /></QueryClientProvider>);
    act(() => usePalette.getState().set({ shortcuts: true }));
    const list = screen.getAllByRole('list').map((l) => l.textContent).join('|');
    for (const name of ['Materiales · Filamentos', 'Materiales · Insumos', 'Materiales · Por comprar']) expect(list).toContain(name);
    expect(list).not.toContain('Compras');
  });

  it('⌘K still finds each section by its name', () => {
    const local = localItems();
    for (const [word, tab] of [['filamentos', 'filamentos'], ['insumos', 'insumos'], ['por comprar', 'comprar']] as const) {
      const hit = filterItems(local, [], word).find((i) => i.kind === 'screen' && i.title.toLowerCase() === word);
      expect(hit, word).toBeTruthy();
      hit!.run();
      expect(went.at(-1)).toBe(materialsHref(tab));
    }
  });
});
