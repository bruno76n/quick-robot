// Cost of Existencias (ronda 12 §2, docs/04 §5 › Costo de las existencias): the average and value of each shelf, folded from the ledger with
// core, and the one door every movement of Existencias goes through so it carries its cost (docs/12 › Producción y existencias).
import { returnCost, splitStockKey, stockCost, stockKey, type StockCost, type StockCostMove } from '@app/core';
import {
  insertStockMovements, insertStockOpenings, listProducts, listStockOpenings, stockCostMoves, stockMovementsByRef,
  type Ctx, type Executor, type ProductFull, type StockCostMoveRow,
} from '@app/db';
import { loadCostingContext, shelfCostOf, supplyIdsOf, withPieces, withStockAvg, type CostingContext } from './costing';

/** A shelf's cost, with the movements it was folded from (oldest first) and the piece's cost the old ones read at. */
export interface ShelfCost extends StockCost { key: string; productId: string; filKey: string; fallback: number; opened: boolean; moves: StockCostMoveRow[] }

const cents4 = (pesos: number) => Math.round(pesos * 1_000_000) / 10_000;
const asMove = (m: Pick<StockCostMoveRow, 'qty' | 'unitCostCents'>): StockCostMove => ({ qty: m.qty, unitCost: m.qty > 0 && m.unitCostCents !== null ? m.unitCostCents / 100 : null });

/**
 * The cost of every shelf of some pieces (all when omitted). The old movements read at the cost fixed for the shelf, or at the piece's cost
 * in that filament today (`shelfCostOf`: what Existencias, a sale and Reportes used before this round). A shelf with no movement is not here.
 */
export async function loadStockCosts(ex: Executor, ctx: Ctx, opts: { productIds?: readonly string[]; products?: readonly ProductFull[]; c?: CostingContext } = {}): Promise<Map<string, ShelfCost>> {
  const moves = await stockCostMoves(ex, ctx, opts.productIds);
  if (!moves.length) return new Map();
  const products = opts.products ?? await listProducts(ex, ctx, { withDeleted: true });
  const base = opts.c ?? await loadCostingContext(ex, ctx, supplyIdsOf(products));
  // The piece's cost, never the average (shelfCostOf prefers the average when the context carries it).
  const c: CostingContext = { ...withPieces(base, opts.c?.pieces ? [...opts.c.pieces.values(), ...products] : products), stockAvg: undefined };
  const openings = new Map((await listStockOpenings(ex, ctx, opts.productIds)).map((o) => [stockKey(o.productId, o.filKey), o.costCents / 100]));
  const byKey = new Map<string, StockCostMoveRow[]>();
  for (const m of moves) { const k = stockKey(m.productId, m.filKey); byKey.set(k, [...(byKey.get(k) ?? []), m]); }
  const out = new Map<string, ShelfCost>();
  for (const [key, list] of byKey) {
    const { productId, filKey } = splitStockKey(key);
    const opening = openings.get(key);
    const fallback = opening ?? shelfCostOf(c, productId, filKey);
    out.set(key, { key, productId, filKey, fallback, opened: opening !== undefined, moves: list, ...stockCost(list.map(asMove), fallback) });
  }
  return out;
}

/** The average of each shelf, by its key, for a costing context (`withStockAvg`): what a sale from Existencias costs. */
export const averagesOf = (costs: ReadonlyMap<string, ShelfCost>) => new Map([...costs].map(([k, s]) => [k, s.avg]));

/** A movement of Existencias to write: `unitCost` (pesos) only on entries with a real cost; without it an entry is at the average. */
export interface StockMove {
  id: string; productId: string; filKey: string; on: string; kind: string; qty: number; note: string; refId?: string | null;
  unitCost?: number | null;
}

/**
 * Writes movements of Existencias with their cost (ronda 12 §2), inside the caller's transaction: an exit keeps the average it leaves at;
 * an entry with a cost keeps it, and when its shelf still reads its old pieces at the piece's cost, that cost is fixed first (`stock_opening`)
 * so they stop moving with today's prices; an entry without a cost is at the average (null).
 */
