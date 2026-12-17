// Ronda 9 · D (docs/mejoras/ronda-9.md §2.5): «Registrar impresión» with two questions. What each answer shows, and that each combination of the
// table sends the body it always sent (the numbers of the bodies are in printRunBody.test.ts; here it is the dialog that builds them).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast } from '../../components/Toast';
import { PrintRunDialog } from './PrintRunDialog';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
beforeEach(() => useToast.getState().hide());

const spool = (number: number, grams: number, status: string) => ({
  id: `s${number}`, number, filamentId: 'f1', brand: 'eSUN', costCents: 30000, shippingCents: 0, grams: 1000, purchasedOn: '2026-10-01', supplierId: null, noCost: false, remainingGrams: grams, costPerGram: 0.3, status,
});
const FILAMENT = {
  id: 'f1', material: 'PLA', color: 'Rojo', hex: '#c8302a', remainingGrams: 1600, spools: [spool(4, 600, 'in_use'), spool(5, 1000, 'new')], spoolCount: 2, costPerGram: 0.37, costSource: 'purchases',
  costSpoolNumbers: [4, 5], referenceCentsPerKg: null, status: 'ok', activeSpools: 2, noCostSpools: 0, brands: ['eSUN'], capacityGrams: 2000, valueCents: 0,
};
const PRINTER = { id: 'pr1', name: 'Ender 3 V3 SE', costCents: 380000, lifeHours: 4000, maintenanceCentsPerHour: 40, kw: 0.12, hours: 10, purchasedOn: null, status: 'idle', queue: [], maintenance: [], roi: { recoveredCents: 0, pct: 0 } };
const order = (id: string, number: number, productId: string) => ({ id, number, status: 'accepted', itemsText: `1 × Pieza ${number}`, totalCents: 95000, items: [{ productId, parts: [] }] });
const ORDERS = [order('o10', 10, 'p1'), order('o11', 11, 'p2')];

/** The API of the dialog; `posts` collects what «Registrar impresión» sends. */
function mount(extra: { onDone?: () => void } = {}, reject?: { path: string; rule: string; params?: Record<string, number> }) {
  const posts: unknown[] = [];
  vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
    const path = new URL(url, 'http://x').pathname.replace('/api/v1', '');
    if (init?.method === 'POST' && path === '/print-runs') posts.push(JSON.parse(String(init.body)));
    if (reject && init?.method === 'POST') return Promise.resolve(new Response(JSON.stringify({ code: 'VALIDATION_ERROR', message: 'x', details: { fields: [reject] } }), { status: 422, headers: { 'content-type': 'application/json' } }));
    const answers: Record<string, unknown> = {
      '/filaments': { items: [FILAMENT], page: 1, pageSize: 200, total: 1, nextSpoolNumber: 6 },
      '/products/options': { items: [{ id: 'p1', displayName: 'Llavero con nombre' }, { id: 'p2', displayName: 'Maceta' }] },
      '/products/p1': { id: 'p1', name: 'Llavero con nombre', filaments: [{ filamentId: 'f1', grams: 6 }], hours: 0.3, printerId: 'pr1', tracksStock: true },
      '/products/p2': { id: 'p2', name: 'Maceta', filaments: [{ filamentId: 'f1', grams: 30 }], hours: 2, prepMinutes: 7, printerId: 'pr1', tracksStock: true },
      '/printers': { items: [PRINTER] },
      '/settings': { settings: { purgePct: 5, kwhPriceCents: 300, failurePct: 5 } },
      '/orders': { items: ORDERS, page: 1, pageSize: 200, total: 2 },
      '/orders/o10': { ...ORDERS[0], failureReserveCents: 90, failures: [] },
      '/orders/o11': { ...ORDERS[1], failureReserveCents: 90, failures: [] },
      '/print-runs': { id: 'r1', returnGrams: 6.3 },
    };
    return Promise.resolve(path in answers
      ? new Response(JSON.stringify({ data: answers[path], warnings: [] }), { status: 200, headers: { 'content-type': 'application/json' } })
      : new Response(JSON.stringify({ code: 'NOT_FOUND', message: 'x' }), { status: 404, headers: { 'content-type': 'application/json' } }));
  }));
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PrintRunDialog onClose={() => undefined} {...extra} /></QueryClientProvider>);
  return posts;
}
/** The dialog once the recipe of the first piece has loaded (until then it ignores the button). */
const open = async () => { const posts = mount(); await screen.findByTestId('spool-use'); return posts; };
/** The labels of the questions' options (the rows of «Se carga a» are radios too, but they are not questions). */
const options = () => screen.getAllByRole('radio').filter((r) => (r as HTMLInputElement).name !== 'fallo-pedido').map((r) => (r as HTMLInputElement).labels?.[0]?.textContent);
const radio = (name: string) => screen.getByRole('radio', { name }) as HTMLInputElement;
const pick = (name: string) => fireEvent.click(radio(name));
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Registrar placa' }));
const field = (name: string) => document.querySelector(`[name="${name}"]`) as HTMLInputElement;
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const loss = () => screen.queryByTestId('failure-cost');
const sent = (posts: unknown[]) => waitFor(() => expect(posts).toHaveLength(1)).then(() => posts[0] as Record<string, unknown>);

