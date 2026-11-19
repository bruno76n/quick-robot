import { describe, expect, it } from 'vitest';
import { failureBucket, failureCost, failureExcess, failureReserve, failuresReport, netProfitAfterFailures } from '../src/failures';
import { orderCost, orderFailureExcess, orderFailureReserve, orderProfit, orderTotal } from '../src/orders';
import { floorPrice } from '../src/pricing';
import { costProduct } from '../src/costs';

// docs/04 §2.1 (ronda 6): kWh $3, purga 5 %, fallos 5 %; A1 mini 0.08 kW, máquina $1.80/h; PLA Blanco $0.38/g, Rojo $0.37/g.
const settings = { kwhPrice: 3, purgePct: 5, failurePct: 5 };
const printer = { costPesos: 5600, lifeHours: 4000, maintenancePerHour: 0.4, kw: 0.08 };

describe('case 2.1 · real cost of a failure', () => {
  it('2.1a placa para perro: 30 g blanco, 2.5 h → M 11.97 · L 0.60 · Q 4.50 → $17.07', () => {
    const c = failureCost({ hours: 2.5, printer, filaments: [{ grams: 30, costPerGram: 0.38 }] }, [printer], settings);
    expect(c.M).toBeCloseTo(11.97, 6);
    expect(c.L).toBeCloseTo(0.6, 6);
    expect(c.Q).toBeCloseTo(4.5, 6);
    expect(c.total).toBeCloseTo(17.07, 6);
  });
  it('2.1b tacita fallida completa: M 3.8976 · L 0.2040 · Q 1.5300 → $5.6316', () => {
    const c = failureCost({ hours: 51 / 60, printer, filaments: [{ grams: 8.6, costPerGram: 0.38 }, { grams: 1.2, costPerGram: 0.37 }] }, [printer], settings);
    expect(c.total).toBeCloseTo(5.6316, 4);
  });
  it('has no extras, supplies or failure reserve of its own', () => {
    const c = failureCost({ hours: 0, printer, filaments: [] }, [printer], settings);
    expect(c.total).toBe(0);
  });
});

describe('case 2.3 · what a failure does to an order', () => {
  const costPiece = costProduct({ hours: 2.5, extras: 0, printer, filaments: [{ grams: 30, costPerGram: 0.38 }], supplies: [] }, [printer], settings).total;
  const o10 = { status: 'accepted' as const, commissionPct: 0, payments: [], failurePct: 5, items: [{ kind: 'piece' as const, productId: 'p', name: 'Placa', qty: 1, price: 150, list: 150, cost: costPiece }] };
  it('2.3a pedido #10: piece cost 17.9684, reserve 0.8984, excess 16.1716, profit 132.03 → 115.86, floor $26 → $49', () => {
    expect(costPiece).toBeCloseTo(17.9684, 4);
    expect(orderProfit(o10)).toBeCloseTo(132.0316, 3);
    expect(Math.ceil(floorPrice(orderCost(o10), 30))).toBe(26);
    const w = { ...o10, failureLosses: [17.07] };
    expect(orderFailureReserve(w)).toBeCloseTo(0.8984, 4);
    expect(orderFailureExcess(w)).toBeCloseTo(16.1716, 4);
    expect(orderProfit(w)).toBeCloseTo(115.86, 2);
    expect((orderProfit(w) / orderTotal(w)) * 100).toBeCloseTo(77.2, 1);
    expect(Math.ceil(floorPrice(orderCost(w), 30))).toBe(49);
  });
  it('2.3b pedido #9: reserve 7.3602; one tacita fail → excess 0, profit 927.80; two → excess 3.9030, profit 923.89', () => {
    const o9 = { status: 'accepted' as const, commissionPct: 0, payments: [], failurePct: 5, items: [{ kind: 'piece' as const, productId: 't', name: 'x', qty: 1, price: 1075, list: 1075, cost: 147.2032 }] };
    expect(orderFailureReserve(o9)).toBeCloseTo(7.3602, 4);
    expect(orderProfit({ ...o9, failureLosses: [5.6316] })).toBeCloseTo(927.7968, 3);
    expect(orderFailureExcess({ ...o9, failureLosses: [5.6316, 5.6316] })).toBeCloseTo(3.903, 3);
    expect(orderProfit({ ...o9, failureLosses: [5.6316, 5.6316] })).toBeCloseTo(923.89, 2);
  });
  it('no failures: exactly as before; the reserve covers first', () => {
    expect(orderCost(o10)).toBe(costPiece);
    expect(failureExcess([], 3)).toBe(0);
    expect(failureExcess([2], 3)).toBe(0);
    expect(failureReserve(100, 5)).toBe(5);
  });
});

describe('case 2.5 · reports', () => {
  it('2.5a: real 64.20, reserve charged 56.40 → fell short 7.80; net profit 2,331.90 (37.2 %); open orders do not count', () => {
    const r = failuresReport([
      { loss: 30, bucket: 'without_order' }, { loss: 8.1, bucket: 'without_order' },
      { loss: 20, bucket: 'in_orders' }, { loss: 6.1, bucket: 'in_orders' },
      { loss: 9, bucket: 'open_orders' },
    ], 56.4);
    expect(r.withoutOrder).toBeCloseTo(38.1, 6);
    expect(r.inOrders).toBeCloseTo(26.1, 6);
    expect(r.realCost).toBeCloseTo(64.2, 6);
    expect(r.gap).toBeCloseTo(7.8, 6);
    expect(r.openOrders).toBe(9);
    const net = netProfitAfterFailures(5077, 2707, r.withoutOrder);
    expect(net).toBeCloseTo(2331.9, 6);
    expect((net / 6270) * 100).toBeCloseTo(37.2, 1);
  });
  it('buckets: no order or cancelled → without order; delivered → in orders; open → open', () => {
    expect(failureBucket(null)).toBe('without_order');
    expect(failureBucket('cancelled')).toBe('without_order');
    expect(failureBucket('delivered')).toBe('in_orders');
    for (const s of ['quoted', 'accepted', 'in_production', 'ready']) expect(failureBucket(s)).toBe('open_orders');
  });
});
