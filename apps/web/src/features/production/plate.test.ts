// Ronda 10 · C: «Registrar placa» shows the numbers of cases P2 and P3 and sends the body of docs/12 › logPlate.
import { describe, expect, it } from 'vitest';
import { buildPlate, expandRows, joinedAfter, partColour, previewPlate, realOf, type PieceInfo, type PlateDraft, type RowDraft } from './plate';

const mono: PieceInfo = { id: 'mono', name: 'Mono de nieve', hours: 47 / 60, prepMinutes: 8, tracksStock: true, filaments: [{ filamentId: 'w', grams: 22, minutes: 35 }, { filamentId: 'b', grams: 4, minutes: 12 }] };
const llavero: PieceInfo = { id: 'llav', name: 'Llavero con switch', hours: 25 / 60, prepMinutes: 6, tracksStock: true, filaments: [{ filamentId: 'b', grams: 9 }] };
const servi: PieceInfo = { id: 'serv', name: 'Servilletero con logo', hours: 2.5, tracksStock: true, filaments: [{ filamentId: 'b', grams: 45 }] };
const pieces = new Map([mono, llavero, servi].map((p) => [p.id, p]));
const row = (over: Partial<RowDraft>): RowDraft => ({ key: over.productId ?? 'k', productId: '', part: null, qty: '1', dest: 'stock', failed: '', ...over });
const rows = [row({ productId: 'mono', part: 1, qty: '4' }), row({ productId: 'llav', qty: '5', dest: 'order:item12' }), row({ productId: 'serv', qty: '1' })];
const draft = (over: Partial<PlateDraft> = {}): PlateDraft => ({ on: '2026-12-16', printerId: 'p1s', rows, realH: '', realM: '', realG: {}, failed: false, spools: {}, photoFileId: null, ...over });
const per = (minutes: number, qty: number) => Math.round((minutes / qty) * 100) / 100;

describe('Registrar placa (ronda 10 · C)', () => {
  it('caso P2: printing 323 min, preparation 8, computed 331 min and 106 g; each piece 12.30, 25.62 and 153.72 min', () => {
    const s = previewPlate(rows, pieces, { minutes: null, grams: null });
    expect([s.printing, s.prep, s.computed]).toEqual([323, 8, 331]);
    expect(s.gramsComputed).toEqual({ b: 106 });
    expect(s.exact.map((r, i) => per(r.minutes, [4, 5, 1][i]!))).toEqual([12.3, 25.62, 153.72]);
  });

  it('caso P3: with the slicer at 5 h 10 min and 100 g each mono part takes 11.52 min and 3.77 g', () => {
    const real = realOf({ realH: '5', realM: '10', realG: { b: '100' } });
    expect(real).toEqual({ minutes: 310, grams: { b: 100 } });
    const s = previewPlate(rows, pieces, real);
    expect(per(s.exact[0]!.minutes, 4)).toBe(11.52);
    expect(per(s.exact[0]!.grams.b!, 4)).toBe(3.77);
  });

  it('sends one row per line with its part, its order item and, only when something failed, the failed pieces', () => {
    const out = buildPlate(draft({ failed: true, rows: [{ ...rows[0]!, failed: '1' }, rows[1]!, rows[2]!], realH: '5', realM: '10', realG: { b: '100' }, spools: { b: 's4' } }));
    expect(out).toEqual({ input: {
      on: '2026-12-16', printerId: 'p1s',
      rows: [
        { productId: 'mono', partSlot: 1, qty: 4, reason: 'stock', failedQty: 1 },
        { productId: 'llav', qty: 5, reason: 'order', orderItemId: 'item12' },
        { productId: 'serv', qty: 1, reason: 'stock' },
      ],
      real: { minutes: 310, grams: [{ filamentId: 'b', grams: 100 }] },
      spools: [{ filamentId: 'b', spoolId: 's4' }],
    } });
    // «Todo bien» never sends failed pieces, whatever was typed before.
    expect(buildPlate(draft({ rows: [{ ...rows[0]!, failed: '2' }] }))).toEqual({ input: { on: '2026-12-16', printerId: 'p1s', rows: [{ productId: 'mono', partSlot: 1, qty: 4, reason: 'stock' }] } });
  });

  it('refuses a plate without printer, without pieces or with a row of 0', () => {
    expect(buildPlate(draft({ printerId: '' }))).toEqual({ error: 'printer' });
    expect(buildPlate(draft({ rows: [row({})] }))).toEqual({ error: 'rows' });
    expect(buildPlate(draft({ rows: [row({ productId: 'serv', qty: '0' })] }))).toEqual({ error: 'qty' });
  });

  it('parts are named by their colour, and pieces join at the minimum of every part (caso P4)', () => {
    expect(partColour({ material: 'PLA', color: 'Blanco' }, [{ color: 'Blanco' }, { color: 'Negro' }])).toBe('blanca');
    expect(partColour({ material: 'PLA', color: 'Verde' }, [{ color: 'Verde' }])).toBe('verde');
    expect(partColour({ material: 'PETG', color: 'Blanco' }, [{ color: 'Blanco' }, { color: 'Blanco' }])).toBe('PETG blanca');
    expect(joinedAfter(2, [4, 0], { 1: 4 })).toBe(4);
    expect(joinedAfter(2, [6, 0], { 1: 4 })).toBe(4);
    expect(joinedAfter(2, [0, 0], { 1: 4 })).toBe(0);
  });
});

