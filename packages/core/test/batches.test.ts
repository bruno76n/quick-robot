import { describe, expect, it } from 'vitest';
import { blendedPieceCost, costWithBatch, pruneBatches, validateBatch, type BatchPieceInput } from '../src/batches';
import { activeBatch, itemHours, itemMaterial, type LineItemData, type PrintBatch } from '../src/line-items';
import { orderCost, orderProfit, orderTotal, orderSuppliesCost } from '../src/orders';
import { costProduct } from '../src/costs';
import { floorPrice, setCost } from '../src/pricing';

// docs/04 §2 (ronda 5): kWh $3, purga 5 %, fallos 5 %; Bambu Lab A1 mini → máquina $1.80/h, 0.08 kW.
const settings = { kwhPrice: 3, purgePct: 5, failurePct: 5 };
const printer = { costPesos: 5600, lifeHours: 4000, maintenancePerHour: 0.4, kw: 0.08 };
const white = 0.38;
const red = 0.37;
const tacita: BatchPieceInput = { extras: 0.8, printer, filaments: [{ filamentId: 'w', costPerGram: white }, { filamentId: 'r', costPerGram: red }], supplies: [] };
const tacitaOne = costProduct({ hours: 51 / 60, extras: 0.8, printer, filaments: [{ grams: 8.6, costPerGram: white }, { grams: 1.2, costPerGram: red }], supplies: [] }, [printer], settings);
const llaveroCost = costProduct({ hours: 18 / 60, extras: 0.8, printer, filaments: [{ grams: 6, costPerGram: red }], supplies: [] }, [printer], settings).total;
const batch25: PrintBatch = { productId: 'tacita', n: 25, minutes: 381, grams: { w: 207, r: 24 } };

describe('case 2.1 · cost of a piece with a batch', () => {
  it('2.1a no batch: M 3.8976 · L 0.2040 · Q 1.5300 · sub 6.4316 · cost 6.77011', () => {
    expect(tacitaOne.M).toBeCloseTo(3.8976, 4);
    expect(tacitaOne.L).toBeCloseTo(0.204, 4);
    expect(tacitaOne.Q).toBeCloseTo(1.53, 4);
    expect(tacitaOne.sub).toBeCloseTo(6.4316, 4);
    expect(tacitaOne.total).toBeCloseTo(6.77011, 5);
  });
  it('2.1b batch of 25: M 3.67668 · L 0.06096 · Q 0.45720 · sub 4.99484 · cost 5.25773; 25 cost 131.44 (169.25 with the piece)', () => {
    const c = costWithBatch(tacita, batch25, [printer], settings);
    expect(c.M).toBeCloseTo(3.67668, 5);
    expect(c.L).toBeCloseTo(0.06096, 5);
    expect(c.Q).toBeCloseTo(0.4572, 5);
    expect(c.sub).toBeCloseTo(4.99484, 5);
    expect(c.total).toBeCloseTo(5.25773, 5);
    expect(25 * c.total).toBeCloseTo(131.44, 2);
    expect(25 * tacitaOne.total).toBeCloseTo(169.25, 2);
    expect(25 * (c.L + c.Q)).toBeCloseTo(12.95, 2);
    expect(25 * (tacitaOne.L + tacitaOne.Q)).toBeCloseTo(43.35, 2);
    expect(25 * 35 - 25 * c.total).toBeCloseTo(743.56, 2);
    expect(25 * 35 - 25 * tacitaOne.total).toBeCloseTo(705.75, 2);
  });
  it('2.1c a batch of one piece equals the piece', () => {
    const c = costWithBatch(tacita, { n: 1, minutes: 51, grams: { w: 8.6, r: 1.2 } }, [printer], settings);
    expect(c.total).toBeCloseTo(6.77011, 5);
  });
  it('zero grams of a color is valid: that color did not enter the plate', () => {
    const c = costWithBatch(tacita, { n: 25, minutes: 381, grams: { w: 207, r: 0 } }, [printer], settings);
    expect(c.M).toBeCloseTo((8.28 * white) * 1.05, 5);
  });
});

