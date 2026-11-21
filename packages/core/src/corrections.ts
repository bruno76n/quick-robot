// Corrections (docs/04 §2.2–2.5, ronda 7): the cost of an item when what was really spent differs from what the
// system took, how a correction moves the supplies ledger, whether the parts of a split add up, and what a recipe needs.
import { round2, toCents } from './money';

export interface SupplyUse { quantity: number; unitCost: number }
export const suppliesCost = (uses: readonly SupplyUse[]) => uses.reduce((a, u) => a + u.quantity * u.unitCost, 0);

export interface CorrectedItemCostInput {
  /** Cost of one piece before the correction (already divided by 1 − failures). */
  unitCost: number;
  pieces: number;
  failurePct: number;
  /** Supplies the item took, for all its pieces. */
  before: readonly SupplyUse[];
  /** Supplies it really used, for all its pieces. */
  real: readonly SupplyUse[];
}

/** Case 2.2: swap the supplies share of the item (E) for the real one; M, L, Q, extras and the failure reserve are kept. */
export function correctedItemCost(i: CorrectedItemCostInput): number {
  if (i.pieces <= 0) return i.unitCost;
  const perPiece = (suppliesCost(i.real) - suppliesCost(i.before)) / i.pieces;
  return i.unitCost + perPiece / (1 - i.failurePct / 100);
}

/** §2.3: the ledger entry that makes the supply reach what was really used; null when they already agree. */
export function consumptionMovement(taken: number, real: number): { kind: 'use' | 'adjustment'; quantity: number } | null {
  const diff = round2(real - taken);
  if (diff === 0) return null;
  return diff > 0 ? { kind: 'use', quantity: -diff } : { kind: 'adjustment', quantity: -diff };
}

export interface SplitCheck { total: number; /** Paid − Σ parts, in cents: > 0 missing, < 0 left over. */ diffCents: number; matches: boolean }

/** §2.4: the parts of a purchase must add up to what was paid, to one cent. */
export function splitCheck(paid: number, parts: readonly SupplyUse[]): SplitCheck {
  const partsCents = parts.reduce((a, p) => a + toCents(p.quantity * p.unitCost), 0);
  const diffCents = toCents(paid) - partsCents;
  return { total: partsCents / 100, diffCents, matches: Math.abs(diffCents) <= 1 };
}

/** §2.5: what a recipe asks for a given number of pieces, rounded to two decimals like every supply quantity. */
export function recipeNeed(recipe: readonly { supplyId: string; quantity: number }[], pieces: number) {
  return recipe.map((r) => ({ supplyId: r.supplyId, quantity: round2(r.quantity * pieces) }));
}