describe('the two questions', () => {
  it('asks «¿Qué imprimiste?» (Una pieza · Otra cosa), then «¿Para qué?» (Existencias · Pedido · Prueba) and «¿Cómo salió?» (Bien · Falló)', async () => {
    await open();
    expect(options()).toEqual(['Una pieza', 'Otra cosa', 'Existencias', 'Pedido', 'Prueba', 'Bien', 'Falló']);
    for (const q of ['¿Qué imprimiste?', '¿Para qué?', '¿Cómo salió?']) expect(screen.getByText(q)).toBeTruthy();
    // The defaults of today: Existencias and Bien.
    expect(radio('Una pieza').checked && radio('Existencias').checked && radio('Bien').checked).toBe(true);
    expect(screen.getByText('Suma 1 pieza a Existencias.')).toBeTruthy();
  });

  it('«Pérdida» and «Se carga a» appear only when the print is a loss, and go away with «Bien»', async () => {
    await open();
    expect(loss()).toBeNull();
    expect(screen.queryByText('Se carga a')).toBeNull();
    pick('Falló');
    expect(loss()).toBeTruthy();
    const block = within(loss()!);
    expect(block.getByText('Pérdida')).toBeTruthy();
    expect(block.getByText('Se carga a')).toBeTruthy();
    expect(block.getByText('Se puede cambiar después')).toBeTruthy();
    // Today's list of orders, with «Todavía sin pedido» chosen.
    const orders = within(screen.getByTestId('order-pick'));
    expect(orders.getAllByRole('radio')).toHaveLength(3);
    expect((orders.getByRole('radio', { name: /Todavía sin pedido/ }) as HTMLInputElement).checked).toBe(true);
    expect(within(screen.getByTestId('failure-effect')).getByText(/^Sin pedido: la pérdida de \$\d+\.\d\d resta a la ganancia neta en Reportes hasta que se ligue a un pedido\.$/)).toBeTruthy();
    expect(screen.queryByText('Suma 1 pieza a Existencias.')).toBeNull();
    pick('Bien');
    expect(loss()).toBeNull();
    expect(screen.queryByText('Se carga a')).toBeNull();
  });

  it('«Pedido» forces «Falló» and disables «Bien»; the order that has the piece comes chosen, and its notice says what the reserve covers', async () => {
    await open();
    pick('Pedido');
    expect(radio('Falló').checked).toBe(true);
    expect(radio('Bien').disabled).toBe(true);
    expect(loss()).toBeTruthy();
    expect((within(screen.getByTestId('order-pick')).getByRole('radio', { name: /#10/ }) as HTMLInputElement).checked).toBe(true);
    await waitFor(() => expect(screen.getByTestId('failure-effect').textContent).toMatch(/^Va al pedido #10: su reserva por fallos \(\$0\.90\) cubre los primeros fallos; el resto baja su ganancia \(\$\d+\.\d\d\)\.$|^Va al pedido #10: su reserva por fallos \(\$0\.90\) cubre este fallo/));
  });

  it('«Otra cosa» asks for a name and a type and is always a loss: «Pérdida» and «Se carga a» are there from the start', async () => {
    await open();
    pick('Otra cosa');
    expect(screen.queryByText('¿Para qué?')).toBeNull();
    expect(screen.queryByText('¿Cómo salió?')).toBeNull();
    expect(options()).toEqual(['Una pieza', 'Otra cosa', 'Prueba', 'Desperdicio', 'Fallo']);
    expect(loss()).toBeTruthy();
    expect(within(loss()!).getByText('Se carga a')).toBeTruthy();
    expect(screen.getByText('Descuenta el filamento del rollo y suma las horas a la impresora. No toca Existencias ni insumos porque no hay pieza.')).toBeTruthy();
  });

  it('«Prueba» is the material test (text, one filament, grams, no piece); «Bien» says it changes nothing', async () => {
    await open();
    pick('Prueba');
    expect(field('texto')).toBeTruthy();
    expect(field('prod')).toBeNull();
    expect(screen.getByText('Es una prueba: no suma a Existencias ni baja la ganancia.')).toBeTruthy();
    expect(loss()).toBeNull();
    pick('Falló');
    expect(loss()).toBeTruthy();
  });
});

describe('the suggested spool in one line and «Cambiar rollo»', () => {
  it('shows «Sale del rollo #4 (el sugerido: el que ya está abierto)» and keeps the grams editable; the choice is closed', async () => {
    await open();
    const sec = within(screen.getByTestId('spool-use'));
    expect(sec.getByText(/Sale del rollo #4 \(el sugerido: el que ya está abierto\)/)).toBeTruthy();
    expect((sec.getByRole('textbox', { name: 'Gramos usados de PLA Rojo' }) as HTMLInputElement).value).toBe('6');
    expect(sec.queryAllByRole('radio')).toHaveLength(0);
    expect(sec.getByText('+ 5% de purga = 6.3 g')).toBeTruthy();
  });

  it('«Cambiar rollo» opens today\'s choice (another spool or two); not touching it sends no `spools`', async () => {
    const posts = await open();
    const sec = within(screen.getByTestId('spool-use'));
    const button = sec.getByRole('button', { name: 'Cambiar rollo' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(sec.getAllByRole('radio')).toHaveLength(2);
    expect(sec.getByRole('button', { name: 'Repartir entre dos rollos' })).toBeTruthy();
    submit();
    expect(await sent(posts)).not.toHaveProperty('filaments.0.spools');
  });

  it('choosing another spool sends it and the line says so', async () => {
    const posts = await open();
    const sec = within(screen.getByTestId('spool-use'));
    fireEvent.click(sec.getByRole('button', { name: 'Cambiar rollo' }));
    fireEvent.click(sec.getAllByRole('radio')[1]!);
    expect(sec.getByText(/Sale del rollo #5/)).toBeTruthy();
    submit();
    expect((await sent(posts)).filaments).toEqual([{ filamentId: 'f1', grams: 6, spools: [{ spoolId: 's5' }] }]);
  });
});

describe('each answer of the table sends the body it always sent', () => {
  const ORDER_FAIL = { reason: 'order', result: 'fail', productId: 'p1', qty: 1, orderId: 'o10' };
  it.each<[string, (() => void) | (() => Promise<void>), Record<string, unknown>]>([
    ['Existencias · Bien', () => undefined, { reason: 'stock', result: 'ok', productId: 'p1', qty: 1 }],
    ['Existencias · Falló, Todavía sin pedido', () => pick('Falló'), { reason: 'stock', result: 'fail', productId: 'p1', qty: 1 }],
    ['Pedido · Falló (the order of the piece comes chosen)', () => pick('Pedido'), ORDER_FAIL],
    ['Pedido · Falló, Todavía sin pedido', () => { pick('Pedido'); fireEvent.click(within(screen.getByTestId('order-pick')).getByRole('radio', { name: /Todavía sin pedido/ })); }, { ...ORDER_FAIL, orderId: null }],
    ['Existencias · Falló charged to an order = «Ligar a un pedido»: the same body as «Pedido · Falló»', () => { pick('Falló'); fireEvent.click(within(screen.getByTestId('order-pick')).getByRole('radio', { name: /#11/ })); }, { ...ORDER_FAIL, orderId: 'o11' }],
  ])('%s', async (_name, answer, body) => {
    const posts = await open();
    await answer();
    submit();
    expect(await sent(posts)).toMatchObject({ ...body, filaments: [{ filamentId: 'f1', grams: 6 }], printerId: 'pr1', hours: 0.3 });
  });

  it('Prueba · Bien and Prueba · Falló send the material test of today', async () => {
    for (const how of ['Bien', 'Falló']) {
      const posts = await open();
      pick('Prueba');
      type('texto', 'Torre de temperatura');
      type('gt', '40');
      type('horas', '1.5');
      pick(how);
      submit();
      expect(await sent(posts)).toMatchObject({ reason: 'test', result: how === 'Bien' ? 'ok' : 'fail', qty: 1, text: 'Torre de temperatura', hours: 1.5, filaments: [{ filamentId: 'f1', grams: 40 }] });
      cleanup(); vi.unstubAllGlobals();
    }
  });

  it('Prueba · Falló charged to an order is a failure without a piece of kind Prueba with that order', async () => {
    const posts = await open();
    pick('Prueba'); type('texto', 'Torre'); type('gt', '40'); pick('Falló');
    fireEvent.click(within(screen.getByTestId('order-pick')).getByRole('radio', { name: /#10/ }));
    submit();
    const body = await sent(posts);
    expect(body).toMatchObject({ kind: 'test', text: 'Torre', orderId: 'o10', filaments: [{ filamentId: 'f1', grams: 40 }] });
    for (const k of ['reason', 'result', 'productId', 'qty']) expect(body).not.toHaveProperty(k);
  });

  it('Otra cosa · Prueba, Desperdicio and Fallo send kind, text, hours, printer, filaments and orderId (null without an order)', async () => {
    for (const [label, kind] of [['Prueba', 'test'], ['Desperdicio', 'waste'], ['Fallo', 'fail']] as const) {
      const posts = await open();
      pick('Otra cosa');
      type('np-nombre', 'Llavero robot, prueba en blanco');
      type('np-gramos-0', '18');
      type('np-horas', '1.5');
      pick(label);
      submit();
      expect(await sent(posts)).toMatchObject({ kind, text: 'Llavero robot, prueba en blanco', hours: 1.5, printerId: 'pr1', orderId: null, filaments: [{ filamentId: 'f1', grams: 18 }] });
      cleanup(); vi.unstubAllGlobals();
    }
  });

  it('grams with the two decimals of the slicer are sent with one (the server rejects more): a piece charged to an order, a test and «Otra cosa»', async () => {
    let posts = await open();
    pick('Pedido');
    fireEvent.change(screen.getByRole('textbox', { name: 'Gramos usados de PLA Rojo' }), { target: { value: '12.37' } });
    submit();
    expect(await sent(posts)).toMatchObject({ reason: 'order', orderId: 'o10', filaments: [{ filamentId: 'f1', grams: 12.4 }] });
    cleanup(); vi.unstubAllGlobals();

    posts = await open();
    pick('Prueba'); type('texto', 'Torre'); type('gt', '217.64');
    submit();
    expect(await sent(posts)).toMatchObject({ filaments: [{ filamentId: 'f1', grams: 217.6 }] });
    cleanup(); vi.unstubAllGlobals();

    posts = await open();
    pick('Otra cosa'); type('np-nombre', 'Soporte'); type('np-gramos-0', '8.06');
    submit();
    expect(await sent(posts)).toMatchObject({ filaments: [{ filamentId: 'f1', grams: 8.1 }] });
  });

  it('a field the server rejects is named in the notice (the dialog marks none)', async () => {
    const posts = mount({}, { path: 'hours', rule: 'too_big', params: { max: 1000 } });
    await screen.findByTestId('spool-use');
    type('horas', '1250');
    submit();
    await sent(posts);
    await waitFor(() => expect(useToast.getState().text).toBe('El tiempo debe ser de 1000 horas como máximo.'));
  });

  it('a name and some grams are asked for before sending anything', async () => {
    const posts = await open();
    pick('Otra cosa');
    submit();
    expect(useToast.getState().text).toBe('Falta describir la prueba.');
    type('np-nombre', 'Soporte');
    submit();
    expect(useToast.getState().text).toBe('Falta la cantidad en gramos.');
    expect(posts).toEqual([]);
  });
});

describe('«Tiempo real» in hours and minutes', () => {
  it('proposes the preparation once + the time of each piece, and sends what is typed as hours', async () => {
    const posts = await open();
    // Llavero con nombre: 0.3 h = 18 min.
    expect([field('horas').value, field('horas-min').value]).toEqual(['0', '18']);
    fireEvent.change(document.querySelector('select[name=prod]')!, { target: { value: 'p2' } });
    // Maceta: 7 min of preparation + 2 h.
    await waitFor(() => expect([field('horas').value, field('horas-min').value]).toEqual(['2', '7']));
    type('cant', '3');
    await waitFor(() => expect([field('horas').value, field('horas-min').value]).toEqual(['6', '7']));
    type('horas', '5');
    type('horas-min', '45');
    expect([field('horas').value, field('horas-min').value]).toEqual(['5', '45']);
    submit();
    expect(await sent(posts)).toMatchObject({ productId: 'p2', qty: 3, hours: 5.75 });
  });
});
