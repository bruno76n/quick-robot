import { describe, expect, it } from 'vitest';
import { cancelOutcome, netMarginPct } from '../src/cancellation';
import { failureCost, netProfitAfterFailures } from '../src/failures';

// docs/04 §7 (ronda 7, caso 2.6): pedido #11 de $500 con anticipo de $200; 30 g de PLA Blanco y 2.5 h descontados.
const settings = { kwhPrice: 3, purgePct: 5, failurePct: 5 };
const printer = { costPesos: 5600, lifeHours: 4000, maintenancePerHour: 0.4, kw: 0.08 };
const loss = failureCost({ hours: 2.5, printer, filaments: [{ grams: 30, costPerGram: 0.38 }] }, [printer], settings).total;

describe('case 2.6a · cancel with a deposit', () => {
  it('the suggested loss is the case 2.1a of ronda 6: $17.07', () => expect(loss).toBeCloseTo(17.07, 6));
  it('devolví $80 → retenido $120, efecto $102.93', () => {
    const o = cancelOutcome(200, 80, loss);
    expect(o.kind).toBe('partial');
    expect(o.retained).toBe(120);
    expect(o.profitEffect).toBeCloseTo(102.93, 2);
  });
  it('se devolvió todo → nada retenido, efecto −$17.07', () => {
    const o = cancelOutcome(200, 200, loss);
    expect(o.kind).toBe('all');
    expect(o.retained).toBe(0);
    expect(o.profitEffect).toBeCloseTo(-17.07, 2);
  });
  it('me lo quedé → todo retenido, efecto $182.93', () => {
    const o = cancelOutcome(200, 0, loss);
    expect(o.kind).toBe('none');
    expect(o.retained).toBe(200);
    expect(o.profitEffect).toBeCloseTo(182.93, 2);
  });
  it('without a deposit or a loss nothing happens', () => {
    expect(cancelOutcome(0, 0, 0)).toEqual({ kind: 'none', retained: 0, profitEffect: 0 });
  });
});

describe('case 2.6b · Reports with a cancelled order', () => {
  it('gross 5,077 + 120 = 5,197; losses without order 38.10 + 17.07; net $2,434.83; margin 38.1 %', () => {
    const o = cancelOutcome(200, 80, loss);
    const gross = 5077 + o.retained;
    const withoutOrder = 38.1 + loss;
    expect(gross).toBe(5197);
    expect(withoutOrder).toBeCloseTo(55.17, 2);
    const net = netProfitAfterFailures(gross, 2707, withoutOrder);
    expect(net).toBeCloseTo(2434.83, 2);
    expect(netMarginPct(net, 6270, o.retained)).toBeCloseTo(38.1, 1);
  });
  it('no income at all gives 0 %', () => expect(netMarginPct(-5, 0, 0)).toBe(0));
});