describe('case 2.3 · cost of the item', () => {
  const withBatch = costWithBatch(tacita, batch25, [printer], settings).total;
  it('2.3a 25 tacitas, 5 from the shelf, batch of 20: batch cost 5.23961, each 5.54571, item 138.64', () => {
    const b20 = costWithBatch(tacita, { n: 20, minutes: 304, grams: { w: 165, r: 19 } }, [printer], settings).total;
    expect(b20).toBeCloseTo(5.23961, 5);
    const each = blendedPieceCost(25, 20, tacitaOne.total, b20);
    expect(each).toBeCloseTo(5.54571, 5);
    expect(25 * each).toBeCloseTo(138.64, 2);
  });
  it('2.3b set: tacita with batch of 10 (5.47695) + llavero 3.94 = 9.41695; without batch 10.71011', () => {
    const b10 = costWithBatch(tacita, { n: 10, minutes: 195, grams: { w: 84, r: 10 } }, [printer], settings).total;
    expect(b10).toBeCloseTo(5.47695, 5);
    expect(llaveroCost).toBeCloseTo(3.94, 2);
    const parts = (c: number) => [{ productId: 't', qty: 1, listPrice: 50, cost: c }, { productId: 'l', qty: 1, listPrice: 50, cost: 3.94 }];
    expect(setCost(parts(blendedPieceCost(10, 10, tacitaOne.total, b10)), 0)).toBeCloseTo(9.41695, 4);
    expect(setCost(parts(tacitaOne.total), 0)).toBeCloseTo(10.71011, 4);
  });
  it('2.3c order #9: 25 tacitas with the batch at $35 + 4 llaveros at $50 (1 from the shelf) → cost 147.20, profit 927.80, floor $211 (without batch $265)', () => {
    const items: LineItemData[] = [
      { kind: 'piece', productId: 'tacita', name: 'Tacita', qty: 25, price: 35, list: 50, cost: withBatch, printBatches: [batch25] },
      { kind: 'piece', productId: 'llavero', name: 'Llavero', qty: 4, price: 50, list: 50, cost: 3.94, fromStock: { llavero: 1 } },
    ];
    const o = { status: 'accepted' as const, items, commissionPct: 0, payments: [] };
    expect(orderCost(o)).toBeCloseTo(147.2, 1);
    expect(orderTotal(o)).toBe(1075);
    expect(orderProfit(o)).toBeCloseTo(927.8, 1);
    expect(Math.ceil(floorPrice(orderCost(o), 30))).toBe(211);
    const sin = { ...o, items: [{ ...items[0]!, cost: tacitaOne.total }, items[1]!] };
    expect(Math.ceil(floorPrice(orderCost(sin), 30))).toBe(265);
  });
});

describe('case 2.4 · time and material of what is printed', () => {
  const hoursOf = (id: string) => (id === 'tacita' ? 51 / 60 : 18 / 60);
  const filsOf = (id: string) => (id === 'tacita' ? [{ filamentId: 'w', grams: 8.6 }, { filamentId: 'r', grams: 1.2 }] : [{ filamentId: 'r', grams: 6 }]);
  const items: LineItemData[] = [
    { kind: 'piece', productId: 'tacita', name: 'Tacita', qty: 25, price: 35, list: 50, cost: 5.25773, printBatches: [batch25] },
    { kind: 'piece', productId: 'llavero', name: 'Llavero', qty: 4, price: 50, list: 50, cost: 3.94, fromStock: { llavero: 1 } },
  ];
  it('2.4a 435 min and, with 5 % purge, white 217.35 g and red 44.1 g', () => {
    const hours = items.reduce((a, it) => a + itemHours(it, hoursOf), 0);
    expect(hours * 60).toBeCloseTo(435, 6);
    const mat: Record<string, number> = {};
    for (const it of items) for (const [k, g] of Object.entries(itemMaterial(it, filsOf))) mat[k] = (mat[k] ?? 0) + g;
    expect(mat.w! * 1.05).toBeCloseTo(217.35, 6);
    expect(mat.r! * 1.05).toBeCloseTo(44.1, 6);
  });
  it('without a batch the item is calculated exactly as before', () => {
    const { printBatches: _drop, ...it } = items[0]!;
    expect(itemHours(it, hoursOf)).toBeCloseTo(25 * 0.85, 10);
    expect(itemMaterial(it, filsOf)).toEqual({ w: 8.6 * 25, r: 1.2 * 25 });
  });
  it('a batch whose n no longer matches is ignored', () => {
    const it: LineItemData = { ...items[0]!, fromStock: { tacita: 5 } };
    expect(activeBatch(it, 'tacita')).toBeUndefined();
    expect(itemHours(it, hoursOf)).toBeCloseTo(20 * 0.85, 10);
  });
});

