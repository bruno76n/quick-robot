// Ronda 10 (docs/mejoras/ronda-10.md §2, docs/04 cases R10.1–R10.5): printing a piece in another filament.
import { describe, expect, it } from 'vitest';
import { costProduct } from '../src/costs';
import {
  defaultDensity, densityChange, effectiveFilaments, filamentRowVisible, filKeyOf, gramsInMaterial, normalizeOverrides, orderFilamentChoices, overrideProblem,
  sameFilaments, slotsOfKey, splitStockKey, stockKey,
} from '../src/fil-swap';
import { itemFilKey, itemMaterial, itemStockNeed, itemToPrint, type LineItemData } from '../src/line-items';
import { planDelivery, planReady } from '../src/orders';
import { familyStockStatus, free, physical, reserved, reserveForOrder, type OrderStockView } from '../src/stock';

// Cocodrilo articulado: 50 g of PLA Verde; the workshop also has PETG Blanco and PLA Blanco.
const CROC = 'croc';
const own = [{ filamentId: 'pla-verde', grams: 50 }];
const PLA = { material: 'PLA', density: 1.24 };
const PETG = { material: 'PETG', density: 1.27 };
const toPetg = [{ slot: 0, filamentId: 'petg-blanco', grams: 51.2 }];
const PETG_KEY = stockKey(CROC, filKeyOf(toPetg));
const piece = (over: Partial<LineItemData> = {}): LineItemData => ({ kind: 'piece', productId: CROC, name: 'Cocodrilo articulado', qty: 2, price: 120, list: 120, cost: 28.4, ...over });

describe('case R10.1: grams by material', () => {
  it('PLA Verde → PETG Blanco is 51.2 g; PLA Blanco is 50 g; a material without density is 50 g', () => {
    expect(gramsInMaterial(50, PLA, PETG)).toBe(51.2); // 50 × 1.27 ÷ 1.24 = 51.21
    expect(gramsInMaterial(50, PLA, { material: 'PLA', density: 1.24 })).toBe(50);
    expect(gramsInMaterial(50, PLA, { material: 'Resina', density: null })).toBe(50);
    expect(gramsInMaterial(50, { material: 'Resina', density: null }, PETG)).toBe(50);
    expect(gramsInMaterial(50, PETG, PLA)).toBe(48.8); // lighter the other way
    expect(densityChange(1.24, 1.27)).toBe('more');
    expect(densityChange(1.27, 1.24)).toBe('less');
    expect(densityChange(1.24, null)).toBe('same');
  });

  it('densities by default, and names that start with them (ronda 10 §10-2)', () => {
    expect([defaultDensity('PLA'), defaultDensity('PETG'), defaultDensity('ABS'), defaultDensity('ASA'), defaultDensity('TPU'), defaultDensity('PC'), defaultDensity('Nylon')])
      .toEqual([1.24, 1.27, 1.04, 1.07, 1.21, 1.2, 1.14]);
    expect([defaultDensity('PLA+'), defaultDensity('PLA Silk'), defaultDensity('pla  silk'), defaultDensity('TPU 95A'), defaultDensity('PETG-CF')]).toEqual([1.24, 1.24, 1.24, 1.21, 1.27]);
    expect([defaultDensity('PCTG'), defaultDensity('Resina'), defaultDensity(''), defaultDensity('PLAtino')]).toEqual([null, null, null, null]);
  });
});

describe('case R10.2: cost in another filament', () => {
  const settings = { kwhPrice: 3, failurePct: 0, purgePct: 0 };
  const base = { hours: 2, extras: 2, printer: { costPesos: 6000, lifeHours: 3000, maintenancePerHour: 0.5, kw: 0.15 }, supplies: [] };
  it('material: PLA Verde $0.34 × 50 g = $17.00; PETG Blanco $0.38 × 51.2 g = $19.46 (+$2.46); the rest is the piece\'s', () => {
    const pla = costProduct({ ...base, filaments: [{ grams: 50, costPerGram: 0.34 }] }, [], settings);
    const fils = effectiveFilaments(own, toPetg);
    const petg = costProduct({ ...base, filaments: fils.map((f) => ({ grams: f.grams, costPerGram: 0.38 })) }, [], settings);
    expect(pla.M).toBeCloseTo(17, 10);
    expect(petg.M).toBeCloseTo(19.456, 10);
    expect(Math.round((petg.M - pla.M) * 100) / 100).toBe(2.46);
    expect([petg.L, petg.Q, petg.E]).toEqual([pla.L, pla.Q, pla.E]);
  });

  it('the purge is added on the new grams as always', () => {
    const c = costProduct({ ...base, filaments: [{ grams: 51.2, costPerGram: 0.38 }] }, [], { ...settings, purgePct: 5 });
    expect(c.M).toBeCloseTo(51.2 * 0.38 * 1.05, 10);
  });
});

