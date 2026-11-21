// The failed-print preview of Registrar impresión and the effect on an order use the numbers of docs/04 (cases 2.1a, 2.3a, 2.3b).
import type { PrinterView } from '@app/contract';
import { describe, expect, it } from 'vitest';
import { buildNoPiece, effectOnOrder, previewFailure } from './failures';

const settings = { kwhPriceCents: 300, purgePct: 5, failurePct: 5 };
// Bambu Lab A1 mini: $5,600 over 4,000 h + $0.40/h = $1.80/h, 0.08 kW.
const a1 = { id: 'a1', costCents: 560000, lifeHours: 4000, maintenanceCentsPerHour: 40, kw: 0.08 } as unknown as PrinterView;
const costPerGram = (id: string) => (id === 'white' ? 0.38 : 0.37);

describe('previewFailure', () => {
  it('case 2.1a: 30 g of white and 2.5 h → M 11.97 · L 0.60 · Q 4.50 → $17.07', () => {
    const c = previewFailure({ hours: 2.5, printerId: 'a1', filaments: [{ filamentId: 'white', grams: 30 }] }, [a1], costPerGram, settings);
    expect(c.M).toBeCloseTo(11.97, 6);
    expect(c.L).toBeCloseTo(0.6, 6);
    expect(c.Q).toBeCloseTo(4.5, 6);
    expect(c.total).toBeCloseTo(17.07, 6);
  });

  it('case 2.1b: a whole tacita (51 min, 8.6 g white, 1.2 g red) → $5.6316', () => {
    const c = previewFailure({ hours: 51 / 60, printerId: 'a1', filaments: [{ filamentId: 'white', grams: 8.6 }, { filamentId: 'red', grams: 1.2 }] }, [a1], costPerGram, settings);
    expect(c.total).toBeCloseTo(5.6316, 4);
  });

  it('grams at zero and no printer cost nothing but the typed hours on the average printer', () => {
    expect(previewFailure({ hours: 0, printerId: '', filaments: [{ filamentId: 'white', grams: 0 }] }, [a1], costPerGram, settings).total).toBe(0);
  });
});

describe('effectOnOrder', () => {
  it('case 2.3a: reserve $0.8984 covers the first cents; the rest ($16.17) drops the profit', () => {
    const fx = effectOnOrder({ failureReserveCents: 90, failures: [] }, 17.07);
    expect(fx.reserve).toBeCloseTo(0.9, 6);
    expect(fx.drop).toBeCloseTo(16.17, 6);
  });
  it('case 2.3b: one tacita failure fits in the reserve ($7.36); two pass it by $3.90', () => {
    const o = { failureReserveCents: 736, failures: [{ runId: 'r1', lossCents: 563 }] };
    expect(effectOnOrder({ failureReserveCents: 736, failures: [] }, 5.63).drop).toBe(0);
    expect(effectOnOrder(o, 5.63).drop).toBeCloseTo(3.9, 6);
  });
  it('a failure already linked does not count twice when it is moved or re-linked', () => {
    const o = { failureReserveCents: 736, failures: [{ runId: 'r1', lossCents: 563 }] };
    expect(effectOnOrder(o, 5.63, 'r1').drop).toBe(0);
  });
});

describe('buildNoPiece (ronda 7 §2.8)', () => {
  const base = { name: ' Llavero robot, prueba en blanco ', kind: 'test' as const, printerId: 'a1', hours: 1.5, orderId: 'o12', rows: [{ filamentId: 'pla', grams: 18 }, { filamentId: 'pet', grams: 0 }] };
  it('sends kind, text, hours, printer, filaments and order — never productId, qty, result or reason', () => {
    expect(buildNoPiece(base, '2026-11-21')).toEqual({ input: { on: '2026-11-21', kind: 'test', text: 'Llavero robot, prueba en blanco', hours: 1.5, printerId: 'a1', filaments: [{ filamentId: 'pla', grams: 18 }], orderId: 'o12' } });
  });
  it('needs a name of 1–80 characters, some grams, and a printer when there are hours', () => {
    expect(buildNoPiece({ ...base, name: '  ' }, 'd')).toEqual({ error: 'name' });
    expect(buildNoPiece({ ...base, name: 'x'.repeat(81) }, 'd')).toEqual({ error: 'name' });
    expect(buildNoPiece({ ...base, rows: [{ filamentId: 'pla', grams: 0 }] }, 'd')).toEqual({ error: 'grams' });
    expect(buildNoPiece({ ...base, printerId: '' }, 'd')).toEqual({ error: 'printer' });
    expect('input' in buildNoPiece({ ...base, printerId: '', hours: 0, orderId: null }, 'd')).toBe(true);
  });
});
