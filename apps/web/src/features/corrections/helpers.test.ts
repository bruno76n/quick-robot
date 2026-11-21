import type { CorrectionView } from '@app/contract';
import { describe, expect, it } from 'vitest';
import { buildConsumption, defaultFill, partsValid, partTotal, recalcChecked, recalcOrderCount, recalcRows, reasonText, resizeFill, revisionOf, sumMessage, sumState, unitCents, type PartDraft } from './helpers';

const p = (name: string, qty: string, cost: string): PartDraft => ({ name, unit: 'pza', qty, cost });
// Case 2.4a: a pack of 360 for $159.00 is 120 argollas at $0.22, 120 cadenas at $0.22 and 120 pieces at $0.885.
const parts = [p('Argolla', '120', '0.22'), p('Cadena', '120', '0.22'), p('Pieza de encaje', '120', '0.885')];

describe('split sum (case 2.4a)', () => {
  it('half a cent of unit cost is kept', () => { expect(unitCents(0.885)).toBe(88.5); expect(unitCents(0.22)).toBe(22); });
  it('each part shows its total', () => { expect(partTotal(parts[0]!)).toBe(26.4); expect(partTotal(parts[2]!)).toBe(106.2); });
  it('adds up to the purchase', () => {
    const s = sumState(15900, parts);
    expect(s).toMatchObject({ totalCents: 15900, diffCents: 0, matches: true, kind: 'ok' });
    expect(sumMessage(s)).toEqual({ key: 'sumOk', aCents: 15900, bCents: 15900, xCents: 0 });
  });
  it('says how much is missing', () => {
    const s = sumState(15900, [parts[0]!, parts[1]!, p('Pieza de encaje', '100', '0.885')]);
    expect(s.kind).toBe('less');
    expect(sumMessage(s)).toEqual({ key: 'sumLess', aCents: 14130, bCents: 15900, xCents: 1770 });
  });
  it('says how much is left over', () => {
    const s = sumState(15900, [parts[0]!, parts[1]!, p('Pieza de encaje', '130', '0.885')]);
    expect(s.kind).toBe('more');
    expect(sumMessage(s).key).toBe('sumMore');
    expect(sumMessage(s)).toMatchObject({ aCents: 16785, xCents: 885 });
  });
  it('a difference of one cent still matches', () => { expect(sumState(15901, parts).matches).toBe(true); });
});

describe('parts are valid', () => {
  it('needs two to ten parts with different names, quantity and cost', () => {
    expect(partsValid(parts)).toBe(true);
    expect(partsValid([parts[0]!])).toBe(false);
    expect(partsValid([parts[0]!, p(' argolla ', '1', '1')])).toBe(false);
    expect(partsValid([parts[0]!, p('X', '0', '1')])).toBe(false);
    expect(partsValid([parts[0]!, p('', '1', '1')])).toBe(false);
  });
});

describe('what was spent', () => {
  const items = [{ orderId: 'o', number: 5, status: 'delivered', on: '2026-11-03', lineItemId: 'a', name: 'Llavero con nombre', qty: 20, taken: 20 }];
  it('starts with the first part taking what the system took', () => {
    expect(defaultFill(items, 3)).toEqual({ a: ['20', '0', '0'] });
    expect(resizeFill({ a: ['20', '7'] }, items, 3)).toEqual({ a: ['20', '7', '0'] });
    expect(resizeFill({ a: ['20', '7'] }, items, 1)).toEqual({ a: ['20'] });
  });
  it('builds the consumption of the request', () => {
    expect(buildConsumption(items, { a: ['20', '20', ''] })).toEqual([{ lineItemId: 'a', parts: [{ part: 0, quantity: 20 }, { part: 1, quantity: 20 }, { part: 2, quantity: 0 }] }]);
  });
});

describe('which correction explains an order', () => {
  const c = (id: string, createdAt: string, undoneAt: string | null, orderId: string): CorrectionView => ({
    id, kind: 'order_consumption', reason: 'count', note: null, createdAt, createdBy: 'u', undoneAt, canUndo: true, profitDeltaCents: 0, summary: { effect: { orders: [{ orderId, saleId: `s-${orderId}` }] } },
  });
  it('the latest in force; undone ones do not count', () => {
    const list = [c('1', '2026-11-01T00:00:00Z', null, 'o'), c('2', '2026-11-02T00:00:00Z', null, 'o'), c('3', '2026-11-03T00:00:00Z', '2026-11-04T00:00:00Z', 'o')];
    expect(revisionOf(list, { orderId: 'o' })?.id).toBe('2');
    expect(revisionOf(list, { saleId: 's-o' })?.id).toBe('2');
    expect(revisionOf(list, { orderId: 'x' })).toBeUndefined();
  });
});

describe('recalc dialog rows', () => {
  const sup = (id: string, before: number, after: number, orders: string[]) => ({ supplyId: id, name: id, unit: 'pza', stockBefore: before, stockAfter: after, deltaQty: after - before, negative: after < 0, rows: orders.map((o) => ({ orderId: o, orderNumber: 1, lineItemId: `${o}-${id}`, product: 'x', pieces: 1, should: 1, deducted: 0, diff: 1, spentOn: '2026-11-03', lessThanTaken: false })) });
  const list = [sup('aro', 230, 180, ['o5', 'o7']), sup('cad', 120, 50, ['o5', 'o7']), sup('ari', 120, 50, ['o5'])];
  it('a supply that is unchecked goes back to «Hoy» and leaves the count', () => {
    const rows = recalcRows(list, new Set(['ari']));
    expect(rows.map((r) => [r.on, r.change, r.after])).toEqual([[true, -50, 180], [true, -70, 50], [false, 0, 120]]);
    expect(recalcChecked(list, new Set(['ari']))).toEqual(['aro', 'cad']);
    expect(recalcChecked(list, new Set(['aro', 'cad', 'ari']))).toEqual([]);
  });
  it('counts each order once', () => { expect(recalcOrderCount(list)).toBe(2); });
});

describe('why the cost changed', () => {
  const c = (kind: CorrectionView['kind'], reason: CorrectionView['reason']) => ({ id: 'c', kind, reason, note: null, createdAt: '2026-11-21T00:00:00Z', createdBy: 'u', undoneAt: null, canUndo: true, profitDeltaCents: 0, summary: {} }) as CorrectionView;
  it('«Corregir lo gastado» with the recipe reason says «La receta usa otra cantidad»', () => { expect(reasonText(c('order_consumption', 'recipe'))).toBe('La receta usa otra cantidad'); });
  it('a recipe change keeps «Cambio de receta»', () => { expect(reasonText(c('recipe_change', null))).toBe('Cambio de receta'); });
});