describe('the changes of a piece', () => {
  const two = [{ filamentId: 'pla-verde', grams: 50 }, { filamentId: 'pla-negro', grams: 4 }];
  it('only a slot with another filament is a change; sorted by slot; none is null', () => {
    expect(normalizeOverrides(two, [{ slot: 1, filamentId: 'petg-negro', grams: 4.06 }, { slot: 0, filamentId: 'pla-verde', grams: 50 }])).toEqual([{ slot: 1, filamentId: 'petg-negro', grams: 4.1 }]);
    expect(normalizeOverrides(two, [{ slot: 0, filamentId: 'pla-verde', grams: 48 }])).toBeNull();
    expect(normalizeOverrides(two, undefined)).toBeNull();
  });
  it('problems: a slot the piece does not have, twice, or no grams', () => {
    expect(overrideProblem(two, [{ slot: 2, filamentId: 'x', grams: 1 }])).toEqual({ slot: 2, field: 'slot' });
    expect(overrideProblem(two, [{ slot: 0, filamentId: 'x', grams: 1 }, { slot: 0, filamentId: 'y', grams: 1 }])).toEqual({ slot: 0, field: 'slot' });
    expect(overrideProblem(two, [{ slot: 1, filamentId: 'x', grams: 0 }])).toEqual({ slot: 1, field: 'grams' });
    expect(overrideProblem(two, [{ slot: 1, filamentId: 'x', grams: 4 }])).toBeNull();
  });
  it('the filaments as printed and the key of the combination', () => {
    expect(effectiveFilaments(two, [{ slot: 1, filamentId: 'petg-negro', grams: 4.1 }])).toEqual([{ filamentId: 'pla-verde', grams: 50 }, { filamentId: 'petg-negro', grams: 4.1 }]);
    expect(effectiveFilaments(two, null)).toEqual(two);
    expect(filKeyOf(null)).toBe('');
    expect(filKeyOf([{ slot: 1, filamentId: 'b' }, { slot: 0, filamentId: 'a' }])).toBe('0:a,1:b');
    expect(slotsOfKey('0:a,1:b')).toEqual([{ slot: 0, filamentId: 'a' }, { slot: 1, filamentId: 'b' }]);
    expect(slotsOfKey('')).toEqual([]);
    expect(stockKey(CROC)).toBe(CROC);
    expect(splitStockKey(stockKey(CROC, '0:a'))).toEqual({ productId: CROC, filKey: '0:a' });
    expect(splitStockKey(CROC)).toEqual({ productId: CROC, filKey: '' });
  });
  it('an item: a piece in PETG Blanco takes from its own shelf and needs PETG grams; a set is always the pieces\' own', () => {
    const it = piece({ filamentOverrides: toPetg });
    expect(itemFilKey(it)).toBe('0:petg-blanco');
    expect(itemStockNeed(it)).toEqual({ [PETG_KEY]: 2 });
    expect(itemStockNeed(piece())).toEqual({ [CROC]: 2 });
    expect(itemMaterial(it, () => own)).toEqual({ 'petg-blanco': 102.4 });
    expect(itemMaterial(piece(), () => own)).toEqual({ 'pla-verde': 100 });
    const set: LineItemData = { kind: 'set', collectionId: 'kit', name: 'Kit', qty: 1, price: 1, list: 1, cost: 1, parts: [{ productId: CROC, name: 'c', qty: 2, list: 1, cost: 1 }], filamentOverrides: toPetg };
    expect(itemFilKey(set)).toBe('');
    expect(itemStockNeed(set)).toEqual({ [CROC]: 2 });
  });
});

describe('case R10.3: stock per filament as a family', () => {
  it('3 in PLA Verde and 2 in PETG Blanco, nothing reserved → 5 and 5 free; «Pocas» by the family rule', () => {
    const rows = [{ physical: 3, reserved: 0 }, { physical: 2, reserved: 0 }];
    expect(rows.reduce((a, r) => a + r.physical, 0)).toBe(5);
    expect(rows.reduce((a, r) => a + free(r.physical, r.reserved), 0)).toBe(5);
    expect(familyStockStatus(rows)).toBe('few');
    expect(familyStockStatus([{ physical: 3, reserved: 0 }])).toBe('ok');
  });
  it('a row in another filament in zero stays in sight 30 days after its last movement; the piece\'s own always', () => {
    expect(filamentRowVisible({ filKey: '', physical: 0, reserved: 0, lastMovedOn: null }, '2026-12-08')).toBe(true);
    expect(filamentRowVisible({ filKey: '0:x', physical: 0, reserved: 0, lastMovedOn: '2026-11-10' }, '2026-12-08')).toBe(true);
    expect(filamentRowVisible({ filKey: '0:x', physical: 0, reserved: 0, lastMovedOn: '2026-11-08' }, '2026-12-08')).toBe(false);
    expect(filamentRowVisible({ filKey: '0:x', physical: 1, reserved: 0, lastMovedOn: '2026-01-01' }, '2026-12-08')).toBe(true);
    expect(filamentRowVisible({ filKey: '0:x', physical: 0, reserved: 1, lastMovedOn: null }, '2026-12-08')).toBe(true);
  });
});

