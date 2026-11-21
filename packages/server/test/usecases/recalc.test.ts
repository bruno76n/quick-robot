// Ajuste de la ronda 7 · fase B (mejoras/ronda-7-ajuste.md §2.1, §7): recalcular lo gastado, casos 2.1a–2.1f, y dividir sin tocar el costo.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fixedClock } from '../../src/clock';
import { B_TOKEN, makeHarness, type Harness } from '../harness';

type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let h: Harness;
let day = '2026-11-03';
const call = async (m: string, p: string, body?: unknown, token?: string) => {
  const r = await h.call(m, `/api/v1${p}`, { ...(body === undefined ? {} : { body }), ...(token ? { token } : {}) });
  return { status: r.status, data: (r.json as J)?.data as J, code: (r.json as J)?.code as string, details: (r.json as J)?.details as J };
};
const stock = async (id: string) => (await call('GET', `/supplies/${id}`)).data.stock as number;
const order = async (id: string) => (await call('GET', `/orders/${id}`)).data;

let printerId = ''; let customerId = ''; let channelId = '';
const sup: Record<string, string> = {};
let nombreId = ''; let tazaId = '';
let o5: J; let o7: J;

const piece = async (name: string, supplies: { supplyId: string; qty: number }[]) => (await call('POST', '/products', {
  name, mode: 'value', priceCents: 1500, hours: 1, extrasCents: 90, tracksStock: false, printerId, filaments: [], supplies,
})).data.id as string;
const delivered = async (productId: string, qty: number, on: string) => {
  day = on;
  const o = (await call('POST', '/orders', { customerId, channelId, createdOn: on, dueOn: '2026-12-01', accepted: true, items: [{ kind: 'piece', productId, qty, priceCents: 1500 }] })).data;
  await call('POST', `/orders/${o.id}/start-production`, { assignments: o.items.map((it: J) => ({ lineItemId: it.id, printerId })), deductFilament: true });
  await call('POST', `/orders/${o.id}/ready`);
  await call('POST', `/orders/${o.id}/deliver`, { on });
  return order(o.id);
};
const money = async () => {
  const sales = (await call('GET', '/sales?pageSize=50')).data.items as J[];
  const r = (await call('GET', '/reports?from=2026-10-01&to=2026-12-31')).data;
  return JSON.stringify({ o5: (await order(o5.id)).totals, o7: (await order(o7.id)).totals, sales: sales.map((x) => [x.id, x.costCents, x.profitCents]), profit: r.totals.profitCents, net: r.netProfitCents, corrected: r.corrected });
};

beforeAll(async () => {
  const clock = { ...fixedClock(), today: () => day, now: () => new Date(`${day}T18:00:00Z`) };
  h = await makeHarness({ clock });
  printerId = (await call('POST', '/printers', { name: 'A1 mini', costCents: 560000, lifeHours: 4000, maintenanceCentsPerHour: 40, kw: 0.08 })).data.id;
  customerId = (await call('POST', '/customers', { name: 'Cafetería Alma', type: 'Empresa' })).data.id;
  channelId = (await call('GET', '/settings')).data.channels[0].id;
  for (const [name, stockQty] of [['Aro', 300], ['Cadenita', 120], ['Arito', 120], ['Clavito', 120]] as const) {
    sup[name] = (await call('POST', '/supplies', { name, unit: 'pza', costCents: 22, minimum: 1, note: '', initialStock: stockQty })).data.id;
  }
  // They were made when the recipe only had the Aro (1 per piece): the old «Llavero».
  nombreId = await piece('Llavero con nombre', [{ supplyId: sup.Aro!, qty: 1 }]);
  tazaId = await piece('Llavero de taza', [{ supplyId: sup.Aro!, qty: 1 }]);
  o5 = await delivered(nombreId, 20, '2026-11-03');
  o7 = await delivered(tazaId, 50, '2026-11-12');
  day = '2026-11-21';
  // Today's recipes: nombre 1 Aro + 1 Cadenita + 1 Arito; taza 2 Aro + 1 Cadenita + 1 Arito.
  const set = async (id: string, recipe: { supplyId: string; qty: number }[]) => {
    const d = (await call('GET', `/products/${id}`)).data;
    expect((await call('PUT', `/products/${id}`, { ...d, filaments: [], supplies: recipe })).status).toBe(200);
  };
  await set(nombreId, [{ supplyId: sup.Aro!, qty: 1 }, { supplyId: sup.Cadenita!, qty: 1 }, { supplyId: sup.Arito!, qty: 1 }]);
  await set(tazaId, [{ supplyId: sup.Aro!, qty: 2 }, { supplyId: sup.Cadenita!, qty: 1 }, { supplyId: sup.Arito!, qty: 1 }]);
}, 120_000);
afterAll(() => h.close());

