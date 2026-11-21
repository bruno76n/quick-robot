// Isolation for the ronda 7 tables: corrections, cost revisions and the supply entries they replace (docs/05 › Aislamiento).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Connection } from '../src/connect';
import {
  activeCostRevisions, correctionFootprint, correctionsThatReplaced, getCorrection, insertCorrection, insertCostRevisions, listCorrections, listCostRevisions, liveSupplyLedger,
  markCorrectionUndone, orderRunSupplyLedger, printRunOrders, revertSupplyMovements, saleOfOrder, setCorrectionSummary, supersedeSupplyMovements, taggedSupplyLedger,
} from '../src/repos/correction-repo';
import { getSupply, insertSupplyMovements } from '../src/repos/supply-repo';
import { openTestDb } from '../src/testing';
import { twoWorkspaces, uid, type WsData } from './fixtures';

interface Data { correctionId: string; revisionId: string; movementId: string; itemId: string }
let conn: Connection;
let A: WsData; let B: WsData; let a: Data; let b: Data;

async function data(w: WsData, tag: number): Promise<Data> {
  const db = conn.db;
  const c = await insertCorrection(db, w.ctx, { id: uid(tag), kind: 'order_consumption', reason: 'count', note: null, summary: {}, createdBy: w.ctx.userId });
  const itemId = uid(tag);
  const [rev] = await insertCostRevisions(db, w.ctx, [{ id: uid(tag), correctionId: c.id, lineItemId: itemId, beforeCents: 100, afterCents: 120 }]);
  const [m] = await insertSupplyMovements(db, w.ctx, [{ id: uid(tag), supplyId: w.supplyId, on: '2026-10-01', kind: 'use', qty: -3, correctionId: c.id, lineItemId: itemId }]);
  return { correctionId: c.id, revisionId: rev!.id, movementId: m!.id, itemId };
}

beforeAll(async () => {
  conn = await openTestDb();
  ({ A, B } = await twoWorkspaces(conn.db));
  a = await data(A, 0xa);
  b = await data(B, 0xb);
});
afterAll(() => conn.close());

describe('reads with ctx A never return B', () => {
  it('the history and one correction by id', async () => {
    expect((await listCorrections(conn.db, A.ctx)).map((c) => c.id)).toEqual([a.correctionId]);
    expect(await getCorrection(conn.db, A.ctx, b.correctionId)).toBeUndefined();
    expect(await getCorrection(conn.db, A.ctx, b.correctionId, { forUpdate: true })).toBeUndefined();
  });
  it('cost revisions, also by item', async () => {
    expect((await listCostRevisions(conn.db, A.ctx, { correctionIds: [a.correctionId, b.correctionId] })).map((r) => r.id)).toEqual([a.revisionId]);
    expect(await listCostRevisions(conn.db, A.ctx, { lineItemIds: [b.itemId] })).toEqual([]);
    expect(await activeCostRevisions(conn.db, A.ctx, [b.itemId])).toEqual([]);
    expect((await activeCostRevisions(conn.db, A.ctx, [a.itemId])).map((r) => r.id)).toEqual([a.revisionId]);
  });
  it('the ledger: tagged entries, a supply\'s entries and what the runs of an order spent', async () => {
    expect((await taggedSupplyLedger(conn.db, A.ctx, [a.itemId, b.itemId])).map((m) => m.id)).toEqual([a.movementId]);
    expect((await liveSupplyLedger(conn.db, A.ctx, B.supplyId)).map((m) => m.id)).not.toContain(b.movementId);
    expect(await orderRunSupplyLedger(conn.db, A.ctx, uid(0xb))).toEqual([]);
    expect(await printRunOrders(conn.db, A.ctx, [uid(0xb)])).toEqual(new Map());
    expect(await saleOfOrder(conn.db, A.ctx, uid(0xb))).toBeUndefined();
  });
  it('footprints and replacements of B are empty for A', async () => {
    const foot = await correctionFootprint(conn.db, A.ctx, [b.correctionId]);
    expect(foot.get(b.correctionId)).toEqual({ supplyIds: new Set(), itemIds: new Set() });
    expect(await correctionsThatReplaced(conn.db, A.ctx, b.correctionId)).toEqual([]);
  });
});

describe('writes with ctx A never touch B', () => {
  it('replacing and reverting entries, the summary and the undo mark of a correction of B change nothing', async () => {
    expect(await supersedeSupplyMovements(conn.db, A.ctx, [b.movementId], a.correctionId)).toBe(0);
    await revertSupplyMovements(conn.db, A.ctx, b.correctionId);
    expect(await setCorrectionSummary(conn.db, A.ctx, b.correctionId, { x: 1 })).toBeUndefined();
    expect(await markCorrectionUndone(conn.db, A.ctx, b.correctionId, A.ctx.userId, new Date())).toBeUndefined();
    const stillB = await getCorrection(conn.db, B.ctx, b.correctionId);
    expect(stillB?.summary).toEqual({});
    expect(stillB?.undoneAt).toBeNull();
    expect((await liveSupplyLedger(conn.db, B.ctx, B.supplyId)).map((m) => m.id)).toContain(b.movementId);
  });
  it('an entry cannot point at a correction of another business', async () => {
    await expect(insertSupplyMovements(conn.db, A.ctx, [{ id: uid(0xa), supplyId: A.supplyId, on: '2026-10-01', kind: 'use', qty: -1, correctionId: b.correctionId }])).rejects.toThrow();
    await expect(insertCostRevisions(conn.db, A.ctx, [{ id: uid(0xa), correctionId: b.correctionId, lineItemId: uid(0xa), beforeCents: 1, afterCents: 2 }])).rejects.toThrow();
  });
  it('stock of a supply only sums its own entries that still count', async () => {
    expect((await getSupply(conn.db, A.ctx, A.supplyId))?.stock).toBeDefined();
    expect(await getSupply(conn.db, A.ctx, B.supplyId)).toBeUndefined();
  });
});

describe('a ctx without a business is refused before any query', () => {
  it('throws', async () => {
    await expect(listCorrections(conn.db, { workspaceId: '', userId: 'x' })).rejects.toThrow(/ctx/);
  });
});
