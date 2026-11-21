// Ronda 7 · Fase B (mejoras/ronda-7.md §2.1–2.5, §7): split a supply, correct what an order spent, change a recipe, undo.
// Numbers are the cases of docs/04: 2.2a (pedido #7: 3.5579 → 3.7895), 2.4a (paquete de 360 por $159.00), 2.5a (pedido #9: +$5.79).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { B_TOKEN, makeHarness, type Harness } from '../harness';

type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let h: Harness;
const call = async (m: string, p: string, body?: unknown, token?: string) => {
  const r = await h.call(m, `/api/v1${p}`, { ...(body === undefined ? {} : { body }), ...(token ? { token } : {}) });
  return { status: r.status, data: (r.json as J)?.data as J, code: (r.json as J)?.code as string, details: (r.json as J)?.details as J };
};

let printerId = '';
let customerId = '';
let channelId = '';
let packId = '';
let purchaseId = '';
let tazaId = '';
let nombreId = '';
let orderNombre: J;
let orderTaza: J;
let orderOpen: J;

const stock = async (id: string) => (await call('GET', `/supplies/${id}`)).data.stock as number;
const order = async (id: string) => (await call('GET', `/orders/${id}`)).data;
const sale = async (id: string) => (await call('GET', `/sales/${id}`)).data;
const unitCost = (o: J, i = 0) => o.items[i].costCents as number;

/** A piece that costs M + L + Q + extras = $2.94 (1 h on the A1 mini = $2.04, plus $0.90 of extras) and uses `supplies` per piece. */
const piece = async (name: string, supplies: { supplyId: string; qty: number }[], priceCents = 1500) => (await call('POST', '/products', {
  name, mode: 'value', priceCents, hours: 1, extrasCents: 90, tracksStock: false, printerId, filaments: [], supplies,
})).data.id as string;

/** An order printed and delivered: accepted → in production (nothing to deduct) → ready (spends the supplies) → delivered. */
async function delivered(productId: string, qty: number) {
  const o = (await call('POST', '/orders', { customerId, channelId, createdOn: '2026-10-01', dueOn: '2026-10-20', accepted: true, items: [{ kind: 'piece', productId, qty, priceCents: 1500 }] })).data;
  const started = await call('POST', `/orders/${o.id}/start-production`, { assignments: o.items.map((it: J) => ({ lineItemId: it.id, printerId })), deductFilament: true });
  expect(started.status).toBe(200);
  expect((await call('POST', `/orders/${o.id}/ready`)).status).toBe(200);
  expect((await call('POST', `/orders/${o.id}/deliver`, { on: '2026-10-25' })).status).toBe(200);
  return order(o.id);
}

beforeAll(async () => {
  h = await makeHarness();
  printerId = (await call('POST', '/printers', { name: 'A1 mini', costCents: 560000, lifeHours: 4000, maintenanceCentsPerHour: 40, kw: 0.08 })).data.id;
  customerId = (await call('POST', '/customers', { name: 'Cafetería Alma', type: 'Empresa' })).data.id;
  channelId = (await call('GET', '/settings')).data.channels[0].id;
  // «Llavero (paquete)»: 360 pieces at $0.44 (the owner paid $159.00).
  const pack = (await call('POST', '/supplies', { name: 'Llavero (paquete)', unit: 'pza', costCents: 44, minimum: 30, note: '', initialStock: 360 })).data;
  packId = pack.id;
  purchaseId = pack.movements[0].id;
  tazaId = await piece('Llavero de taza', [{ supplyId: packId, qty: 1 }]);
  nombreId = await piece('Llavero con nombre', [{ supplyId: packId, qty: 1 }]);
  orderNombre = await delivered(nombreId, 20);
  orderTaza = await delivered(tazaId, 50);
  orderOpen = (await call('POST', '/orders', { customerId, channelId, createdOn: '2026-11-01', dueOn: '2026-11-20', accepted: true, items: [{ kind: 'piece', productId: tazaId, qty: 25, priceCents: 1500 }] })).data;
}, 120_000);
afterAll(() => h.close());

const parts = (argolla = 120) => [
  { name: 'Argolla', unit: 'pza', quantity: argolla, unitCostCents: 22 },
  { name: 'Cadena', unit: 'pza', quantity: 120, unitCostCents: 22 },
  { name: 'Pieza de encaje', unit: 'pza', quantity: 120, unitCostCents: 88.5 },
];
const split = (over: J = {}) => call('POST', `/supplies/${packId}/split`, {
  parts: parts(), purchases: [{ purchaseId, paidCents: 15900 }], note: 'Eran tres cosas', correctCost: true,
  consumption: [
    { lineItemId: orderNombre.items[0].id, parts: [{ part: 0, quantity: 20 }, { part: 1, quantity: 20 }] },
    { lineItemId: orderTaza.items[0].id, parts: [{ part: 0, quantity: 100 }, { part: 1, quantity: 50 }] },
  ], ...over,
});

