import { describe, expect, it } from 'vitest';
import { recalcRows, recalcStock } from '../src/recalc';

// docs/mejoras/ronda-7-ajuste.md §2.1. Existencias hoy: Aro 230 · Cadenita 120 · Arito 120 · Clavito 120.
// «Llavero con nombre» 1 Aro + 1 Cadenita + 1 Arito; «Llavero de taza» 2 Aro + 1 Cadenita + 1 Arito. #5: 20 y #7: 50; los dos descontaron solo Aro, 1 por pieza.
const stock = { aro: 230, cadenita: 120, arito: 120, clavito: 120 } as const;
const stockOf = (id: string) => stock[id as keyof typeof stock] ?? 0;
const lines = [
  { orderId: '5', itemId: '5a', supplyId: 'aro', should: 20, deducted: 20 },
  { orderId: '5', itemId: '5a', supplyId: 'cadenita', should: 20, deducted: 0 },
  { orderId: '5', itemId: '5a', supplyId: 'arito', should: 20, deducted: 0 },
  { orderId: '7', itemId: '7a', supplyId: 'aro', should: 100, deducted: 50 },
  { orderId: '7', itemId: '7a', supplyId: 'cadenita', should: 50, deducted: 0 },
  { orderId: '7', itemId: '7a', supplyId: 'arito', should: 50, deducted: 0 },
];
const after = (rows: ReturnType<typeof recalcRows>) => Object.fromEntries(recalcStock(rows, stockOf).map((s) => [s.supplyId, s.stockAfter]));

describe('case 2.1a · recalcular lo gastado', () => {
  const rows = recalcRows(lines);
  it('differences: #5 → Aro 0, Cadenita +20, Arito +20; #7 → +50 each; 5 movements (none for Aro of #5)', () => {
    expect(rows.map((r) => [r.orderId, r.supplyId, r.diff])).toEqual([['5', 'cadenita', 20], ['5', 'arito', 20], ['7', 'aro', 50], ['7', 'cadenita', 50], ['7', 'arito', 50]]);
    expect(rows.every((r) => r.movement?.kind === 'use')).toBe(true);
    expect(rows.map((r) => r.movement?.quantity)).toEqual([-20, -20, -50, -50, -50]);
  });
  it('stock: Aro 230 → 180 · Cadenita 120 → 50 · Arito 120 → 50 · Clavito untouched', () => {
    expect(after(rows)).toEqual({ aro: 180, cadenita: 50, arito: 50 });
    expect(recalcStock(rows, stockOf).find((s) => s.supplyId === 'cadenita')).toMatchObject({ stockBefore: 120, stockAfter: 50, deltaQty: -70, negative: false });
  });
});

describe('case 2.1b · once it matches there is nothing to do', () => {
  it('should = deducted everywhere → no rows', () => {
    expect(recalcRows(lines.map((l) => ({ ...l, deducted: l.should })))).toEqual([]);
  });
});

describe('case 2.1c · only the orders since 10 nov (the server filters them): #7 → Aro 180, Cadenita 70, Arito 70', () => {
  it('uses only the lines it is given', () => {
    expect(after(recalcRows(lines.filter((l) => l.orderId === '7')))).toEqual({ aro: 180, cadenita: 70, arito: 70 });
  });
});

describe('case 2.1d · Arito unchecked', () => {
  it('only the chosen supplies: Aro 180, Cadenita 50, Arito 120', () => {
    const rows = recalcRows(lines, { supplyIds: ['aro', 'cadenita'] });
    expect(after(rows)).toEqual({ aro: 180, cadenita: 50 });
    expect(stockOf('arito')).toBe(120);
  });
});

describe('case 2.1e · the recipe now spends less than what was taken', () => {
  it('#7 took 100 and should 50: an adjustment of +50 and Aro 230 → 280, marked as less than taken', () => {
    const rows = recalcRows([{ orderId: '7', itemId: '7a', supplyId: 'aro', should: 50, deducted: 100 }]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ diff: -50, movement: { kind: 'adjustment', quantity: 50 }, lessThanTaken: true });
    expect(after(rows)).toEqual({ aro: 280 });
  });
});

describe('negative stock and rounding', () => {
  it('a stock that would go below 0 is flagged, not blocked', () => {
    const s = recalcStock(recalcRows([{ orderId: '1', itemId: 'a', supplyId: 'x', should: 10, deducted: 0 }]), () => 4);
    expect(s[0]).toMatchObject({ stockAfter: -6, negative: true });
  });
  it('differences are kept to two decimals', () => {
    expect(recalcRows([{ orderId: '1', itemId: 'a', supplyId: 'x', should: 0.3, deducted: 0.1 + 0.2 }])).toEqual([]);
    expect(recalcRows([{ orderId: '1', itemId: 'a', supplyId: 'x', should: 0.3, deducted: 0.1 }])[0]?.diff).toBe(0.2);
  });
});
