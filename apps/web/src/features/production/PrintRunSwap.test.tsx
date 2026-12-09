// Ronda 10 §2.2–§2.3: «Cambiar filamento» in «Registrar impresión». Without a change the body is the one of before; with PETG Blanco the
// grams follow the density (case R10.1), the spool is the PETG one and the body says which slot changed and its grams per piece.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast } from '../../components/Toast';
import { PrintRunDialog } from './PrintRunDialog';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
beforeEach(() => useToast.getState().hide());

const spool = (id: string, filamentId: string, number: number, grams: number) => ({
  id, number, filamentId, brand: 'eSUN', costCents: 34000, shippingCents: 0, grams: 1000, purchasedOn: '2026-10-01', supplierId: null, noCost: false, remainingGrams: grams, costPerGram: 0.34, status: 'in_use',
});
const filament = (id: string, material: string, color: string, hex: string, spools: ReturnType<typeof spool>[]) => ({
  id, material, color, hex, remainingGrams: spools.reduce((a, s) => a + s.remainingGrams, 0), spools, spoolCount: spools.length, costPerGram: 0.34, costSource: 'purchases',
  costSpoolNumbers: [], referenceCentsPerKg: null, status: 'ok', activeSpools: spools.length, noCostSpools: 0, brands: ['eSUN'], capacityGrams: 1000, valueCents: 0,
});
const PLA_VERDE = filament('f1', 'PLA', 'Verde', '#2f9e44', [spool('s1', 'f1', 1, 800)]);
const PETG_BLANCO = filament('f2', 'PETG', 'Blanco', '#f4f4f4', [spool('s2', 'f2', 2, 900)]);
const PLA_BLANCO = filament('f3', 'PLA', 'Blanco', '#ffffff', [spool('s3', 'f3', 3, 500)]);
const PRINTER = { id: 'pr1', name: 'P1S', costCents: 380000, lifeHours: 4000, maintenanceCentsPerHour: 40, kw: 0.12, hours: 10, purchasedOn: null, status: 'idle', queue: [], maintenance: [], roi: { recoveredCents: 0, pct: 0 } };

let sameVariant: { id: string; label: string; displayName: string } | null = null;
afterEach(() => { sameVariant = null; });

function mount() {
  const posts: Record<string, unknown>[] = [];
  vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
    const path = new URL(url, 'http://x').pathname.replace('/api/v1', '');
    if (init?.method === 'POST' && path === '/print-runs') posts.push(JSON.parse(String(init.body)));
    const answers: Record<string, unknown> = {
      '/filaments': { items: [PETG_BLANCO, PLA_BLANCO, PLA_VERDE], page: 1, pageSize: 200, total: 3, nextSpoolNumber: 4 },
      '/products/options': { items: [{ id: 'p1', displayName: 'Cocodrilo articulado' }, { id: 'p9', displayName: 'Cocodrilo articulado · PETG Blanco' }] },
      '/products/p1': { id: 'p1', name: 'Cocodrilo articulado', filaments: [{ filamentId: 'f1', grams: 50 }], hours: 2, printerId: 'pr1', tracksStock: true },
      '/printers': { items: [PRINTER] },
      '/settings': { settings: { purgePct: 0, kwhPriceCents: 300, failurePct: 5 }, catalogs: { materials: [{ name: 'PLA', density: 1.24 }, { name: 'PETG', density: 1.27 }] } },
      '/orders': { items: [], page: 1, pageSize: 200, total: 0 },
      '/print-runs': { id: 'r1', returnGrams: 51.2 },
      '/products/p1/variant-by-filaments': { variant: sameVariant },
      '/products/p9': { id: 'p9', name: 'Cocodrilo articulado', variantLabel: 'PETG Blanco', filaments: [{ filamentId: 'f2', grams: 51 }], hours: 2, printerId: 'pr1', tracksStock: true },
    };
    return Promise.resolve(path in answers
      ? new Response(JSON.stringify({ data: answers[path], warnings: [] }), { status: 200, headers: { 'content-type': 'application/json' } })
      : new Response(JSON.stringify({ code: 'NOT_FOUND', message: 'x' }), { status: 404, headers: { 'content-type': 'application/json' } }));
  }));
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PrintRunDialog onClose={() => undefined} /></QueryClientProvider>);
  return posts;
}
const open = async () => { const posts = mount(); await screen.findByTestId('spool-use'); return posts; };
const change = () => screen.getByRole('button', { name: /Cambiar filamento/ });
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Registrar impresión' }));
const sent = (posts: unknown[]) => waitFor(() => expect(posts).toHaveLength(1)).then(() => posts[0] as Record<string, unknown>);
const gramsBox = () => screen.getByRole('textbox', { name: /Gramos usados de/ }) as HTMLInputElement;
const list = () => within(screen.getByRole('listbox'));
const choose = (name: RegExp) => { fireEvent.click(change()); fireEvent.click(list().getByRole('option', { name })); };