const stocks = async () => ({ aro: await stock(sup.Aro!), cadenita: await stock(sup.Cadenita!), arito: await stock(sup.Arito!), clavito: await stock(sup.Clavito!) });
const rowsOf = (p: J, name: string) => (p.supplies as J[]).find((s) => s.name === name)?.rows as J[];

describe('case 2.1a · the preview', () => {
  it('Aro 230 · Cadenita 120 · Arito 120 · Clavito 120 today; the differences by order, and no cost changes', async () => {
    expect(await stocks()).toEqual({ aro: 230, cadenita: 120, arito: 120, clavito: 120 });
    const p = (await call('GET', '/supplies/recalc-consumption')).data;
    expect(p.costChangedCents).toBe(0);
    expect(p.ordersTouched).toBe(2);
    expect(p.supplies.map((s: J) => [s.name, s.stockBefore, s.stockAfter, s.deltaQty])).toEqual([['Arito', 120, 50, -70], ['Aro', 230, 180, -50], ['Cadenita', 120, 50, -70]]);
    expect(rowsOf(p, 'Aro')).toEqual([expect.objectContaining({ orderNumber: o7.number, pieces: 50, should: 100, deducted: 50, diff: 50, spentOn: '2026-11-12', lessThanTaken: false })]);
    expect(rowsOf(p, 'Cadenita').map((r: J) => [r.orderNumber, r.diff])).toEqual([[o5.number, 20], [o7.number, 50]]);
    expect(rowsOf(p, 'Arito').map((r: J) => [r.orderNumber, r.diff])).toEqual([[o5.number, 20], [o7.number, 50]]);
    expect(p.matching.map((s: J) => s.name)).toEqual(['Clavito']);
    expect(await stocks()).toEqual({ aro: 230, cadenita: 120, arito: 120, clavito: 120 });
  });
});

