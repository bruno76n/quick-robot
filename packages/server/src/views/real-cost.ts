// «Costo real · de lo que ya imprimiste» (ronda 12 §3): what a piece's pieces in Existencias are worth, what its last plate gave each one and
// what one alone costs, and the reference cost (the first of them that exists) that profit, margin, floor price, Productos and Inicio use.
import { filKeyOf, referenceCost } from '@app/core';
import { costedPrintRuns, listPrintRunFilaments, type Ctx, type Executor, type ProductFull } from '@app/db';
import { costOf, type CostingContext } from './costing';
import type { LastPlate, RealCost } from './real-cost-view';

export { usesRealCost, type LastPlate, type RealCost } from './real-cost-view';
import { loadStockCosts } from './stock-cost';

/**
 * The last costed print of each piece (or part), by piece: of its own filament first and, without one, of any (ronda 12 §11.2). `part`
 * picks the prints of a part (`partSlot`) instead of complete pieces.
 */
export async function lastPlatesOf(ex: Executor, ctx: Ctx, productIds: readonly string[], opts: { filKey?: (productId: string) => string; part?: number } = {}): Promise<Map<string, LastPlate>> {
  const runs = (await costedPrintRuns(ex, ctx, productIds)).filter((r) => (opts.part === undefined ? r.partSlot === null : r.partSlot === opts.part));
  const chosen = new Map<string, (typeof runs)[number]>();
  for (const id of new Set(runs.map((r) => r.productId))) {
    const mine = runs.filter((r) => r.productId === id);
    const want = opts.filKey?.(id) ?? '';
    chosen.set(id, mine.find((r) => filKeyOf(r.filamentOverrides ?? null) === want) ?? mine[0]!);
  }
  const grams = new Map<string, Record<string, number>>();
  for (const f of await listPrintRunFilaments(ex, ctx, [...chosen.values()].map((r) => r.id))) {
    const g = grams.get(f.printRunId) ?? {};
    g[f.filamentId] = (g[f.filamentId] ?? 0) + Number(f.grams);
    grams.set(f.printRunId, g);
  }
  return new Map([...chosen].map(([id, r]) => [id, {
    runId: r.id, on: r.on, qty: r.qty, minutes: Math.round(Number(r.hours) * 60), grams: grams.get(r.id) ?? {}, cost: r.unitCostCents / 100,
    partSlot: r.partSlot, filKey: filKeyOf(r.filamentOverrides ?? null),
  }]));
}

/** The real cost of some pieces (`c` with every piece they need, as the views load it). */
export async function realCostsOf(ex: Executor, ctx: Ctx, products: readonly ProductFull[], c: CostingContext): Promise<Map<string, RealCost>> {
  const ids = products.map((p) => p.id);
  const [shelves, plates] = await Promise.all([loadStockCosts(ex, ctx, { productIds: ids, products, c }), lastPlatesOf(ex, ctx, ids)]);
  return new Map(products.map((p) => {
    const single = costOf(p, c).total;
    const shelf = p.tracksStock ? shelves.get(p.id) : undefined;
    const stock = shelf && shelf.physical > 0 ? { pieces: shelf.physical, avg: shelf.avg } : null;
    const lastPlate = plates.get(p.id) ?? null;
    const ref = referenceCost({ stock: stock && { physical: stock.pieces, avg: stock.avg }, lastPlate: lastPlate?.cost ?? null, single });
    // Pieces from before are worth the piece's cost: the same number, not rounded to the cent (nothing changes until a real cost arrives).
    const reference = Math.abs(ref.cost - single) < 0.005 ? { cost: single, source: ref.source } : ref;
    return [p.id, { stock, lastPlate, single, reference }];
  }));
}
