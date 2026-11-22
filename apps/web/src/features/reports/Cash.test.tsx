// Ronda 9 · E (docs/mejoras/ronda-9.md §2.6, reference/ronda-9/reportes.html): «Dinero que entró y salió» under the five figures of Reportes:
// Cobrado · Salidas · Diferencia (green when it is zero or more, red when it is negative), the line that says it is not the profit, and the
// same three figures in «Copiar resumen».
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Cash } from './Cash';
import type { Report } from './api';
import { summaryText } from './ReportsPage';

afterEach(cleanup);

const R = (o: Partial<Report> = {}) => ({
  range: { from: '2026-10-15', to: '2026-11-13', days: 30, unit: 'week', period: '30' },
  totals: { incomeCents: 627000, commissionCents: 8500, costCents: 111000, profitCents: 507700, pieces: 49, marginPct: 81, count: 13, listCents: 0, discountCents: 0 }, previous: null,
  byChannel: [], topProducts: [], expensesCents: 270700, hasExpenses: true, netProfitCents: 237000, ordersNow: { active: 0, owedCents: 0 },
  operatingExpensesCents: 270700, materialPurchasesCents: 150000, outflowsCents: 420700, collectedCents: 590000, cashDiffCents: 169300, ...o,
}) as unknown as Report;

const figures = () => [...screen.getByTestId('cash').querySelectorAll('.kp')].map((k) => [k.className, k.querySelector('dt')!.textContent, k.querySelector('dd')!.firstChild!.textContent, k.querySelector('small')?.textContent ?? null]);

describe('Reportes · Dinero que entró y salió', () => {
  it('has its heading with the note on the right and the three figures with their lines (case 10.3: +$1,693)', () => {
    render(<Cash R={R()} />);
    const h = screen.getByRole('heading', { name: /Dinero que entró y salió/ });
    expect(h.textContent).toBe('Dinero que entró y salió lo que te pagaron y lo que pagaste en el periodo');
    expect(figures()).toEqual([
      ['kp', 'Cobrado', '$5,900', 'ventas y abonos cobrados'],
      ['kp', 'Salidas', '$4,207', '$2,707 de operación · $1,500 de material'],
      ['kp net', 'Diferencia', '+$1,693', null],
    ]);
  });

  it('says that it is not the profit', () => {
    render(<Cash R={R()} />);
    expect(screen.getByText('No es la ganancia: aquí cuenta lo que compraste de material aunque todavía no lo uses, y solo lo que ya te pagaron.')).toBeTruthy();
  });

  it('a negative difference is signed with the minus and red', () => {
    render(<Cash R={R({ collectedCents: 100000, cashDiffCents: -320700 })} />);
    expect(figures()[2]).toEqual(['kp bad', 'Diferencia', '−$3,207', null]);
  });

  it('a difference of zero is green, with no sign (nothing in red when nothing happened, case 10.5)', () => {
    render(<Cash R={R({ collectedCents: 0, outflowsCents: 0, operatingExpensesCents: 0, materialPurchasesCents: 0, cashDiffCents: 0 })} />);
    expect(figures()).toEqual([
      ['kp', 'Cobrado', '$0', 'ventas y abonos cobrados'],
      ['kp', 'Salidas', '$0', '$0 de operación · $0 de material'],
      ['kp net', 'Diferencia', '$0', null],
    ]);
  });

  it('is a strip of the app (the same Kpis component, three figures) and not part of the five of the period', () => {
    render(<Cash R={R()} />);
    expect(screen.getByTestId('cash').querySelector('dl')!.className).toBe('kps n3 row');
  });
});

describe('Copiar resumen', () => {
  it('adds Cobrado, Salidas and Diferencia after the expenses, in one line like the others', () => {
    const lines = summaryText(R(), 'Eje Z').split('\n');
    const at = lines.findIndex((l) => l.startsWith('Gastos del negocio:'));
    expect(lines[at]).toBe('Gastos del negocio: $2,707 · Ganancia real: $2,370');
    expect(lines[at + 1]).toBe('Cobrado: $5,900 · Salidas: $4,207 · Diferencia: +$1,693');
  });

  it('a negative difference goes with the minus', () => {
    expect(summaryText(R({ cashDiffCents: -50000 }), 'Eje Z')).toContain('Diferencia: −$500');
  });
});
