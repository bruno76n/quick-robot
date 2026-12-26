// Ronda 12 §4, case R7: «Usar lo de la última placa» fills an order's batch with what the last plate gave each piece.
import { describe, expect, it } from 'vitest';
import { activeBatch, draftFromLastPlate, lastPlateHint } from './batch';

const slots = [{ filamentId: 'negro' }, { filamentId: 'blanco' }];
const last = { on: '2026-12-12', qty: 20, minutes: 180, grams: [130, 70], parts: false };

describe('lastPlateHint', () => {
  it('reads the slots as the filaments the item prints with (another filament takes its slot\'s grams)', () => {
    expect(lastPlateHint(last, slots)).toEqual({ on: '2026-12-12', qty: 20, minutes: 180, grams: { negro: 130, blanco: 70 }, parts: false });
    expect(lastPlateHint(last, [{ filamentId: 'rojo' }, { filamentId: 'blanco' }])?.grams).toEqual({ rojo: 130, blanco: 70 });
    expect(lastPlateHint(last, [{ filamentId: 'negro' }, { filamentId: 'negro' }])?.grams).toEqual({ negro: 200 });
  });
  it('none without a last plate or when the slots do not match', () => {
    expect(lastPlateHint(undefined, slots)).toBeUndefined();
    expect(lastPlateHint(last, [{ filamentId: 'negro' }])).toBeUndefined();
  });
});

describe('draftFromLastPlate (case R7)', () => {
  it('an order of 20: 3 h and 200 g, the batch the person would have typed', () => {
    const d = draftFromLastPlate(lastPlateHint(last, slots)!, 20);
    expect(d).toEqual({ n: 20, h: '3', m: '0', grams: { negro: '130', blanco: '70' }, fromLast: true });
    expect(activeBatch(d, 20, ['negro', 'blanco'])).toEqual({ n: 20, minutes: 180, grams: { negro: 130, blanco: 70 } });
  });
  it('another number of pieces scales it: 7 → 1 h 3 min, 45.5 g and 24.5 g', () => {
    expect(draftFromLastPlate(lastPlateHint(last, slots)!, 7)).toEqual({ n: 7, h: '1', m: '3', grams: { negro: '45.5', blanco: '24.5' }, fromLast: true });
  });
});
