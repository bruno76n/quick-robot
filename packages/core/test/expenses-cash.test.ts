// Ronda 9 · §2.6 (docs/04 §10): operating expenses against purchases of material, outflows, what was collected and the difference.
// Cases 10.2 to 10.5 (and 10.1 stays in sell.test.ts: nothing about a plain expense changes).
import { describe, expect, it } from 'vitest';
import { collectedInRange, cashDifference, expensesInRange, fixedPerMonth, investmentRecovered, inventoryValue, netProfitAfterFailures, operatingOnly, splitExpenses, type ExpenseData } from '../src';
import { aSpool } from './builders';

const once = (amount: number, on: string, material = false): ExpenseData => ({ on, amount, recurring: false, endsOn: null, ...(material ? { material } : {}) });
const FROM = '2026-10-15';
const TO = '2026-11-13';

// Case 10.2 of the plan: operating $2,707 (rent, services, advertising, maintenance, finishing) and $1,500 of material ($520 + $300 filament, $680 supplies).
const operating = [once(2707, '2026-11-01')];
const material = [once(520, '2026-11-12', true), once(680, '2026-11-06', true), once(300, '2026-11-05', true)];

describe('splitExpenses (case 10.2)', () => {
  it('operating $2,707 · material $1,500 · outflows $4,207; net profit is the same as without the purchases ($2,370)', () => {
    const s = splitExpenses([...operating, ...material], FROM, TO);
    expect(s).toEqual({ operating: 2707, material: 1500, outflows: 4207 });
    expect(netProfitAfterFailures(5077, s.operating, 0)).toBe(2370);
    expect(netProfitAfterFailures(5077, splitExpenses(operating, FROM, TO).operating, 0)).toBe(2370);
  });
  it('without a material flag everything is operating, exactly like before (same numbers as expensesInRange)', () => {
    const list = [once(1500, '2026-11-01'), once(180, '2026-11-09'), { on: '2026-10-01', amount: 1000, recurring: true, endsOn: null }];
    const s = splitExpenses(list, FROM, TO);
    expect(s.material).toBe(0);
    expect(s.operating).toBeCloseTo(expensesInRange(list, FROM, TO), 10);
    expect(s.outflows).toBeCloseTo(s.operating, 10);
  });
  it('a recurring purchase of material is prorated like any recurring expense, and stays out of operating and of the fixed per month', () => {
    const monthly: ExpenseData = { on: '2026-10-01', amount: 1000, recurring: true, endsOn: null, material: true };
    const s = splitExpenses([monthly, ...operating], '2026-11-01', '2026-11-30');
    expect(s.material).toBeCloseTo(985.63, 2);
    expect(s.operating).toBe(2707);
    expect(fixedPerMonth(operatingOnly([monthly, { on: '2026-10-01', amount: 2250, recurring: true, endsOn: null }]), '2026-11-13')).toBe(2250);
  });
});

describe('collected and the difference (case 10.3)', () => {
  const sales = [{ on: '2026-11-03', amount: 3000 }, { on: '2026-11-10', amount: 2900 }];
  it('collected $5,900 − outflows $4,207 = +$1,693', () => {
    const collected = collectedInRange(sales, FROM, TO);
    expect(collected).toBe(5900);
    expect(cashDifference(collected, splitExpenses([...operating, ...material], FROM, TO).outflows)).toBe(1693);
  });
  it('a $200 refund in the period: collected $5,700 and the difference +$1,493', () => {
    const collected = collectedInRange([...sales, { on: '2026-11-11', amount: -200 }], FROM, TO);
    expect(collected).toBe(5700);
    expect(cashDifference(collected, 4207)).toBe(1493);
  });
  it('only what falls inside the period counts (both ends included)', () => {
    expect(collectedInRange([{ on: '2026-10-14', amount: 10 }, { on: FROM, amount: 20 }, { on: TO, amount: 30 }, { on: '2026-11-14', amount: 40 }], FROM, TO)).toBe(50);
    expect(collectedInRange([], FROM, TO)).toBe(0);
  });
});

describe('investment recovered and a new workshop (cases 10.4 and 10.5)', () => {
  it('10.4: a $6,000 «Compra de equipo» is not subtracted: net stays $4,000 and the printers recover 16.7 % and 50 %', () => {
    const printers = [{ id: 'p1', costPesos: 6000, hours: 100 }, { id: 'p2', costPesos: 6000, hours: 300 }];
    const list = [once(1000, '2026-11-02'), once(6000, '2026-11-08', true)];
    const { operating: op } = splitExpenses(list, '1900-01-01', '2026-11-13');
    const r = investmentRecovered(5000, op, printers);
    expect(r.net).toBe(4000);
    expect(r.perPrinter.map((x) => [x.contribution, Math.round(x.pct * 10) / 10])).toEqual([[1000, 16.7], [3000, 50]]);
  });
  it('10.5: ten spools of $300 and no expenses: outflows $0, net profit $0, inventory $3,000, nothing in red', () => {
    const spools = Array.from({ length: 10 }, (_, i) => aSpool({ id: `s${i}`, number: i + 1, purchasedOn: '2026-11-01', costPesos: 300, shippingPesos: 0, grams: 1000 }));
    const s = splitExpenses([], '1900-01-01', '2026-11-13');
    expect(s).toEqual({ operating: 0, material: 0, outflows: 0 });
    expect(netProfitAfterFailures(0, s.operating, 0)).toBe(0);
    expect(inventoryValue(spools)).toBe(3000);
  });
});
