// «Cancelar pedido» (reference/ronda-7/pedido-cancelar.html, ronda-7 §2.6): what happened with the deposit and with the
// filament already spent. The effect on the profit is previewed with core; the server recalculates and keeps its own numbers.
import { cancelOutcome } from '@app/core';
import { useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { toast } from '../../components/Toast';
import { UnitInput } from '../../components/UnitInput';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { money2d } from '../../lib/format';
import { parseNumber } from '../../lib/input';
import { useWrite } from '../../lib/mutate';
import { ordersApi, ORDER_TOUCHES, useOrder } from './api';
import { fromStockOf, itemsTxt } from './OrderDialogs';
import '../corrections/corrections.css';
import './cancel.css';

const L = es.screens.order;
const fmt = (c: number) => (Math.round(c) / 100).toFixed(2);
const m = (c: number) => money2d(c / 100);
const toCents = (v: string) => Math.round(parseNumber(v) * 100);

export type DepositChoice = 'all' | 'none' | 'part';

/** What the dialog sends and shows for a choice, in cents. `refundCents` is null while a partial amount is not valid (0 < x < paid). */
export function cancelNumbers(paidCents: number, choice: DepositChoice, partText: string, lossText: string, suggestedLossCents: number) {
  const part = toCents(partText);
  const refundCents = paidCents <= 0 || choice === 'none' ? 0 : choice === 'all' ? paidCents : part > 0 && part < paidCents ? part : null;
  const lossCents = suggestedLossCents > 0 ? Math.max(0, toCents(lossText)) : 0;
  const out = cancelOutcome(paidCents / 100, (refundCents ?? 0) / 100, lossCents / 100);
  return { refundCents, lossCents, retained: out.retained, profitEffect: out.profitEffect };
}

export function CancelDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const o = useOrder(id).data;
  const [reason, setReason] = useState('');
  const [choice, setChoice] = useState<DepositChoice>('all');
  const [part, setPart] = useState('');
  const [loss, setLoss] = useState<string | null>(null);
  const paid = o?.totals.paidCents ?? 0;
  const suggested = o?.suggestedLossCents ?? 0;
  const lossText = loss ?? fmt(suggested);
  const n = cancelNumbers(paid, choice, part, lossText, suggested);
  const save = useWrite(() => ordersApi.cancel(id, { reason: reason.trim(), refundCents: n.refundCents ?? 0, ...(suggested > 0 ? { lossCents: n.lossCents } : {}) }), {
    touches: [...ORDER_TOUCHES], ok: (out) => t('toast.order.cancelled', { folio: out.number }), onDone: onClose,
  });
  if (!o) return null;
  const submit = () => {
    if (n.refundCents === null) { toast(t('screens.order.partInvalid', { amount: m(paid) })); return; }
    save.mutate(undefined);
  };
  const frees = o.status === 'ready' ? Object.values(o.stockReserved ?? {}).reduce((a, x) => a + x, 0) : o.status === 'accepted' || o.status === 'in_production' ? fromStockOf(o) : 0;
  const options: { key: DepositChoice; title: string; meta: string }[] = [
    { key: 'all', title: L.depositAll, meta: t('screens.order.depositAllMeta', { amount: m(paid) }) },
    { key: 'none', title: L.depositNone, meta: t('screens.order.depositNoneMeta', { amount: m(paid) }) },
    { key: 'part', title: L.depositPart, meta: L.depositPartMeta },
  ];
  const showEffect = paid > 0 || suggested > 0;
  return (
    <Dialog open title={t('screens.order.cancelTitle', { folio: o.number })} submitLabel={L.cancelOrder} cancelLabel={L.dontCancel} busy={save.isPending} onClose={onClose} onSubmit={submit}>
      <p className="dlg-intro"><b>{o.customer?.name ?? es.screens.orders.noCustomer}</b> · {itemsTxt(o.items, 3)} · {t('screens.order.cancelStatusTotal', { status: es.status.order[o.status].toLowerCase(), total: m(o.totals.totalCents) })}{paid > 0 ? <> · {L.cancelPaid} <b className="num">{m(paid)}</b></> : null}</p>
      <Field label={L.reason}><input name="motivo" placeholder={L.reasonPlaceholder} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      {paid > 0 ? (
        <div className="fsec" data-testid="cancel-deposit">
          <div className="fsec-h"><b>{t('screens.order.depositQ', { amount: m(paid) })}</b><span className="meta">{L.depositHint}</span></div>
          <ul className="cpick">
            {options.map((x) => (
              <li key={x.key} className={choice === x.key ? 'on' : ''}>
                <label>
                  <input type="radio" name="anticipo" className="sr" value={x.key} checked={choice === x.key} onChange={() => setChoice(x.key)} />
                  <span className="radio" aria-hidden="true" /><span className="pk-b"><b>{x.title}</b><span className="meta">{x.meta}</span></span>
                  {x.key === 'part' ? <span className="pk-a"><UnitInput unit="$" name="devuelto" inputMode="decimal" value={part} aria-label={L.refundedAria} disabled={choice !== 'part'} onFocus={() => setChoice('part')} onChange={(e) => setPart(e.target.value)} /></span> : null}
                </label>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {suggested > 0 ? (
        <div className="fsec" data-testid="cancel-spent">
          <div className="fsec-h"><b>{L.spentTitle}</b><span className="meta">{L.spentMeta}</span></div>
          <Field label={L.spentLoss} hint={t('screens.order.spentProposed', { amount: m(suggested) })}>
            <UnitInput unit="$" name="perdida" inputMode="decimal" value={lossText} aria-label={L.spentLossAria} onChange={(e) => setLoss(e.target.value)} />
          </Field>
        </div>
      ) : null}
      {showEffect ? (
        <dl className="fcost-l" data-testid="cancel-effect">
          {paid > 0 ? <div><dt>{L.effRefund}</dt><dd className="num" data-testid="cancel-refund">{money2d((n.refundCents ?? 0) / 100)}</dd></div> : null}
          {paid > 0 ? <div><dt>{L.effKept}</dt><dd className="num" data-testid="cancel-kept">{money2d(n.retained)}</dd></div> : null}
          {suggested > 0 ? <div><dt>{L.effLoss}</dt><dd className="num cst" data-testid="cancel-loss">{money2d(-n.lossCents / 100)}</dd></div> : null}
          <div className="tot"><dt>{L.effNet}</dt><dd className={`num ${n.profitEffect < 0 ? 'neg' : 'pos'}`} data-testid="cancel-net">{money2d(n.profitEffect)}</dd></div>
        </dl>
      ) : null}
      <ul className="effects">
        <li>{L.cancelEffect}</li>
        {frees ? <li>{t('screens.order.cancelFrees', { count: frees })}</li> : null}
        {o.status === 'in_production' ? <li>{L.cancelQueue}</li> : null}
        {o.filamentDeducted ? <li>{L.cancelFilament}</li> : null}
      </ul>
    </Dialog>
  );
}
