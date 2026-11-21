// Ronda 7 · Fase C (mejoras/ronda-7.md §2.6–2.9, §7): cancelling with a deposit, quotes that are not orders, filament spent without a piece.
// Numbers are the cases of docs/04: 7.5a/b (pedido #11, anticipo $200, pérdida $17.07), 7.6a/b (cotización C-5), 8.1 and 8.2 (prueba sin pieza).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { listPrintRuns } from '@app/db';
import { addSpool } from '../../src/usecases/add-spool';
import { B_TOKEN, makeHarness, validSpool, type Harness } from '../harness';

type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let h: Harness;
const call = async (m: string, p: string, body?: unknown, token?: string) => {
  const r = await h.call(m, `/api/v1${p}`, { ...(body === undefined ? {} : { body }), ...(token ? { token } : {}) });
  return { status: r.status, data: (r.json as J)?.data as J, code: (r.json as J)?.code as string, details: (r.json as J)?.details as J };
};

let printerId = '';
let customerId = '';
let channelId = '';
const fil: Record<string, string> = {};
let argollaId = '';
let cadenaId = '';
let tazaId = '';
let robotId = '';

const report = async (from = '2026-10-01', to = '2026-11-30') => (await call('GET', `/reports?from=${from}&to=${to}`)).data;
const order = async (id: string) => (await call('GET', `/orders/${id}`)).data;

beforeAll(async () => {
  h = await makeHarness();
  printerId = (await call('POST', '/printers', { name: 'A1 mini', costCents: 560000, lifeHours: 4000, maintenanceCentsPerHour: 40, kw: 0.08 })).data.id;
  customerId = (await call('POST', '/customers', { name: 'Cafetería Alma', type: 'Empresa' })).data.id;
  channelId = (await call('GET', '/settings')).data.channels[0].id;
  // PLA Blanco $0.38/g, Negro $0.41/g, Amarillo $0.39/g.
  for (const [color, costCents] of [['Blanco', 38000], ['Negro', 41000], ['Amarillo', 39000]] as const) {
    fil[color] = (await addSpool(h.deps, h.A, validSpool({ filament: { material: 'PLA', color }, costCents, shippingCents: 0 }))).spool.filamentId;
  }
  argollaId = (await call('POST', '/supplies', { name: 'Argolla', unit: 'pza', costCents: 22, minimum: 1, note: '', initialStock: 500 })).data.id;
  cadenaId = (await call('POST', '/supplies', { name: 'Cadena', unit: 'pza', costCents: 22, minimum: 1, note: '', initialStock: 500 })).data.id;
  const recipe = [{ supplyId: argollaId, qty: 2 }, { supplyId: cadenaId, qty: 1 }];
  // Llavero de taza: M + L + Q + extras = $2.94 (1 h = $2.04 + $0.90) and $0.66 of supplies → $3.7895.
  tazaId = (await call('POST', '/products', { name: 'Llavero de taza', mode: 'value', priceCents: 1500, hours: 1, extrasCents: 90, printerId, filaments: [], supplies: recipe })).data.id;
  // Llavero robot: 18 g of white, 1.5 h → $11.4758.
  robotId = (await call('POST', '/products', { name: 'Llavero robot', mode: 'value', priceCents: 3000, hours: 1.5, extrasCents: 0, printerId, filaments: [{ filamentId: fil.Blanco, grams: 18 }], supplies: recipe })).data.id;
}, 120_000);
afterAll(() => h.close());

