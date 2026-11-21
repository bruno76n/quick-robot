import { describe, expect, it } from 'vitest';
import { consumptionMovement, correctedItemCost, recipeNeed, splitCheck, suppliesCost } from '../src/corrections';

// docs/04 §2.2, §2.4, §2.5 (ronda 7): fallos 5 %; Llavero de taza M + L + Q = $2.94 por pieza; argolla y cadena $0.22.
const failurePct = 5;
const before = [{ quantity: 50, unitCost: 0.44 }]; // 50 pieces × 1 «Llavero (paquete)»
const real = [{ quantity: 100, unitCost: 0.22 }, { quantity: 50, unitCost: 0.22 }]; // 100 argollas + 50 cadenas

describe('case 2.2a · corrected cost of an item', () => {
  it('pedido #7: 3.5579 → 3.7895 per piece, cost $177.89 → $189.47, profit $572.11 → $560.53 (−$11.58)', () => {
    expect(suppliesCost(before)).toBeCloseTo(22, 10);
    expect(suppliesCost(real)).toBeCloseTo(33, 10);
    const old = (2.94 + 0.44) / 0.95;
    expect(old).toBeCloseTo(3.5579, 4);
    const next = correctedItemCost({ unitCost: old, pieces: 50, failurePct, before, real });
    expect(next).toBeCloseTo(3.7895, 4);
    expect(next * 50).toBeCloseTo(189.47, 2);
    expect(750 - old * 50).toBeCloseTo(572.11, 2);
    expect(750 - next * 50).toBeCloseTo(560.53, 2);
    expect(old * 50 - next * 50).toBeCloseTo(-11.58, 2);
  });
  it('real equal to what was taken changes nothing (pedido #5: 20 argollas + 20 cadenas = $0.44 per piece)', () => {
    const old = (2.94 + 0.44) / 0.95;
    const same = [{ quantity: 20, unitCost: 0.22 }, { quantity: 20, unitCost: 0.22 }];
    expect(correctedItemCost({ unitCost: old, pieces: 20, failurePct, before: [{ quantity: 20, unitCost: 0.44 }], real: same })).toBeCloseTo(old, 10);
  });
  it('less real than taken lowers the cost; no pieces keeps the cost', () => {
    expect(correctedItemCost({ unitCost: 4, pieces: 10, failurePct: 0, before: [{ quantity: 10, unitCost: 1 }], real: [] })).toBeCloseTo(3, 10);
    expect(correctedItemCost({ unitCost: 4, pieces: 0, failurePct: 0, before, real })).toBe(4);
  });
});

describe('what a correction does to the ledger (§2.3)', () => {
  it('more real than taken → use; less → positive adjustment; equal → nothing', () => {
    expect(consumptionMovement(50, 100)).toEqual({ kind: 'use', quantity: -50 });
    expect(consumptionMovement(50, 20)).toEqual({ kind: 'adjustment', quantity: 30 });
    expect(consumptionMovement(50, 50)).toBeNull();
    expect(consumptionMovement(0.3, 0.1 + 0.2)).toBeNull();
  });
});

describe('case 2.4a · split a supply', () => {
  const parts = [{ quantity: 120, unitCost: 0.22 }, { quantity: 120, unitCost: 0.22 }, { quantity: 120, unitCost: 0.885 }];
  it('120 × 0.22 + 120 × 0.22 + 120 × 0.885 = $159.00: cuadra', () => {
    const c = splitCheck(159, parts);
    expect(c.total).toBe(159);
    expect(c.diffCents).toBe(0);
    expect(c.matches).toBe(true);
  });
  it('with 100 argollas the sum is $154.60 and $4.40 are missing', () => {
    const c = splitCheck(159, [{ quantity: 100, unitCost: 0.22 }, ...parts.slice(1)]);
    expect(c.total).toBe(154.6);
    expect(c.diffCents).toBe(440);
    expect(c.matches).toBe(false);
  });
  it('a surplus is negative; one cent of difference is tolerated, two are not', () => {
    expect(splitCheck(159, [...parts, { quantity: 1, unitCost: 1 }]).diffCents).toBe(-100);
    expect(splitCheck(159, [{ quantity: 1, unitCost: 159.01 }]).matches).toBe(true);
    expect(splitCheck(159, [{ quantity: 1, unitCost: 159.02 }]).matches).toBe(false);
  });
});

describe('case 2.5a · what a recipe change does', () => {
  it('recipe × pieces: 2 argollas + 1 cadena for 25 pieces = 50 and 25', () => {
    expect(recipeNeed([{ supplyId: 'a', quantity: 2 }, { supplyId: 'c', quantity: 1 }], 25)).toEqual([{ supplyId: 'a', quantity: 50 }, { supplyId: 'c', quantity: 25 }]);
    expect(recipeNeed([{ supplyId: 'a', quantity: 0.333 }], 3)[0]?.quantity).toBe(1);
  });
  it('pedido #9 (25 pieces, open): +$5.79 of cost', () => {
    const old = (2.94 + 0.44) / 0.95;
    const next = correctedItemCost({ unitCost: old, pieces: 25, failurePct, before: [{ quantity: 25, unitCost: 0.44 }], real: [{ quantity: 50, unitCost: 0.22 }, { quantity: 25, unitCost: 0.22 }] });
    expect(25 * (next - old)).toBeCloseTo(5.79, 2);
  });
});