describe('the scenario before correcting', () => {
  it('the supply had 360 − 70 = 290 and pedido #7 (50 pieces) costs (2.94 + 0.44) / 0.95 = $3.5579 each', async () => {
    expect(await stock(packId)).toBe(290);
    expect(unitCost(orderTaza)).toBe(356); // 355.789 cents, shown rounded
    expect(orderTaza.totals.costCents).toBe(17789);
    expect(orderTaza.totals.profitCents).toBe(57211);
    expect(orderTaza.items[0].costRevised).toBe(false);
    expect(orderTaza.items[0].spentSupplies).toEqual([{ supplyId: packId, name: 'Llavero (paquete)', unit: 'pza', quantity: 50 }]);
  });
});

describe('split preview', () => {
  it('lists the items of the orders that spent the supply with what each took', async () => {
    const r = await call('GET', `/supplies/${packId}/split-preview`);
    expect(r.status).toBe(200);
    expect(r.data.purchases).toHaveLength(1);
    const byOrder = new Map((r.data.items as J[]).map((i) => [i.orderId, i]));
    expect(byOrder.get(orderNombre.id)?.taken).toBe(20);
    expect(byOrder.get(orderTaza.id)?.taken).toBe(50);
    expect((await call('GET', `/supplies/${packId}/split-preview`, undefined, B_TOKEN)).status).toBe(404);
  });
});

describe('case 2.4a · split a supply', () => {
  it('a sum that does not add up to what was paid is SPLIT_TOTAL_MISMATCH with the difference; nothing is written', async () => {
    const r = await split({ parts: parts(100) });
    expect(r.status).toBe(422);
    expect(r.code).toBe('SPLIT_TOTAL_MISMATCH');
    expect(r.details.diffCents).toBe(440);
    expect(await stock(packId)).toBe(290);
  });

  it('every item that spent the supply must say what each part really used', async () => {
    const r = await split({ consumption: [{ lineItemId: orderTaza.items[0].id, parts: [{ part: 0, quantity: 100 }] }] });
    expect(r.status).toBe(422);
    expect(r.code).toBe('CORRECTION_INVALID');
    expect(r.details.field).toBe('consumption');
  });

  it('a dry run shows the effect and changes nothing', async () => {
    const r = await split({ dryRun: true });
    expect(r.status).toBe(200);
    expect(r.data.applied).toBe(false);
    expect(r.data.correction).toBeNull();
    const taza = r.data.effect.orders.find((x: J) => x.orderId === orderTaza.id);
    expect(taza.costBeforeCents).toBe(17789);
    expect(taza.costAfterCents).toBe(18947);
    expect(await stock(packId)).toBe(290);
    expect((await call('GET', '/supplies')).data.items.map((x: J) => x.name)).toEqual(['Llavero (paquete)']);
  });

  it('applies: parts with their stock, #5 unchanged, #7 +$11.58 of cost on the order and on its sale; the old supply is archived', async () => {
    const r = await split();
    expect(r.status).toBe(200);
    expect(r.data.applied).toBe(true);
    const stocks = Object.fromEntries(r.data.effect.stock.map((x: J) => [x.name, x.after]));
    expect(stocks).toEqual({ 'Llavero (paquete)': 0, Argolla: 0, Cadena: 50, 'Pieza de encaje': 120 });
    const taza = await order(orderTaza.id);
    expect(taza.totals.costCents).toBe(18947);
    expect(taza.totals.profitCents).toBe(56053);
    expect(taza.items[0].costRevised).toBe(true);
    expect(taza.items[0].costBeforeCents).toBe(356);
    expect((await sale(orderTaza.saleId ?? (await call('GET', `/sales?pageSize=50`)).data.items.find((x: J) => x.orderId === orderTaza.id).id)).totals.costCents).toBe(18947);
    const nombre = await order(orderNombre.id);
    expect(nombre.totals.costCents).toBe(orderNombre.totals.costCents); // 20 argollas + 20 cadenas = $0.44 per piece: no change
    expect(nombre.items[0].costRevised).toBe(true);
    // The old supply is archived (not in the list), its history stays, the parts inherit minimum and usage.
    const list = (await call('GET', '/supplies')).data.items as J[];
    expect(list.map((x) => x.name).sort()).toEqual(['Argolla', 'Cadena', 'Pieza de encaje']);
    expect(list.every((x) => x.minimum === 30 && x.usedIn === 'piece')).toBe(true);
    expect(list.find((x) => x.name === 'Pieza de encaje')!.costCents).toBe(88.5);
    const old = (await call('GET', `/supplies/${packId}`)).data;
    expect(old.movements).toHaveLength(3); // the purchase and the two uses, all replaced
    expect(old.movements.every((m: J) => m.replaced)).toBe(true);
    expect(r.data.correction.kind).toBe('split_supply');
  });

  it('a movement is never deleted: the old ones are still listed, replaced', async () => {
    const old = (await call('GET', `/supplies/${packId}`)).data;
    expect(old.stock).toBe(0);
    expect(old.movements.some((m: J) => m.kind === 'purchase' && m.qty === 360 && m.replaced)).toBe(true);
  });

  it('saving a piece that still uses the archived supply is SUPPLY_ARCHIVED', async () => {
    const detail = (await call('GET', `/products/${tazaId}`)).data;
    const r = await call('PUT', `/products/${tazaId}`, { ...detail, supplies: [{ supplyId: packId, qty: 1 }], filaments: [] });
    expect(r.status).toBe(409);
    expect(r.code).toBe('SUPPLY_ARCHIVED');
  });

  it('splitting an archived supply is SUPPLY_ARCHIVED; an unknown one is 404', async () => {
    expect((await split()).code).toBe('SUPPLY_ARCHIVED');
    expect((await call('POST', '/supplies/0190ffff-0000-7000-8000-00000000ffff/split', { parts: parts() })).status).toBe(404);
  });
});