export async function writeStock(tx: Executor, ctx: Ctx, rows: readonly StockMove[], nextId: () => string): Promise<void> {
  const real = rows.filter((r) => r.qty !== 0);
  if (!real.length) return;
  const productIds = [...new Set(real.map((r) => r.productId))];
  const costs = await loadStockCosts(tx, ctx, { productIds });
  const live = new Map<string, { moves: StockCostMove[]; fallback: number; opened: boolean }>();
  const fallbackOf = async (key: string) => {
    if (costs.has(key)) return costs.get(key)!.fallback;
    // A shelf with no movement yet: its pieces will read at the piece's cost until a costed entry, like any other.
    const products = await listProducts(tx, ctx, { withDeleted: true });
    const c = withPieces(await loadCostingContext(tx, ctx, supplyIdsOf(products)), products);
    const { productId, filKey } = splitStockKey(key);
    return shelfCostOf(c, productId, filKey);
  };
  const openings: { id: string; productId: string; filKey: string; costCents: number }[] = [];
  const out = [];
  for (const r of real) {
    const key = stockKey(r.productId, r.filKey);
    if (!live.has(key)) {
      const s = costs.get(key);
      live.set(key, { moves: s ? s.moves.map(asMove) : [], fallback: s?.fallback ?? await fallbackOf(key), opened: s?.opened ?? false });
    }
    const shelf = live.get(key)!;
    const now = stockCost(shelf.moves, shelf.fallback);
    let unitCostCents: number | null = null;
    if (r.qty < 0) unitCostCents = cents4(now.avg);
    else if (r.unitCost !== undefined && r.unitCost !== null) {
      unitCostCents = cents4(r.unitCost);
      if (now.usedFallback && !shelf.opened) {
        openings.push({ id: nextId(), productId: r.productId, filKey: r.filKey, costCents: cents4(shelf.fallback) });
        shelf.opened = true;
      }
    }
    shelf.moves.push({ qty: r.qty, unitCost: r.qty > 0 && unitCostCents !== null ? unitCostCents / 100 : null });
    const { unitCost: _u, ...row } = r;
    out.push({ ...row, refId: r.refId ?? null, unitCostCents });
  }
  if (openings.length) await insertStockOpenings(tx, ctx, openings);
  await insertStockMovements(tx, ctx, out);
}

/**
 * The cost pieces come back at, by shelf key, when what some references took is returned (case R5): the average their exits left at
 * (`core › returnCost`). A sale's references are its own id and, for a sale of an order, the order's (its pieces left when delivered).
 * Null for a shelf whose pieces left before this round: they come back at the average, as before.
 */
export async function returnCostsOf(tx: Executor, ctx: Ctx, refIds: readonly string[]): Promise<Map<string, number | null>> {
  const refs = new Set(refIds);
  const exits = new Map<string, StockCostMove[]>();
  for (const id of refs) {
    for (const m of await stockMovementsByRef(tx, ctx, id)) {
      if (m.qty >= 0 || !['sale', 'option', 'delivery'].includes(m.kind)) continue;
      const k = stockKey(m.productId, m.filKey);
      exits.set(k, [...(exits.get(k) ?? []), { qty: m.qty, unitCost: m.unitCostCents === null ? null : m.unitCostCents / 100 }]);
    }
  }
  return new Map([...exits].map(([k, xs]) => [k, returnCost(xs)]));
}

/** A costing context with the averages of Existencias (ronda 12): what an order takes from a shelf is costed at it when the item is recosted. */
export async function withAverages(ex: Executor, ctx: Ctx, c: CostingContext, products?: readonly ProductFull[], productIds?: readonly string[]): Promise<CostingContext> {
  if (productIds && !productIds.length) return c;
  return withStockAvg(c, averagesOf(await loadStockCosts(ex, ctx, { ...(products ? { products } : {}), ...(productIds ? { productIds } : {}), c })));
}
