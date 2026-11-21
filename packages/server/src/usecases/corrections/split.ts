// splitSupply (docs/12 §8, ronda 7 §2.4): one supply that were several things becomes its parts, keeping the history.
// Purchases and uses of the old supply are replaced (never deleted) by those of the parts; the old supply is archived.
import { BusinessError, type CorrectionEffect, type SplitSupplyInput } from '@app/contract';
import { normalizeName, round2, splitCheck, tidyName } from '@app/core';
import {
  findSupplyByKey, getOrder, getSettings, getSupply, insertCorrection, insertSupply, insertSupplyMovements, listLineItems, listProducts, liveSupplyLedger, printRunOrders, setCorrectionSummary,
  supersedeSupplyMovements, updateSupply, type Ctx, type Executor, type LedgerEntry, type LineItemRow,
} from '@app/db';
import type { Deps } from '../../deps';
import { notFound } from '../../http';
import { correctionView } from './history';
import { effectOf, isCorrectable, pictureOf, revisedUnitCostCents, runCorrection, takenByItem, writeRevisions, type Revision } from './shared';

const invalid = (field: string, supplyId = '') => new BusinessError('CORRECTION_INVALID', { supplyId, field });

export async function splitSupply(deps: Deps, ctx: Ctx, supplyId: string, input: SplitSupplyInput) {
  const out = await runCorrection(deps, input.dryRun, async (tx) => {
    const old = await getSupply(tx, ctx, supplyId, { forUpdate: true });
    if (!old) throw notFound('supply');
    if (old.archivedAt) throw new BusinessError('SUPPLY_ARCHIVED', { supplyId });
    if (old.usedIn !== 'piece') throw invalid('usedIn', supplyId);
    const ledger = await liveSupplyLedger(tx, ctx, supplyId);
    const purchases = ledger.filter((m) => m.kind === 'purchase' && m.qty > 0);
    if (!purchases.length) throw invalid('purchases', supplyId);

    // 1. What was paid against what the parts add up to (to one cent).
    const paidOf = new Map((input.purchases ?? []).map((p) => [p.purchaseId, p.paidCents]));
    for (const id of paidOf.keys()) if (!purchases.some((p) => p.id === id)) throw notFound('purchase');
    const paid = purchases.reduce((a, p) => a + (paidOf.get(p.id) ?? Math.round(p.qty * old.costCents)), 0) / 100;
    const check = splitCheck(paid, input.parts.map((p) => ({ quantity: p.quantity, unitCost: p.unitCostCents / 100 })));
    if (!check.matches) throw new BusinessError('SPLIT_TOTAL_MISMATCH', { purchaseId: purchases[0]!.id, diffCents: check.diffCents });

    // 2. The parts: new supplies that inherit supplier, minimum and "Se usa en".
    const keys = new Set<string>();
    for (const p of input.parts) {
      const name = tidyName(p.name);
      const key = normalizeName(name);
      if (keys.has(key) || (await findSupplyByKey(tx, ctx, key))) throw new BusinessError('SUPPLY_NAME_EXISTS', { name });
      keys.add(key);
    }
    const parts: Awaited<ReturnType<typeof insertSupply>>[] = [];
    for (const p of input.parts) {
      const name = tidyName(p.name);
      parts.push(await insertSupply(tx, ctx, { id: deps.ids.next(), name, nameKey: normalizeName(name), unit: tidyName(p.unit), costCents: p.unitCostCents, minimum: old.minimum, note: old.note, supplierId: old.supplierId, usedIn: old.usedIn, splitFrom: old.id }));
    }
    const part = (i: number) => {
      const p = parts[i];
      if (!p) throw invalid('part', supplyId);
      return p;
    };

    // 3. Uses with an order, by item: every item that spent the supply says what each part really used.
    const groups = await ordersThatSpent(tx, ctx, ledger);
    const products = new Map((await listProducts(tx, ctx)).map((p) => [p.id, p]));
    const failurePct = (await getSettings(tx, ctx))?.failurePct ?? 0;
    const asked = new Map(input.consumption.map((c) => [c.lineItemId, c]));
    for (const id of asked.keys()) if (!groups.some((g) => g.items.some((i) => i.id === id))) throw invalid('consumption', supplyId);
    const orderIds = groups.map((g) => g.orderId);
    const before = await pictureOf(tx, ctx, orderIds);
    const correction = await insertCorrection(tx, ctx, { id: deps.ids.next(), kind: 'split_supply', reason: null, note: input.note?.trim() || null, createdBy: ctx.userId, summary: {} });

    const replaced = new Set<string>();
    const revisions: Revision[] = [];
    const created: Parameters<typeof insertSupplyMovements>[2][number][] = [];
    for (const g of groups) {
      const o = (await getOrder(tx, ctx, g.orderId, { forUpdate: true }))!;
      const taken = await takenByItem(tx, ctx, o, await listLineItems(tx, ctx, 'order', [g.orderId]), () => [], products);
      for (const id of g.entryIds) replaced.add(id);
      for (const item of g.items) {
        const want = asked.get(item.id);
        if (!want) throw invalid('consumption', supplyId);
        const used = want.parts.map((w) => ({ quantity: round2(w.quantity), unitCost: part(w.part).costCents / 100, part: w.part }));
        for (const u of used.filter((x) => x.quantity > 0)) {
          created.push({ id: deps.ids.next(), supplyId: part(u.part).id, on: deps.clock.today(), kind: 'use', qty: -u.quantity, note: `Pedido #${o.number}`, refId: o.id, lineItemId: item.id, correctionId: correction.id });
        }
        const tookOld = taken.get(item.id)?.get(supplyId) ?? 0;
        revisions.push({ item, unitCostCents: revisedUnitCostCents(item, failurePct, [{ quantity: tookOld, unitCost: old.costCents / 100 }], used) });
      }
    }

    // 4. Purchases: one per part and old purchase, in proportion; the rest of the entries go to the part chosen (the first by default).
    const totalQty = purchases.reduce((a, p) => a + p.qty, 0);
    purchases.forEach((p, n) => {
      input.parts.forEach((pt, i) => {
        const last = n === purchases.length - 1;
        const done = purchases.slice(0, n).reduce((a, q) => a + round2((pt.quantity * q.qty) / totalQty), 0);
        const qty = last ? round2(pt.quantity - done) : round2((pt.quantity * p.qty) / totalQty);
        if (qty > 0) created.push({ id: deps.ids.next(), supplyId: part(i).id, on: p.on, kind: 'purchase', qty, note: p.note ?? '', correctionId: correction.id });
      });
    });
    const target = new Map(input.other.map((x) => [x.movementId, x.part]));
    for (const id of target.keys()) if (!ledger.some((m) => m.id === id)) throw notFound('movement');
    const movedUses = ledger.filter((m) => m.kind !== 'purchase' && !replaced.has(m.id));
    for (const m of movedUses) created.push({ id: deps.ids.next(), supplyId: part(target.get(m.id) ?? 0).id, on: m.on, kind: m.kind, qty: m.qty, note: m.note, refId: m.refId, reason: m.reason, lineItemId: m.lineItemId, correctionId: correction.id });
    await supersedeSupplyMovements(tx, ctx, [...purchases.map((p) => p.id), ...replaced, ...movedUses.map((m) => m.id)], correction.id);
    await insertSupplyMovements(tx, ctx, created);

    // 5. Costs of the items, the old supply is archived and the effect is read.
    // The cost of those orders only changes when the person asks for it (ajuste §2.2): by default only the stock moves.
    const sales = input.correctCost ? await writeRevisions(tx, ctx, deps, correction.id, revisions) : [];
    await updateSupply(tx, ctx, supplyId, { archivedAt: deps.clock.now() });
    const stock: CorrectionEffect['stock'] = [{ supplyId, name: old.name, before: old.stock, after: 0 }];
    for (const p of parts) stock.push({ supplyId: p.id, name: p.name, before: 0, after: (await getSupply(tx, ctx, p.id))!.stock });
    const effect = input.correctCost ? effectOf(before, await pictureOf(tx, ctx, orderIds), stock) : { stock, orders: [], profitDeltaCents: 0 };
    const summary = {
      split: { oldSupplyId: supplyId, oldName: old.name, partIds: parts.map((p) => p.id), paidCents: Math.round(paid * 100) }, sales, effect, costChanged: input.correctCost,
    };
    return { effect, value: (await setCorrectionSummary(tx, ctx, correction.id, summary))! };
  });
  return { applied: out.applied, correction: out.value ? await correctionView(deps.db, ctx, out.value) : null, effect: out.effect, costChanged: input.correctCost };
}

