// Ronda 12 (docs/mejoras/ronda-12.md §2–§4, docs/04 cases R1–R7): what enters Existencias keeps its real cost and leaves at the moving
// average, like the cost per gram of a filament; what is printed for an order keeps its own cost; the piece's reference cost; and the
// suggestion «Usar lo de la última placa». Shelves that only have movements from before this round read at the piece's cost, as always.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { costWithBatch } from '../src/batches';
import { costProduct, type CostSettings, type PrinterCost } from '../src/costs';
import { round2 } from '../src/money';
import { floorPrice, profitAt } from '../src/pricing';
import { assembledPieceCost, batchFromLastPlate, deliveryCostDelta, entryAverage, referenceCost, returnCost, stockCost, type StockCostMove } from '../src/stock-cost';

const SINGLE = 34; // the 4-colour keychain printed alone
const plate20: StockCostMove = { qty: 20, unitCost: 5 };
const alone: StockCostMove = { qty: 1, unitCost: 34 };
const sale = (n: number): StockCostMove => ({ qty: -n, unitCost: null });

describe('case R1: a plate of 20 at $5.00 into an empty shelf', () => {
  it('average $5.00, value $100.00; selling 1 costs $5.00 and earns $25.00', () => {
    const s = stockCost([plate20], SINGLE);
    expect([s.physical, round2(s.avg), round2(s.value)]).toEqual([20, 5, 100]);
    expect(round2(profitAt(30, s.avg, 0).profit)).toBe(25);
  });
});

describe('case R2: one printed alone at $34.00 joins the 20', () => {
  it('average (100 + 34) ÷ 21 = $6.38, value $134.00', () => {
    const s = stockCost([plate20, alone], SINGLE);
    expect([s.physical, round2(s.avg), round2(s.value)]).toEqual([21, 6.38, 134]);
    expect(entryAverage(20, 5, 1, 34)).toBeCloseTo(134 / 21, 10);
  });
  it('selling 1 at $30: cost $6.38, profit $23.62; 20 stay at $6.38 (leaving does not move the average)', () => {
    const before = stockCost([plate20, alone], SINGLE);
    expect(round2(profitAt(30, before.avg, 0).profit)).toBe(23.62);
    const after = stockCost([plate20, alone, sale(1)], SINGLE);
    expect([after.physical, round2(after.avg)]).toEqual([20, 6.38]);
    expect(after.avg).toBe(before.avg);
    expect(round2(after.value)).toBe(round2(20 * (134 / 21)));
  });
  it('each row shows what entered or left, how many there are and the average after it', () => {
    const s = stockCost([plate20, alone, sale(1)], SINGLE);
    expect(s.rows.map((r) => [r.qty, round2(r.unitCost), r.after, round2(r.avg)])).toEqual([[20, 5, 20, 5], [1, 34, 21, 6.38], [-1, 6.38, 20, 6.38]]);
  });
});

describe('case R3: the shelves that exist start at the cost they are sold at today', () => {
  it('5 from before at $34.00 → average $34.00; a plate of 20 at $5.00 → (170 + 100) ÷ 25 = $10.80', () => {
    const legacy: StockCostMove = { qty: 5, unitCost: null };
    const s0 = stockCost([legacy], SINGLE);
    expect([s0.physical, s0.avg, s0.usedFallback]).toEqual([5, 34, true]);
    expect(round2(stockCost([legacy, plate20], SINGLE).avg)).toBe(10.8);
  });
  it('a shelf with only movements from before reads exactly as before: pieces × the piece\'s cost, whatever happened', () => {
    const old: StockCostMove[] = [{ qty: 10, unitCost: null }, { qty: -3, unitCost: null }, { qty: 2, unitCost: null }, { qty: -9, unitCost: null }, { qty: 4, unitCost: null }];
    const s = stockCost(old, 7.33);
    expect([s.physical, s.avg, round2(s.value)]).toEqual([4, 7.33, round2(4 * 7.33)]);
  });
  it('without movements the average is the piece\'s cost and the value 0', () => {
    expect(stockCost([], 12.5)).toMatchObject({ physical: 0, avg: 12.5, value: 0, usedFallback: false });
  });
});

