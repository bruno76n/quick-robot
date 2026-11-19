// Ronda 6 surface (docs/mejoras/ronda-6.md §4, docs/11): ids of another business in the new inputs, malformed and hostile
// values in `orderId`, strict bodies, attack strings next to failures, and a failure never trusting the client's loss.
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
const ATTACK = "'; DROP TABLE print_run; -- <script>x</script> =HYPERLINK(\"a\")";
const piece = () => s.a.product['Servilletero con logo']!;
const filamentOfPiece = async () => ((await call('GET', `/products/${piece()}`)).json.data.filaments as { filamentId: string }[])[0]!.filamentId;
const openOrder = async () => (await call('POST', '/orders', {
  customerId: first(s.a.customer), channelId: first(s.a.channel), createdOn: '2026-11-01', dueOn: '2026-11-05', accepted: false,
  items: [{ kind: 'piece', productId: piece(), qty: 1, priceCents: 10000 }],
})).json.data as { id: string };
const failBody = async (extra: J = {}) => ({ on: '2026-11-01', productId: piece(), qty: 1, result: 'fail', hours: 1, reason: 'order', filaments: [{ filamentId: await filamentOfPiece(), grams: 10 }], ...extra });
const newFail = async (extra: J = {}) => { const r = await call('POST', '/print-runs', await failBody(extra)); expect(r.status, r.text).toBe(201); return r.json.data as J; };
const snapshot = async (token?: string) => JSON.stringify(await Promise.all(['/print-runs?pageSize=200', '/orders?pageSize=200', '/sales?pageSize=200', '/reports?period=all'].map(async (p) => (await call('GET', p, undefined, token)).json.data)));

describe('ids of another business → 404, nothing changes, the id is not echoed', () => {
  it('logPrintRun with an order of B; linkPrintRun with a run of B or an order of B', async () => {
    const before = await snapshot(B_TOKEN);
    const mine = await openOrder();
    const run = await newFail();
    const bOrder = first(s.b.order);
    const bRun = s.b.printRun;
    const r1 = await call('POST', '/print-runs', await failBody({ orderId: bOrder }));
    const r2 = await call('POST', `/print-runs/${run.id}/order`, { orderId: bOrder });
    const r3 = await call('POST', `/print-runs/${bRun}/order`, { orderId: mine.id });
    const r4 = await call('POST', `/print-runs/${bRun}/order`, { orderId: null });
    for (const r of [r1, r2, r3, r4]) { expect([r.status, r.json.code]).toEqual([404, 'NOT_FOUND']); for (const id of [bOrder, bRun]) expect(r.text).not.toContain(id); }
    expect(await snapshot(B_TOKEN)).toBe(before);
    // B cannot link or release a failure of A either
    expect((await call('POST', `/print-runs/${run.id}/order`, { orderId: first(s.b.order) }, B_TOKEN)).status).toBe(404);
    expect((await call('POST', `/print-runs/${run.id}/order`, { orderId: null }, B_TOKEN)).status).toBe(404);
  });
});