interface SpentGroup { orderId: string; items: LineItemRow[]; entryIds: string[] }

/** The orders whose print runs spent the supply: their items of those pieces and the entries that did it. */
async function ordersThatSpent(tx: Executor, ctx: Ctx, ledger: readonly LedgerEntry[]): Promise<SpentGroup[]> {
  const uses = ledger.filter((m) => m.kind === 'use' && m.refId);
  const runs = await printRunOrders(tx, ctx, [...new Set(uses.map((m) => m.refId!))]);
  const byOrder = new Map<string, { products: Set<string>; entryIds: string[] }>();
  for (const m of uses) {
    const r = runs.get(m.refId!);
    if (!r?.orderId) continue;
    const g = byOrder.get(r.orderId) ?? { products: new Set<string>(), entryIds: [] };
    if (r.productId) g.products.add(r.productId);
    g.entryIds.push(m.id);
    byOrder.set(r.orderId, g);
  }
  const out: SpentGroup[] = [];
  for (const [orderId, g] of byOrder) {
    const items = (await listLineItems(tx, ctx, 'order', [orderId])).filter((i) => isCorrectable(i) && g.products.has(i.productId!));
    out.push({ orderId, items, entryIds: g.entryIds });
  }
  return out;
}

/** What a split needs to ask (ronda 7 §5, dividir-2): the items of orders that spent the supply with what each took, and the other entries. */
export async function splitPreview(deps: Deps, ctx: Ctx, supplyId: string) {
  const tx = deps.db;
  const old = await getSupply(tx, ctx, supplyId);
  if (!old) throw notFound('supply');
  const ledger = await liveSupplyLedger(tx, ctx, supplyId);
  const groups = await ordersThatSpent(tx, ctx, ledger);
  const products = new Map((await listProducts(tx, ctx)).map((p) => [p.id, p]));
  const items: { orderId: string; number: number; status: string; on: string | null; lineItemId: string; name: string; qty: number; taken: number }[] = [];
  const replaced = new Set<string>();
  for (const g of groups) {
    const o = await getOrder(tx, ctx, g.orderId);
    if (!o) continue;
    g.entryIds.forEach((id) => replaced.add(id));
    const taken = await takenByItem(tx, ctx, o, await listLineItems(tx, ctx, 'order', [g.orderId]), () => [], products);
    for (const i of g.items) items.push({ orderId: o.id, number: o.number, status: o.status, on: o.deliveredOn ?? o.readyOn ?? null, lineItemId: i.id, name: i.name, qty: i.qty, taken: taken.get(i.id)?.get(supplyId) ?? 0 });
  }
  const others = ledger.filter((m) => m.kind !== 'purchase' && !replaced.has(m.id)).map((m) => ({ movementId: m.id, on: m.on, kind: m.kind, qty: m.qty, note: m.note }));
  const purchases = ledger.filter((m) => m.kind === 'purchase' && m.qty > 0).map((m) => ({ purchaseId: m.id, on: m.on, qty: m.qty }));
  return { supplyId, name: old.name, unit: old.unit, stock: old.stock, costCents: old.costCents, purchases, items, others };
}
