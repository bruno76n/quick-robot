// Ronda 10 §3.2 · cases O1 and O2 as the builder computes them (the server recalculates and checks again).
import { describe, expect, it } from 'vitest';
import { calc, chooseOption, linesOptionsProblem, type Defs, type Line } from './calc';

const groups = [{ id: 'g', name: 'Correa', required: true, options: [
  { id: 'negra', name: 'Negra', supplyId: 's-negra', cost: 4, priceDelta: 0 },
  { id: 'roja', name: 'Roja', supplyId: 's-roja', cost: 4, priceDelta: 0 },
  { id: 'piel', name: 'De piel', supplyId: 's-piel', cost: 12, priceDelta: 20 },
] }];
const defs: Defs = {
  pieces: new Map([['llavero', { id: 'llavero', name: 'Llavero con switch', list: 120, cost: 13.83, hours: 31 / 60, tracks: true, groups }]]),
  sets: new Map(),
  free: () => 10,
};
const free: Record<string, number> = { 's-negra': 8, 's-roja': 3, 's-piel': 5 };
const o = { order: false, gPct: 0, commissionPct: 0, minMarginPct: 30 };

describe('selling with options (ronda 10 §3.2)', () => {
  it('O1: 6 with the black strap and 4 in leather: total $1,280.00, cost $210.30, profit $1,069.70, all from stock', () => {
    let a: Line = { kind: 'piece', id: 'llavero', qty: '6', unit: '120' };
    let b: Line = { kind: 'piece', id: 'llavero', qty: '4', unit: '120' };
    a = chooseOption(a, groups, 'negra', 'g');
    b = chooseOption(b, groups, 'piel', 'g');
    expect(b.unit).toBe('140');
    const C = calc([a, b], defs, o);
    expect(C.total).toBeCloseTo(1280, 2);
    expect(C.cost).toBeCloseTo(210.3, 2);
    expect(C.profit).toBeCloseTo(1069.7, 2);
    expect(C.useN).toBe(10);
    expect(C.printN).toBe(0);
    expect(linesOptionsProblem([a, b], defs, (id) => free[id] ?? 0)).toBeNull();
    // Changing the strap of a line moves its price by the change of extra price.
    expect(chooseOption(b, groups, 'negra', 'g').unit).toBe('120');
  });

  it('O2: 4 red straps when there are 3 → «Solo hay 3 de «Roja».»; a line without a strap cannot be saved', () => {
    const red = chooseOption({ kind: 'piece', id: 'llavero', qty: '4', unit: '120' }, groups, 'roja', 'g');
    expect(linesOptionsProblem([red], defs, (id) => free[id] ?? 0)).toMatchObject({ code: 'OPTION_OUT_OF_STOCK', option: 'Roja', available: 3 });
    // An order does not check the supplies (they leave when it is ready).
    expect(linesOptionsProblem([red], defs, null)).toBeNull();
    expect(linesOptionsProblem([{ kind: 'piece', id: 'llavero', qty: '1', unit: '120' }], defs, null)).toMatchObject({ code: 'OPTION_REQUIRED', group: 'Correa' });
  });

  it('a piece without options sells exactly as before', () => {
    const plain: Defs = { ...defs, pieces: new Map([['llavero', { id: 'llavero', name: 'Llavero', list: 50, cost: 3.94, hours: 0.3, tracks: true }]]) };
    const C = calc([{ kind: 'piece', id: 'llavero', qty: '2', unit: '50' }], plain, o);
    expect(C.total).toBe(100);
    expect(C.cost).toBeCloseTo(7.88, 6);
    expect(C.rows[0]!.optDelta).toBe(0);
    expect(linesOptionsProblem([{ kind: 'piece', id: 'llavero', qty: '2', unit: '50' }], plain, () => 0)).toBeNull();
  });
});