describe('case R10.4: selling from one filament', () => {
  it('selling 1 of PETG Blanco: PETG Blanco 2 → 1, PLA Verde stays 3', () => {
    const shelf = new Map([[CROC, [3]], [PETG_KEY, [2]]]);
    const sale = piece({ qty: 1, filamentOverrides: toPetg });
    for (const [key, n] of Object.entries(itemStockNeed(sale))) shelf.get(key)!.push(-n);
    expect(physical(shelf.get(PETG_KEY)!)).toBe(1);
    expect(physical(shelf.get(CROC)!)).toBe(3);
  });
});

describe('case R10.5: an order in PETG Blanco reserves only PETG Blanco', () => {
  const freeOf = (petg: number) => (key: string) => (key === PETG_KEY ? petg : key === CROC ? 3 : 0);
  it('2 free of PETG Blanco: reserves 2 of PETG, PLA untouched, nothing to print', () => {
    const it = piece({ filamentOverrides: toPetg, fromStock: { [CROC]: 2 } });
    const r = reserveForOrder([it], freeOf(2));
    expect(r).toEqual({ fromStock: [{ [CROC]: 2 }], missing: 0 });
    const o: OrderStockView = { id: 'o', status: 'accepted', items: [{ ...it, fromStock: r.fromStock[0]! }] };
    expect(reserved(PETG_KEY, [o])).toBe(2);
    expect(reserved(CROC, [o])).toBe(0);
    expect(itemToPrint(o.items[0]!)).toEqual({});
  });
  it('1 free of PETG Blanco: reserves 1 and 1 is printed in PETG Blanco', () => {
    const it = piece({ filamentOverrides: toPetg, fromStock: { [CROC]: 2 } });
    const r = reserveForOrder([it], freeOf(1));
    expect(r).toEqual({ fromStock: [{ [CROC]: 1 }], missing: 1 });
    const printed = { ...it, fromStock: r.fromStock[0]! };
    expect(itemToPrint(printed)).toEqual({ [CROC]: 1 });
    expect(itemMaterial(printed, () => own)).toEqual({ 'petg-blanco': 51.2 });
  });
  it('an item without change never takes PETG pieces (as before: only the piece\'s own existed)', () => {
    const r = reserveForOrder([piece({ fromStock: { [CROC]: 2 } })], (key) => (key === CROC ? 0 : 5));
    expect(r).toEqual({ fromStock: [undefined], missing: 2 });
  });
  it('ready and delivered keep the filament: the printed PETG pieces enter its shelf and leave it', () => {
    const it = piece({ qty: 3, filamentOverrides: toPetg, fromStock: { [CROC]: 1 } });
    const r = planReady([it, piece({ qty: 1 })], () => true);
    expect(r.reserved).toEqual({ [PETG_KEY]: 3, [CROC]: 1 });
    expect(r.movements).toEqual([{ productId: CROC, filKey: '0:petg-blanco', qty: 2 }, { productId: CROC, qty: 1 }]);
    expect(planDelivery(r.reserved)).toEqual([{ productId: CROC, filKey: '0:petg-blanco', qty: -3 }, { productId: CROC, qty: -1 }]);
  });
});

describe('the list to pick a filament and variants with the same filaments', () => {
  const list = [
    { id: 'petg-blanco', material: 'PETG', color: 'Blanco' }, { id: 'pla-rojo', material: 'PLA', color: 'Rojo' },
    { id: 'abs-negro', material: 'ABS', color: 'Negro' }, { id: 'pla-verde', material: 'PLA', color: 'Verde' }, { id: 'pla-blanco', material: 'PLA', color: 'Blanco' },
  ];
  it('the piece\'s first, then the same material, then the rest by name (ronda 10 §10-3)', () => {
    expect(orderFilamentChoices(list, 'pla-verde').map((f) => f.id)).toEqual(['pla-verde', 'pla-blanco', 'pla-rojo', 'abs-negro', 'petg-blanco']);
    expect(orderFilamentChoices(list, null).map((f) => f.id)).toEqual(['abs-negro', 'petg-blanco', 'pla-blanco', 'pla-rojo', 'pla-verde']);
  });
  it('same filaments slot by slot, whatever the grams', () => {
    expect(sameFilaments([{ filamentId: 'petg-blanco' }], effectiveFilaments(own, toPetg))).toBe(true);
    expect(sameFilaments([{ filamentId: 'pla-verde' }], effectiveFilaments(own, toPetg))).toBe(false);
    expect(sameFilaments([{ filamentId: 'a' }, { filamentId: 'b' }], [{ filamentId: 'a' }])).toBe(false);
  });
});
