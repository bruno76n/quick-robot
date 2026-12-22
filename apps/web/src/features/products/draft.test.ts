// Ronda 10 · C: the piece form keeps the body of before when nothing new is used, and sends preparation and colour times when they are.
import type { ProductDetail } from '@app/contract';
import { optionRange } from '@app/core';
import { describe, expect, it } from 'vitest';
import { coloursMinutes, draftGroups, draftHours, groupWithArticle, optionEnds, previewCost, type Catalog, type Draft, type DraftGroup } from './costing';
import { blank, fromDetail, toInput } from './draft';

const c = {
  settings: { kwhPriceCents: 300, purgePct: 5, failurePct: 5, minMarginPct: 30 },
  printers: [{ id: 'p1', name: 'Bambu Lab P1S', costCents: 1500000, lifeHours: 5000, maintenanceCentsPerHour: 0, kw: 0.12 }],
  filaments: [{ id: 'w', costPerGram: 0.33 }, { id: 'b', costPerGram: 0.36 }],
  supplies: [],
} as unknown as Catalog;

const piece = (over: Partial<Draft>): Draft => ({ ...blank('p1'), name: 'Mono de nieve', price: '85', ...over });

describe('piece draft (ronda 10 · C)', () => {
  it('a saved piece without the new fields is sent exactly as before: no prepMinutes, no colour minutes', () => {
    const detail = { name: 'Llavero', tags: [], mode: 'value', priceCents: 6500, marginPct: null, printerId: 'p1', hours: 0.75, batchSize: 6, extrasCents: 0, filaments: [{ filamentId: 'b', grams: 9, minutes: null }], supplies: [], spec: null, note: '', tracksStock: true, photoFileId: null, photoUrl: null, parentId: null, variantLabel: null, prepMinutes: 0 } as unknown as ProductDetail;
    const body = toInput(fromDetail(detail), c);
    expect(body).not.toHaveProperty('prepMinutes');
    expect(body.filaments).toEqual([{ filamentId: 'b', grams: 9 }]);
    expect(body.hours).toBe(0.75);
  });

  it('caso P5: with the time of every colour the time per piece is their sum (47 min) and preparation is sent', () => {
    const d = piece({ prep: '8', filaments: [{ filamentId: 'w', grams: '22', minutes: '35' }, { filamentId: 'b', grams: '4', minutes: '12' }] });
    expect(coloursMinutes(d)).toBe(47);
    const body = toInput(d, c);
    expect(body.hours).toBe(0.78);
    expect(body.prepMinutes).toBe(8);
    expect(body.filaments).toEqual([{ filamentId: 'w', grams: 22, minutes: 35 }, { filamentId: 'b', grams: 4, minutes: 12 }]);
  });

  it('a colour without time leaves the typed time per piece', () => {
    const d = piece({ hours: '', minutes: '47', filaments: [{ filamentId: 'w', grams: '22', minutes: '35' }, { filamentId: 'b', grams: '4' }] });
    expect(coloursMinutes(d)).toBeNull();
    expect(draftHours(d) * 60).toBeCloseTo(47, 6);
    expect(toInput(d, c).filaments[1]).toEqual({ filamentId: 'b', grams: 4 });
  });

  it('clearing the preparation of a piece that had it sends 0', () => {
    expect(toInput(piece({ prep: '', hadPrep: true, minutes: '47', filaments: [{ filamentId: 'w', grams: '22' }] }), c).prepMinutes).toBe(0);
  });

  it('one piece alone costs preparation + time per piece (caso P1: 8 + 43 = 51 min)', () => {
    const withPrep = previewCost(piece({ prep: '8', minutes: '43', filaments: [{ filamentId: 'b', grams: '9' }] }), c).total;
    const asBefore = previewCost(piece({ minutes: '51', filaments: [{ filamentId: 'b', grams: '9' }] }), c).total;
    expect(withPrep).toBeCloseTo(asBefore, 9);
  });
});