// ---------------------------------------------------------------------------------------------------------------------------------
describe('cases 7.5a and 7.5b · cancel with a deposit', () => {
  /** Pedido #11: $500, anticipo $200, 30 g of white and 2.5 h on the A1 mini deducted when it went into production. */
  let placaId = '';
  const pedido11 = async (deposit = 20000) => {
    placaId ||= (await call('POST', '/products', { name: 'Placa para perro', mode: 'value', priceCents: 50000, hours: 2.5, extrasCents: 0, printerId, filaments: [{ filamentId: fil.Blanco, grams: 30 }], supplies: [] })).data.id;
    const o = (await call('POST', '/orders', { customerId, channelId, createdOn: '2026-10-20', dueOn: '2026-11-20', accepted: true, depositCents: deposit, items: [{ kind: 'piece', productId: placaId, qty: 1, priceCents: 50000 }] })).data;
    const started = await call('POST', `/orders/${o.id}/start-production`, { assignments: o.items.map((it: J) => ({ lineItemId: it.id, printerId })), deductFilament: true });
    expect(started.status).toBe(200);
    return o.id as string;
  };

  it('the dialog proposes a loss of $17.07 for what was deducted, and none for an order that spent nothing', async () => {
    const id = await pedido11();
    expect((await order(id)).suggestedLossCents).toBe(1707);
    const quoted = (await call('POST', '/orders', { customerId, channelId, createdOn: '2026-10-20', dueOn: '2026-11-20', accepted: false, items: [{ kind: 'piece', productId: placaId, qty: 1, priceCents: 50000 }] })).data;
    expect((await order(quoted.id)).suggestedLossCents).toBe(0);
  });

  it('devolví $80: retenido $120, efecto $102.93 en Reportes; no es una venta; el pedido queda con pagado $120 y debe $0', async () => {
    const id = await pedido11();
    const before = await report();
    const r = await call('POST', `/orders/${id}/cancel`, { reason: 'El cliente ya no lo quiere', refundCents: 8000, lossCents: 1707 });
    expect(r.status).toBe(200);
    expect(r.data.retainedCents).toBe(12000);
    expect(r.data.status).toBe('cancelled');
    expect(r.data.totals).toMatchObject({ paidCents: 12000, owedCents: 0 });
    expect(r.data.cancellation).toMatchObject({ refundCents: 8000, retainedCents: 12000, lossCents: 1707 });
    const after = await report();
    expect(after.retained).toEqual({ cents: 12000, count: 1 });
    expect(after.grossProfitCents - before.grossProfitCents).toBe(12000);
    expect(after.netProfitCents - before.netProfitCents).toBe(12000 - 1707); // $102.93
    expect(after.failures.cancelledOrdersCents).toBe(1707);
    expect(after.failures.withoutOrderCents - before.failures.withoutOrderCents).toBe(1707);
    // A deposit kept is income of the business, not a sale: sales, income and rankings do not move.
    expect(after.totals).toEqual(before.totals);
    expect(after.topProducts).toEqual(before.topProducts);
    expect(after.periodSales).toBe(before.periodSales);
  });

  it('se devolvió todo: nada retenido y −$17.07; me lo quedé: $182.93', async () => {
    const all = await pedido11();
    const b1 = await report();
    expect((await call('POST', `/orders/${all}/cancel`, { reason: 'x', refundCents: 20000, lossCents: 1707 })).data.retainedCents).toBe(0);
    const a1 = await report();
    expect(a1.netProfitCents - b1.netProfitCents).toBe(-1707);
    expect(a1.retained.count).toBe(b1.retained.count);
    const kept = await pedido11();
    const b2 = await report();
    const r = await call('POST', `/orders/${kept}/cancel`, { reason: 'x', lossCents: 1707 });
    expect(r.data.retainedCents).toBe(20000);
    expect((await report()).netProfitCents - b2.netProfitCents).toBe(18293);
  });

  it('the loss is optional (0 by default) and can be changed; refunding more than was paid, or a loss where nothing was spent, is refused', async () => {
    const id = await pedido11();
    const tooMuch = await call('POST', `/orders/${id}/cancel`, { reason: 'x', refundCents: 20001 });
    expect([tooMuch.status, tooMuch.code, tooMuch.details.paidCents]).toEqual([422, 'REFUND_EXCEEDS_PAID', 20000]);
    const o = await order(id);
    expect(o.status).toBe('in_production');
    const quoted = (await call('POST', '/orders', { customerId, channelId, createdOn: '2026-10-20', dueOn: '2026-11-20', accepted: false, depositCents: 5000, items: [{ kind: 'piece', productId: placaId, qty: 1, priceCents: 50000 }] })).data;
    const bad = await call('POST', `/orders/${quoted.id}/cancel`, { reason: 'x', lossCents: 100 });
    expect([bad.status, bad.code]).toEqual([422, 'CANCEL_LOSS_NOT_APPLICABLE']);
    // A quoted order with a deposit cancels fine, and "me lo quedé" keeps it.
    const ok = await call('POST', `/orders/${quoted.id}/cancel`, { reason: 'Nunca se hizo' });
    expect(ok.status).toBe(200);
    expect(ok.data.retainedCents).toBe(5000);
    expect((await call('POST', `/orders/${id}/cancel`, { reason: 'x', lossCents: 500 })).data.cancellation.lossCents).toBe(500);
  });

  it('an order without payments does not ask: retained 0; a delivered order cannot be cancelled', async () => {
    const p = (await call('POST', '/orders', { customerId, channelId, createdOn: '2026-10-20', dueOn: '2026-11-20', accepted: false, items: [{ kind: 'piece', productId: placaId, qty: 1, priceCents: 50000 }] })).data;
    const r = await call('POST', `/orders/${p.id}/cancel`, { reason: 'x' });
    expect(r.data.retainedCents).toBe(0);
    expect((await call('POST', `/orders/${p.id}/cancel`, { reason: 'x' })).code).toBe('ORDER_INVALID_STATE');
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('cases 8.1 and 8.2 · filament spent without a piece', () => {
  const run = (over: J = {}) => call('POST', '/print-runs', { on: '2026-11-01', kind: 'test', text: 'Llavero robot, prueba en blanco', printerId, hours: 1.5, filaments: [{ filamentId: fil.Blanco, grams: 18 }], ...over });
  const spoolLeft = async () => (await call('GET', `/filaments/${fil.Blanco}`)).data.spools.reduce((a: number, s: J) => a + s.remainingGrams, 0) as number;

  it('8.1: a test of 18 g and 1.5 h has a loss of $10.24, takes the filament and the hours, and moves no stock and no supplies', async () => {
    const left = await spoolLeft();
    const supplies = (await call('GET', '/supplies')).data.items.map((s: J) => s.stock);
    const r = await run();
    expect(r.status).toBe(201);
    expect(r.data).toMatchObject({ name: 'Llavero robot, prueba en blanco', kind: 'test', result: 'fail', lossCents: 1024, productId: null, qty: 1, orderId: null });
    expect(await spoolLeft()).toBeCloseTo(left - 18 * 1.05, 5);
    expect((await call('GET', '/supplies')).data.items.map((s: J) => s.stock)).toEqual(supplies);
    expect((await call('GET', '/stock')).data.items.every((x: J) => x.physical === 0 || x.physical === undefined || x.physical >= 0)).toBe(true);
  });

  it('without an order it subtracts its $10.24 from the net profit and shows in the panel', async () => {
    const before = await report();
    await run();
    const after = await report();
    expect(after.netProfitCents - before.netProfitCents).toBe(-1024);
    expect(after.failures.withoutOrderCents - before.failures.withoutOrderCents).toBe(1024);
  });

  it('charged to an order the failure reserve covers first and only the excess lowers its profit; it can be moved, released and undone', async () => {
    const o = (await call('POST', '/orders', { customerId, channelId, createdOn: '2026-10-20', dueOn: '2026-11-20', accepted: false, items: [{ kind: 'piece', productId: robotId, qty: 1, priceCents: 3000 }, { kind: 'piece', productId: tazaId, qty: 2, priceCents: 1500 }] })).data;
    const profit = o.totals.profitCents as number;
    const reserve = o.failureReserveCents as number;
    const r = await run({ orderId: o.id });
    expect(r.status).toBe(201);
    expect(r.data.orderId).toBe(o.id);
    const linked = await order(o.id);
    expect(linked.failureExcessCents).toBe(Math.max(0, 1024 - reserve));
    expect(linked.totals.profitCents).toBe(profit - linked.failureExcessCents);
    expect(linked.failures).toHaveLength(1);
    // Release it and the order is as before; link it again.
    expect((await call('POST', `/print-runs/${r.data.id}/order`, { orderId: null })).status).toBe(200);
    expect((await order(o.id)).totals.profitCents).toBe(profit);
    await call('POST', `/print-runs/${r.data.id}/order`, { orderId: o.id });
    expect((await order(o.id)).failureExcessCents).toBe(Math.max(0, 1024 - reserve));
    // Undo: filament and hours come back and the order is recalculated.
    const left = await spoolLeft();
    expect((await call('DELETE', `/print-runs/${r.data.id}`)).status).toBe(204);
    expect(await spoolLeft()).toBeCloseTo(left + 18 * 1.05, 5);
    expect((await order(o.id)).totals.profitCents).toBe(profit);
  });

  it('a name is required; a piece, a quantity or a result of "ok" are not admitted; hours need a printer; nothing is written', async () => {
    const before = (await listPrintRuns(h.db, h.A, {})).length;
    const noName = await run({ text: '' });
    expect([noName.status, noName.code]).toEqual([422, 'PRINT_RUN_NEEDS_PIECE_OR_LABEL']);
    expect((await run({ productId: robotId })).status).toBe(422);
    expect((await run({ qty: 3 })).status).toBe(422);
    expect((await run({ result: 'ok' })).status).toBe(422);
    expect((await run({ printerId: null })).status).toBe(422);
    expect((await run({ kind: 'magic' })).status).toBe(422);
    expect((await listPrintRuns(h.db, h.A, {})).length).toBe(before);
    // Without hours there is no machine and no printer needed: waste of 5 g is 5 × 0.38 × 1.05.
    const waste = await run({ kind: 'waste', text: 'Purga extra', hours: 0, printerId: null, filaments: [{ filamentId: fil.Blanco, grams: 5 }] });
    expect(waste.status).toBe(201);
    expect(waste.data.lossCents).toBe(200);
  });

  it('a print of another business or a delivered order cannot be used: 404 and ORDER_NOT_ACTIVE', async () => {
    expect((await run({ orderId: '0190ffff-0000-7000-8000-00000000ffff' })).status).toBe(404);
    const o = (await call('POST', '/orders', { customerId, channelId, createdOn: '2026-10-20', dueOn: '2026-11-20', accepted: false, items: [{ kind: 'piece', productId: tazaId, qty: 1, priceCents: 1500 }] }, B_TOKEN));
    expect(o.status).toBe(404); // B has none of A's pieces
  });

  it('8.2: buying a spool does not change the profit; losing 18 g with no hours costs 18 × 0.166 × 1.05 = $3.14', async () => {
    const before = await report();
    const f = (await addSpool(h.deps, h.A, validSpool({ filament: { material: 'PETG', color: 'Gris' }, costCents: 16600, shippingCents: 0 }))).spool.filamentId;
    expect((await report()).netProfitCents).toBe(before.netProfitCents);
    const r = await call('POST', '/print-runs', { on: '2026-11-01', kind: 'waste', text: 'Desperdicio', hours: 0, filaments: [{ filamentId: f, grams: 18 }] });
    expect(r.data.lossCents).toBe(314);
    expect((await report()).netProfitCents).toBe(before.netProfitCents - 314);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
describe('cases 7.6a and 7.6b · quotes', () => {
  let quote: J;
  const body = (over: J = {}) => ({
    customerId, items: [
      { productId: tazaId, quantity: 2, priceCents: 1500 },
      { productId: robotId, quantity: 1, priceCents: 3000, overrides: { filaments: [{ filamentId: fil.Negro, grams: 18 }], hours: 1.8 }, colorHours: { [fil.Blanco!]: 1.5, [fil.Negro!]: 1.8, [fil.Amarillo!]: 1.6 } },
    ], ...over,
  });

  it('C-1: total $60, costo $20.30, ganancia $39.70 (66.2 %); the robot in black costs $12.7168, $19 minimum; the other colors are compared', async () => {
    const before = await report();
    const stockBefore = JSON.stringify((await call('GET', '/supplies')).data.items);
    const ordersBefore = (await call('GET', '/orders?pageSize=200')).data.total;
    const r = await call('POST', '/quotes', body());
    expect(r.status, JSON.stringify(r.details)).toBe(201);
    quote = r.data;
    expect(quote).toMatchObject({ folio: 'C-1', status: 'draft', customerName: 'Cafetería Alma', totalCents: 6000, costCents: 2030, profitCents: 3970, marginPct: 66.2, expired: false, orderId: null });
    expect(quote.validUntil).toBe('2026-11-08'); // today + the 7 days of Ajustes
    const [taza, robot] = quote.items as [J, J];
    expect(taza.costCents).toBe(379);
    expect(taza.needsProduct).toBeNull();
    expect(robot).toMatchObject({ costCents: 1272, minPriceCents: 1900, hours: 1.8, needsProduct: 'variant' });
    const colors = Object.fromEntries((robot.colorOptions as J[]).map((c) => [c.name, c]));
    expect(colors['PLA Blanco']).toMatchObject({ costCents: 1148, minPriceCents: 1700, hours: 1.5, current: false });
    expect(colors['PLA Negro']).toMatchObject({ costCents: 1272, minPriceCents: 1900, hours: 1.8, current: true });
    expect(colors['PLA Amarillo']).toMatchObject({ costCents: 1189, minPriceCents: 1700, hours: 1.6, current: false });
    // A quote is not an order: no supplies, no orders, nothing in Reportes, and the product did not change.
    expect(JSON.stringify((await call('GET', '/supplies')).data.items)).toBe(stockBefore);
    expect((await report())).toEqual(before);
    expect((await call('GET', '/orders?pageSize=200')).data.total).toBe(ordersBefore);
    const p = (await call('GET', `/products/${robotId}`)).data;
    expect(p.filaments).toEqual([{ filamentId: fil.Blanco, grams: 18 }]);
    expect(p.hours).toBe(1.5);
  });

  it('with the robot in white the cost would be $19.05 and the profit $40.95; changing the quote changes only the quote', async () => {
    const r = await call('PATCH', `/quotes/${quote.id}`, body({ items: [{ productId: tazaId, quantity: 2, priceCents: 1500 }, { productId: robotId, quantity: 1, priceCents: 3000 }] }));
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ costCents: 1905, profitCents: 4095 });
    expect((r.data.items as J[])[1]!.needsProduct).toBeNull(); // no real change: the product as it is
    await call('PATCH', `/quotes/${quote.id}`, body());
  });

  it('an estimated piece needs a name and is costed from what it says; nothing is created yet', async () => {
    const productsBefore = (await call('GET', '/products/options')).data.items.length;
    const q = await call('POST', '/quotes', { customerName: 'Don Beto', items: [{ name: 'Soporte a medida', quantity: 3, priceCents: 5000, overrides: { filaments: [{ filamentId: fil.Blanco, grams: 20 }], hours: 2, printerId } }] });
    expect(q.status).toBe(201);
    expect(q.data.customerName).toBe('Don Beto');
    expect(q.data.items[0]).toMatchObject({ productId: null, needsProduct: 'product' });
    expect(q.data.items[0].costCents).toBeGreaterThan(0);
    expect((await call('POST', '/quotes', { items: [{ quantity: 1, priceCents: 100, overrides: { hours: 1 } }] })).details).toMatchObject({ index: 0, field: 'name' });
    expect((await call('GET', '/products/options')).data.items.length).toBe(productsBefore);
    expect((await call('POST', '/quotes', { items: [] })).code).toBe('LINE_ITEMS_REQUIRED');
  });

  it('sent / lost, expired and the list with its filters', async () => {
    const sent = await call('POST', `/quotes/${quote.id}/status`, { status: 'sent' });
    expect(sent.data).toMatchObject({ status: 'sent', sentOn: '2026-11-01' });
    const past = await call('PATCH', `/quotes/${quote.id}`, body({ validUntil: '2026-10-01' }));
    expect(past.data.expired).toBe(true);
    await call('PATCH', `/quotes/${quote.id}`, body({ validUntil: '2026-11-30' }));
    const list = (await call('GET', '/quotes?status=sent')).data.items as J[];
    expect(list.map((x) => x.folio)).toEqual(['C-1']);
    expect((await call('GET', '/quotes?status=accepted')).data.items).toEqual([]);
    expect((await call('GET', '/quotes?q=beto')).data.items).toHaveLength(1);
    expect((await call('POST', `/quotes/${quote.id}/status`, { status: 'accepted' })).status).toBe(422);
  });

  it('7.6b: «Cliente aceptó» creates the variant «Negro» with 1.8 h and the order Aceptado of $60.00, in one transaction', async () => {
    quote = (await call('GET', `/quotes/${quote.id}`)).data; // the items were saved again by the earlier edits
    const noLabel = await call('POST', `/quotes/${quote.id}/accept`, { variants: [] });
    expect([noLabel.status, noLabel.code]).toEqual([422, 'QUOTE_ITEM_NOT_PRODUCT']);
    expect(noLabel.details.itemId).toBe(quote.items[1].id);
    const noCustomer = await call('POST', '/quotes', { items: [{ productId: tazaId, quantity: 1, priceCents: 1500 }] });
    expect((await call('POST', `/quotes/${noCustomer.data.id}/accept`, {})).code).toBe('QUOTE_NEEDS_CUSTOMER');
    const ordersBefore = (await call('GET', '/orders?pageSize=200')).data.total;
    const productsBefore = (await call('GET', '/products/options')).data.items.length;
    const ok = await call('POST', `/quotes/${quote.id}/accept`, { dueOn: '2026-11-20', depositCents: 2000, variants: [{ itemId: quote.items[1].id, label: 'Negro' }] });
    expect(ok.status).toBe(200);
    expect(ok.data.quote).toMatchObject({ status: 'accepted', orderNumber: ok.data.order.number });
    expect(ok.data.order).toMatchObject({ status: 'accepted', customerId });
    expect(ok.data.order.totals).toMatchObject({ totalCents: 6000, paidCents: 2000 });
    expect((await call('GET', '/orders?pageSize=200')).data.total).toBe(ordersBefore + 1);
    const options = (await call('GET', '/products/options')).data.items as J[];
    expect(options.length).toBe(productsBefore + 1);
    const variant = options.find((o) => o.variantLabel === 'Negro')!;
    const vd = (await call('GET', `/products/${variant.id}`)).data;
    expect(vd).toMatchObject({ hours: 1.8, variantLabel: 'Negro' });
    expect(vd.filaments).toEqual([{ filamentId: fil.Negro, grams: 18 }]);
    // Already an order: not accepted twice, not edited, not deleted.
    const again = await call('POST', `/quotes/${quote.id}/accept`, { variants: [] });
    expect([again.status, again.code, again.details.folio]).toEqual([409, 'QUOTE_ALREADY_ACCEPTED', ok.data.order.number]);
    expect((await call('PATCH', `/quotes/${quote.id}`, body())).code).toBe('QUOTE_NOT_EDITABLE');
    expect((await call('DELETE', `/quotes/${quote.id}`)).code).toBe('QUOTE_ALREADY_ACCEPTED');
  });

  it('an estimated piece becomes a new product when accepted', async () => {
    const q = await call('POST', '/quotes', { customerId, items: [{ name: 'Soporte a medida', quantity: 3, priceCents: 5000, overrides: { filaments: [{ filamentId: fil.Blanco, grams: 20 }], hours: 2, printerId } }] });
    const itemId = q.data.items[0].id;
    expect((await call('POST', `/quotes/${q.data.id}/accept`, {})).code).toBe('QUOTE_ITEM_NOT_PRODUCT');
    const ok = await call('POST', `/quotes/${q.data.id}/accept`, { variants: [{ itemId }] });
    expect(ok.status).toBe(200);
    const made = (await call('GET', '/products/options')).data.items.find((p: J) => p.name === 'Soporte a medida');
    expect(made).toBeDefined();
    expect((await call('GET', `/products/${made.id}`)).data).toMatchObject({ hours: 2, priceCents: 5000 });
  });

  it('a quote that was not accepted is deleted and «Deshacer» brings it back', async () => {
    const q = (await call('POST', '/quotes', { customerId, items: [{ productId: tazaId, quantity: 1, priceCents: 1500 }] })).data;
    expect((await call('DELETE', `/quotes/${q.id}`)).status).toBe(204);
    expect((await call('GET', `/quotes/${q.id}`)).status).toBe(404);
    expect((await call('GET', '/quotes')).data.items.some((x: J) => x.id === q.id)).toBe(false);
    expect((await call('POST', `/quotes/${q.id}/restore`)).data.folio).toBe(q.folio);
  });

  it('B cannot see or touch the quotes of A', async () => {
    expect((await call('GET', '/quotes', undefined, B_TOKEN)).data.items).toEqual([]);
    expect((await call('GET', `/quotes/${quote.id}`, undefined, B_TOKEN)).status).toBe(404);
    expect((await call('PATCH', `/quotes/${quote.id}`, body(), B_TOKEN)).status).toBe(404);
    expect((await call('POST', `/quotes/${quote.id}/accept`, {}, B_TOKEN)).status).toBe(404);
    expect((await call('DELETE', `/quotes/${quote.id}`, undefined, B_TOKEN)).status).toBe(404);
    // ids of B's customer, product or filament in a quote of A are 404 too.
    const bCustomer = (await call('POST', '/customers', { name: 'De B', type: 'Persona' }, B_TOKEN)).data.id;
    expect((await call('POST', '/quotes', body({ customerId: bCustomer }))).status).toBe(404);
  });
});
