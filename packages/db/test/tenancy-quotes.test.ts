// Isolation for quotes (ronda 7 §2.7): a business never reads, numbers or changes the quotes of another.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Connection } from '../src/connect';
import { getQuote, insertQuote, listQuoteItems, listQuotes, nextQuoteNumber, replaceQuoteItems, updateQuote } from '../src/repos/quote-repo';
import { openTestDb } from '../src/testing';
import { twoWorkspaces, uid, type WsData } from './fixtures';

let conn: Connection;
let A: WsData; let B: WsData; let a: string; let b: string;

async function quoteOf(w: WsData, tag: number) {
  const q = await insertQuote(conn.db, w.ctx, { id: uid(tag), number: await nextQuoteNumber(conn.db, w.ctx), customerId: null, customerName: 'Cliente', status: 'draft', validUntil: '2026-12-01', note: null, orderId: null, createdOn: '2026-11-21', sentOn: null });
  await replaceQuoteItems(conn.db, w.ctx, q.id, [{ id: uid(tag), position: 0, productId: w.productId, name: 'Llavero', quantity: 2, priceCents: 1500, overrides: {}, colorHours: {} }]);
  return q.id;
}

beforeAll(async () => {
  conn = await openTestDb();
  ({ A, B } = await twoWorkspaces(conn.db));
  a = await quoteOf(A, 0xa);
  b = await quoteOf(B, 0xb);
});
afterAll(() => conn.close());

describe('quotes', () => {
  it('each business numbers its own quotes from 1', async () => {
    expect((await getQuote(conn.db, A.ctx, a))?.number).toBe(1);
    expect((await getQuote(conn.db, B.ctx, b))?.number).toBe(1);
    expect(await nextQuoteNumber(conn.db, A.ctx)).toBe(2);
  });
  it('reads with ctx A never return B', async () => {
    expect((await listQuotes(conn.db, A.ctx)).map((q) => q.id)).toEqual([a]);
    expect(await getQuote(conn.db, A.ctx, b)).toBeUndefined();
    expect(await listQuoteItems(conn.db, A.ctx, [b])).toEqual([]);
    expect((await listQuoteItems(conn.db, A.ctx, [a, b])).map((i) => i.quoteId)).toEqual([a]);
  });
  it('writes with ctx A never touch B', async () => {
    expect(await updateQuote(conn.db, A.ctx, b, { status: 'lost' })).toBeUndefined();
    await replaceQuoteItems(conn.db, A.ctx, b, []);
    expect((await getQuote(conn.db, B.ctx, b))?.status).toBe('draft');
    expect(await listQuoteItems(conn.db, B.ctx, [b])).toHaveLength(1);
  });
  it('a quote cannot point at a customer, an order or a piece of another business', async () => {
    await expect(insertQuote(conn.db, A.ctx, { id: uid(0xa), number: 9, customerId: uid(0xb), customerName: null, status: 'draft', validUntil: '2026-12-01', note: null, orderId: null, createdOn: '2026-11-21', sentOn: null })).rejects.toThrow();
    await expect(replaceQuoteItems(conn.db, A.ctx, a, [{ id: uid(0xa), position: 0, productId: B.productId, name: 'x', quantity: 1, priceCents: 1, overrides: {}, colorHours: {} }])).rejects.toThrow();
  });
});
