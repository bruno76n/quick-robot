// Aviso al cambiar una receta (ronda 7 §2.5, reference/ronda-7/receta-aviso.html): the open orders are already recosted;
// the done ones are corrected only if the person says so («También corregir lo ya hecho», from a date).
import type { CorrectionEffect } from '@app/contract';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { Table, Td, Th } from '../../components/Table';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { cents } from '../../lib/format';
import { useWrite } from '../../lib/mutate';
import { keys } from '../../lib/queries';
import { CORRECTION_TOUCHES, correctionsApi } from './api';
import { signed } from './ConsumptionDialog';
import './corrections.css';

const L = es.screens.corrections.recipe;
type Row = CorrectionEffect['orders'][number];

export function RecipeNotice({ productId, name, open, done, onClose, onDone }: { productId: string; name: string; open: Row[]; done: Row[]; onClose: () => void; onDone: () => void }) {
  const [also, setAlso] = useState(false);
  const [since, setSince] = useState('');
  const [asked, setAsked] = useState(since);
  useEffect(() => { const h = setTimeout(() => setAsked(since), 300); return () => clearTimeout(h); }, [since]);
  const filtered = also && since !== '';
  // With a date the server says which done orders it covers; without one, all of them (the rows that came with the save).
  const dry = useQuery({
    queryKey: [...keys.products, 'recipe-preview', productId, asked], gcTime: 0, retry: false, enabled: filtered && asked === since,
    queryFn: async () => (await correctionsApi.recipeChange(productId, { includeDone: true, since: asked, dryRun: true })).data.effect,
  });
  const rows = filtered ? dry.data?.orders ?? [] : done;
  const save = useWrite(() => correctionsApi.recipeChange(productId, { includeDone: true, ...(since ? { since } : {}), dryRun: false }), {
    touches: [...CORRECTION_TOUCHES], ok: () => es.screens.corrections.applied, onDone,
  });
  const submit = () => { if (also) save.mutate(undefined); else onDone(); };
  const delta = rows.reduce((a, r) => a + (r.profitAfterCents - r.profitBeforeCents), 0);
  return (
    <Dialog open wide title={done.length ? L.title : L.titleOpen} onClose={onClose} busy={save.isPending} cancelLabel={L.back} submitLabel={also ? L.save : L.finish} onSubmit={submit}>
      <p className="dlg-intro">{t('screens.corrections.recipe.intro', { name })}</p>
      {open.length ? (
        <div className="fsec">
          <div className="fsec-h"><b>{L.openTitle}</b><span className="meta">{L.openSub}</span></div>
          <ul className="rc-open">
            {open.map((r) => <li key={r.orderId} data-testid="recipe-open"><span>{t('screens.corrections.recipe.orderLine', { n: r.number })}</span><b className={`num ${r.profitAfterCents >= r.profitBeforeCents ? 'pos' : 'neg'}`}>{signed(r.profitAfterCents - r.profitBeforeCents)}</b></li>)}
          </ul>
        </div>
      ) : null}
      {done.length ? (
        <div className="fsec">
          <div className="fsec-h"><b>{L.doneTitle}</b><span className="meta">{L.doneSub}</span></div>
          <div className="opts" role="group" aria-label={L.doneTitle}>
            <button type="button" className={`opt${also ? '' : ' on'}`} aria-pressed={!also} data-testid="recipe-forward" onClick={() => setAlso(false)}><span className="opt-t">{L.forward}</span>{L.forwardSub}</button>
            <button type="button" className={`opt${also ? ' on' : ''}`} aria-pressed={also} data-testid="recipe-also" onClick={() => setAlso(true)}><span className="opt-t">{L.also}</span>{t('screens.corrections.recipe.alsoSub', { count: rows.length })}</button>
          </div>
          {also ? <Field label={L.since} hint={L.sinceHint}><input type="date" name="desde" value={since} onChange={(e) => setSince(e.target.value)} /></Field> : null}
          {also ? (
            <Table small head={<><Th>{L.colOrder}</Th><Th r>{L.colCost}</Th><Th r>{L.colProfit}</Th></>}>
              {rows.map((r) => (
                <tr key={r.orderId} data-testid="recipe-done">
                  <Td>{t('screens.corrections.recipe.orderLine', { n: r.number })}</Td>
                  <Td r className="num tx">{t('screens.corrections.recipe.costArrow', { before: cents(r.costBeforeCents), after: cents(r.costAfterCents) })}</Td>
                  <Td r className="num tx pos">{t('screens.corrections.recipe.costArrow', { before: cents(r.profitBeforeCents), after: cents(r.profitAfterCents) })}</Td>
                </tr>
              ))}
            </Table>
          ) : null}
          {also && rows.length ? <p className="meta">{signed(delta)}</p> : null}
          <p className="meta">{L.note}</p>
        </div>
      ) : null}
    </Dialog>
  );
}