describe('undoing a correction', () => {
  it('puts the stock, the costs of the order and its sale and the archived supply back exactly', async () => {
    const list = (await call('GET', '/corrections')).data.items as J[];
    expect(list).toHaveLength(1);
    expect(list[0]!.canUndo).toBe(true);
    expect(list[0]!.profitDeltaCents).toBe(-1158);
    const u = await call('POST', `/corrections/${list[0]!.id}/undo`);
    expect(u.status).toBe(200);
    expect(u.data.undoneAt).not.toBeNull();
    expect(await stock(packId)).toBe(290);
    const taza = await order(orderTaza.id);
    expect(taza.totals.costCents).toBe(17789);
    expect(taza.items[0].costRevised).toBe(false);
    expect((await call('GET', '/supplies')).data.items.map((x: J) => x.name)).toEqual(['Llavero (paquete)']);
    expect((await call('POST', `/corrections/${list[0]!.id}/undo`)).code).toBe('CORRECTION_ALREADY_UNDONE');
  });
});

describe('correctOrderConsumption · what an order really spent', () => {
  it('pedido delivered: 60 instead of 50 raises the cost, takes 10 more from the supply and shows in the sale', async () => {
    const item = orderTaza.items[0].id;
    const dry = await call('POST', `/orders/${orderTaza.id}/consumption`, { lineItemId: item, supplies: [{ supplyId: packId, quantity: 60 }], reason: 'count', dryRun: true });
    expect(dry.data.applied).toBe(false);
    expect(await stock(packId)).toBe(290);
    const r = await call('POST', `/orders/${orderTaza.id}/consumption`, { lineItemId: item, supplies: [{ supplyId: packId, quantity: 60 }], reason: 'count', note: 'Conteo' });
    expect(r.status).toBe(200);
    expect(await stock(packId)).toBe(280);
    // E: 50 × 0.44 = 22 → 60 × 0.44 = 26.40; the cost grows 4.40 / 0.95 = 4.6316
    const after = await order(orderTaza.id);
    expect(after.totals.costCents).toBe(Math.round(17789.47 + 463.16));
    expect(after.items[0].spentSupplies[0].quantity).toBe(60);
    const s = await call('GET', '/sales?pageSize=50');
    const saleId = s.data.items.find((x: J) => x.orderId === orderTaza.id).id;
    expect((await sale(saleId)).totals.costCents).toBe(after.totals.costCents);
    const hist = (await call('GET', '/corrections')).data.items as J[];
    expect(hist[0]!.kind).toBe('order_consumption');
    expect(hist[0]!.reason).toBe('count');
    // Less than what was taken → a positive adjustment, the cost goes down.
    const down = await call('POST', `/orders/${orderTaza.id}/consumption`, { lineItemId: item, supplies: [{ supplyId: packId, quantity: 40 }], reason: 'lost' });
    expect(down.status).toBe(200);
    expect(await stock(packId)).toBe(300);
  });

  it('the earlier correction cannot be undone before the one that touches the same item', async () => {
    const hist = (await call('GET', '/corrections')).data.items as J[];
    const [last, first] = [hist[0]!, hist[1]!];
    expect(first.canUndo).toBe(false);
    const blocked = await call('POST', `/corrections/${first.id}/undo`);
    expect(blocked.status).toBe(409);
    expect(blocked.code).toBe('CORRECTION_NOT_LAST');
    expect(blocked.details.blockedBy).toEqual([last.id]);
    expect((await call('POST', `/corrections/${last.id}/undo`)).status).toBe(200);
    expect((await call('POST', `/corrections/${first.id}/undo`)).status).toBe(200);
    expect(await stock(packId)).toBe(290);
    expect((await order(orderTaza.id)).totals.costCents).toBe(17789);
  });

  it('invalid corrections are CORRECTION_INVALID with the field: negative or three decimals, no reason, nothing changed', async () => {
    const item = orderTaza.items[0].id;
    const bad = (supplies: J[], reason?: string) => call('POST', `/orders/${orderTaza.id}/consumption`, { lineItemId: item, supplies, ...(reason ? { reason } : {}) });
    expect((await bad([{ supplyId: packId, quantity: -1 }], 'count')).details).toMatchObject({ field: 'quantity' });
    expect((await bad([{ supplyId: packId, quantity: 1.234 }], 'count')).details).toMatchObject({ field: 'quantity' });
    expect((await bad([{ supplyId: packId, quantity: 60 }])).details).toMatchObject({ field: 'reason' });
    expect((await bad([{ supplyId: packId, quantity: 50 }], 'count')).code).toBe('CORRECTION_INVALID'); // same as what was taken: nothing to correct
    expect((await call('POST', `/orders/${orderTaza.id}/consumption`, { lineItemId: '0190ffff-0000-7000-8000-00000000ffff', supplies: [], reason: 'count' })).status).toBe(404);
    expect(await stock(packId)).toBe(290);
  });

  it('a cancelled order cannot be corrected', async () => {
    const o = (await call('POST', '/orders', { customerId, channelId, createdOn: '2026-11-01', dueOn: '2026-11-20', accepted: false, items: [{ kind: 'piece', productId: tazaId, qty: 1, priceCents: 1500 }] })).data;
    await call('POST', `/orders/${o.id}/cancel`, { reason: 'Ya no' });
    const r = await call('POST', `/orders/${o.id}/consumption`, { lineItemId: o.items[0].id, supplies: [{ supplyId: packId, quantity: 2 }], reason: 'count' });
    expect(r.status).toBe(409);
    expect(r.code).toBe('ORDER_NOT_CORRECTABLE');
  });

  it('before an order spent its supplies only its cost changes (no ledger entry)', async () => {
    const before = await stock(packId);
    const r = await call('POST', `/orders/${orderOpen.id}/consumption`, { lineItemId: orderOpen.items[0].id, supplies: [{ supplyId: packId, quantity: 30 }], reason: 'other' });
    expect(r.status).toBe(200);
    expect(await stock(packId)).toBe(before);
    const o = await order(orderOpen.id);
    // taken by recipe: 25 × 0.44 = 11; real 30 × 0.44 = 13.20 → +2.20 / 0.95 = 2.3158 over 25 pieces
    expect(o.totals.costCents).toBe(Math.round(25 * 355.7895 + 231.58));
    const hist = (await call('GET', '/corrections')).data.items as J[];
    expect((await call('POST', `/corrections/${hist[0]!.id}/undo`)).status).toBe(200);
    expect((await order(orderOpen.id)).totals.costCents).toBe(Math.round(25 * 355.7895));
  });
});

