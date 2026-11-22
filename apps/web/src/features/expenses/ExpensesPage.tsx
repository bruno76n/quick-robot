// Gastos (docs/06 §13; ronda-3 §6, ronda-9 §2.6, reference/ronda-9/gastos.html): all the money that goes out. Strip of the last 30 days
// (Salidas · Gastos de operación · Compra de material), the list of the chosen period as a table (period as a segmented switch,
// exception 1), and beside it the operating expenses by category, the purchases of material and the break-even.
import { useEffect, useState } from 'react';
import { PageHead } from '../../components/AppShell';
import { Button } from '../../components/Button';
import { HBarList } from '../../components/charts';
import { Kpis } from '../../components/Kpis';
import { Mascot } from '../../components/Mascot';
import { Meter } from '../../components/Meter';
import { Panel } from '../../components/Panel';
import { Pill } from '../../components/Pill';
import { Table, Td, Th } from '../../components/Table';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { centsTotal, date, pct } from '../../lib/format';
import { todayLocal } from '../../lib/input';
import { useReport } from '../reports/api';
import { PERIODS, rangeText, type Period } from '../reports/ReportsPage';
import { rt } from '../reports/text';
import { onNewExpenseRequest, takeNewExpenseRequest } from '../../components/CommandPalette';
import { useExpenses, type ExpenseList, type ExpenseView } from './api';
import { ExpenseDialog } from './ExpenseDialog';
import './expenses.css';

const L = es.screens.expenses;

export const addDays = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const when = (g: ExpenseView) => (g.recurring ? `${t('screens.expenses.monthlyFrom', { from: date(g.on) })}${g.endsOn ? t('screens.expenses.until', { to: date(g.endsOn) }) : ''}` : date(g.on));

export function ExpensesPage() {
  const today = todayLocal();
  const from30 = addDays(today, -29);
  const last30 = useExpenses(from30, today).data;
  const all = useExpenses().data;
  const R = useReport('30').data;
  const [period, setPeriod] = useState<Period>('todo');
  const listFrom = period === 'todo' ? undefined : addDays(today, -(Number(period) - 1));
  const list = useExpenses(listFrom, period === 'todo' ? undefined : today).data;
  const [dlg, setDlg] = useState<ExpenseView | 'new' | null>(() => (takeNewExpenseRequest() ? 'new' : null));
  useEffect(() => onNewExpenseRequest(() => setDlg('new')), []);
  const actions = <Button variant="primary" icon="plus" onClick={() => setDlg('new')}>{L.newExpense}</Button>;
  const dialog = dlg ? <ExpenseDialog expense={dlg === 'new' ? null : dlg} onClose={() => setDlg(null)} /> : null;
  if (all && !all.total) {
    return (
      <>
        <PageHead title={L.title} sub={L.sub} actions={actions} />
        <div className="empty-card"><Mascot size={64} /><p>{L.empty}</p><Button variant="primary" icon="plus" onClick={() => setDlg('new')}>{L.firstExpense}</Button></div>
        {dialog}
      </>
    );
  }
  const g30 = last30?.operatingExpensesCents ?? 0;
  const T = R?.totals;
  const income = T?.incomeCents ?? 0;
  const profit = T?.profitCents ?? 0;
  const items = [...(list?.items ?? [])].sort((x, y) => y.on.localeCompare(x.on));
  return (
    <>
      <PageHead title={L.title} sub={t('screens.expenses.subRange', { range: rangeText(from30, today) })} actions={actions} />
      {last30 ? (
        <div className="exp-kps" data-testid="expenses-summary"><Kpis label={L.figures} items={[
          { label: L.kOut, value: centsTotal(last30.outflowsCents), sub: L.kOutSub },
          { label: L.operating, value: centsTotal(g30), sub: t('screens.expenses.operatingSub', { fixed: centsTotal(last30.fixedPerMonthCents) }) },
          { label: L.material, value: centsTotal(last30.materialPurchasesCents), sub: L.materialSub },
        ]} /></div>
      ) : <div className="skel" />}
      <div className="exp-h">
        <h2 className="gap">{L.all}</h2>
        <div className="seg" role="group" aria-label={L.periodLabel}>
          {PERIODS.map((p) => <button key={p} type="button" className={p === period ? 'on' : undefined} aria-pressed={p === period} onClick={() => setPeriod(p)}>{es.screens.reports.periods[p]}</button>)}
        </div>
      </div>
      {list ? <p className="hint" data-testid="expenses-period">{rt('screens.expenses.periodTotal', { total: centsTotal(list.outflowsCents), fixed: centsTotal(list.fixedPerMonthCents) }, { total: '', fixed: '' })}</p> : null}
      <div className="exp-grid">
        <div data-testid="expense-list">
          <Panel flush className="exp-p">
            {list && !items.length ? <p className="muted exp-none">{L.noneInPeriod}</p> : (
              <Table fit className="big" head={<><Th>{L.colDate}</Th><Th>{L.colConcept}</Th><Th hideSm>{L.colType}</Th><Th r>{L.colAmount}</Th></>}>
                {items.map((g) => (
                  <tr key={g.id} className="click" tabIndex={0} onClick={() => setDlg(g)} onKeyDown={(e) => { if (e.key === 'Enter') setDlg(g); }}>
                    <Td className="nw num">{date(g.on)}</Td>
                    <Td><b className="exp-c">{g.concept}</b><span className="meta">{g.recurring ? `${g.category} · ${when(g)}` : g.category}</span></Td>
                    <Td hideSm>{g.material ? <Pill>{L.materialType}</Pill> : g.recurring ? <Pill tone="info">{L.fixedType}</Pill> : <Pill>{L.variableType}</Pill>}</Td>
                    <Td r className="num">{centsTotal(g.amountCents)}{g.recurring ? <span className="meta">{L.perMonth}</span> : null}</Td>
                  </tr>
                ))}
              </Table>
            )}
          </Panel>
        </div>
        <Side list={list} operatingCents={g30} income={income} profit={profit} />
      </div>
      {dialog}
    </>
  );
}

