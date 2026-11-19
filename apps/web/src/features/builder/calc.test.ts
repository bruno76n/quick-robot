import { costProduct, costWithBatch, type BatchPieceInput } from '@app/core';
import { describe, expect, it } from 'vitest';
import { calc, type Defs, type Line, type PieceDef } from './calc';

// Case 2.3c / 2.4a / 7.3a of docs/04 (ronda 5): order #9 as the screen computes it.
const settings = { kwhPrice: 3, purgePct: 5, failurePct: 5 };
const printer = { costPesos: 5600, lifeHours: 4000, maintenancePerHour: 0.4, kw: 0.08 };
const tacita: BatchPieceInput = { extras: 0.8, printer, filaments: [{ filamentId: 'w', costPerGram: 0.38 }, { filamentId: 'r', costPerGram: 0.37 }], supplies: [] };
const one = (hours: number, f: { grams: number; costPerGram: number }[]) => costProduct({ hours, extras: 0.8, printer, filaments: f, supplies: [] }, [printer], settings).total;
const defs: Defs = {
  pieces: new Map<string, PieceDef>([
    ['tacita', { id: 'tacita', name: 'Tacita', list: 50, cost: one(51 / 60, [{ grams: 8.6, costPerGram: 0.38 }, { grams: 1.2, costPerGram: 0.37 }]), hours: 51 / 60, tracks: true, filaments: [{ filamentId: 'w', grams: 8.6 }, { filamentId: 'r', grams: 1.2 }], batchCost: (b) => costWithBatch(tacita, b, [printer], settings).total }],
    ['llavero', { id: 'llavero', name: 'Llavero', list: 50, cost: 3.94, hours: 0.3, tracks: true, filaments: [{ filamentId: 'r', grams: 6 }] }],
  ]),
  sets: new Map(),
  free: (id) => (id === 'llavero' ? 1 : 0),
};
const lines: Line[] = [
  { kind: 'piece', id: 'tacita', qty: '25', unit: '35', batches: { tacita: { n: 25, h: '6', m: '21', grams: { w: '207', r: '24' } } } },
  { kind: 'piece', id: 'llavero', qty: '4', unit: '50' },
];
const o = { order: true, gPct: 0, commissionPct: 0, minMarginPct: 30 };

describe('builder preview with batches', () => {
  it('2.3c: cost 147.20, profit 927.80, floor $211', () => {
    const C = calc(lines, defs, o);
    expect(C.cost).toBeCloseTo(147.2, 1);
    expect(C.profit).toBeCloseTo(927.8, 1);
    expect(Math.ceil(C.floor)).toBe(211);
  });
  it('2.4a: 435 min, white 207 g, red 42 g', () => {
    const C = calc(lines, defs, o);
    expect(C.hours * 60).toBeCloseTo(435, 6);
    expect(C.material.w).toBeCloseTo(207, 6);
    expect(C.material.r).toBeCloseTo(42, 6);
  });
  it('without batches the cost is the piece cost (floor $265)', () => {
    const C = calc(lines.map(({ batches: _b, ...l }) => l), defs, o);
    expect(C.cost).toBeCloseTo(25 * defs.pieces.get('tacita')!.cost + 4 * 3.94, 6);
    expect(Math.ceil(C.floor)).toBe(265);
  });
  it('a batch that no longer covers what is printed is reported and ignored', () => {
    const C = calc([{ ...lines[0]!, qty: '30' }], defs, o);
    expect(C.rows[0]!.stale).toEqual([{ productId: 'tacita', from: 25, to: 30 }]);
    expect(C.rows[0]!.batch).toEqual({});
  });
  it('7.3a: one jar of cola loca at $38 adds to cost and the floor', () => {
    const C = calc(lines, defs, { ...o, suppliesCost: 38 });
    expect(C.cost).toBeCloseTo(185.2, 1);
    expect(C.profit).toBeCloseTo(889.8, 1);
    expect(Math.ceil(C.floor)).toBe(265);
  });
  it('batches are ignored outside orders', () => {
    expect(calc(lines, defs, { ...o, order: false }).rows[0]!.batch).toEqual({});
  });
});