describe('another filament in a row (ronda 10 · E, §4)', () => {
  it('a row in PETG: its grams by density, the same time; the other rows untouched (caso F1 inside a plate)', () => {
    const petg = [{ slot: 0, filamentId: 'petg', grams: 9.2 }];
    const s = previewPlate([row({ productId: 'llav', qty: '5', over: petg }), row({ productId: 'serv', qty: '1' })], pieces, { minutes: null, grams: null });
    expect(s.gramsComputed).toEqual({ petg: 46, b: 45 });
    expect([s.printing, s.prep]).toEqual([5 * 25 + 150, 6]);
  });

  it('a part in another filament changes only that part', () => {
    const s = previewPlate([row({ productId: 'mono', part: 1, qty: '4', over: [{ slot: 1, filamentId: 'r', grams: 4 }] })], pieces, { minutes: null, grams: null });
    expect(s.gramsComputed).toEqual({ r: 16 });
  });

  it('an order row takes its item\'s filament unless the row says otherwise', () => {
    const item = [{ slot: 0, filamentId: 'petg', grams: 9.2 }];
    const overOf = (r: RowDraft) => r.over ?? (r.dest === 'order:item12' ? item : []);
    expect(previewPlate([row({ productId: 'llav', qty: '5', dest: 'order:item12' })], pieces, { minutes: null, grams: null }, overOf).gramsComputed).toEqual({ petg: 46 });
    expect(previewPlate([row({ productId: 'llav', qty: '5', dest: 'order:item12', over: [] })], pieces, { minutes: null, grams: null }, overOf).gramsComputed).toEqual({ b: 45 });
  });

  it('the body: filamentOverrides only on a row whose filament was touched ([] = the piece\'s own on purpose)', () => {
    const out = buildPlate(draft({ rows: [row({ productId: 'llav', qty: '5', over: [{ slot: 0, filamentId: 'petg', grams: 9.2 }] }), row({ productId: 'serv', qty: '1' }), row({ productId: 'mono', qty: '1', dest: 'order:i1', over: [] })] }));
    if ('error' in out) throw new Error(out.error);
    expect(out.input.rows.map((r) => r.filamentOverrides)).toEqual([[{ slot: 0, filamentId: 'petg', grams: 9.2 }], undefined, []]);
  });
});

