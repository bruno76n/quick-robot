// What the order and sale screens show about corrections (ronda 7 §2.2, §4): the cost an item had before and what each item spent.
import { activeCostRevisions, getSuppliesByIds, listProducts, type Ctx, type Executor, type LineItemRow, type OrderRow } from '@app/db';
import { isCorrectable, takenByItem } from './shared';

/** For each item with a correction in force: the unit cost it had originally (cents). */
export async function originalCosts(ex: Executor, ctx: Ctx, itemIds: readonly string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (const r of await activeCostRevisions(ex, ctx, itemIds)) {
    for (const id of [r.lineItemId, r.saleItemId]) if (id && !out.has(id)) out.set(id, r.beforeCents);
  }
  return out;
}

export interface SpentSupply { supplyId: string; name: string; unit: string; quantity: number }

/** What each item of an order spent (or, before the order spends its supplies, what its recipe asks for), per supply. */
export async function spentByItem(ex: Executor, ctx: Ctx, o: OrderRow, items: readonly LineItemRow[]): Promise<Map<string, SpentSupply[]>> {
  const products = new Map((await listProducts(ex, ctx)).map((p) => [p.id, p]));
  const taken = await takenByItem(ex, ctx, o, items.filter(isCorrectable), (p) => p.supplies, products);
  const found = new Map((await getSuppliesByIds(ex, ctx, [...new Set([...taken.values()].flatMap((m) => [...m.keys()]))])).map((s) => [s.id, s]));
  return new Map([...taken].map(([itemId, m]) => [itemId, [...m].map(([supplyId, quantity]) => ({ supplyId, name: found.get(supplyId)?.name ?? '', unit: found.get(supplyId)?.unit ?? '', quantity }))]));
}