describe('Cambiar filamento in Registrar impresión', () => {
  it('without a change: the piece\'s own filament, no «en lugar de» and the body of before (no filamentOverrides)', async () => {
    const posts = await open();
    expect(within(screen.getByTestId('spool-use')).getByText('PLA Verde')).toBeTruthy();
    expect(screen.queryByText(/en lugar de/)).toBeNull();
    expect(gramsBox().value).toBe('50');
    submit();
    const body = await sent(posts);
    expect(body).not.toHaveProperty('filamentOverrides');
    expect(body.filaments).toEqual([{ filamentId: 'f1', grams: 50 }]);
  });

  it('the list: the piece\'s own first («El de la pieza»), then the same material, then the rest by name', async () => {
    await open();
    fireEvent.click(change());
    const names = list().getAllByRole('option').map((o) => o.textContent);
    expect(names).toEqual(['PLA VerdeEl de la pieza', 'PLA Blanco', 'PETG Blanco']);
    expect(screen.getByPlaceholderText('Buscar material o color')).toBeTruthy();
  });

  it('in PETG Blanco: 51.2 g by density (case R10.1), «en lugar de PLA Verde», the PETG spool, and the slot in the body', async () => {
    const posts = await open();
    choose(/PETG Blanco/);
    expect(within(screen.getByTestId('spool-use')).getByText('PETG Blanco')).toBeTruthy();
    expect(screen.getByText('en lugar de PLA Verde')).toBeTruthy();
    expect(screen.getByTestId('fil-note').textContent).toBe('El PETG pesa un poco más que el PLA: 50 g de la pieza son 51.2 g. Si tu laminador dice otra cosa, corrígelo.');
    expect(gramsBox().value).toBe('51.2');
    expect(screen.getByText(/rollo #2/)).toBeTruthy();
    submit();
    const body = await sent(posts);
    expect(body.filaments).toEqual([{ filamentId: 'f2', grams: 51.2 }]);
    expect(body.filamentOverrides).toEqual([{ slot: 0, filamentId: 'f2', grams: 51.2 }]);
  });

  it('same material, another color: the same grams; typed grams are sent per piece', async () => {
    const posts = await open();
    fireEvent.change(document.querySelector('[name="cant"]')!, { target: { value: '2' } });
    choose(/PLA Blanco/);
    expect(screen.getByTestId('fil-note').textContent).toBe('Mismo material: los mismos 50 g. Solo cambia el costo por gramo.');
    expect(gramsBox().value).toBe('100');
    fireEvent.change(gramsBox(), { target: { value: '104' } });
    submit();
    const body = await sent(posts);
    expect(body.filaments).toEqual([{ filamentId: 'f3', grams: 104 }]);
    expect(body.filamentOverrides).toEqual([{ slot: 0, filamentId: 'f3', grams: 52 }]);
  });

  it('back to the piece\'s own: the body is the one of before', async () => {
    const posts = await open();
    choose(/PETG Blanco/);
    choose(/PLA Verde/);
    expect(screen.queryByText(/en lugar de/)).toBeNull();
    expect(gramsBox().value).toBe('50');
    submit();
    expect(await sent(posts)).not.toHaveProperty('filamentOverrides');
  });

  it('the list works with the keyboard: ↓ opens it, the arrows move, Enter chooses and Esc closes', async () => {
    await open();
    fireEvent.keyDown(change(), { key: 'ArrowDown' });
    const search = () => screen.getByPlaceholderText('Buscar material o color');
    fireEvent.keyDown(search(), { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.keyDown(change(), { key: 'ArrowDown' });
    fireEvent.keyDown(search(), { key: 'End' });
    fireEvent.keyDown(search(), { key: 'Enter' });
    expect(screen.getByText('en lugar de PLA Verde')).toBeTruthy();
    expect(gramsBox().value).toBe('51.2');
  });
});

describe('a variant with the filament chosen (ronda 10 §2.7)', () => {
  const box = () => screen.queryByTestId('save-as-variant') as HTMLInputElement | null;

  it('no change: no box; in PETG Blanco: «Guardar también como variante «PETG Blanco»», unchecked, and the body of before', async () => {
    const posts = await open();
    expect(box()).toBeNull();
    choose(/PETG Blanco/);
    await waitFor(() => expect(box()).not.toBeNull());
    expect(box()!.checked).toBe(false);
    expect(screen.getByText('Guardar también como variante «PETG Blanco»')).toBeTruthy();
    submit();
    expect(await sent(posts)).not.toHaveProperty('saveAsVariant');
  });

  it('checked: the body carries saveAsVariant with its label, and the toast says it', async () => {
    const posts = await open();
    choose(/PETG Blanco/);
    await waitFor(() => expect(box()).not.toBeNull());
    fireEvent.click(box()!);
    submit();
    const body = await sent(posts);
    expect(body.saveAsVariant).toEqual({ label: 'PETG Blanco' });
    expect(body.filamentOverrides).toEqual([{ slot: 0, filamentId: 'f2', grams: 51.2 }]);
    await waitFor(() => expect(useToast.getState().text).toContain('Se guardó la variante «PETG Blanco».'));
  });

  it('a failed print does not offer it, nor does a print for an order', async () => {
    await open();
    choose(/PETG Blanco/);
    await waitFor(() => expect(box()).not.toBeNull());
    fireEvent.click(screen.getByRole('radio', { name: /Falló/ }));
    expect(box()).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: /Bien/ }));
    fireEvent.click(screen.getByRole('radio', { name: /Pedido/ }));
    expect(box()).toBeNull();
  });

  it('for an order, «Ya tienes la variante» is not offered (the order\'s item is the piece)', async () => {
    sameVariant = { id: 'p9', label: 'PETG Blanco', displayName: 'Cocodrilo articulado · PETG Blanco' };
    await open();
    fireEvent.click(screen.getByRole('radio', { name: /Pedido/ }));
    choose(/PETG Blanco/);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByTestId('has-variant')).toBeNull();
  });

  it('the family already has it: «Ya tienes la variante «PETG Blanco».», no box, and «Usarla» picks that piece', async () => {
    sameVariant = { id: 'p9', label: 'PETG Blanco', displayName: 'Cocodrilo articulado · PETG Blanco' };
    await open();
    choose(/PETG Blanco/);
    const note = await screen.findByTestId('has-variant');
    expect(note.textContent).toContain('Ya tienes la variante «PETG Blanco».');
    expect(box()).toBeNull();
    fireEvent.click(within(note).getByRole('button', { name: 'Usarla' }));
    await waitFor(() => expect(screen.queryByTestId('has-variant')).toBeNull());
    expect(screen.queryByText(/en lugar de/)).toBeNull();
  });
});
