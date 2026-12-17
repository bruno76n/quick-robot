// Ronda 10 «producir y vender» (docs/mejoras/ronda-10.md §2–§3, docs/04 cases P1–P5, O1–O2): preparation, colour times and parts, the split
// of a plate, parts that join into complete pieces, and options when selling.
import { describe, expect, it } from 'vitest';
import { costProduct } from '../src/costs';
import {
  allColoursTimed, assembleParts, canPrintInParts, costHours, hoursPerPieceOf, partMinutes, perPieceFromColours, pieceMinutes, plateAdjustment, remainingLots,
  runMinutes, splitExact, splitFailed, splitPlate, type PlateRowInput,
} from '../src/plates';
import { cheapestOptionsCost, chosenOptions, optionRange, optionsProblem, optionSupplyUse, withOptions, type OptionGroup } from '../src/options';

const sum = (xs: readonly number[]) => Math.round(xs.reduce((a, b) => a + b, 0) * 1000) / 1000;

describe('case P1: preparation once, time per piece each', () => {
  it('Tacita llavero: prep 8, 43 per piece → 51 alone; 25 in an order 1,083 min (43.32 per piece)', () => {
    expect(pieceMinutes(8, 43)).toBe(51);
    expect(runMinutes(8, 43, 25)).toBe(1083);
    expect(runMinutes(8, 43, 25) / 25).toBeCloseTo(43.32, 10);
    expect(25 * 51).toBe(1275); // before
    expect(runMinutes(8, 43, 0)).toBe(0);
  });
  it('a piece with preparation 0 gives the same as before', () => {
    expect(pieceMinutes(0, 51)).toBe(51);
    expect(runMinutes(0, 51, 25)).toBe(1275);
    expect(costHours(0.85, 0)).toBe(0.85);
    expect(costHours(0.85, null)).toBe(0.85);
    expect(hoursPerPieceOf(0.85, 0, 25)).toBe(0.85);
    expect(hoursPerPieceOf(43 / 60, 8, 25) * 60).toBeCloseTo(43.32, 10);
    expect(costHours(43 / 60, 8) * 60).toBeCloseTo(51, 10);
  });
  it('the list cost of a piece uses prep + time per piece (prep 0 → the cost of before)', () => {
    const s = { kwhPrice: 3, failurePct: 5, purgePct: 5 };
    const printer = { costPesos: 6000, lifeHours: 3000, maintenancePerHour: 0.5, kw: 0.15 };
    const base = { extras: 2, printer, filaments: [{ grams: 50, costPerGram: 0.5 }], supplies: [] };
    expect(costProduct({ ...base, hours: costHours(2, 0) }, [], s).total).toBeCloseTo(35.9474, 4); // case 2.1
    expect(costProduct({ ...base, hours: costHours(2, 6) }, [], s).Q).toBeCloseTo(2.1 * 2.5, 10);
  });
});

describe('case P5: colour times and parts', () => {
  const mono = [{ grams: 22, minutes: 35 }, { grams: 4, minutes: 12 }];
  it('Mono de nieve: 35 + 12 → 47 per piece; alone 55 with prep 8', () => {
    expect(allColoursTimed(mono)).toBe(true);
    expect(perPieceFromColours(mono, 99)).toBe(47);
    expect(pieceMinutes(8, perPieceFromColours(mono, 99))).toBe(55);
    expect(partMinutes(mono, 47)).toEqual([35, 12]);
  });
  it('without colour times the typed 47 is spread by grams: white 39.8, black 7.2', () => {
    const noTimes = [{ grams: 22 }, { grams: 4, minutes: null }];
    expect(allColoursTimed(noTimes)).toBe(false);
    expect(perPieceFromColours(noTimes, 47)).toBe(47);
    const [w, b] = partMinutes(noTimes, 47);
    expect(Math.round(w! * 10) / 10).toBe(39.8);
    expect(Math.round(b! * 10) / 10).toBe(7.2);
    expect(w! + b!).toBeCloseTo(47, 10);
    expect(partMinutes([{ grams: 22, minutes: 35 }, { grams: 4 }], 47).map((x) => Math.round(x * 10) / 10)).toEqual([39.8, 7.2]); // one missing → by grams
  });
  it('parts only for two or more filaments', () => {
    expect(canPrintInParts(mono)).toBe(true);
    expect(canPrintInParts([{ grams: 9 }])).toBe(false);
  });
});

