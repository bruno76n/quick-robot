import { describe, expect, it } from 'vitest';
import { calc, type Defs, type Line, type PieceDef } from './calc';
import { shelfCosts } from './shelves';

// Ronda 12 §2 (docs/04 › Costo de las existencias): what leaves Existencias costs the shelf's average, as the server records it.
const llavero = (shelf?: PieceDef['shelf']): PieceDef => ({ id: 'll', name: 'Llavero de 4 colores', list: 30, cost: 34, hours: 1, tracks: true, ...(shelf ? { shelf } : {}) });
const defsOf = (p: PieceDef, free = 21): Defs => ({
  pieces: new Map([[p.id, p], ['parte', { id: 'parte', name: 'Parte', list: 10, cost: 4, hours: 0.2, tracks: true, shelf: { '': { avg: 2.5, physical: 8 } } }]]),
  sets: new Map([['set', { id: 'set', name: 'Set', list: 60, cost: 34 + 2 * 4 + 1, parts: [{ productId: 'll', qty: 1 }, { productId: 'parte', qty: 2 }] }]]),
  free: () => free,
});
const sale = { order: false, gPct: 0, commissionPct: 0, minMarginPct: 30 };
const one: Line[] = [{ kind: 'piece', id: 'll', qty: '1', unit: '30' }];

describe('selling from Existencias at the average (R1, R2)', () => {
  it('R2: 21 at $6.38 — selling 1 at $30 costs $6.38 and gains $23.62; the summary says where the cost comes from', () => {
    const C = calc(one, defsOf(llavero({ '': { avg: 6.38, physical: 21 } })), sale);
    expect(C.cost).toBeCloseTo(6.38, 6);
    expect(C.profit).toBeCloseTo(23.62, 6);
    expect(C.rows[0]!.shelf).toEqual({ avg: 6.38, physical: 21 });
  });

  it('R1: 20 at $5.00 — selling 1 costs $5.00 and gains $25.00', () => {
    expect(calc(one, defsOf(llavero({ '': { avg: 5, physical: 20 } })), sale).profit).toBeCloseTo(25, 6);
  });

  it('a shelf at the piece cost (data from before) sells as before', () => {
    const C = calc(one, defsOf(llavero()), sale);
    expect(C.cost).toBe(34);
    expect(C.rows[0]!.shelf).toBeUndefined();
  });

  it('a set: each part at its shelf average, the set extras as before', () => {
    const C = calc([{ kind: 'set', id: 'set', qty: '1', unit: '60' }], defsOf(llavero({ '': { avg: 6.38, physical: 21 } })), sale);
    expect(C.cost).toBeCloseTo(6.38 + 2 * 2.5 + 1, 6);
  });

  it('an order: what comes from the shelf at the average, what is printed at the piece cost (R4)', () => {
    const order = { ...sale, order: true };
    // 3 free: 3 from the shelf at $6.38 and 2 printed at $34.00.
    const C = calc([{ kind: 'piece', id: 'll', qty: '5', unit: '30' }], defsOf(llavero({ '': { avg: 6.38, physical: 3 } }), 3), order);
    expect(C.cost).toBeCloseTo(3 * 6.38 + 2 * 34, 6);
  });
});

describe('shelfCosts', () => {
  it('only the shelves whose average is not the piece cost; another filament always', () => {
    expect(shelfCosts({ costCents: 3400, physical: 5, avgCostCents: 3400 })).toBeNull();
    expect(shelfCosts({ costCents: 3400, physical: 21, avgCostCents: 638 })).toEqual({ '': { avg: 6.38, physical: 21 } });
    expect(shelfCosts({ costCents: 3400, physical: 7, shelves: [
      { filKey: '', filaments: [], physical: 5, reserved: 0, free: 5, status: 'ok', avgCostCents: 3400 },
      { filKey: '0:f', filaments: [], physical: 2, reserved: 0, free: 2, status: 'few', avgCostCents: 3600 },
    ] })).toEqual({ '0:f': { avg: 36, physical: 2 } });
    expect(shelfCosts({ costCents: 3400, physical: 0 })).toBeNull();
  });
});