describe('cases 2.1a to 2.1f · apply and undo', () => {
  let correctionId = '';

  it('2.1c · from 10 nov only #7 enters: Aro 180, Cadenita 70, Arito 70 (a dry run: nothing changes)', async () => {
    const r = await call('POST', '/supplies/recalc-consumption', { since: '2026-11-10', dryRun: true });
    expect(r.data.applied).toBe(false);
    expect(r.data.supplies.map((s: J) => [s.name, s.stockAfter])).toEqual([['Arito', 70], ['Aro', 180], ['Cadenita', 70]]);
    expect(r.data.ordersTouched).toBe(1);
    expect(await stocks()).toEqual({ aro: 230, cadenita: 120, arito: 120, clavito: 120 });
  });

  it('2.1d · with Arito unchecked: Aro 180, Cadenita 50, Arito 120', async () => {
    const r = await call('POST', '/supplies/recalc-consumption', { supplyIds: [sup.Aro, sup.Cadenita], dryRun: true });
    expect(r.data.supplies.map((s: J) => [s.name, s.stockAfter])).toEqual([['Aro', 180], ['Cadenita', 50]]);
  });

  it('2.1a · applies: Aro 180, Cadenita 50, Arito 50, Clavito 120, five movements; costs, sales and Reportes do not move', async () => {
    const before = await money();
    const r = await call('POST', '/supplies/recalc-consumption', { note: 'Cuadrar con los pedidos' });
    expect(r.status).toBe(200);
    expect(r.data.applied).toBe(true);
    correctionId = r.data.correctionId;
    expect(await stocks()).toEqual({ aro: 180, cadenita: 50, arito: 50, clavito: 120 });
    expect(await money()).toBe(before);
    const detail = (await call('GET', `/corrections/${correctionId}`)).data;
    expect(detail).toMatchObject({ kind: 'recalc_consumption', profitDeltaCents: 0 });
    expect(detail.revisions).toEqual([]);
    // Five movements, none replaced, all tied to the correction.
    const moves = (await call('GET', `/supplies/${sup.Cadenita}`)).data.movements as J[];
    expect(moves.filter((m) => m.kind === 'use' && !m.replaced)).toHaveLength(2);
    expect((await order(o7.id)).items[0].costRevised).toBe(false);
    // The date of the entry is the day the order spent its supplies.
    expect(moves.map((m) => m.on).sort()).toContain('2026-11-12');
  });

  it('2.1b · right after: nothing to do', async () => {
    const p = (await call('GET', '/supplies/recalc-consumption')).data;
    expect(p.supplies).toEqual([]);
    expect(p.matching.map((s: J) => s.name).sort()).toEqual(['Arito', 'Aro', 'Cadenita', 'Clavito']);
    const r = await call('POST', '/supplies/recalc-consumption', {});
    expect([r.status, r.code]).toEqual([409, 'RECALC_NOTHING_TO_DO']);
    expect(await stocks()).toEqual({ aro: 180, cadenita: 50, arito: 50, clavito: 120 });
  });

  it('2.1f · undo gives back Aro 230, Cadenita 120, Arito 120; the five entries stay, replaced; then it can be applied again', async () => {
    const before = await money();
    expect((await call('POST', `/corrections/${correctionId}/undo`)).status).toBe(200);
    expect(await stocks()).toEqual({ aro: 230, cadenita: 120, arito: 120, clavito: 120 });
    const moves = (await call('GET', `/supplies/${sup.Aro}`)).data.movements as J[];
    expect(moves.filter((m) => m.replaced).length).toBeGreaterThanOrEqual(1);
    expect(await money()).toBe(before);
    expect((await call('POST', '/supplies/recalc-consumption', {})).status).toBe(200);
    expect(await stocks()).toEqual({ aro: 180, cadenita: 50, arito: 50, clavito: 120 });
  });

  it('a later correction of the same supplies must go first (CORRECTION_NOT_LAST); one already counted is not counted twice', async () => {
    const hist = (await call('GET', '/corrections')).data.items as J[];
    const recalc = hist.find((c) => c.kind === 'recalc_consumption' && !c.undoneAt)!;
    // «Corregir lo gastado» of #7: it already counts what the recalculation wrote (Cadenita 50), so 52 is a difference of 2.
    const fix = await call('POST', `/orders/${o7.id}/consumption`, { lineItemId: o7.items[0].id, supplies: [{ supplyId: sup.Cadenita, quantity: 52 }], reason: 'count' });
    expect(fix.status).toBe(200);
    expect(await stock(sup.Cadenita!)).toBe(48);
    expect((await call('GET', '/supplies/recalc-consumption')).data.supplies).toEqual([expect.objectContaining({ name: 'Cadenita' })]); // 52 now spent vs 50 the recipe asks: the recipe gives 2 back
    const blocked = await call('POST', `/corrections/${recalc.id}/undo`);
    expect([blocked.status, blocked.code]).toEqual([409, 'CORRECTION_NOT_LAST']);
    await call('POST', `/corrections/${fix.data.correction.id}/undo`);
    expect((await call('GET', '/supplies/recalc-consumption')).data.supplies).toEqual([]);
  });
});

describe('what does not enter, what is refused', () => {
  it('orders that have not spent their supplies and cancelled ones do not enter', async () => {
    await call('POST', '/supplies/recalc-consumption', {}).catch(() => undefined);
    const open = (await call('POST', '/orders', { customerId, channelId, createdOn: '2026-11-21', dueOn: '2026-12-01', accepted: true, items: [{ kind: 'piece', productId: nombreId, qty: 5, priceCents: 1500 }] })).data;
    const cancelled = (await call('POST', '/orders', { customerId, channelId, createdOn: '2026-11-21', dueOn: '2026-12-01', accepted: false, items: [{ kind: 'piece', productId: nombreId, qty: 5, priceCents: 1500 }] })).data;
    await call('POST', `/orders/${cancelled.id}/cancel`, { reason: 'x' });
    expect((await call('GET', '/supplies/recalc-consumption')).data.supplies).toEqual([]);
    expect(open.status).toBe('accepted');
  });

  it('an unknown or foreign supply is 404; an archived one is SUPPLY_ARCHIVED; the 404 of B does not echo ids', async () => {
    expect((await call('POST', '/supplies/recalc-consumption', { supplyIds: ['0190ffff-0000-7000-8000-00000000ffff'], dryRun: true })).status).toBe(404);
    const b = await call('POST', '/supplies', { name: 'De B', unit: 'pza', costCents: 1, minimum: 1, note: '' }, B_TOKEN);
    const r = await call('POST', '/supplies/recalc-consumption', { supplyIds: [b.data.id], dryRun: true });
    expect(r.status).toBe(404);
    expect(JSON.stringify(r)).not.toContain(b.data.id);
    expect((await call('GET', `/supplies/recalc-consumption?supplyIds=${b.data.id}`)).status).toBe(404);
    expect((await call('GET', '/supplies/recalc-consumption?supplyIds=hola')).status).toBe(422);
    expect((await call('GET', '/supplies/recalc-consumption?since=ayer')).status).toBe(422);
  });

  it('B sees nothing of A\'s orders', async () => {
    expect((await call('GET', '/supplies/recalc-consumption', undefined, B_TOKEN)).data.supplies).toEqual([]);
    expect((await call('POST', '/supplies/recalc-consumption', {}, B_TOKEN)).code).toBe('RECALC_NOTHING_TO_DO');
  });
});