/** Beside the table: the operating expenses by category, the purchases of material (only when there are) and the break-even of the last 30 days. */
function Side({ list, operatingCents: g30, income, profit }: { list: ExpenseList | undefined; operatingCents: number; income: number; profit: number }) {
  const mg = income > 0 ? profit / income : 0;
  const goal = mg > 0 ? g30 / mg : 0;
  const reached = goal > 0 ? Math.min(100, (income / goal) * 100) : 100;
  const cats = list?.byCategory ?? [];
  const materialCats = list?.materialByCategory ?? [];
  return (
    <div className="exp-side">
      <Panel title={L.operating} aside={<span className="meta">{L.byCategory}</span>}>
        {cats.length ? <HBarList label={`${L.operating} ${L.byCategory}`} items={cats.map((c) => ({ key: c.category, label: c.category, value: c.cents, display: centsTotal(c.cents) }))} /> : <p className="meta">{L.noneInPeriod}</p>}
      </Panel>
      {materialCats.length ? (
        <Panel title={L.material} aside={<span className="meta">{L.materialAside}</span>}>
          <HBarList label={`${L.material} ${L.byCategory}`} items={materialCats.map((c) => ({ key: c.category, label: c.category, value: c.cents, display: centsTotal(c.cents) }))} />
          <p className="meta mt">{L.materialWhy}</p>
        </Panel>
      ) : null}
      <Panel title={L.breakEven}>
        {goal ? (
          <>
            <p className="meta">{rt('screens.expenses.breakEvenText', { expenses: centsTotal(g30), margin: pct(mg * 100), goal: centsTotal(goal) }, { expenses: '', margin: '', goal: '' })}</p>
            <div className="eq">
              <Meter value={reached} tone={reached >= 100 ? 'ok' : ''} label={L.breakEven} />
              <div className="eq-t"><span>{rt('screens.expenses.sold', { value: centsTotal(income) }, { value: '' })}</span><span>{rt('screens.expenses.goal', { value: centsTotal(goal) }, { value: '' })}</span></div>
              {reached >= 100 ? <Pill tone="ok">{L.reached}</Pill> : <Pill tone="warn">{t('screens.expenses.missing', { value: centsTotal(goal - income) })}</Pill>}
            </div>
          </>
        ) : <p className="meta">{L.noMargin}</p>}
      </Panel>
    </div>
  );
}
