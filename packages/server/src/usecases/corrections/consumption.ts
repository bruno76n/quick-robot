// correctOrderConsumption (docs/12 §8, ronda 7 §2.3): write what an item of an order really spent, even if it was delivered.
import { BusinessError, type CorrectConsumptionInput, type CorrectionEffect } from '@app/contract';
import { consumptionMovement, round2, suppliesCost, type SupplyUse } from '@app/core';
import {
  getOrder, getSettings, getSupply, insertCorrection, listLineItems, listProducts, setCorrectionSummary, type Ctx,
} from '@app/db';
import type { Deps } from '../../deps';
import { notFound } from '../../http';
import { correctionView } from './history';
import { effectOf, isCorrectable, liveSupplies, pictureOf, revisedUnitCostCents, runCorrection, takenByItem, writeConsumption, writeRevisions } from './shared';

const invalid = (field: string, supplyId = '') => new BusinessError('CORRECTION_INVALID', { supplyId, field });

const validQuantity = (q: number) => Number.isFinite(q) && q >= 0 && q <= 100_000 && Math.abs(q * 100 - Math.round(q * 100)) < 1e-6;

export async function correctOrderConsumption(deps: Deps, ctx: Ctx, orderId: string, input: CorrectConsumptionInput) {
  const out = await runCorrection(deps, input.dryRun, async (tx) => {
    const o = await getOrder(tx, ctx, orderId, { forUpdate: true });
    if (!o) throw notFound('order');
    if (o.status === 'cancelled') throw new BusinessError('ORDER_NOT_CORRECTABLE', { status: o.status });
    const items = await listLineItems(tx, ctx, 'order', [orderId]);
    const item = items.find((i) => i.id === input.lineItemId);
    if (!item) throw notFound('lineItem');
    if (!isCorrectable(item)) throw invalid('lineItemId');
    if (!input.reason) throw invalid('reason');
    const seen = new Set<string>();
    for (const s of input.supplies) {
      if (!validQuantity(s.quantity)) throw invalid('quantity', s.supplyId);
      if (seen.has(s.supplyId)) throw invalid('duplicate', s.supplyId);
      seen.add(s.supplyId);
    }
    const products = new Map((await listProducts(tx, ctx)).map((p) => [p.id, p]));
    const taken = (await takenByItem(tx, ctx, o, items, (p) => p.supplies, products)).get(item.id) ?? new Map<string, number>();
    const supplies = await liveSupplies(tx, ctx, [...new Set([...taken.keys(), ...seen])]);
    const unit = (id: string) => supplies.get(id)!.costCents / 100;
    const real = new Map(taken);
    for (const s of input.supplies) real.set(s.supplyId, round2(s.quantity));
    const use = (m: ReadonlyMap<string, number>): SupplyUse[] => [...m].map(([id, quantity]) => ({ quantity, unitCost: unit(id) }));
    const failurePct = (await getSettings(tx, ctx))?.failurePct ?? 0;
    const newCost = revisedUnitCostCents(item, failurePct, use(taken), use(real));
    const changed = [...real].filter(([id, q]) => consumptionMovement(taken.get(id) ?? 0, q));
    if (!changed.length && Math.abs(newCost - item.costCents) < 1e-9) throw invalid('quantity');

    const before = await pictureOf(tx, ctx, [orderId]);
    const stockBefore = await Promise.all(changed.map(async ([id]) => ({ id, stock: (await getSupply(tx, ctx, id))!.stock })));
    const correction = await insertCorrection(tx, ctx, {
      id: deps.ids.next(), kind: 'order_consumption', reason: input.reason, note: input.note?.trim() || null, createdBy: ctx.userId, summary: {},
    });
    await writeConsumption(tx, ctx, deps, { correctionId: correction.id, order: o, item, taken, real, reason: input.reason });
    const sales = await writeRevisions(tx, ctx, deps, correction.id, [{ item, unitCostCents: newCost }]);
    const stock: CorrectionEffect['stock'] = o.runsLogged
      ? await Promise.all(stockBefore.map(async (b) => { const s = (await getSupply(tx, ctx, b.id))!; return { supplyId: b.id, name: s.name, before: b.stock, after: s.stock }; }))
      : [];
    const effect = effectOf(before, await pictureOf(tx, ctx, [orderId]), stock);
    const summary = {
      orderId, orderNumber: o.number, lineItemId: item.id, itemName: item.name, spentSupplies: o.runsLogged,
      supplies: [...real].map(([supplyId, q]) => ({ supplyId, taken: taken.get(supplyId) ?? 0, real: q, unitCostCents: supplies.get(supplyId)!.costCents })),
      suppliesCostBefore: round2(suppliesCost(use(taken))), suppliesCostAfter: round2(suppliesCost(use(real))), sales, effect,
    };
    return { effect, value: (await setCorrectionSummary(tx, ctx, correction.id, summary))! };
  });
  return { applied: out.applied, correction: out.value ? await correctionView(deps.db, ctx, out.value) : null, effect: out.effect };
}