describe('case R4: what is printed for an order does not touch the average', () => {
  it('an order of 1 printed alone costs $34.00; its pieces pass through the shelf at the average and leave at it', () => {
    // markReady puts the printed piece on the shelf at the average (null = at the average) and delivering takes it out at the average.
    const s = stockCost([plate20, { qty: 1, unitCost: null }, { qty: -1, unitCost: null }], SINGLE);
    expect([s.physical, s.avg]).toEqual([20, 5]);
  });
});

describe('case R5: a sale from Existencias cancelled comes back at the cost it left at', () => {
  it('the average stays as it was', () => {
    const s0 = stockCost([plate20, alone], SINGLE);
    const left = s0.avg;
    const s = stockCost([plate20, alone, sale(1), { qty: 1, unitCost: returnCost([{ qty: -1, unitCost: left }]) }], SINGLE);
    expect(s.physical).toBe(21);
    expect(s.avg).toBeCloseTo(left, 9);
  });
  it('the cost it left at is the average of what left (weighted); unknown when some left before this round', () => {
    expect(returnCost([{ qty: -2, unitCost: 5 }, { qty: -1, unitCost: 8 }])).toBe(6);
    expect(returnCost([{ qty: -2, unitCost: 5 }, { qty: -1, unitCost: null }])).toBeNull();
    expect(returnCost([])).toBeNull();
  });
});

describe('the rules of the average (§2)', () => {
  it('when the pieces reach zero, the next one that enters with a cost sets the average', () => {
    const s = stockCost([plate20, sale(20), { qty: 3, unitCost: 9 }], SINGLE);
    expect([s.physical, s.avg, s.value]).toEqual([3, 9, 27]);
  });
  it('an entry at the average (an adjustment up) does not change it; at zero it enters at the last average', () => {
    expect(stockCost([plate20, alone, { qty: 4, unitCost: null }], SINGLE).avg).toBeCloseTo(134 / 21, 10);
    expect(stockCost([plate20, sale(20), { qty: 2, unitCost: null }], SINGLE)).toMatchObject({ physical: 2, avg: 5, value: 10 });
  });
  it('more left than there was (a ledger can go below zero): the pieces are 0 and the next cost sets the average', () => {
    const s = stockCost([{ qty: 2, unitCost: 5 }, sale(3), { qty: 4, unitCost: 7 }], SINGLE);
    expect([s.physical, s.avg]).toEqual([3, 7]);
  });
  it('value = pieces × average after any sequence; leaving never moves the average (property)', () => {
    const move = fc.oneof(
      fc.record({ qty: fc.integer({ min: 1, max: 40 }), unitCost: fc.option(fc.double({ min: 0.5, max: 60, noNaN: true }), { nil: null }) }),
      fc.record({ qty: fc.integer({ min: -40, max: -1 }), unitCost: fc.constant(null) }),
    );
    fc.assert(fc.property(fc.array(move, { maxLength: 30 }), fc.double({ min: 1, max: 50, noNaN: true }), (moves, fallback) => {
      const s = stockCost(moves, fallback);
      expect(s.value).toBeCloseTo(s.physical * s.avg, 6);
      expect(s.physical).toBe(Math.max(0, s.rows.at(-1)?.after ?? 0));
      s.rows.forEach((r, i) => { if (r.qty < 0) expect(r.avg).toBe(i ? s.rows[i - 1]!.avg : fallback); });
    }));
  });
});

describe('case R6: the piece\'s reference cost', () => {
  it('21 in Existencias at $6.38, price $30: profit $23.62, margin 78.7 %, floor (30 %) $9.11', () => {
    const r = referenceCost({ stock: { physical: 21, avg: 134 / 21 }, lastPlate: 5, single: SINGLE });
    expect(r.source).toBe('stock');
    const p = profitAt(30, r.cost, 0);
    expect([round2(p.profit), Math.round(p.marginPct * 10) / 10, round2(floorPrice(r.cost, 30))]).toEqual([23.62, 78.7, 9.11]);
    expect(round2(30 / r.cost)).toBe(4.7);
  });
  it('without Existencias and with the last plate at $5.00: profit $25.00', () => {
    const r = referenceCost({ stock: { physical: 0, avg: 6 }, lastPlate: 5, single: SINGLE });
    expect([r.source, round2(profitAt(30, r.cost, 0).profit)]).toEqual(['lastPlate', 25]);
  });
  it('a piece never printed: the cost of one, as today', () => {
    expect(referenceCost({ stock: null, lastPlate: null, single: SINGLE })).toEqual({ cost: SINGLE, source: 'single' });
  });
});

