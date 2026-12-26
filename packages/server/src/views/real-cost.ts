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
    partSlot: r.partSlot, filKey: filKeyOf(r.filamentOverrides ?? null), overrides: (r.filamentOverrides ?? []).map((o) => ({ slot: o.slot, filamentId: o.filamentId })),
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

/** What the last plate gave, to fill an order's batch (ronda 12 §4): its pieces, minutes and grams of each of the piece's slots. */
export interface LastPrint { on: string; qty: number; minutes: number; grams: number[]; parts: boolean }

/** A print's grams by the piece's slots: each filament's grams shared among the slots that used it, as the piece's grams weigh them. */
function slotGrams(p: ProductFull, lp: LastPlate, slots: readonly number[]): number[] {
  const fid = (s: number) => lp.overrides.find((o) => o.slot === s)?.filamentId ?? p.filaments[s]?.filamentId ?? '';
  return p.filaments.map((f, s) => {
    if (!slots.includes(s)) return 0;
    const same = slots.filter((x) => fid(x) === fid(s));
    const total = same.reduce((a, x) => a + (p.filaments[x]?.grams ?? 0), 0);
    const share = total > 0 ? f.grams / total : 1 / same.length;
    return Math.round((lp.grams[fid(s)] ?? 0) * share * 10) / 10;
  });
}

/**
 * The last plate of a piece for «Usar lo de la última placa» (ronda 12 §4, case R7): the last complete print; without one, a piece printed
 * in parts (ronda 10) uses the last print of each part, per piece (`qty` 1); if a part never printed, there is none.
 */
export async function lastPrintOf(ex: Executor, ctx: Ctx, p: ProductFull): Promise<LastPrint | null> {
  const whole = (await lastPlatesOf(ex, ctx, [p.id])).get(p.id);
  const all = p.filaments.map((_, s) => s);
  if (whole) return { on: whole.on, qty: whole.qty, minutes: whole.minutes, grams: slotGrams(p, whole, all), parts: false };
  if (p.filaments.length < 2) return null;
  const parts = await Promise.all(all.map(async (s) => (await lastPlatesOf(ex, ctx, [p.id], { part: s })).get(p.id)));
  if (parts.some((x) => !x)) return null;
  const each = parts as LastPlate[];
  return {
    on: each.map((x) => x.on).sort().at(-1)!, qty: 1, minutes: Math.round(each.reduce((a, x) => a + x.minutes / Math.max(1, x.qty), 0)),
    grams: all.map((s) => Math.round((slotGrams(p, each[s]!, [s])[s]! / Math.max(1, each[s]!.qty)) * 10) / 10), parts: true,
  };
}

/** The piece page with its last plate, when it has one (ronda 12 §4: «Usar lo de la última placa» in an order and in production). */
export async function withLastPrint<T extends object>(ex: Executor, ctx: Ctx, p: ProductFull, view: T): Promise<T & { lastPrint?: LastPrint }> {
  const last = await lastPrintOf(ex, ctx, p);
  return last ? { ...view, lastPrint: last } : view;
}
