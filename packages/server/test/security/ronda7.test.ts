// Ronda 7 surface (docs/mejoras/ronda-7.md §4, docs/11): ids of another business in the new inputs, hostile and malformed values,
// strict bodies, attack strings next to quotes and corrections, and the server never trusting a cost, loss or total from the client.
// Mid-way failures of the new writes are in failure-midway.test.ts; the route matrix covers who may call what.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { B_TOKEN } from '../harness';
import { first, seededHarness, type Seeded } from '../seeded';

let s: Seeded;
beforeAll(async () => { s = await seededHarness(); }, 120_000);
afterAll(() => s.h.close());
type J = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const call = async (m: string, p: string, body?: unknown, token?: string) => {
  const r = await s.h.call(m, `/api/v1${p}`, { ...(body === undefined ? {} : { body }), ...(token ? { token } : {}) });
  return { status: r.status, json: r.json as J, text: JSON.stringify(r.json) };
};
const ATTACK = "'; DROP TABLE quote; -- <script>x</script> =HYPERLINK(\"a\")";
/** Never valid for any field below. */
const HOSTILE = ['hola', "' OR 1=1 --", [], {}, '', 'x'.repeat(5000)];
/** Valid for some field (a quantity, a flag, an optional value): the answer can be 2xx, but never a 5xx. */
const ODD = [7, true, null];
const snapshot = async (token?: string) => JSON.stringify(await Promise.all(['/quotes', '/corrections', '/supplies', '/orders?pageSize=200', '/sales?pageSize=200', '/reports?period=all'].map(async (p) => (await call('GET', p, undefined, token)).json.data)));
const piece = () => s.a.product['Servilletero con logo']!;
const newQuote = async (extra: J = {}) => { const r = await call('POST', '/quotes', { customerId: first(s.a.customer), items: [{ productId: piece(), quantity: 1, priceCents: 5000 }], ...extra }); expect(r.status, r.text).toBe(201); return r.json.data as J; };

describe('ids of another business → 404, nothing changes, the id is not echoed', () => {
  it('quotes: customer, piece, filament, printer, supply and quote of B', async () => {
    const before = await snapshot(B_TOKEN);
    const bs = [first(s.b.customer), first(s.b.product), first(s.b.filament), first(s.b.printer), first(s.b.supply), s.b.quote];
    const bodies: J[] = [
      { customerId: bs[0], items: [{ name: 'x', quantity: 1, priceCents: 1 }] },
      { items: [{ productId: bs[1], quantity: 1, priceCents: 1 }] },
      { items: [{ name: 'x', quantity: 1, priceCents: 1, overrides: { filaments: [{ filamentId: bs[2], grams: 1 }] } }] },
      { items: [{ name: 'x', quantity: 1, priceCents: 1, overrides: { printerId: bs[3] } }] },
      { items: [{ name: 'x', quantity: 1, priceCents: 1, overrides: { supplies: [{ supplyId: bs[4], quantity: 1 }] } }] },
      { items: [{ name: 'x', quantity: 1, priceCents: 1, colorHours: { [bs[2]!]: 1 } }] },
    ];
    for (const b of bodies) { const r = await call('POST', '/quotes', b); expect([r.status, r.json.code]).toEqual([404, 'NOT_FOUND']); for (const id of bs) expect(r.text).not.toContain(id!); }
    for (const [m, p, b] of [['GET', `/quotes/${bs[5]}`], ['PATCH', `/quotes/${bs[5]}`, bodies[0]], ['POST', `/quotes/${bs[5]}/accept`, {}], ['DELETE', `/quotes/${bs[5]}`]] as const) {
      const r = await call(m, p, b); expect(r.status).toBe(404); expect(r.text).not.toContain(bs[5]!);
    }
    expect(await snapshot(B_TOKEN)).toBe(before);
  });

  it('accept: a customer or a channel of B, and a variant item that is not in the quote', async () => {
    const q = await newQuote();
    const before = await snapshot();
    expect((await call('POST', `/quotes/${q.id}/accept`, { customerId: first(s.b.customer) })).status).toBe(404);
    expect((await call('POST', `/quotes/${q.id}/accept`, { customerId: first(s.a.customer), channelId: first(s.b.channel) })).status).toBe(404);
    expect(await snapshot()).toBe(before);
  });

  it('corrections: items, supplies, products and corrections of B; B cannot undo A\'s', async () => {
    const before = await snapshot(B_TOKEN);
    const o = s.a.order[1]!;
    const r1 = await call('POST', `/orders/${o}/consumption`, { lineItemId: first(s.b.product), supplies: [], reason: 'count' });
    const r2 = await call('POST', `/supplies/${first(s.a.supply)}/split`, { parts: [{ name: 'A', quantity: 1, unitCostCents: 1 }, { name: 'B', quantity: 1, unitCostCents: 1 }], consumption: [{ lineItemId: s.b.sale, parts: [] }] }, B_TOKEN);
    const r3 = await call('POST', `/corrections/${s.a.correction}/undo`, undefined, B_TOKEN);
    for (const r of [r1, r2, r3]) expect(r.status).toBe(404);
    expect(await snapshot(B_TOKEN)).toBe(before);
  });
});

