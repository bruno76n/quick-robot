// Ronda 9 · D (docs/mejoras/ronda-9.md §2.4): Impresoras keeps the machines (state, hours of use, maintenance, investment recovered); the job and the
// queue are only in Producción, and one line says so with a link.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setNavigator } from '../../lib/nav';
import { PrintersPage } from './PrintersPage';

const went: string[] = [];
beforeEach(() => { went.length = 0; setNavigator(async (href) => { went.push(href); }); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const printer = (id: string, name: string, busy: boolean) => ({
  id, name, costCents: 1500000, lifeHours: 5000, maintenanceCentsPerHour: 0, kw: 0.12, hours: 286, purchasedOn: null, status: busy ? 'printing' : 'idle',
  queue: busy ? [{ id: `e-${id}`, orderId: 'o3', orderNumber: 3, text: '3 × Letrero de taquería', minutes: 600, startedAt: null, remainingMinutes: 410, progress: 62 }] : [],
  maintenance: [{ id: 'm1', task: 'Cambiar la boquilla', everyHours: 300, lastHours: 178, lastOn: null, remaining: 108, usage: 0.64, status: 'ok' }], roi: { recoveredCents: 386500, pct: 32.2 },
});

function mount() {
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    const path = new URL(url, 'http://x').pathname.replace('/api/v1', '');
    const data = path === '/printers' ? { items: [printer('p1', 'Bambu Lab P1S', true), printer('p2', 'Bambu Lab A1 mini', false)], investment: { equipmentCents: 0, hours: 0, netCents: 0, recoveredPct: 0 } } : { settings: { kwhPriceCents: 300 } };
    return Promise.resolve(new Response(JSON.stringify({ data, warnings: [] }), { status: 200, headers: { 'content-type': 'application/json' } }));
  }));
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PrintersPage /></QueryClientProvider>);
}

describe('Impresoras without the queue', () => {
  it('each machine keeps its state, hours, maintenance and investment recovered', async () => {
    mount();
    const cards = await screen.findAllByTestId('printer-card');
    expect(cards).toHaveLength(2);
    const p1 = within(cards[0]!);
    expect(p1.getByText('Imprimiendo')).toBeTruthy();
    expect(p1.getByText('286 h impresas')).toBeTruthy();
    expect(p1.getByText('Cambiar la boquilla')).toBeTruthy();
    expect(p1.getByText('Inversión recuperada')).toBeTruthy();
    expect(p1.getByText('32.2%')).toBeTruthy();
    expect(within(cards[1]!).getByText('Disponible')).toBeTruthy();
  });

  it('has no job, no queue and no «Terminó este trabajo» (they are in Producción)', async () => {
    mount();
    await screen.findAllByTestId('printer-card');
    expect(screen.queryByText('Terminó este trabajo')).toBeNull();
    expect(screen.queryByText('Imprimiendo ahora')).toBeNull();
    expect(screen.queryByText('3 × Letrero de taquería')).toBeNull();
    expect(screen.queryByText('Cola vacía.')).toBeNull();
    expect(screen.queryByTestId('queue-finish')).toBeNull();
  });

  it('each machine says «Su trabajo y su cola están en Producción.» and the word Producción goes there', async () => {
    mount();
    const cards = await screen.findAllByTestId('printer-card');
    for (const card of cards) expect(within(card).getByText((_, el) => el?.tagName === 'P' && el.textContent === 'Su trabajo y su cola están en Producción.')).toBeTruthy();
    const link = within(cards[0]!).getByRole('link', { name: 'Producción' });
    expect(link.getAttribute('href')).toBe('/produccion');
    fireEvent.click(link);
    expect(went).toEqual(['/produccion']);
  });
});
