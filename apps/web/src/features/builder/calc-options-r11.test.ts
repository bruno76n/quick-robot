// Ronda 11 §2–§3 · cases M1, M2, L1 and L2 as the builder computes them (the server recalculates and checks again).
import { stockKey } from '@app/core';
import { describe, expect, it } from 'vitest';
import { calc, chooseOption, lineShelfUse, linesOptionsProblem, optionsBody, stepOption, type Defs, type Line } from './calc';

const base = [{ id: 'g-base', name: 'Base', required: false, options: [{ id: 'con-base', name: 'Con base', kind: 'product' as const, productId: 'base', filKey: '', units: 1, cost: 6, priceDelta: 20 }] }];
const BLACK = '1:0190aaaa-0000-7000-8000-00000000000b', YELLOW = '1:0190aaaa-0000-7000-8000-00000000000c';
const llavero = [
  { id: 'g-ll', name: 'Llaveros', required: true, options: [{ id: 'color', name: 'De color', supplyId: 's-color', cost: 3, priceDelta: 0 }, { id: 'cadenita', name: 'De cadenita', supplyId: 's-cad', cost: 5, priceDelta: 0 }] },
  { id: 'g-te', name: 'Teclas', required: true, pickCount: 3, allowRepeat: true, options: [
    { id: 'negra', name: 'Letra negra', kind: 'product' as const, productId: 'tecla', filKey: BLACK, units: 1, cost: 1.2, priceDelta: 0 },
    { id: 'amarilla', name: 'Letra amarilla', kind: 'product' as const, productId: 'tecla', filKey: YELLOW, units: 1, cost: 1.2, priceDelta: 0 },
  ] },
];
const freeOf: Record<string, number> = { muneco: 10, base: 3, llavero: 5, [stockKey('tecla', BLACK)]: 20, [stockKey('tecla', YELLOW)]: 20 };
const defs: Defs = {
  pieces: new Map([
    ['muneco', { id: 'muneco', name: 'Muñeco', list: 80, cost: 18, hours: 1.5, tracks: true, groups: base }],
    ['base', { id: 'base', name: 'Base de muñeco', list: 30, cost: 6, hours: 0.5, tracks: true }],
    ['llavero', { id: 'llavero', name: 'Llavero de teclas', list: 79, cost: 20.62, hours: 1, tracks: true, groups: llavero }],
    ['tecla', { id: 'tecla', name: 'Tecla', list: 5, cost: 1.2, hours: 0.25, tracks: true }],
  ]),
  sets: new Map(),
  free: (key) => freeOf[key] ?? 0,
};
const sale = { order: false, gPct: 0, commissionPct: 0, minMarginPct: 30 };
const order = { ...sale, order: true };
const supplyFree = () => 20;
const productFree = (lines: Line[]) => { const used = lineShelfUse(calc(lines, defs, sale).rows); return (key: string) => defs.free(key) - (used[key] ?? 0); };

describe('options that are products (ronda 11 §2)', () => {
  it('case M1: 7 with base and 3 without: $940.00, cost $222.00, profit $718.00; 10 muñecos and 7 bases leave', () => {
    const a = chooseOption({ kind: 'piece', id: 'muneco', qty: '7', unit: '80' }, base, 'con-base', 'g-base');
    const b: Line = { kind: 'piece', id: 'muneco', qty: '3', unit: '80' };
    expect(a.unit).toBe('100');
    const C = calc([a, b], { ...defs, free: (k) => (k === 'base' ? 10 : defs.free(k)) }, sale);
    expect([C.total, C.cost, C.profit]).toEqual([940, 222, 718]);
    expect(C.optionPieces).toEqual([{ productId: 'base', filKey: '', key: 'base', need: 7, use: 7, print: 0 }]);
    expect(C.useN).toBe(17);
    expect(optionsBody(a.opts!)).toEqual(['con-base']);
  });

  it('case M2: selling 4 with base with 3 bases is refused; an order of 100 with base reserves 10 and 3 and prints 90 muñecos and 97 bases', () => {
    const four = chooseOption({ kind: 'piece', id: 'muneco', qty: '4', unit: '80' }, base, 'con-base', 'g-base');
    expect(linesOptionsProblem([four], defs, supplyFree, productFree([four]))).toMatchObject({ code: 'OPTION_OUT_OF_STOCK', productId: 'muneco', available: 3, needed: 4 });
    // A line of bases sold directly leaves fewer for the option.
    const two: Line = { kind: 'piece', id: 'base', qty: '1', unit: '30' };
    const three = chooseOption({ kind: 'piece', id: 'muneco', qty: '3', unit: '80' }, base, 'con-base', 'g-base');
    expect(linesOptionsProblem([two, three], defs, supplyFree, productFree([two, three]))).toMatchObject({ code: 'OPTION_OUT_OF_STOCK', available: 2 });
    const hundred = chooseOption({ kind: 'piece', id: 'muneco', qty: '100', unit: '80' }, base, 'con-base', 'g-base');
    expect(linesOptionsProblem([hundred], defs, null)).toBeNull();
    const C = calc([hundred], defs, order);
    expect(C.optionPieces).toEqual([{ productId: 'base', filKey: '', key: 'base', need: 100, use: 3, print: 97 }]);
    expect(C.print).toEqual({ muneco: 90, base: 97 });
    expect([C.printN, C.useN]).toEqual([187, 13]);
  });
});

describe('groups of several picks (ronda 11 §3)', () => {
  const start = (): Line => chooseOption({ kind: 'piece', id: 'llavero', qty: '1', unit: '79' }, llavero, 'cadenita', 'g-ll');

  it('case L1: cadenita, 2 black and 1 yellow: cost $29.22, profit $49.78; each tecla from its own filament', () => {
    let l = start();
    l = stepOption(stepOption(stepOption(l, llavero, 'negra', 1), llavero, 'negra', 1), llavero, 'amarilla', 1);
    const C = calc([l], defs, sale);
    expect(Math.round(C.cost * 100)).toBe(2922);
    expect(Math.round(C.profit * 100)).toBe(4978);
    expect(C.optionPieces.map((x) => [x.key, x.need])).toEqual([[stockKey('tecla', BLACK), 2], [stockKey('tecla', YELLOW), 1]]);
    expect(optionsBody(l.opts!)).toEqual(['cadenita', { optionId: 'negra', count: 2 }, 'amarilla']);
    expect(linesOptionsProblem([l], defs, supplyFree, productFree([l]))).toBeNull();
    // A fourth is not added; − takes one away.
    expect(stepOption(l, llavero, 'negra', 1)).toBe(l);
    expect(stepOption(l, llavero, 'negra', -1).opts).toEqual(['cadenita', 'negra', 'amarilla']);
  });

  it('case L2: 2 teclas is OPTION_PICK_COUNT; without repeats a second black one is not added', () => {
    const l = stepOption(stepOption(start(), llavero, 'negra', 1), llavero, 'amarilla', 1);
    expect(linesOptionsProblem([l], defs, supplyFree, productFree([l]))).toMatchObject({ code: 'OPTION_PICK_COUNT', group: 'Teclas', pickCount: 3, picked: 2 });
    const noRepeat = llavero.map((g) => (g.id === 'g-te' ? { ...g, allowRepeat: false } : g));
    const once = stepOption(start(), noRepeat, 'negra', 1);
    expect(stepOption(once, noRepeat, 'negra', 1)).toBe(once);
  });
});