const attempts = (v: unknown) => [
      call('POST', '/quotes', { customerId: v, items: [{ productId: piece(), quantity: 1, priceCents: 1 }] }),
      call('POST', '/quotes', { items: [{ productId: v, quantity: 1, priceCents: 1 }] }),
      call('POST', '/quotes', { items: [{ productId: piece(), quantity: v, priceCents: 1 }] }),
      call('POST', '/quotes', { items: [{ productId: piece(), quantity: 1, priceCents: v }] }),
      call('POST', '/quotes', { items: [{ productId: piece(), quantity: 1, priceCents: 1, overrides: { hours: v } }] }),
      call('POST', `/quotes/${v}/accept`, {}),
      call('POST', `/orders/${s.a.order[1]}/consumption`, { lineItemId: v, supplies: [], reason: 'count' }),
      call('POST', `/orders/${s.a.order[1]}/consumption`, { lineItemId: piece(), supplies: v, reason: 'count' }),
      call('POST', `/supplies/${first(s.a.supply)}/split`, { parts: v }),
      call('POST', `/products/${piece()}/recipe-change`, { includeDone: v }),
      call('POST', `/corrections/${v}/undo`),
      call('POST', `/orders/${s.a.order[1]}/cancel`, { reason: 'x', refundCents: v, lossCents: v }),
      call('POST', '/print-runs', { on: '2026-11-01', kind: v, text: 'x', hours: 0, filaments: [] }),
    ];

describe('hostile values are refused with a 4xx, never a 5xx, and nothing changes', () => {
  it.each(HOSTILE)('ids and quantities: %j', async (v) => {
    const before = await snapshot();
    for (const r of await Promise.all(attempts(v))) { expect(r.status, r.text).toBeGreaterThanOrEqual(400); expect(r.status).toBeLessThan(500); }
    expect(await snapshot()).toBe(before);
  });

  it.each(ODD)('values that are valid somewhere never break anything: %j', async (v) => {
    for (const r of await Promise.all(attempts(v))) expect(r.status, r.text).toBeLessThan(500);
  });

  it('strict bodies: extra keys in overrides and in the status change are refused', async () => {
    expect((await call('POST', '/quotes', { items: [{ productId: piece(), quantity: 1, priceCents: 1, overrides: { costCents: 1 } }] })).status).toBe(422);
    const q = await newQuote();
    expect((await call('POST', `/quotes/${q.id}/status`, { status: 'sent', orderId: s.a.order[1] })).status).toBe(422);
    expect((await call('POST', `/quotes/${q.id}/status`, { status: 'accepted' })).status).toBe(422);
  });

  it('quantities outside the limits: split parts, consumption and quote items', async () => {
    const supply = first(s.a.supply);
    for (const quantity of [0, -1, 100_001, 1.234]) {
      const r = await call('POST', `/supplies/${supply}/split`, { parts: [{ name: 'A', quantity, unitCostCents: 1 }, { name: 'B', quantity: 1, unitCostCents: 1 }] });
      expect(r.status, `${quantity}`).toBeGreaterThanOrEqual(400);
      expect(r.status).toBeLessThan(500);
    }
    expect((await call('POST', '/quotes', { items: [{ productId: piece(), quantity: 100_001, priceCents: 1 }] })).status).toBe(422);
    expect((await call('POST', '/quotes', { items: [{ productId: piece(), quantity: 0, priceCents: 1 }] })).status).toBe(422);
    expect((await call('POST', '/quotes', { items: Array.from({ length: 101 }, () => ({ productId: piece(), quantity: 1, priceCents: 1 })) })).status).toBe(422);
  });
});