describe('malformed and hostile values never reach the database and never answer 5xx', () => {
  const BAD: [string, unknown][] = [['a word', 'nope'], ['sql', ATTACK], ['a number', 12], ['an array', ['x']], ['an object', { $ne: null }], ['empty', ''], ['a very long string', 'x'.repeat(5000)], ['undefined-like', 'undefined'], ['a boolean', true]];
  it.each(BAD)('logPrintRun with orderId = %s is refused', async (_n, v) => {
    const before = await snapshot();
    const r = await call('POST', '/print-runs', await failBody({ orderId: v }));
    expect([400, 404, 422]).toContain(r.status);
    expect(r.status).toBeLessThan(500);
    expect(await snapshot()).toBe(before);
  });
  it.each(BAD)('linkPrintRun with orderId = %s is refused', async (_n, v) => {
    const run = await newFail();
    const before = await snapshot();
    const r = await call('POST', `/print-runs/${run.id}/order`, { orderId: v });
    expect([400, 404, 422]).toContain(r.status);
    expect(await snapshot()).toBe(before);
  });
  it('the run id in the path: malformed ids are 404 or 422, never 500', async () => {
    for (const id of ['x', ATTACK.replace(/[/?#]/g, ''), '00000000-0000-0000-0000-000000000000', '%00']) {
      const r = await call('POST', `/print-runs/${encodeURIComponent(id)}/order`, { orderId: null });
      expect([400, 404, 422]).toContain(r.status);
    }
  });
  it('strict body: a missing orderId, extra keys and non-objects are 422', async () => {
    const run = await newFail();
    const mine = await openOrder();
    for (const body of [{}, { orderId: mine.id, lossCents: 1 }, { orderId: mine.id, workspaceId: 'x' }, [], 'x', null]) {
      const r = await call('POST', `/print-runs/${run.id}/order`, body);
      expect(r.status, JSON.stringify(body)).toBe(422);
    }
    expect((await call('GET', `/print-runs/${run.id}`)).json.data.orderId).toBeNull();
  });
});

describe('a failure never trusts the client', () => {
  it('lossCents, failure fields and a foreign workspace id in the body are rejected or ignored; the stored loss is the server\'s', async () => {
    const clean = await newFail();
    expect(clean.lossCents).toBeGreaterThan(0);
    const r = await call('POST', '/print-runs', await failBody({ lossCents: 1, workspaceId: 'x' }));
    if (r.status === 201) expect(r.json.data.lossCents).toBe(clean.lossCents); else expect(r.status).toBe(422);
  });
  it('a failure with orderId on a good print or on another reason is refused and writes nothing', async () => {
    const mine = await openOrder();
    const before = await snapshot();
    expect([422]).toContain((await call('POST', '/print-runs', await failBody({ result: 'ok', orderId: mine.id }))).status);
    expect([422]).toContain((await call('POST', '/print-runs', await failBody({ reason: 'stock', orderId: mine.id }))).status);
    expect([422]).toContain((await call('POST', '/print-runs', await failBody({ reason: 'test', orderId: mine.id }))).status);
    expect(await snapshot()).toBe(before);
  });
  it('limits: hours and grams of a failed print keep the same bounds, so the loss stays finite', async () => {
    const fil = await filamentOfPiece();
    const ok = await call('POST', '/print-runs', await failBody({ hours: 1000, filaments: [{ filamentId: fil, grams: 100000 }] }));
    expect([201, 422]).toContain(ok.status);
    if (ok.status === 201) expect(Number.isSafeInteger(ok.json.data.lossCents)).toBe(true);
    for (const extra of [{ hours: -1 }, { hours: 1e9 }, { filaments: [{ filamentId: fil, grams: -5 }] }, { filaments: [{ filamentId: fil, grams: 1e12 }] }, { hours: 'x' }]) {
      const r = await call('POST', '/print-runs', await failBody(extra));
      expect(r.status, JSON.stringify(extra)).toBe(422);
    }
  });
  it('attack strings in the text of a failed print are stored and shown as text', async () => {
    const mine = await openOrder();
    const run = await newFail({ text: ATTACK, orderId: mine.id });
    const got = (await call('GET', `/print-runs/${run.id}`)).json.data;
    expect(got.text).toBe(ATTACK);
    expect(got.orderId).toBe(mine.id);
    expect((await call('GET', '/print-runs?pageSize=200')).status).toBe(200);
    expect((await call('GET', '/reports?period=all')).status).toBe(200);
  });
});

describe('who sees what', () => {
  it('the failures, the reserve and the excess of an order are not in another business\' lists or reports', async () => {
    const mine = await openOrder();
    const run = await newFail({ orderId: mine.id });
    const bRuns = (await call('GET', '/print-runs?pageSize=200', undefined, B_TOKEN)).text;
    expect(bRuns).not.toContain(run.id);
    expect((await call('GET', `/orders/${mine.id}`, undefined, B_TOKEN)).status).toBe(404);
  });
});
