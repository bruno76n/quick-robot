// Registrar / editar gasto (docs/06 §13; ronda 9 §2.6, reference/ronda-9/gasto-nuevo.html): the fields of always; by the category chosen, a notice
// says whether it is subtracted from the profit or it is a purchase of material (money out that is not subtracted again).
import { useState } from 'react';
import { ConfirmButton } from '../../components/ConfirmButton';
import { Dialog } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { toast } from '../../components/Toast';
import { UnitInput } from '../../components/UnitInput';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { parseNumber, todayLocal } from '../../lib/input';
import { materialsHref } from '../../lib/materials';
import { go } from '../../lib/nav';
import { useWrite } from '../../lib/mutate';
import { useSettings, useSupplies } from '../../lib/queries';
import { expensesApi, type ExpenseView } from './api';
import { similarSupply } from './similar';

const L = es.screens.expenses;

export function ExpenseDialog({ expense, onClose }: { expense: ExpenseView | null; onClose: () => void }) {
  const entries = useSettings().data?.catalogs.expenseCategories ?? [];
  const cats = entries.map((c) => c.name);
  const [f, setF] = useState({ concept: expense?.concept ?? '', category: expense?.category ?? '', amount: expense ? String(expense.amountCents / 100) : '', on: expense?.on ?? todayLocal(), endsOn: expense?.endsOn ?? '', recurring: expense?.recurring ?? false });
  const category = f.category || cats[0] || '';
  const options = category && !cats.includes(category) ? [category, ...cats] : cats;
  // A category that left the list keeps what the server said of the expense.
  const material = entries.find((c) => c.name === category)?.isMaterialPurchase ?? (expense?.category === category && expense.material);
  const supplies = useSupplies().data?.items ?? [];
  const similar = expense ? undefined : similarSupply(f.concept, supplies);
  const example = (L.categoryExamples as Record<string, string>)[category];
  const set = (k: 'concept' | 'category' | 'amount' | 'on' | 'endsOn') => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const save = useWrite(() => {
    const input = { on: f.on, concept: f.concept.trim(), category, amountCents: Math.round(Math.max(0, parseNumber(f.amount)) * 100), recurring: f.recurring, endsOn: f.recurring && f.endsOn ? f.endsOn : null };
    return expense ? expensesApi.update(expense.id, input) : expensesApi.create(input);
  }, { touches: ['expenses', 'reports', 'home', 'printers'], ok: () => es.toast['expense.saved'], onDone: onClose });
  const del = useWrite(() => expensesApi.remove(expense!.id), {
    touches: ['expenses', 'reports', 'home', 'printers'], ok: () => es.toast['expense.deleted'], onDone: onClose,
    undo: () => () => expensesApi.restore(expense!.id),
  });
  const submit = () => {
    if (!f.concept.trim()) { toast(es.fields['expense.concept.required']); return; }
    if (parseNumber(f.amount) <= 0) { toast(es.fields['expense.amount.required']); return; }
    if (f.recurring && f.endsOn && f.endsOn < f.on) { toast(es.fields['expense.endsOn.before_start']); return; }
    save.mutate(undefined);
  };
  return (
    <Dialog open title={expense ? L.editTitle : L.newTitle} onClose={onClose} busy={save.isPending} onSubmit={submit}>
      <Field label={L.concept}><input name="concepto" value={f.concept} onChange={set('concept')} placeholder={L.conceptPlaceholder} /></Field>
      <div className="grid2">
        <Field label={L.category}><select name="cat" value={category} onChange={set('category')}>{options.map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>
        <Field label={L.amount}><UnitInput unit="$" name="monto" inputMode="decimal" value={f.amount} onChange={set('amount')} placeholder="0" /></Field>
      </div>
      {example ? <p className="note" data-testid="expense-example">{category}: {example}.</p> : null}
      {similar ? (
        <div className="note" role="note" data-testid="expense-is-supply">
          <b>{L.isSupplyTitle}</b> {t('screens.expenses.isSupplyBody', { name: similar.name })} <a className="lnk" href={materialsHref('insumos', { i: similar.id })} onClick={(e) => { e.preventDefault(); onClose(); go(materialsHref('insumos', { i: similar.id })); }}>{L.goSupplies}</a>
        </div>
      ) : null}
      <div className="grid2">
        <Field label={L.date}><input type="date" name="fecha" value={f.on} onChange={set('on')} /></Field>
        <Field label={L.until2} hint={L.untilHint}><input type="date" name="fin" value={f.endsOn} onChange={set('endsOn')} /></Field>
      </div>
      <label className="chk"><input type="checkbox" name="rec" checked={f.recurring} onChange={(e) => setF({ ...f, recurring: e.target.checked })} /><span>{L.recurring}</span><small>{L.recurringHint}</small></label>
      <p className="note" data-testid="expense-notice">{material ? <><b>{L.materialNoticeTitle}</b> {L.materialNotice}</> : L.operatingNotice}</p>
      <p className="meta">{L.spoolsNotExpense}</p>
      {expense ? <div className="det-z"><ConfirmButton variant="ghost" danger size="sm" confirmText={es.confirm.deleteQuestion} onConfirm={() => del.mutate(undefined)}>{L.delete}</ConfirmButton></div> : null}
    </Dialog>
  );
}