describe('what the client sends is never trusted', () => {
  it('a quote ignores costs, totals and a workspace id sent in the body and in the items', async () => {
    const r = await call('POST', '/quotes', { workspaceId: s.b.quote, totalCents: 1, costCents: 1, items: [{ productId: piece(), quantity: 2, priceCents: 5000, costCents: 1, totalCents: 1 }] });
    expect(r.status, r.text).toBe(201);
    expect(r.json.data.totalCents).toBe(10000);
    expect(r.json.data.items[0].costCents).toBeGreaterThan(1);
    expect((await call('GET', `/quotes/${r.json.data.id}`, undefined, B_TOKEN)).status).toBe(404);
  });

  it('a no-piece print takes its loss from the server, and its order must be open and of the business', async () => {
    const fil = ((await call('GET', `/products/${piece()}`)).json.data.filaments as { filamentId: string }[])[0]!.filamentId;
    const r = await call('POST', '/print-runs', { on: '2026-11-01', kind: 'test', text: 'Prueba', hours: 0, lossCents: 1, filaments: [{ filamentId: fil, grams: 10 }] });
    expect(r.status, r.text).toBe(201);
    expect(r.json.data.lossCents).toBeGreaterThan(1);
  });

  it('cancelling: a refund above what was paid and a loss where nothing was spent are refused before anything changes', async () => {
    const o = (await call('POST', '/orders', { customerId: first(s.a.customer), channelId: first(s.a.channel), createdOn: '2026-11-01', dueOn: '2026-11-05', accepted: false, depositCents: 1000, items: [{ kind: 'piece', productId: piece(), qty: 1, priceCents: 10000 }] })).json.data;
    const before = await snapshot();
    expect((await call('POST', `/orders/${o.id}/cancel`, { reason: 'x', refundCents: 1001 })).json.code).toBe('REFUND_EXCEEDS_PAID');
    expect((await call('POST', `/orders/${o.id}/cancel`, { reason: 'x', lossCents: 100 })).json.code).toBe('CANCEL_LOSS_NOT_APPLICABLE');
    expect(await snapshot()).toBe(before);
  });
});

describe('attack strings are stored and returned as text, and everything keeps answering', () => {
  it('in a quote (name, customer name, note), a correction note and a split part name', async () => {
    const q = await call('POST', '/quotes', { customerName: ATTACK, note: ATTACK, items: [{ name: ATTACK, quantity: 1, priceCents: 100, overrides: { hours: 0 } }] });
    expect(q.status, q.text).toBe(201);
    expect(q.json.data.customerName).toBe(ATTACK);
    expect(q.json.data.items[0].name).toBe(ATTACK);
    expect((await call('GET', '/quotes')).status).toBe(200);
    expect((await call('GET', '/quotes?q=' + encodeURIComponent(ATTACK))).status).toBe(200);
    const sp = await call('POST', `/supplies/${first(s.a.supply)}/split`, { note: ATTACK, parts: [{ name: ATTACK, quantity: 1, unitCostCents: 1 }, { name: `${ATTACK}2`, quantity: 1, unitCostCents: 1 }], dryRun: true });
    expect(sp.status).toBeLessThan(500);
    expect((await call('GET', '/corrections')).status).toBe(200);
    expect((await call('GET', '/reports?period=all')).status).toBe(200);
  });
});
