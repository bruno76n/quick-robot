// Ronda 9 · D (docs/mejoras/ronda-9.md §2.4): «En impresión» in Producción: per printer, its job, progress, time left, what follows in its queue
// and «Terminó este trabajo», which is the same operation as «Terminar trabajo» of Impresoras (docs/04 §7); a printer with no job says «Libre».
import type { PrinterView } from '@app/contract';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast } from '../../components/Toast';
import { setNavigator } from '../../lib/nav';
import { PrintingNow } from './PrintingNow';

const went: string[] = [];
beforeEach(() => { went.length = 0; setNavigator(async (href) => { went.push(href); }); useToast.getState().hide(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const entry = (id: string, text: string, orderNumber: number, o: { remaining?: number; progress?: number } = {}) => ({
  id, orderId: `o${orderNumber}`, orderNumber, text, minutes: 600, startedAt: null, remainingMinutes: o.remaining ?? 410, progress: o.progress ?? 62,
});
const printer = (id: string, name: string, queue: ReturnType<typeof entry>[]): PrinterView => ({
  id, name, costCents: 1500000, lifeHours: 5000, maintenanceCentsPerHour: 0, kw: 0.12, hours: 286, purchasedOn: null, status: queue.length ? 'printing' : 'idle', queue,
  maintenance: [], roi: { recoveredCents: 0, pct: 0 },
});
const P1S = printer('p1', 'Bambu Lab P1S', [entry('e1', '3 × Letrero de taquería', 3), entry('e2', '50 × Llavero con nombre', 4)]);
const ENDER = printer('p2', 'Ender 3 V3 SE', [entry('e3', '10 × Servilletero con logo', 3, { remaining: 1050, progress: 30 })]);
const A1 = printer('p3', 'Bambu Lab A1 mini', []);

function mount(printers: PrinterView[], answer: (path: string, init?: RequestInit) => unknown = () => ({ orderId: 'o3', readyTriggered: false })) {
  const calls: { method: string; path: string; body: unknown }[] = [];
  vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
    const path = new URL(url, 'http://x').pathname.replace('/api/v1', '');
    calls.push({ method: init?.method ?? 'GET', path, body: init?.body === undefined ? null : JSON.parse(String(init.body)) });
    const data = path === '/printers' ? { items: printers } : answer(path, init);
    return Promise.resolve(new Response(JSON.stringify({ data, warnings: [] }), { status: 200, headers: { 'content-type': 'application/json' } }));
  }));
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PrintingNow printers={printers} /></QueryClientProvider>);
  return calls;
}
const job = (name: string) => screen.getAllByTestId('printer-job').find((li) => li.textContent?.startsWith(name))!;

describe('En impresión', () => {
  it('names the panel and counts the printers that are busy', () => {
    mount([P1S, ENDER, A1]);
    expect(screen.getByRole('heading', { name: 'En impresión' })).toBeTruthy();
    expect(screen.getByText('2 de 3 impresoras · aquí se termina cada trabajo')).toBeTruthy();
  });

  it('a printer with a job shows its job · order, progress, time left and what follows; the next one is plain text', () => {
    mount([P1S, ENDER, A1]);
    const p = within(job('Bambu Lab P1S'));
    expect(p.getByText('62%')).toBeTruthy();
    expect(p.getByText(/^3 × Letrero de taquería ·/)).toBeTruthy();
    expect(p.getByRole('link', { name: 'Pedido #3' }).getAttribute('href')).toBe('/pedidos/pedido?id=o3');
    expect(p.getByText('Tiempo restante: 6 h 50 min · Sigue: 50 × Llavero con nombre, Pedido #4')).toBeTruthy();
    expect(p.getByRole('button', { name: 'Terminó este trabajo' })).toBeTruthy();
  });

  it('says «Sin cola» when nothing follows, and how many more wait behind the next one', () => {
    mount([ENDER, printer('p4', 'Prusa', [entry('a', '1 × A', 1), entry('b', '2 × B', 2), entry('c', '3 × C', 5), entry('d', '4 × D', 6)])]);
    expect(within(job('Ender 3 V3 SE')).getByText('Tiempo restante: 17 h 30 min · Sin cola')).toBeTruthy();
    expect(within(job('Prusa')).getByText('Tiempo restante: 6 h 50 min · Sigue: 2 × B, Pedido #2 y 2 más')).toBeTruthy();
  });

  it('a printer with no job says «Libre», «Sin trabajo ni cola» and has no finish button', () => {
    mount([P1S, A1]);
    const free = within(job('Bambu Lab A1 mini'));
    expect(free.getByText('Libre')).toBeTruthy();
    expect(free.getByText('Sin trabajo ni cola')).toBeTruthy();
    expect(free.queryByRole('button')).toBeNull();
    expect(screen.getAllByTestId('queue-finish')).toHaveLength(1);
  });

  it('«Terminó este trabajo» is POST /printers/:id/queue/:entryId/finish with no body; the toast says what finished and what prints now', async () => {
    const calls = mount([P1S, ENDER]);
    fireEvent.click(within(job('Bambu Lab P1S')).getByRole('button', { name: 'Terminó este trabajo' }));
    await waitFor(() => expect(useToast.getState().text).toBe('Bambu Lab P1S terminó: 3 × Letrero de taquería. En impresión: 50 × Llavero con nombre.'));
    expect(calls.filter((c) => c.method === 'POST')).toEqual([{ method: 'POST', path: '/printers/p1/queue/e1/finish', body: null }]);
    expect(went).toEqual([]);
  });

  it('when it was the last of the order the server marks it ready and the toast says so', async () => {
    mount([ENDER], () => ({ orderId: 'o3', readyTriggered: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Terminó este trabajo' }));
    await waitFor(() => expect(useToast.getState().text).toBe('Ender 3 V3 SE terminó: 10 × Servilletero con logo. Pedido #3 listo para entregar.'));
  });

  it('the order of the job opens the order (no page load)', () => {
    mount([ENDER]);
    fireEvent.click(screen.getByRole('link', { name: 'Pedido #3' }));
    expect(went).toEqual(['/pedidos/pedido?id=o3']);
  });
});