describe('case 2.5a · a recipe change', () => {
  let argollaId = '';
  let cadenaId = '';
  beforeAll(async () => {
    argollaId = (await call('POST', '/supplies', { name: 'Argolla', unit: 'pza', costCents: 22, minimum: 10, note: '', initialStock: 300 })).data.id;
    cadenaId = (await call('POST', '/supplies', { name: 'Cadena', unit: 'pza', costCents: 22, minimum: 10, note: '', initialStock: 300 })).data.id;
  });

  it('saving the piece with 2 argollas + 1 cadena recosts the open order alone (+$5.79) and previews the done one', async () => {
    const detail = (await call('GET', `/products/${tazaId}`)).data;
    const saved = await call('PUT', `/products/${tazaId}`, { ...detail, filaments: [], supplies: [{ supplyId: argollaId, qty: 2 }, { supplyId: cadenaId, qty: 1 }] });
    expect(saved.status).toBe(200);
    const open = saved.data.recipeImpact.openOrders.find((x: J) => x.orderId === orderOpen.id);
    expect(open.costAfterCents - open.costBeforeCents).toBe(Math.round(25 * (378.9474 - 355.7895)));
    expect(Math.abs((open.costAfterCents - open.costBeforeCents) - 579)).toBeLessThanOrEqual(1);
    const done = saved.data.recipeImpact.doneOrders.find((x: J) => x.orderId === orderTaza.id);
    expect(done.costBeforeCents).toBe(17789);
    expect(done.costAfterCents).toBe(18947);
    // A preview does not change anything: pedido #7 is as it was.
    expect((await order(orderTaza.id)).totals.costCents).toBe(17789);
    expect(await stock(argollaId)).toBe(300);
  });

  it('«Solo hacia adelante» touches nothing; a date after the delivery touches nothing', async () => {
    const forward = await call('POST', `/products/${tazaId}/recipe-change`, { includeDone: false });
    expect(forward.data.correction).toBeNull();
    const late = await call('POST', `/products/${tazaId}/recipe-change`, { includeDone: true, since: '2026-12-01' });
    expect(late.data.effect.orders).toEqual([]);
    expect((await order(orderTaza.id)).totals.costCents).toBe(17789);
  });

  it('«También corregir lo ya hecho»: #7 goes 177.89 → 189.47 and 100 argollas and 50 cadenas leave the stock; the package comes back', async () => {
    const r = await call('POST', `/products/${tazaId}/recipe-change`, { includeDone: true, since: '2026-10-12', note: 'Receta nueva' });
    expect(r.status).toBe(200);
    expect(r.data.correction.kind).toBe('recipe_change');
    const taza = await order(orderTaza.id);
    expect(taza.totals.costCents).toBe(18947);
    expect(taza.totals.profitCents).toBe(56053);
    expect(await stock(argollaId)).toBe(200);
    expect(await stock(cadenaId)).toBe(250);
    expect(await stock(packId)).toBe(340); // the 50 it had taken for #7 are given back
    expect(r.data.effect.profitDeltaCents).toBeLessThan(0);
    const undo = await call('POST', `/corrections/${r.data.correction.id}/undo`);
    expect(undo.status).toBe(200);
    expect(await stock(argollaId)).toBe(300);
    expect(await stock(packId)).toBe(290);
    expect((await order(orderTaza.id)).totals.costCents).toBe(17789);
  });
});