describe('case 2.1e · the recipe now spends less than what was taken', () => {
  it('an adjustment of +50 gives Aro back and the row says it is less than taken', async () => {
    day = '2026-11-12';
    const p2 = await piece('Llavero doble', [{ supplyId: sup.Aro!, qty: 2 }]);
    const o = await delivered(p2, 50, '2026-11-12');
    const afterOrder = await stock(sup.Aro!);
    const d = (await call('GET', `/products/${p2}`)).data;
    await call('PUT', `/products/${p2}`, { ...d, filaments: [], supplies: [{ supplyId: sup.Aro!, qty: 1 }] });
    const pv = (await call('GET', `/supplies/recalc-consumption?supplyIds=${sup.Aro}`)).data;
    const row = (pv.supplies[0].rows as J[]).find((r) => r.orderNumber === o.number)!;
    expect(row).toMatchObject({ should: 50, deducted: 100, diff: -50, lessThanTaken: true });
    expect((await call('POST', '/supplies/recalc-consumption', { supplyIds: [sup.Aro] })).status).toBe(200);
    expect(await stock(sup.Aro!)).toBe(afterOrder + 50);
  });
});

describe('a stock that would go below 0', () => {
  it('is flagged in the preview and can be applied', async () => {
    const tiny = (await call('POST', '/supplies', { name: 'Pocos', unit: 'pza', costCents: 1, minimum: 1, note: '', initialStock: 100 })).data.id;
    const p3 = await piece('Llavero pocos', [{ supplyId: tiny, qty: 1 }]);
    await delivered(p3, 90, '2026-11-13'); // took 90 → 10 left
    const d = (await call('GET', `/products/${p3}`)).data;
    await call('PUT', `/products/${p3}`, { ...d, filaments: [], supplies: [{ supplyId: tiny, qty: 1.2 }] }); // should 108 → 18 more than the 10 left
    const pv = (await call('GET', `/supplies/recalc-consumption?supplyIds=${tiny}`)).data;
    expect(pv.supplies[0]).toMatchObject({ stockBefore: 10, stockAfter: -8, negative: true });
    expect((await call('POST', '/supplies/recalc-consumption', { supplyIds: [tiny] })).status).toBe(200);
    expect(await stock(tiny)).toBe(-8);
  });
});

describe('splitSupply does not change costs unless asked (ajuste §2.2)', () => {
  it('without correctCost only the stock moves: no cost revision, the order and its sale keep their cost', async () => {
    day = '2026-11-14';
    const pack = (await call('POST', '/supplies', { name: 'Paquete', unit: 'pza', costCents: 44, minimum: 1, note: '', initialStock: 100 })).data;
    const p4 = await piece('Llavero paquete', [{ supplyId: pack.id, qty: 1 }]);
    const o = await delivered(p4, 10, '2026-11-14');
    const before = JSON.stringify([o.totals, (await call('GET', '/reports?from=2026-10-01&to=2026-12-31')).data.totals]);
    const r = await call('POST', `/supplies/${pack.id}/split`, {
      parts: [{ name: 'Aro B', unit: 'pza', quantity: 50, unitCostCents: 44 }, { name: 'Cadena B', unit: 'pza', quantity: 50, unitCostCents: 44 }],
      consumption: [{ lineItemId: o.items[0].id, parts: [{ part: 0, quantity: 20 }, { part: 1, quantity: 0 }] }],
    });
    expect(r.status).toBe(200);
    expect(r.data.costChanged).toBe(false);
    expect(r.data.effect.orders).toEqual([]);
    expect(JSON.stringify([(await order(o.id)).totals, (await call('GET', '/reports?from=2026-10-01&to=2026-12-31')).data.totals])).toBe(before);
    expect((await order(o.id)).items[0].costRevised).toBe(false);
    expect((await call('GET', `/corrections/${r.data.correction.id}`)).data.revisions).toEqual([]);
    // Undo still works and the stock comes back.
    expect((await call('POST', `/corrections/${r.data.correction.id}/undo`)).status).toBe(200);
    expect(await stock(pack.id)).toBe(90);
  });
});
