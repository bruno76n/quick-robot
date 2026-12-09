// Ronda 10 §2.5 in the builder: a piece line in another filament takes only from that filament's shelf, costs that filament and
// prints in it; a line without change never takes pieces of another filament (cases R10.4 and R10.5 as the screen computes them).
import { costProduct, filKeyOf, stockKey } from '@app/core';
import { describe, expect, it } from 'vitest';
import { calc, type Defs, type Line } from './calc';

const settings = { kwhPrice: 3, purgePct: 0, failurePct: 5 };
const printer = { costPesos: 5600, lifeHours: 4000, maintenancePerHour: 0.4, kw: 0.08 };
const cpg: Record<string, number> = { plaVerde: 0.34, petg: 0.38 };
const costWith = (fs: readonly { filamentId: string; grams: number }[]) => costProduct({ hours: 2, extras: 2, printer, filaments: fs.map((f) => ({ grams: f.grams, costPerGram: cpg[f.filamentId] ?? 0 })), supplies: [] }, [printer], settings).total;
const own = [{ filamentId: 'plaVerde', grams: 50 }];
const PETG = filKeyOf([{ slot: 0, filamentId: 'petg' }]);
const defsWith = (free: Record<string, number>): Defs => ({
  pieces: new Map([['croc', { id: 'croc', name: 'Cocodrilo articulado', list: 120, cost: costWith(own), hours: 2, tracks: true, filaments: own, costWith }]]),
  sets: new Map(),
  free: (key) => free[key] ?? 0,
  overridesOf: (l) => (l.swap?.[0] ? [{ slot: 0, filamentId: l.swap[0], grams: 51.2 }] : []),
});
const sale = { order: false, gPct: 0, commissionPct: 0, minMarginPct: 30 };
const order = { ...sale, order: true };
const line = (qty: number, petg: boolean): Line => ({ kind: 'piece', id: 'croc', qty: String(qty), unit: '120', ...(petg ? { swap: { 0: 'petg' } } : {}) });

describe('a line in another filament (ronda 10)', () => {
  const d = defsWith({ croc: 3, [stockKey('croc', PETG)]: 2 });
  it('R10.4: selling 1 of PETG Blanco takes it from the PETG shelf and costs the cocodrilo in PETG', () => {
    const C = calc([line(1, true)], d, sale);
    expect(C.rows[0]).toMatchObject({ filKey: PETG, overrides: [{ slot: 0, filamentId: 'petg', grams: 51.2 }], use: { croc: 1 }, printN: 0 });
    expect(C.cost).toBeCloseTo(costWith([{ filamentId: 'petg', grams: 51.2 }]), 6);
    expect(C.cost).not.toBeCloseTo(costWith(own), 2);
  });
  it('3 of PETG with 2 free: 1 is missing even with 3 of PLA Verde', () => {
    expect(calc([line(3, true)], d, sale).printN).toBe(1);
  });
  it('without change: the PLA Verde shelf only, the cost of always', () => {
    const C = calc([line(1, false)], defsWith({ [stockKey('croc', PETG)]: 2 }), sale);
    expect(C.rows[0]).toMatchObject({ filKey: '', overrides: [], use: { croc: 0 } });
    expect(C.printN).toBe(1);
    expect(C.cost).toBeCloseTo(costWith(own), 6);
  });
  it('R10.5: an order of 2 in PETG with 2 free reserves 2 of PETG; with 1 free, 1 is printed in PETG (its grams, not PLA\'s)', () => {
    expect(calc([line(2, true)], d, order).rows[0]).toMatchObject({ use: { croc: 2 }, print: {} });
    const C = calc([line(2, true)], defsWith({ croc: 3, [stockKey('croc', PETG)]: 1 }), order);
    expect(C.rows[0]).toMatchObject({ use: { croc: 1 }, print: { croc: 1 } });
    expect(C.material).toEqual({ petg: 51.2 });
  });
  it('two lines of the same piece take from their own shelves', () => {
    const C = calc([line(3, false), line(2, true)], d, sale);
    expect(C.rows.map((r) => r.use.croc)).toEqual([3, 2]);
    expect(C.printN).toBe(0);
  });
  it('a line in another filament ignores the slicer batches (they are for the piece\'s filament)', () => {
    const C = calc([{ ...line(2, true), batches: { croc: { n: 2, h: '9', m: '0', grams: { plaVerde: '500' } } } }], defsWith({}), order);
    expect(C.rows[0]!.batch).toEqual({});
    expect(C.material).toEqual({ petg: 102.4 });
  });
});