describe('Reportes uses the corrected cost, with its original date, and says so', () => {
  it('a correction lowers the profit of the period by its amount and marks the sales; undoing brings both back', async () => {
    const report = async () => (await call('GET', '/reports?from=2026-10-01&to=2026-11-30')).data;
    const base = await report();
    expect(base.corrected).toEqual({ sales: 0, profitDeltaCents: 0 });
    const r = await call('POST', `/orders/${orderTaza.id}/consumption`, { lineItemId: orderTaza.items[0].id, supplies: [{ supplyId: packId, quantity: 60 }], reason: 'count' });
    const after = await report();
    expect(after.corrected.sales).toBe(1);
    expect(after.corrected.profitDeltaCents).toBe(after.totals.profitCents - base.totals.profitCents);
    expect(after.corrected.profitDeltaCents).toBe(-463);
    expect(after.netProfitCents).toBe(base.netProfitCents - 463);
    await call('POST', `/corrections/${r.data.correction.id}/undo`);
    expect(await report()).toMatchObject({ corrected: { sales: 0, profitDeltaCents: 0 }, totals: { profitCents: base.totals.profitCents } });
  });
});

describe('two businesses', () => {
  it('B cannot read, undo, split or correct what is A\'s: 404, and nothing of A changes', async () => {
    const hist = (await call('GET', '/corrections')).data.items as J[];
    const id = hist[0]!.id;
    expect((await call('GET', `/corrections/${id}`, undefined, B_TOKEN)).status).toBe(404);
    expect((await call('POST', `/corrections/${id}/undo`, undefined, B_TOKEN)).status).toBe(404);
    expect((await call('POST', `/supplies/${packId}/split`, { parts: parts() }, B_TOKEN)).status).toBe(404);
    expect((await call('POST', `/orders/${orderTaza.id}/consumption`, { lineItemId: orderTaza.items[0].id, supplies: [], reason: 'count' }, B_TOKEN)).status).toBe(404);
    expect((await call('POST', `/products/${tazaId}/recipe-change`, { includeDone: true }, B_TOKEN)).status).toBe(404);
    expect((await call('GET', '/corrections', undefined, B_TOKEN)).data.items).toEqual([]);
  });
});
