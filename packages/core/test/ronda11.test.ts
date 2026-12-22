// Ronda 11 (docs/mejoras/ronda-11.md §2–§4, docs/04 cases M1, M2, L1, L2 and C1): options that are products of Existencias, groups where
// several are chosen, and «Varios colores» in a row of the plate. What existed before (ronda 10's groups and options) reads the same.
import { describe, expect, it } from 'vitest';
import { filKeyOf, stockKey } from '../src/fil-swap';
import { itemToPrint, type LineItemData } from '../src/line-items';
import { round2 } from '../src/money';
import {
  chosenOptions, groupRange, MAX_PICK_COUNT, optionCycle, optionKind, optionProductUse, optionRange, optionsProblem, optionSupplyUse, picksOf, usedInOptions,
  withOptions, type OptionGroup,
} from '../src/options';
import { colourRows, rowGrams, splitPlate } from '../src/plates';
import { reserveForOrder } from '../src/stock';

const noLimit = () => Number.POSITIVE_INFINITY;

// ---------- The doll with or without its base (cases M1 and M2) ----------
const MUNECO = 'muneco', BASE = 'base';
const base: OptionGroup = { id: 'g-base', name: 'Base', required: false, options: [{ id: 'con-base', name: 'Con base', kind: 'product', productId: BASE, filKey: '', units: 1, cost: 6, priceDelta: 20 }] };
const muneco = { price: 80, list: 80, cost: 18 };

describe('case M1: 7 dolls with base and 3 without', () => {
  it('total $940.00, cost $222.00, profit $718.00', () => {
    const withBase = withOptions(muneco, chosenOptions([base], ['con-base']));
    const without = withOptions(muneco, chosenOptions([base], []));
    expect([withBase.price, withBase.cost, without.price, without.cost]).toEqual([100, 24, 80, 18]);
    const total = 7 * withBase.price + 3 * without.price;
    const cost = 7 * withBase.cost + 3 * without.cost;
    expect([round2(total), round2(cost), round2(total - cost)]).toEqual([940, 222, 718]);
  });

  it('7 bases leave Existencias as options (10 → 3), once, from the base\'s own shelf', () => {
    const use = optionProductUse(chosenOptions([base], ['con-base']), 7);
    expect(use).toEqual([{ productId: BASE, filKey: '', key: BASE, qty: 7 }]);
    expect(10 - use[0]!.qty).toBe(3);
    expect(optionSupplyUse(chosenOptions([base], ['con-base']), 7)).toEqual([]); // a product is not a supply
  });

  it('Reportes: 0 bases sold, 7 used in options', () => {
    const items = [
      { qty: 7, options: [{ kind: 'product' as const, productId: BASE, count: 1, units: 1 }] },
      { qty: 3, options: null },
    ];
    expect(usedInOptions(items)).toEqual({ [BASE]: 7 });
    expect(usedInOptions([{ qty: 2, options: [{ supplyId: 'correa', count: 1 }] }])).toEqual({}); // supplies are not pieces
  });

  it('the piece page: profit $62.00, with base $76.00; cost $18.00, with base $24.00', () => {
    const r = optionRange([base]);
    expect([r.minCost, r.maxCost]).toEqual([0, 6]);
    expect([80 - 18 + r.minGain, 80 - 18 + r.maxGain]).toEqual([62, 76]);
  });
});

