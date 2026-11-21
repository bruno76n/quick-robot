import { describe, expect, it } from 'vitest';
import { colorOptions, quoteTotals } from '../src/quotes';
import { failureCost, failureExcess, failureReserve } from '../src/failures';

// docs/04 §7 (ronda 7, casos 2.7 y 2.8): kWh $3, purga 5 %, fallos 5 %, margen mínimo 30 %; A1 mini 0.08 kW, $1.80/h.
const settings = { kwhPrice: 3, purgePct: 5, failurePct: 5 };
const printer = { costPesos: 5600, lifeHours: 4000, maintenancePerHour: 0.4, kw: 0.08 };
const supplies = [{ qty: 2, unitCost: 0.22 }, { qty: 1, unitCost: 0.22 }];
const robot = { extras: 0, printer, supplies, grams: 18 };
const colors = [
  { id: 'white', costPerGram: 0.38, hours: 1.5 },
  { id: 'black', costPerGram: 0.41, hours: 1.8 },
  { id: 'yellow', costPerGram: 0.39, hours: 1.6 },
];

describe('case 2.7a · cost of the robot by color', () => {
  const opts = colorOptions(robot, colors, [printer], settings, 30);
  it('blanco $11.4758 (mínimo $17) · negro $12.7168 ($19) · amarillo $11.8895 ($17)', () => {
    expect(opts.map((o) => o.id)).toEqual(['white', 'black', 'yellow']);
    expect(opts[0]!.cost).toBeCloseTo(11.4758, 4);
    expect(opts[1]!.cost).toBeCloseTo(12.7168, 4);
    expect(opts[2]!.cost).toBeCloseTo(11.8895, 4);
    expect(opts.map((o) => o.minPrice)).toEqual([17, 19, 17]);
    expect(opts.map((o) => o.hours)).toEqual([1.5, 1.8, 1.6]);
  });
  it('swaps only the chosen filament and keeps the others', () => {
    const two = colorOptions({ ...robot, grams: 18, others: [{ grams: 2, costPerGram: 0.5 }] }, [colors[0]!], [printer], settings, 30);
    expect(two[0]!.cost).toBeGreaterThan(opts[0]!.cost);
  });
});

describe('case 2.7b · quote C-5', () => {
  it('2 llaveros de taza + 1 robot en negro: total $60 · costo $20.2958 · ganancia $39.7042 (66.2 %)', () => {
    const t = quoteTotals([{ qty: 2, price: 15, cost: 3.7895 }, { qty: 1, price: 30, cost: 12.7168 }]);
    expect(t.total).toBe(60);
    expect(t.cost).toBeCloseTo(20.2958, 4);
    expect(t.profit).toBeCloseTo(39.7042, 4);
    expect(t.marginPct).toBeCloseTo(66.2, 1);
  });
  it('with the robot in white: cost $19.0547, profit $40.9453', () => {
    const t = quoteTotals([{ qty: 2, price: 15, cost: 3.7895 }, { qty: 1, price: 30, cost: 11.4758 }]);
    expect(t.cost).toBeCloseTo(19.0548, 3);
    expect(t.profit).toBeCloseTo(40.9452, 3);
  });
  it('an empty quote is all zeros', () => expect(quoteTotals([])).toEqual({ total: 0, cost: 0, profit: 0, marginPct: 0 }));
});

describe('cases 2.8a and 2.9a · filament spent without a piece', () => {
  it('2.8a prueba en blanco: M 7.182 · L 0.36 · Q 2.70 → $10.242', () => {
    const c = failureCost({ hours: 1.5, printer, filaments: [{ grams: 18, costPerGram: 0.38 }] }, [printer], settings);
    expect(c.M).toBeCloseTo(7.182, 6);
    expect(c.L).toBeCloseTo(0.36, 6);
    expect(c.Q).toBeCloseTo(2.7, 6);
    expect(c.total).toBeCloseTo(10.242, 6);
  });
  it('2.8a linked to #12 (cost 20.2958): reserve 1.0148, excess 9.2272, profit 39.7042 → 30.477', () => {
    const reserve = failureReserve(20.2958, 5);
    const excess = failureExcess([10.242], reserve);
    expect(reserve).toBeCloseTo(1.0148, 4);
    expect(excess).toBeCloseTo(9.2272, 4);
    expect(39.7042 - excess).toBeCloseTo(30.477, 3);
  });
  it('2.9a 18 g at $0.166/g with no hours and no printers: $3.1374', () => {
    expect(failureCost({ hours: 0, printer: null, filaments: [{ grams: 18, costPerGram: 0.166 }] }, [], settings).total).toBeCloseTo(3.1374, 4);
  });
});