describe('case R7: «Usar lo de la última placa» for an order of 20', () => {
  const settings: CostSettings = { kwhPrice: 3, failurePct: 5, purgePct: 5 };
  const printer: PrinterCost = { costPesos: 3000, lifeHours: 1000, maintenancePerHour: 0, kw: 0.12 };
  const piece = { extras: 0.886, printer, filaments: [{ filamentId: 'negro', costPerGram: 0.32 }], supplies: [] };
  const last = { qty: 20, minutes: 180, grams: { negro: 200 } };
  it('the last plate (20 pieces, 3 h, 200 g) fills a batch of 20 with 3 h and 200 g', () => {
    expect(batchFromLastPlate(last, 20)).toEqual({ n: 20, minutes: 180, grams: { negro: 200 } });
    expect(batchFromLastPlate(last, 10)).toEqual({ n: 10, minutes: 90, grams: { negro: 100 } });
  });
  it('cost per piece $5.00 with ronda 5\'s formula: the same the plate gave each piece', () => {
    const cost = costWithBatch(piece, batchFromLastPlate(last, 20), [printer], settings).total;
    expect(round2(cost)).toBe(5);
    const plate = costProduct({ hours: 180 / 20 / 60, extras: 0.886, printer, filaments: [{ grams: 10, costPerGram: 0.32 }], supplies: [] }, [printer], settings).total;
    expect(cost).toBeCloseTo(plate, 10);
  });
  it('minutes are whole (the batch takes whole minutes); grams keep one decimal', () => {
    expect(batchFromLastPlate({ qty: 3, minutes: 100, grams: { a: 10 } }, 2)).toEqual({ n: 2, minutes: 67, grams: { a: 6.7 } });
  });
});

describe('pieces joined from parts enter with the sum of their parts', () => {
  it('parts (material, power and machine) plus what the piece adds once, with the failures reserve', () => {
    // 2 parts at $1.20 and $0.90, a $3.00 ring, 5 % failures: (1.20 + 0.90 + 3.00) ÷ 0.95
    expect(assembledPieceCost([1.2, 0.9], 3, 5)).toBeCloseTo(5.1 / 0.95, 10);
  });
});

describe('R8 · an order delivered after a plate at another cost (ronda 12 adjustment)', () => {
  it('its piece from Existencias moves from $6.51 to the $4.86 it leaves with; Existencias plus the sale is what was spent', () => {
    expect(deliveryCostDelta([{ n: 1, was: 6.51, now: 4.86 }], 1)).toBeCloseTo(-1.65, 10);
    expect(6.51 + deliveryCostDelta([{ n: 1, was: 6.51, now: 4.86 }], 1)).toBeCloseTo(4.86, 10);
    // 5 × $6.51 counted + 20 at $4.4515 = $121.58 spent; 24 left at $4.86 (25 × $4.86 = $121.58 minus the one delivered) + the sale at $4.86.
    const spent = 5 * 6.51 + 20 * 4.4515;
    const avg = spent / 25;
    expect(24 * avg + (6.51 + deliveryCostDelta([{ n: 1, was: 6.51, now: avg }], 1))).toBeCloseTo(spent, 10);
  });

  it('only the pieces from Existencias move; the printed ones keep their cost; nothing to move without quantity', () => {
    // 4 pieces, 2 from Existencias costed at $5.00 and leaving at $6.00: the unit cost goes up $0.50.
    expect(deliveryCostDelta([{ n: 2, was: 5, now: 6 }], 4)).toBeCloseTo(0.5, 10);
    expect(deliveryCostDelta([{ n: 0, was: 5, now: 6 }], 4)).toBe(0);
    expect(deliveryCostDelta([{ n: 2, was: 5, now: 6 }], 0)).toBe(0);
    expect(deliveryCostDelta([], 3)).toBe(0);
  });
});