describe('case M2: there are 3 bases', () => {
  it('selling 4 with base cannot be saved («Solo hay 3 bases»)', () => {
    const p = optionsProblem([base], [{ qty: 4, optionIds: ['con-base'] }], noLimit, {}, (key) => (key === BASE ? 3 : 0));
    expect(p).toEqual({ code: 'OPTION_OUT_OF_STOCK', optionId: 'con-base', option: 'Con base', productId: BASE, filKey: '', available: 3, needed: 4 });
    expect(optionsProblem([base], [{ qty: 3, optionIds: ['con-base'] }], noLimit, {}, () => 3)).toBeNull();
    // Two lines of the same sale add up; what another line already takes counts too.
    expect(optionsProblem([base], [{ qty: 2, optionIds: ['con-base'] }, { qty: 2, optionIds: ['con-base'] }], noLimit, {}, () => 3)?.code).toBe('OPTION_OUT_OF_STOCK');
    expect(optionsProblem([base], [{ qty: 2, optionIds: ['con-base'] }], noLimit, { [BASE]: 2 }, () => 3)?.code).toBe('OPTION_OUT_OF_STOCK');
  });

  it('an order is not limited: without `productFree` what is missing is printed', () => {
    expect(optionsProblem([base], [{ qty: 100, optionIds: ['con-base'] }], noLimit)).toBeNull();
  });

  it('an order of 100 with base, with 10 dolls and 3 bases free, reserves 10 and 3; to print: 90 dolls and 97 bases', () => {
    const use = optionProductUse(chosenOptions([base], ['con-base']), 100);
    const items: LineItemData[] = [
      { kind: 'piece', productId: MUNECO, name: 'Muñeco', qty: 100, price: 100, list: 100, cost: 24, fromStock: { [MUNECO]: 100 } },
      // What the option uses goes with the item as one more piece of the order: it takes what is free and the rest is printed.
      ...use.map((u): LineItemData => ({ kind: 'piece', productId: u.productId, name: 'Base de muñeco', qty: u.qty, price: 0, list: 0, cost: 0, fromStock: { [u.productId]: u.qty } })),
    ];
    const free: Record<string, number> = { [MUNECO]: 10, [BASE]: 3 };
    const { fromStock, missing } = reserveForOrder(items, (key) => free[key] ?? 0);
    expect(fromStock).toEqual([{ [MUNECO]: 10 }, { [BASE]: 3 }]);
    expect(missing).toBe(187);
    const after = items.map((it, i): LineItemData => ({ ...it, fromStock: fromStock[i] ?? {} }));
    expect(after.map((it) => itemToPrint(it))).toEqual([{ [MUNECO]: 90 }, { [BASE]: 97 }]);
  });
});

// ---------- The keyboard keychain (cases L1 and L2) ----------
const TECLA = 'tecla';
const black = 'pla-negro', yellow = 'pla-amarillo', red = 'pla-rojo';
const key = (slot: number, f: string) => filKeyOf([{ slot, filamentId: f }]);
const llaveros: OptionGroup = { id: 'g-llav', name: 'Llaveros', required: true, pickCount: 1, options: [
  { id: 'color', name: 'Llavero de color', supplyId: 'colgante-color', cost: 3, priceDelta: 0 },
  { id: 'cadenita', name: 'Llavero de cadenita', supplyId: 'colgante-cadenita', cost: 5, priceDelta: 0 },
] };
const teclas = (allowRepeat = true): OptionGroup => ({ id: 'g-teclas', name: 'Teclas', required: true, pickCount: 3, allowRepeat, options: [
  { id: 'negra', name: 'Letra negra', kind: 'product', productId: TECLA, filKey: '', cost: 1.2, priceDelta: 0 },
  { id: 'amarilla', name: 'Letra amarilla', kind: 'product', productId: TECLA, filKey: key(1, yellow), cost: 1.2, priceDelta: 0 },
  { id: 'roja', name: 'Letra roja', kind: 'product', productId: TECLA, filKey: key(1, red), cost: 1.2, priceDelta: 0 },
] });
const keychain = { price: 79, list: 79, cost: 20.62 };

