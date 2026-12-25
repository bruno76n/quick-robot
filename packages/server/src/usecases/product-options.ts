// Options of a piece that use a product of Existencias (ronda 11 §2): checking them when the piece is saved, costing them and what the
// detail shows of the product's shelf.
import { BusinessError, type SaveProductInput } from '@app/contract';
import { optionCycle, slotsOfKey, splitStockKey, stockKey } from '@app/core';
import { getFilament, listProducts, type Ctx, type Executor, type ProductFull } from '@app/db';
import { notFound } from '../http';
import { displayNames, loadCostingContext, supplyIdsOf, withPieces, type CostingContext, type OptionShelves } from '../views/costing';
import { filamentLabels } from './sell/fil-view';
import { withAverages } from '../views/stock-cost';

/** Whether some pieces have an option of a product (ronda 11 §2): only then are all the pieces loaded to cost them. */
const usesProducts = (ps: readonly ProductFull[]) => ps.some((p) => p.optionGroups.some((g) => g.options.some((o) => o.kind === 'product')));

/**
 * The costing context of some pieces. An option of a product costs that product's pieces (ronda 11 §2), so when one has such an option the
 * context also knows every piece and their supplies, and the average of the shelves those options take (ronda 12); otherwise it is exactly the
 * one of before.
 */
export async function costingFor(ex: Executor, ctx: Ctx, ps: readonly ProductFull[], all?: readonly ProductFull[]): Promise<CostingContext> {
  if (!usesProducts(ps)) return loadCostingContext(ex, ctx, supplyIdsOf(ps));
  const every = all ?? await listProducts(ex, ctx);
  const c = withPieces(await loadCostingContext(ex, ctx, supplyIdsOf([...every, ...ps])), every);
  // Ronda 12 §2: an option's pieces leave their shelf at its average, so the option costs it (the sale records the same).
  const used = new Set(ps.flatMap((p) => p.optionGroups.flatMap((g) => g.options.flatMap((o) => (o.kind === 'product' && o.productId ? [o.productId] : [])))));
  const shelves = every.filter((p) => used.has(p.id) && p.tracksStock);
  return withAverages(ex, ctx, c, shelves, shelves.map((p) => p.id));
}

/** The shelves the options of products of a piece use: the product's name, its free pieces and the filaments of the shelf (ronda 11 §2). */
export async function optionShelvesOf(ex: Executor, ctx: Ctx, p: ProductFull, c: CostingContext, shelfFree: (ex: Executor, ctx: Ctx, keys: readonly string[]) => Promise<Map<string, number>>): Promise<OptionShelves> {
  const opts = p.optionGroups.flatMap((g) => g.options).filter((o) => o.kind === 'product' && o.productId);
  if (!opts.length) return new Map();
  const keys = [...new Set(opts.map((o) => stockKey(o.productId!, o.filKey)))];
  const free = await shelfFree(ex, ctx, keys);
  const labels = await filamentLabels(ex, ctx);
  const names = displayNames([...(c.pieces?.values() ?? [])]);
  return new Map(keys.map((k) => {
    const { productId, filKey } = splitStockKey(k);
    const prod = c.pieces?.get(productId);
    const slots = filKey ? slotsOfKey(filKey) : [];
    // The filaments of the shelf: each slot of the product with the changed ones in their place (the label shows «Tecla · PLA Rojo»).
    const fils = (prod?.filaments ?? []).map((f, slot) => ({ slot, filamentId: slots.find((x) => x.slot === slot)?.filamentId ?? f.filamentId }));
    return [k, { name: names.get(productId) ?? prod?.name ?? '', free: free.get(k) ?? 0, filaments: fils.map((f) => ({ ...f, label: labels.get(f.filamentId)?.name ?? '', hex: labels.get(f.filamentId)?.hex ?? null })) }];
  }));
}

/**
 * Options of products (ronda 11 §2): the product is a live piece of this business (404 otherwise), not the piece itself nor one that has it as
 * an option (no cycles), and its filament combination names slots the product has, with filaments of this business.
 */
export async function checkOptionProducts(tx: Executor, ctx: Ctx, input: SaveProductInput, id?: string) {
  const groups = input.optionGroups ?? [];
  const uses = groups.flatMap((g, gi) => g.options.map((o, oi) => ({ o, path: `optionGroups[${gi}].options[${oi}]` }))).filter(({ o }) => o.kind === 'product' || (o.kind === undefined && o.productId));
  if (!uses.length) return;
  const all = await listProducts(tx, ctx);
  const byId = new Map(all.map((p) => [p.id, p]));
  const optionsOf = (pid: string) => (byId.get(pid)?.optionGroups ?? []).flatMap((g) => g.options.flatMap((o) => (o.kind === 'product' && o.productId ? [o.productId] : [])));
  for (const { o, path } of uses) {
    const prod = byId.get(o.productId!);
    if (!prod) throw notFound('product');
    if (id && optionCycle(id, [prod.id], optionsOf)) throw new BusinessError('VALIDATION_ERROR', { fields: [{ path: `${path}.productId`, rule: 'invalid' }] });
    for (const sl of slotsOfKey(o.filKey ?? '')) {
      if (!(await getFilament(tx, ctx, sl.filamentId))) throw notFound('filament');
      if (sl.slot >= prod.filaments.length || prod.filaments[sl.slot]!.filamentId === sl.filamentId) throw new BusinessError('VALIDATION_ERROR', { fields: [{ path: `${path}.filKey`, rule: 'invalid' }] });
    }
  }
}

