// Ronda 12 §3, case R6: the piece's profit, margin and floor use the reference cost (Existencias → last plate → one alone).
import type { RealCostView } from '@app/contract';
import { describe, expect, it } from 'vitest';
import { pieceReference } from './costing';

const real = (r: Partial<RealCostView>): RealCostView => ({ stock: null, lastPlate: null, singleCents: 3400, refCostCents: 3400, source: 'single', ...r });
const plate = { on: '2026-12-12', qty: 20, minutes: 9, grams: 10, costCents: 500 };

describe('pieceReference (case R6)', () => {
  it('21 in Existencias at $6.38 and a price of $30: profit $23.62, margin 78.7 %, floor $9.11', () => {
    const r = pieceReference(real({ stock: { pieces: 21, avgCents: 638 }, lastPlate: plate }), 34, 30);
    expect(r.real).toBe(true);
    expect(r.cost).toBeCloseTo(6.38, 2);
    expect(30 - r.cost).toBeCloseTo(23.62, 2);
    expect(Math.round(((30 - r.cost) / 30) * 1000) / 10).toBe(78.7);
    expect(Math.round(r.floor * 100) / 100).toBe(9.11);
    expect(30 >= r.floor).toBe(true);
  });
  it('without Existencias, the last plate at $5.00: profit $25.00', () => {
    const r = pieceReference(real({ lastPlate: plate }), 34, 30);
    expect(r.cost).toBe(5);
    expect(30 - r.cost).toBe(25);
  });
  it('a piece never printed (or without data from the server): everything as today', () => {
    expect(pieceReference(undefined, 34, 30)).toEqual({ cost: 34, real: false, floor: pieceReference(real({}), 34, 30).floor });
    expect(pieceReference(real({}), 34, 30).real).toBe(false);
  });
  it('pieces from before (the average is the piece cost) say nothing and keep the live cost', () => {
    const r = pieceReference(real({ stock: { pieces: 4, avgCents: 3400 } }), 34.004, 30);
    expect(r).toMatchObject({ cost: 34.004, real: false });
  });
});