describe('case L1: a keychain with the chain and 2 black and 1 yellow keys', () => {
  const picks = ['cadenita', { optionId: 'negra', count: 2 }, { optionId: 'amarilla', count: 1 }];

  it('cost 20.62 + 5.00 + 3 × 1.20 = $29.22; profit $49.78', () => {
    const r = withOptions(keychain, chosenOptions([llaveros, teclas()], picks));
    expect([round2(r.price), round2(r.cost), round2(r.price - r.cost)]).toEqual([79, 29.22, 49.78]);
  });

  it('1 chain from Insumos, and from the key: 2 of its own filament and 1 of PLA Amarillo', () => {
    const chosen = chosenOptions([llaveros, teclas()], picks);
    expect(optionSupplyUse(chosen, 1)).toEqual([{ supplyId: 'colgante-cadenita', qty: 1 }]);
    expect(optionProductUse(chosen, 1)).toEqual([
      { productId: TECLA, filKey: '', key: TECLA, qty: 2 },
      { productId: TECLA, filKey: key(1, yellow), key: stockKey(TECLA, key(1, yellow)), qty: 1 },
    ]);
    expect(optionsProblem([llaveros, teclas()], [{ qty: 1, optionIds: picks }], () => 15, {}, () => 20)).toBeNull();
  });

  it('the piece page: «Más el llavero ($3.00 a $5.00) y 3 teclas ($3.60)», profit $49.78 to $51.78', () => {
    expect(groupRange(llaveros)).toMatchObject({ minCost: 3, maxCost: 5 });
    const t = groupRange(teclas());
    expect([round2(t.minCost), round2(t.maxCost)]).toEqual([3.6, 3.6]);
    const r = optionRange([llaveros, teclas()]);
    expect([round2(79 - 20.62 + r.minGain), round2(79 - 20.62 + r.maxGain)]).toEqual([49.78, 51.78]);
  });
});

describe('case L2: a group of «elige 3»', () => {
  it('2 keys cannot be saved («Falta 1 tecla: el llavero lleva 3»)', () => {
    expect(optionsProblem([llaveros, teclas()], [{ qty: 1, optionIds: ['color', { optionId: 'negra', count: 2 }] }], noLimit))
      .toEqual({ code: 'OPTION_PICK_COUNT', groupId: 'g-teclas', group: 'Teclas', pickCount: 3, picked: 2, required: true });
    expect(optionsProblem([llaveros, teclas()], [{ qty: 1, optionIds: ['color', { optionId: 'negra', count: 4 }] }], noLimit)?.code).toBe('OPTION_PICK_COUNT');
  });

  it('without «Se pueden repetir», 2 black ones cannot; three different ones can', () => {
    expect(optionsProblem([teclas(false)], [{ qty: 1, optionIds: [{ optionId: 'negra', count: 2 }, 'roja'] }], noLimit))
      .toEqual({ code: 'OPTION_NO_REPEAT', groupId: 'g-teclas', group: 'Teclas', optionId: 'negra', option: 'Letra negra' });
    // The same id twice is a repeat too.
    expect(optionsProblem([teclas(false)], [{ qty: 1, optionIds: ['negra', 'negra', 'roja'] }], noLimit)?.code).toBe('OPTION_NO_REPEAT');
    expect(optionsProblem([teclas(false)], [{ qty: 1, optionIds: ['negra', 'amarilla', 'roja'] }], noLimit)).toBeNull();
  });

  it('an optional group of «hasta 3» takes 0 to 3', () => {
    const opt = { ...teclas(), required: false };
    expect(optionsProblem([opt], [{ qty: 1, optionIds: [] }], noLimit)).toBeNull();
    expect(optionsProblem([opt], [{ qty: 1, optionIds: [{ optionId: 'roja', count: 3 }] }], noLimit)).toBeNull();
    expect(optionsProblem([opt], [{ qty: 1, optionIds: [{ optionId: 'roja', count: 4 }] }], noLimit)?.code).toBe('OPTION_PICK_COUNT');
  });

  it('keys that do not reach: 3 lines of 3 black keys with 8 free', () => {
    const p = optionsProblem([teclas()], [{ qty: 3, optionIds: [{ optionId: 'negra', count: 3 }] }], noLimit, {}, (k) => (k === TECLA ? 8 : 20));
    expect(p).toMatchObject({ code: 'OPTION_OUT_OF_STOCK', optionId: 'negra', available: 8, needed: 9 });
  });

  it('the most a group of «Varias» asks for is 20 (ronda-11.md §11-4)', () => {
    expect(MAX_PICK_COUNT).toBe(20);
  });
});