describe('«Guardar también como variante» in a row (ronda 10 · F, §4.6)', () => {
  const petg = [{ slot: 0, filamentId: 'petg', grams: 9.2 }];
  const asV = { filKey: '0:petg', label: 'PETG Negro' };
  const body = (r: Partial<RowDraft>) => { const out = buildPlate(draft({ rows: [row({ productId: 'llav', qty: '5', ...r })] })); if ('error' in out) throw new Error(out.error); return out.input.rows[0]!; };
  it('checked on a complete row for Existencias in another filament: the row carries saveAsVariant with its label', () => {
    expect(body({ over: petg, asVariant: asV })).toMatchObject({ filamentOverrides: petg, saveAsVariant: { label: 'PETG Negro' } });
  });
  it('not sent for an order, a test, a part, the piece\'s own filament, or when the filament changed after checking it', () => {
    expect(body({ over: petg, asVariant: asV, dest: 'order:i1' })).not.toHaveProperty('saveAsVariant');
    expect(body({ over: petg, asVariant: asV, dest: 'test' })).not.toHaveProperty('saveAsVariant');
    expect(body({ over: petg, asVariant: asV, part: 0 })).not.toHaveProperty('saveAsVariant');
    expect(body({ asVariant: asV })).not.toHaveProperty('saveAsVariant');
    expect(body({ over: [{ slot: 0, filamentId: 'r', grams: 9 }], asVariant: asV })).not.toHaveProperty('saveAsVariant');
  });
});

describe('a part row sends only the filament of the slot it prints (review, ronda 10 · G)', () => {
  it('an order item in PETG on the white slot and the black part changed to red: only slot 1 is sent', () => {
    const out = buildPlate(draft({ rows: [row({ productId: 'mono', part: 1, qty: '4', over: [{ slot: 0, filamentId: 'petg', grams: 22.6 }, { slot: 1, filamentId: 'r', grams: 4 }] })] }));
    if ('error' in out) throw new Error(out.error);
    expect(out.input.rows[0]!.filamentOverrides).toEqual([{ slot: 1, filamentId: 'r', grams: 4 }]);
  });
});

describe('«Varios colores» (ronda 11 §4)', () => {
  // Caso C1: Tecla, preparation 6 min, 14 min each, 2 g of white and 0.3 g of letter (black, yellow and red are the same material).
  const tecla: PieceInfo = { id: 'tecla', name: 'Tecla', hours: 14 / 60, prepMinutes: 6, tracksStock: true, filaments: [{ filamentId: 'w', grams: 2 }, { filamentId: 'k', grams: 0.3 }] };
  const tp = new Map([[tecla.id, tecla]]);
  const same = (own: { grams: number }) => own.grams;
  const one = row({ productId: 'tecla', key: 'c1', colours: { slot: 1, list: [
    { key: 'a', filamentId: 'k', qty: '20', failed: '' }, { key: 'b', filamentId: 'y', qty: '20', failed: '' }, { key: 'c', filamentId: 'r', qty: '20', failed: '' }, { key: 'd', filamentId: '', qty: '', failed: '' },
  ] } });
  const three = [row({ key: 'x', productId: 'tecla', qty: '20' }), row({ key: 'y', productId: 'tecla', qty: '20', over: [{ slot: 1, filamentId: 'y', grams: 0.3 }] }), row({ key: 'z', productId: 'tecla', qty: '20', over: [{ slot: 1, filamentId: 'r', grams: 0.3 }] })];

  it('caso C1: 20 black, 20 yellow and 20 red: 6 + 60 × 14 = 846 min; 120 g of white and 6 g of each letter; the same as three rows', () => {
    const flat = expandRows([one], tp, same);
    const s = previewPlate(flat, tp, { minutes: null, grams: null });
    expect(s.computed).toBe(846);
    expect(s.gramsComputed).toEqual({ w: 120, k: 6, y: 6, r: 6 });
    expect(s).toEqual(previewPlate(three, tp, { minutes: null, grams: null }));
  });

  it('is sent as three rows of the piece, with the body of three rows of «Un color»', () => {
    const body = (rs: RowDraft[]) => { const out = buildPlate(draft({ rows: rs })); return 'input' in out ? out.input.rows : out; };
    expect(body(expandRows([one], tp, same))).toEqual(body(three));
  });
});
