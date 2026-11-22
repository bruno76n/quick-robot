// Ronda 9 · D: Producción keeps its page (KPI strip, filters, the log) and gains «En impresión» with the queue of each printer, where the old block was.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProductionPage } from './ProductionPage';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const printer = (id: string, name: string, queue: unknown[]) => ({ id, name, costCents: 0, lifeHours: 5000, maintenanceCentsPerHour: 0, kw: 0.1, hours: 0, purchasedOn: null, status: queue.length ? 'printing' : 'idle', queue, maintenance: [], roi: { recoveredCents: 0, pct: 0 } });
const JOB = { id: 'e1', orderId: 'o3', orderNumber: 3, text: '3 × Letrero de taquería', minutes: 600, startedAt: null, remainingMinutes: 410, progress: 62 };

async function mount(printers: unknown[]) {
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    const path = new URL(url, 'http://x').pathname.replace('/api/v1', '');
    const data = path === '/printers' ? { items: printers } : path === '/print-runs' ? { items: [], page: 1, pageSize: 200, total: 0, totals: { pieces: 0, hours: 0, grams: 0, failed: 0 } } : { settings: { failurePct: 5 } };
    return Promise.resolve(new Response(JSON.stringify({ data, warnings: [] }), { status: 200, headers: { 'content-type': 'application/json' } }));
  }));
  const root = createRootRoute();
  const r = createRouter({ routeTree: root.addChildren([createRoute({ getParentRoute: () => root, path: '/produccion', component: ProductionPage })]), history: createMemoryHistory({ initialEntries: ['/produccion'] }) });
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><RouterProvider router={r} /></QueryClientProvider>);
  await screen.findByRole('heading', { level: 1, name: 'Producción' });
}

describe('Producción with the queue', () => {
  it('«En impresión» comes before the figures of the runs and lists every printer, the free ones too', async () => {
    await mount([printer('p1', 'Bambu Lab P1S', [JOB]), printer('p2', 'Bambu Lab A1 mini', [])]);
    const panel = (await screen.findByRole('heading', { name: 'En impresión' })).closest('section')!;
    expect(panel.textContent).toContain('Bambu Lab P1S');
    expect(panel.textContent).toContain('Bambu Lab A1 mini');
    expect(panel.textContent).toContain('Libre');
    const kpis = (await screen.findByText('Impresiones')).closest('dl')!;
    expect(panel.compareDocumentPosition(kpis) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Registrar impresión' })).toBeTruthy();
    expect(document.querySelector('.ph .sub')?.textContent).toBe('La cola de cada impresora y lo que se imprimió');
  });

  it('without printers there is nothing to show: the figures take the whole row', async () => {
    await mount([]);
    await screen.findByText('Impresiones');
    expect(screen.queryByRole('heading', { name: 'En impresión' })).toBeNull();
    expect(document.querySelector('.pr2')?.className).toContain('one');
  });
});