// Case P2: black plate in the Bambu Lab P1S.
const P2: PlateRowInput[] = [
  { qty: 4, minutes: 12, prepMinutes: 8, grams: { negro: 4 } }, // Mono de nieve, black part
  { qty: 5, minutes: 25, prepMinutes: 6, grams: { negro: 9 } }, // Llavero con switch
  { qty: 1, minutes: 150, prepMinutes: 0, grams: { negro: 45 } }, // Servilletero con logo
];

describe('case P2: the split of a plate', () => {
  const s = splitPlate(P2);
  it('printing 323 min, prep 8, computed 331 min (5 h 31 min) and 106 g', () => {
    expect(s.printing).toBe(323);
    expect(s.prep).toBe(8);
    expect(s.computed).toBe(331);
    expect(s.total).toBe(331);
    expect(s.gramsComputed).toEqual({ negro: 106 });
    expect(s.k).toBe(1);
  });
  it('each mono 12.30 min, each llavero 25.62, the servilletero 153.72', () => {
    expect(Math.round((s.exact[0]!.minutes / 4) * 100) / 100).toBe(12.3);
    expect(Math.round((s.exact[1]!.minutes / 5) * 100) / 100).toBe(25.62);
    expect(Math.round(s.exact[2]!.minutes * 100) / 100).toBe(153.72);
    expect(s.rows.map((r) => r.minutes)).toEqual([49.19, 128.1, 153.71]); // saved: the remainder goes to the largest row
    expect(s.rows.map((r) => r.grams.negro)).toEqual([16, 45, 45]);
  });
  it('what is spread adds up exactly to the total, minutes and grams', () => {
    expect(sum(s.rows.map((r) => r.minutes))).toBe(331);
    expect(sum(s.rows.map((r) => r.grams.negro!))).toBe(106);
  });
});

describe('case P3: the slicer says 5 h 10 min and 100 g', () => {
  const s = splitPlate(P2, { minutes: 310, grams: { negro: 100 } });
  it('k = 302 ÷ 323; each mono 11.52 min and 3.77 g', () => {
    expect(s.k).toBeCloseTo(302 / 323, 12);
    expect(Math.round((s.exact[0]!.minutes / 4) * 100) / 100).toBe(11.52);
    expect(Math.round((s.exact[0]!.grams.negro! / 4) * 100) / 100).toBe(3.77);
  });
  it('adds up exactly to the real totals; the adjustment line says how much', () => {
    expect(sum(s.rows.map((r) => r.minutes))).toBe(310);
    expect(sum(s.rows.map((r) => r.grams.negro!))).toBe(100);
    expect(plateAdjustment(s)).toEqual({ timePct: -6, gramsPct: -6 });
  });
  it('a real total at or below the preparation scales everything', () => {
    const t = splitPlate(P2, { minutes: 5 });
    expect(sum(t.rows.map((r) => r.minutes))).toBe(5);
    expect(t.rows.every((r) => r.minutes >= 0)).toBe(true);
  });
  it('one row is the print of before: its time and grams', () => {
    const one = splitPlate([{ qty: 3, minutes: 51, prepMinutes: 0, grams: { b: 8.6, r: 1.2 } }]);
    expect(one.rows[0]).toEqual({ minutes: 153, grams: { b: 25.8, r: 3.6 } });
    expect(one.exact[0]!.minutes).toBe(153);
  });
  it('rows without time share the preparation by quantity; rows with 0 pieces get nothing', () => {
    const t = splitPlate([{ qty: 2, minutes: 0, prepMinutes: 10, grams: {} }, { qty: 0, minutes: 30, prepMinutes: 40, grams: { x: 5 } }]);
    expect(t.prep).toBe(10);
    expect(t.rows.map((r) => r.minutes)).toEqual([10, 0]);
    expect(t.rows[1]!.grams).toEqual({});
  });
});

describe('rounding of the split (ronda-10.md §11-2)', () => {
  it('splitExact keeps the sum and gives the remainder to the largest', () => {
    expect(splitExact(10, [1, 1, 1], 0.01)).toEqual([3.34, 3.33, 3.33]);
    expect(sum(splitExact(10, [1, 1, 1], 0.01))).toBe(10);
    expect(splitExact(100, [16, 45, 45], 0.1)).toEqual([15.1, 42.4, 42.5]);
    expect(sum(splitExact(100, [16, 45, 45], 0.1))).toBe(100);
    expect(splitExact(7, [0, 0], 0.1)).toEqual([3.5, 3.5]);
  });
  it('failed pieces of a row take their share and the good ones the rest', () => {
    const r = splitFailed({ minutes: 128.1, grams: { negro: 45 } }, 5, 2);
    expect(r.fail).toEqual({ qty: 2, minutes: 51.24, grams: { negro: 18 } });
    expect(r.ok).toEqual({ qty: 3, minutes: 76.86, grams: { negro: 27 } });
    expect(splitFailed({ minutes: 10, grams: {} }, 2, 9).fail.qty).toBe(2);
  });
});

