// The history of corrections and undoing them (ronda 7 §2.1): an undone correction makes what it replaced count again and puts
// the costs back; it cannot be undone while a later one touches the same supplies or items.
import { BusinessError, type CorrectionView } from '@app/contract';
import {
  correctionFootprint, correctionsThatReplaced, getCorrection, listCorrections, listCostRevisions, markCorrectionUndone, revertSupplyMovements, updateLineItem, updateSale, updateSupply,
  transaction, type CorrectionRow, type Ctx, type Executor,
} from '@app/db';
import type { Deps } from '../../deps';
import { notFound } from '../../http';
import type { SaleSnapshot } from './shared';

const profitDelta = (c: CorrectionRow) => ((c.summary.effect as { profitDeltaCents?: number } | undefined)?.profitDeltaCents ?? 0);

/** Corrections that move a whole supply (not one item): any later correction on the same supply must go first. */
const supplyKind = (k: string) => k === 'split_supply' || k === 'recalc_consumption';

/**
 * Later corrections still in force that touch what this one wrote: the same items of orders, entries it created that they
 * replaced and, for a split or a recalculation, any supply it moved.
 */
async function blockers(ex: Executor, ctx: Ctx, all: readonly CorrectionRow[], c: CorrectionRow): Promise<string[]> {
  const later = all.filter((x) => !x.undoneAt && x.id !== c.id && (x.createdAt > c.createdAt || (x.createdAt.getTime() === c.createdAt.getTime() && x.id > c.id)));
  if (!later.length) return [];
  const foot = await correctionFootprint(ex, ctx, [c.id, ...later.map((x) => x.id)]);
  const mine = foot.get(c.id)!;
  const replacedMine = new Set(await correctionsThatReplaced(ex, ctx, c.id));
  return later.filter((x) => {
    const f = foot.get(x.id)!;
    return replacedMine.has(x.id) || [...f.itemIds].some((i) => mine.itemIds.has(i)) || ((supplyKind(c.kind) || supplyKind(x.kind)) && [...f.supplyIds].some((s) => mine.supplyIds.has(s)));
  }).map((x) => x.id);
}

export async function correctionView(ex: Executor, ctx: Ctx, c: CorrectionRow, all?: readonly CorrectionRow[]): Promise<CorrectionView> {
  const list = all ?? await listCorrections(ex, ctx);
  return {
    id: c.id, kind: c.kind as CorrectionView['kind'], reason: c.reason as CorrectionView['reason'], note: c.note, createdAt: c.createdAt.toISOString(), createdBy: c.createdBy,
    undoneAt: c.undoneAt?.toISOString() ?? null, canUndo: !c.undoneAt && (await blockers(ex, ctx, list, c)).length === 0, profitDeltaCents: profitDelta(c), summary: c.summary,
  };
}

export async function correctionList(_deps: Deps, ex: Executor, ctx: Ctx) {
  const all = await listCorrections(ex, ctx);
  return Promise.all(all.map((c) => correctionView(ex, ctx, c, all)));
}

export async function correctionDetail(_deps: Deps, ex: Executor, ctx: Ctx, id: string) {
  const c = await getCorrection(ex, ctx, id);
  if (!c) throw notFound('correction');
  const revisions = await listCostRevisions(ex, ctx, { correctionIds: [id] });
  return { ...(await correctionView(ex, ctx, c)), revisions: revisions.map((r) => ({ lineItemId: r.lineItemId, saleItemId: r.saleItemId, beforeCents: r.beforeCents, afterCents: r.afterCents })) };
}

export async function undoCorrection(deps: Deps, ctx: Ctx, id: string): Promise<CorrectionView> {
  return transaction(deps.db, async (tx) => {
    const c = await getCorrection(tx, ctx, id, { forUpdate: true });
    if (!c) throw notFound('correction');
    if (c.undoneAt) throw new BusinessError('CORRECTION_ALREADY_UNDONE');
    const blockedBy = await blockers(tx, ctx, await listCorrections(tx, ctx), c);
    if (blockedBy.length) throw new BusinessError('CORRECTION_NOT_LAST', { blockedBy });
    await revertSupplyMovements(tx, ctx, id);
    for (const r of await listCostRevisions(tx, ctx, { correctionIds: [id] })) {
      await updateLineItem(tx, ctx, r.lineItemId, { costCents: r.beforeCents });
      if (r.saleItemId) await updateLineItem(tx, ctx, r.saleItemId, { costCents: r.beforeCents });
    }
    for (const s of (c.summary.sales as SaleSnapshot[] | undefined) ?? []) await updateSale(tx, ctx, s.saleId, { failureReserveCents: s.failureReserveCents, failureCostCents: s.failureCostCents });
    const split = c.summary.split as { oldSupplyId: string; partIds: string[] } | undefined;
    if (split) {
      await updateSupply(tx, ctx, split.oldSupplyId, { archivedAt: null });
      for (const p of split.partIds) await updateSupply(tx, ctx, p, { archivedAt: deps.clock.now() });
    }
    const done = await markCorrectionUndone(tx, ctx, id, ctx.userId, deps.clock.now());
    return correctionView(tx, ctx, done!);
  });
}