describe('opciones al vender (ronda 10 §3.1)', () => {
  const sup = [{ id: 's1', costCents: 400 }, { id: 's2', costCents: 400 }, { id: 's3', costCents: 1200 }] as unknown as Catalog['supplies'];
  const correa: DraftGroup = { name: 'Correa', required: true, options: [
    { name: 'Negra', supplyId: 's1', cost: '', delta: '' }, { name: 'Roja', supplyId: 's2', cost: '', delta: '' }, { name: 'De piel', supplyId: 's3', cost: '', delta: '20' },
  ] };
  it('the piece page: from $102.17 to $114.17 of profit at $120 (reference pieza-opciones)', () => {
    const groups = draftGroups({ groups: [correa] }, { supplies: sup });
    expect(optionRange(groups)).toEqual({ minCost: 4, maxCost: 12, minGain: -4, maxGain: 8 });
    const [lo, hi] = optionEnds(groups, 120, 13.83)!;
    expect(lo.gain).toBeCloseTo(102.17, 2);
    expect(hi.gain).toBeCloseTo(114.17, 2);
    expect(hi.price).toBe(140);
    expect(Math.round((lo.gain / lo.price) * 100)).toBe(85);
    expect(Math.round((hi.gain / hi.price) * 100)).toBe(82);
    expect(groupWithArticle('Correa')).toBe('la correa');
    expect(groupWithArticle('Grabado')).toBe('el grabado');
  });
  it('an optional group may be left out: its low end adds nothing', () => {
    const empaque: DraftGroup = { name: 'Empaque', required: false, options: [{ name: 'Regalo', supplyId: '', cost: '5', delta: '15' }] };
    const [lo, hi] = optionEnds(draftGroups({ groups: [empaque] }, { supplies: sup }), 100, 10)!;
    expect(lo).toEqual({ price: 100, cost: 10, gain: 90 });
    expect(hi).toEqual({ price: 115, cost: 15, gain: 100 });
  });
  it('sends the groups only when the piece has or had them (untouched = no optionGroups)', () => {
    const base = piece({ filaments: [{ filamentId: 'b', grams: '9' }] });
    expect('optionGroups' in toInput(base, c)).toBe(false);
    const withG = toInput({ ...base, groups: [correa, { name: ' ', required: true, options: [] }] }, c);
    expect(withG.optionGroups).toEqual([{ name: 'Correa', required: true, options: [
      { name: 'Negra', supplyId: 's1', costCents: null, priceDeltaCents: 0 }, { name: 'Roja', supplyId: 's2', costCents: null, priceDeltaCents: 0 },
      { name: 'De piel', supplyId: 's3', costCents: null, priceDeltaCents: 2000 },
    ] }]);
    expect(toInput({ ...base, groups: [], hadGroups: true }, c).optionGroups).toEqual([]);
  });
});

describe('opciones que son productos (ronda 11 §2–§3)', () => {
  const sup = [{ id: 'color', costCents: 300 }, { id: 'cadenita', costCents: 500 }] as Catalog['supplies'];
  const products = [{ id: 'base', displayName: 'Base de muñeco', costCents: 600, free: 3, tracksStock: true }, { id: 'tecla', displayName: 'Tecla', costCents: 120, free: 20, tracksStock: true }];
  const llaveros: DraftGroup = { name: 'Llaveros', required: true, options: [{ name: 'De color', supplyId: 'color', cost: '', delta: '' }, { name: 'De cadenita', supplyId: 'cadenita', cost: '', delta: '' }] };
  const teclas: DraftGroup = { name: 'Teclas', required: true, pickCount: 3, allowRepeat: true, options: [
    { name: 'Letra negra', supplyId: '', cost: '', delta: '', kind: 'product', productId: 'tecla', filKey: '', units: '1' },
    { name: 'Letra roja', supplyId: '', cost: '', delta: '', kind: 'product', productId: 'tecla', filKey: '1:0190aaaa-0000-7000-8000-000000000001', units: '1', known: { key: 'tecla/1:0190aaaa-0000-7000-8000-000000000001', cost: 1.2, available: 20 } },
  ] };

  it('case L1: at $79 with cost $20.62 the profit goes from $49.78 to $51.78 «según el llavero»', () => {
    const [lo, hi] = optionEnds(draftGroups({ groups: [llaveros, teclas] }, { supplies: sup, products }), 79, 20.62)!;
    expect([Math.round(lo.gain * 100), Math.round(hi.gain * 100)]).toEqual([4978, 5178]);
  });

  it('case M1: a lone optional base: $62.00 without it and $76.00 with it', () => {
    const base: DraftGroup = { name: 'Base', required: false, options: [{ name: 'Con base', supplyId: '', cost: '', delta: '20', kind: 'product', productId: 'base', units: '1' }] };
    const [lo, hi] = optionEnds(draftGroups({ groups: [base] }, { supplies: [], products }), 80, 18)!;
    expect([lo.gain, hi.gain]).toEqual([62, 76]);
  });

  it('sends pickCount, allowRepeat and the product only when they are used; a group of «Una» is the body of before', () => {
    const base = piece({ filaments: [{ filamentId: 'b', grams: '9' }] });
    expect(toInput({ ...base, groups: [llaveros, teclas] }, c).optionGroups).toEqual([
      { name: 'Llaveros', required: true, options: [{ name: 'De color', supplyId: 'color', costCents: null, priceDeltaCents: 0 }, { name: 'De cadenita', supplyId: 'cadenita', costCents: null, priceDeltaCents: 0 }] },
      { name: 'Teclas', required: true, pickCount: 3, allowRepeat: true, options: [
        { name: 'Letra negra', kind: 'product', productId: 'tecla', priceDeltaCents: 0 },
        { name: 'Letra roja', kind: 'product', productId: 'tecla', filKey: '1:0190aaaa-0000-7000-8000-000000000001', priceDeltaCents: 0 },
      ] },
    ]);
  });
});