describe('case P4: parts join into complete pieces', () => {
  const white = { slot: 0, filamentId: 'blanco', on: '2026-12-15' };
  const black = { slot: 1, filamentId: 'negro', on: '2026-12-16' };
  it('4 white (15 dic) + 4 black → 4 monos with the cost of their white + black part', () => {
    const a = assembleParts(2, [{ ...white, qty: 4, unitCost: 9.5 }, { ...black, qty: 4, unitCost: 1.8 }]);
    expect(a.complete).toBe(4);
    expect(a.pieces.map((p) => Math.round(p.cost * 100) / 100)).toEqual([11.3, 11.3, 11.3, 11.3]);
    expect(a.left).toEqual({ 0: 0, 1: 0 });
  });
  it('6 white and 4 black → 4 complete and 2 white waiting; the oldest go first', () => {
    const a = assembleParts(2, [{ ...white, on: '2026-12-15', qty: 4, unitCost: 9, ref: 'w1' }, { ...white, on: '2026-12-16', qty: 2, unitCost: 10, ref: 'w2' }, { ...black, qty: 4, unitCost: 2, ref: 'b1' }]);
    expect(a.complete).toBe(4);
    expect(a.left).toEqual({ 0: 2, 1: 0 });
    expect(a.taken).toEqual(expect.arrayContaining([{ slot: 0, ref: 'w1', filamentId: 'blanco', qty: 4, cost: 36 }, { slot: 1, ref: 'b1', filamentId: 'negro', qty: 4, cost: 8 }]));
  });
  it('a missing part joins nothing; a part in another filament gives that combination', () => {
    expect(assembleParts(2, [{ ...white, qty: 3, unitCost: 1 }]).complete).toBe(0);
    const a = assembleParts(2, [{ ...white, filamentId: 'petg', qty: 1, unitCost: 1 }, { ...black, qty: 1, unitCost: 1 }]);
    expect(a.pieces[0]!.filaments).toEqual([{ slot: 0, filamentId: 'petg' }, { slot: 1, filamentId: 'negro' }]);
  });
  it('what is left of a FIFO ledger of parts', () => {
    const lots = remainingLots([
      { slot: 0, filamentId: 'blanco', qty: 4, unitCost: 9, on: '2026-12-15', ref: 'w1' },
      { slot: 0, filamentId: 'blanco', qty: 2, unitCost: 10, on: '2026-12-16', ref: 'w2' },
      { slot: 0, filamentId: 'blanco', qty: -5, unitCost: 0, on: '2026-12-17' },
    ]);
    expect(lots).toEqual([{ slot: 0, filamentId: 'blanco', qty: 1, unitCost: 10, on: '2026-12-16', ref: 'w2' }]);
  });
});

// Case O1: Llavero con switch, cost $13.83, price $120; Correa: negra $4 (+$0), roja $4 (+$0), de piel $12 (+$20).
const CORREA: OptionGroup = {
  id: 'correa', name: 'Correa', required: true, options: [
    { id: 'negra', name: 'Negra', supplyId: 's-negra', cost: 4, priceDelta: 0 },
    { id: 'roja', name: 'Roja', supplyId: 's-roja', cost: 4, priceDelta: 0 },
    { id: 'piel', name: 'De piel', supplyId: 's-piel', cost: 12, priceDelta: 20 },
  ],
};
const free = (s: string) => ({ 's-negra': 8, 's-roja': 3, 's-piel': 5 })[s] ?? 0;
const LLAVERO = { price: 120, list: 120, cost: 13.83 };