describe('§2.5 · when a batch is dropped', () => {
  const item: LineItemData = { kind: 'piece', productId: 'tacita', name: 'T', qty: 25, price: 35, list: 50, cost: 5, printBatches: [batch25] };
  it('keeps it when n matches', () => expect(pruneBatches(item)).toEqual({ batches: [batch25], discarded: [] }));
  it('drops it with a notice when the printed pieces change', () => {
    expect(pruneBatches({ ...item, qty: 30 })).toEqual({ batches: [], discarded: [{ productId: 'tacita', from: 25, to: 30 }] });
    expect(pruneBatches({ ...item, fromStock: { tacita: 5 } }).discarded).toEqual([{ productId: 'tacita', from: 25, to: 20 }]);
  });
  it('drops it silently when nothing is printed any more', () => {
    expect(pruneBatches({ ...item, fromStock: { tacita: 25 } })).toEqual({ batches: [], discarded: [] });
  });
});

describe('BATCH_INVALID fields', () => {
  const toPrint = { tacita: 25 };
  const fils = () => ['w', 'r'];
  const ok = { productId: 'tacita', minutes: 381, grams: { w: 207, r: 24 } };
  it('accepts a good one and zero grams', () => {
    expect(validateBatch(ok, toPrint, fils)).toBeNull();
    expect(validateBatch({ ...ok, grams: { w: 0 } }, toPrint, fils)).toBeNull();
  });
  it.each([
    ['minutes', { ...ok, minutes: 0 }],
    ['minutes', { ...ok, minutes: 100_001 }],
    ['minutes', { ...ok, minutes: 30.5 }],
    ['grams', { ...ok, grams: { w: -1 } }],
    ['grams', { ...ok, grams: { w: 100_001 } }],
    ['filament', { ...ok, grams: { x: 3 } }],
    ['piece', { ...ok, productId: 'otra' }],
  ])('%s', (field, b) => expect(validateBatch(b, toPrint, fils)?.field).toBe(field));
});

describe('case 7.3 · supplies of the order (cola loca $38, 1 or 2.5 frascos)', () => {
  const base = { status: 'accepted' as const, commissionPct: 0, payments: [], items: [
    { kind: 'piece' as const, productId: 'tacita', name: 'Tacita', qty: 25, price: 35, list: 50, cost: 5.25773 },
    { kind: 'piece' as const, productId: 'llavero', name: 'Llavero', qty: 4, price: 50, list: 50, cost: 3.94 },
  ] };
  it('7.3a 1 frasco: cost 185.2032 · profit 889.7968 · floor $265', () => {
    const o = { ...base, supplies: [{ quantity: 1, unitCost: 38 }] };
    expect(orderCost(o)).toBeCloseTo(185.2032, 3);
    expect(orderProfit(o)).toBeCloseTo(889.797, 2);
    expect(Math.ceil(floorPrice(orderCost(o), 30))).toBe(265);
  });
  it('7.3b 2.5 frascos: $95 · cost 242.2032 · profit 832.7968 · floor $347', () => {
    const o = { ...base, supplies: [{ quantity: 2.5, unitCost: 38 }] };
    expect(orderSuppliesCost(o)).toBe(95);
    expect(orderCost(o)).toBeCloseTo(242.203, 2);
    expect(orderProfit(o)).toBeCloseTo(832.797, 2);
    expect(Math.ceil(floorPrice(orderCost(o), 30))).toBe(347);
  });
  it('without supplies nothing changes', () => expect(orderCost(base)).toBe(orderCost({ ...base, supplies: [] })));
});