describe('what existed reads the same (ronda 11 §1)', () => {
  it('an option of ronda 10 is «usa un insumo» with a supply and «nada» without; its group is «elige 1»', () => {
    expect(optionKind({ supplyId: 'x' })).toBe('supply');
    expect(optionKind({ supplyId: null })).toBe('none');
    expect(optionKind({ productId: 'p' })).toBe('product');
    expect(picksOf(['a', 'b', 'a'])).toEqual([{ optionId: 'a', count: 2 }, { optionId: 'b', count: 1 }]);
    expect(chosenOptions([llaveros], ['cadenita'])).toEqual([{ ...llaveros.options[1], groupId: 'g-llav', group: 'Llaveros', count: 1 }]);
  });

  it('two of a group of one are invalid and a required one without a choice is OPTION_REQUIRED, as in ronda 10 (case O2)', () => {
    expect(optionsProblem([llaveros], [{ qty: 1, optionIds: ['color', 'cadenita'] }], noLimit)?.code).toBe('OPTION_INVALID');
    expect(optionsProblem([llaveros], [{ qty: 1, optionIds: [] }], noLimit)).toEqual({ code: 'OPTION_REQUIRED', groupId: 'g-llav', group: 'Llaveros' });
    expect(optionsProblem([llaveros], [{ qty: 1, optionIds: ['otra'] }], noLimit)).toEqual({ code: 'OPTION_INVALID', optionId: 'otra' });
  });
});

describe('a product is not an option of itself (ronda 11 §2, «sin ciclos»)', () => {
  it('itself, or a piece that has it as option', () => {
    const options: Record<string, string[]> = { muneco: [BASE], base: [] };
    expect(optionCycle(MUNECO, [MUNECO], (id) => options[id] ?? [])).toBe(true);
    expect(optionCycle(MUNECO, [BASE], (id) => options[id] ?? [])).toBe(false);
    expect(optionCycle(BASE, [MUNECO], (id) => options[id] ?? [])).toBe(true); // the doll has the base as option
  });
});

// ---------- «Varios colores» (case C1) ----------
describe('case C1: a plate of keys with 20 black, 20 yellow and 20 red letters', () => {
  const white = 'pla-blanco';
  const own = [{ filamentId: white, grams: 2 }, { filamentId: black, grams: 0.3 }];
  const row = { productId: TECLA, qty: 60, reason: 'stock' as const, filamentOverrides: null };
  const rows = colourRows(row, own, 1, [{ filamentId: black, qty: 20 }, { filamentId: yellow, qty: 20 }, { filamentId: red, qty: 20 }], () => 0.3);
  const three = [
    { ...row, qty: 20, filamentOverrides: null },
    { ...row, qty: 20, filamentOverrides: [{ slot: 1, filamentId: yellow, grams: 0.3 }] },
    { ...row, qty: 20, filamentOverrides: [{ slot: 1, filamentId: red, grams: 0.3 }] },
  ];

  it('is the same as three rows of the key, the letter changed', () => {
    expect(rows).toEqual(three);
  });

  it('6 + 60 × 14 = 846 min (14 h 6 min); PLA Blanco 120 g and 6 g of each letter', () => {
    const split = splitPlate(rows.map((r) => ({ qty: r.qty, minutes: 14, prepMinutes: 6, grams: rowGrams(own, r.filamentOverrides) })));
    expect(split.computed).toBe(846);
    expect(split.gramsComputed).toEqual({ [white]: 120, [black]: 6, [yellow]: 6, [red]: 6 });
    expect(split.rows.map((r) => r.minutes)).toEqual([282, 282, 282]);
  });

  it('Existencias of the key: +20 on each filament', () => {
    expect(rows.map((r) => stockKey(TECLA, filKeyOf(r.filamentOverrides)))).toEqual([TECLA, stockKey(TECLA, key(1, yellow)), stockKey(TECLA, key(1, red))]);
  });

  it('a colour with 0 pieces is left out; the other slots keep the row\'s changes', () => {
    const petg = [{ slot: 0, filamentId: 'petg-blanco', grams: 2.1 }];
    const r = colourRows({ ...row, filamentOverrides: petg }, own, 1, [{ filamentId: yellow, qty: 5 }, { filamentId: red, qty: 0 }], () => 0.3);
    expect(r).toEqual([{ ...row, qty: 5, filamentOverrides: [...petg, { slot: 1, filamentId: yellow, grams: 0.3 }] }]);
  });
});