describe('case O1: selling 6 with a black strap and 4 with a leather one', () => {
  it('total $1,280.00, cost $210.30, profit $1,069.70', () => {
    const lines = [{ qty: 6, optionIds: ['negra'] }, { qty: 4, optionIds: ['piel'] }];
    expect(optionsProblem([CORREA], lines, free)).toBeNull();
    const priced = lines.map((l) => ({ qty: l.qty, ...withOptions(LLAVERO, chosenOptions([CORREA], l.optionIds)) }));
    const total = priced.reduce((a, l) => a + l.qty * l.price, 0);
    const cost = priced.reduce((a, l) => a + l.qty * l.cost, 0);
    expect(total).toBe(1280);
    expect(Math.round(cost * 100) / 100).toBe(210.3);
    expect(Math.round((total - cost) * 100) / 100).toBe(1069.7);
    expect(priced[1]).toMatchObject({ price: 140, list: 140, optionsCost: 12, optionsDelta: 20 });
  });
  it('uses 6 black and 4 leather straps (8 → 2, 5 → 1)', () => {
    expect(optionSupplyUse(chosenOptions([CORREA], ['negra']), 6)).toEqual([{ supplyId: 's-negra', qty: 6 }]);
    expect(optionSupplyUse(chosenOptions([CORREA], ['piel']), 4)).toEqual([{ supplyId: 's-piel', qty: 4 }]);
    expect(optionSupplyUse([{ supplyId: null }], 4)).toEqual([]);
  });
  it('the piece page: «Más la correa: de $4.00 a $12.00», profit $102.17 to $114.17', () => {
    const r = optionRange([CORREA]);
    expect(r).toMatchObject({ minCost: 4, maxCost: 12, minGain: -4, maxGain: 8 });
    expect(Math.round((120 - 13.83 + r.minGain) * 100) / 100).toBe(102.17);
    expect(Math.round((120 - 13.83 + r.maxGain) * 100) / 100).toBe(114.17);
    expect(cheapestOptionsCost([CORREA])).toBe(4);
    expect(cheapestOptionsCost([])).toBe(0);
    expect(cheapestOptionsCost([{ ...CORREA, required: false }])).toBe(0);
  });
});

describe('case O2: there are 3 red straps', () => {
  it('a line of 4 red cannot be saved', () => {
    expect(optionsProblem([CORREA], [{ qty: 4, optionIds: ['roja'] }], free)).toEqual({ code: 'OPTION_OUT_OF_STOCK', optionId: 'roja', option: 'Roja', supplyId: 's-roja', available: 3, needed: 4 });
    expect(optionsProblem([CORREA], [{ qty: 3, optionIds: ['roja'] }], free)).toBeNull();
    expect(optionsProblem([CORREA], [{ qty: 2, optionIds: ['roja'] }, { qty: 2, optionIds: ['roja'] }], free)?.code).toBe('OPTION_OUT_OF_STOCK');
    expect(optionsProblem([CORREA], [{ qty: 2, optionIds: ['roja'] }], free, { 's-roja': 2 })?.code).toBe('OPTION_OUT_OF_STOCK');
  });
  it('a required group without a choice, an option of another piece or two of the same group', () => {
    expect(optionsProblem([CORREA], [{ qty: 1, optionIds: [] }], free)).toEqual({ code: 'OPTION_REQUIRED', groupId: 'correa', group: 'Correa' });
    expect(optionsProblem([{ ...CORREA, required: false }], [{ qty: 1, optionIds: [] }], free)).toBeNull();
    expect(optionsProblem([CORREA], [{ qty: 1, optionIds: ['otra'] }], free)).toEqual({ code: 'OPTION_INVALID', optionId: 'otra' });
    expect(optionsProblem([CORREA], [{ qty: 1, optionIds: ['negra', 'roja'] }], free)).toEqual({ code: 'OPTION_INVALID', optionId: 'roja' });
    expect(optionsProblem([], [{ qty: 1, optionIds: [] }], free)).toBeNull(); // a piece without options sells as before
  });
});

describe('itemHours with preparation (case P1)', () => {
  it('25 tacitas for an order take 8 + 25 × 43 = 1,083 min; without preparation, as before', async () => {
    const { itemHours } = await import('../src/line-items');
    const it = { kind: 'piece' as const, productId: 't', name: 'Tacita', qty: 25, price: 0, list: 0, cost: 0, parts: [] };
    expect(itemHours(it, () => 43 / 60, () => 8) * 60).toBeCloseTo(1083, 9);
    expect(itemHours(it, () => 43 / 60) * 60).toBeCloseTo(1075, 9);
    expect(itemHours({ ...it, fromStock: { t: 25 } }, () => 43 / 60, () => 8)).toBe(0);
  });
});
