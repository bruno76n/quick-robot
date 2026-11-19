import { describe, expect, it } from 'vitest';
import { activeBatch, draftFromPiece, draftMinutes, timeText } from './batch';

describe('batch drafts', () => {
  it('starts with the piece times n', () => {
    const d = draftFromPiece(51 / 60, [{ filamentId: 'w', grams: 8.6 }, { filamentId: 'r', grams: 1.2 }], 25);
    expect(d).toEqual({ n: 25, h: '21', m: '15', grams: { w: '215', r: '30' } });
  });
  it('is active only with its n and a time over zero', () => {
    const d = { n: 25, h: '6', m: '21', grams: { w: '207', r: '24.04' } };
    expect(draftMinutes(d)).toBe(381);
    expect(activeBatch(d, 25, ['w', 'r'])).toEqual({ n: 25, minutes: 381, grams: { w: 207, r: 24 } });
    expect(activeBatch(d, 20, ['w', 'r'])).toBeNull();
    expect(activeBatch({ ...d, h: '0', m: '0' }, 25, ['w'])).toBeNull();
    expect(activeBatch({ ...d, grams: { w: '-3' } }, 25, ['w'])?.grams.w).toBe(0);
  });
  it('writes times', () => {
    expect([timeText(51), timeText(381), timeText(120), timeText(435)]).toEqual(['51 min', '6 h 21 min', '2 h', '7 h 15 min']);
  });
});
