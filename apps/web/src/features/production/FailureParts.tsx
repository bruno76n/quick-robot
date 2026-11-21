// Pieces of the failed-print screens (reference/ronda-6): the list of orders to charge a failure to, the cost block with
// its filament, power and machine, and the sentence that says what the failure does.
import type { ReactNode } from 'react';
import { Pill } from '../../components/Pill';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { centsTotal, money } from '../../lib/format';
import { STATUS_TONE, useOrder, type OrderListItem } from '../orders/api';
import { effectOnOrder } from './failures';
import './failures.css';

const L = es.screens.production;

/** Orders a failure can be charged to: still open (the server also accepts «listo»). */
export const OPEN_FOR_FAILURES = ['quoted', 'accepted', 'in_production', 'ready'] as const;

/** «Pedido al que se carga»: one radio row per order and, optionally, «Todavía no hay pedido». */
export function OrderPick({ orders, value, onChange, none, noneLabel, noneMeta }: { orders: readonly OrderListItem[]; value: string | null; onChange: (id: string | null) => void; none?: boolean; noneLabel?: string; noneMeta?: string }) {
  const row = (id: string | null, num: ReactNode, body: ReactNode, amount: ReactNode) => (
    <li key={id ?? 'none'} className={value === id ? 'on' : ''}>
      <label>
        <input type="radio" name="fallo-pedido" className="sr" checked={value === id} onChange={() => onChange(id)} />
        <span className="radio" aria-hidden="true" /><span className="rnum">{num}</span><span className="pk-b">{body}</span><span className="pk-a num">{amount}</span>
      </label>
    </li>
  );
  return (
    <ul className="opick" data-testid="order-pick">
      {orders.map((o) => row(o.id, `#${o.number}`, <><b>{o.itemsText}</b><Pill tone={STATUS_TONE[o.status]}>{es.status.order[o.status]}</Pill></>, centsTotal(o.totalCents)))}
      {none ? row(null, '—', <><b>{noneLabel ?? L.noOrderYet}</b><span className="meta">{noneMeta ?? L.linkLater}</span></>, null) : null}
    </ul>
  );
}

/** «Costo del fallo»: what was spent with purge, power and machine. */
export function FailureCostBlock({ cost, children, title }: { cost: { M: number; L: number; Q: number; total: number }; children?: ReactNode; title?: string }) {
  return (
    <div className="flc" data-testid="failure-cost">
      <div className="flc-h"><b>{title ?? L.failCost}</b><b className="num" data-testid="failure-total">{money(cost.total)}</b></div>
      <dl className="flc-l">
        <div><dt>{L.failFilament}</dt><dd className="num">{money(cost.M)}</dd></div>
        <div><dt>{L.failPower}</dt><dd className="num">{money(cost.L)}</dd></div>
        <div><dt>{L.failMachine}</dt><dd className="num">{money(cost.Q)}</dd></div>
      </dl>
      {children}
    </div>
  );
}

/** What this failure does: to the chosen order (its reserve covers first), or to the net profit when it has no order. */
export function FailureNotice({ orderId, loss, forOrder, exceptRunId }: { orderId: string | null; loss: number; forOrder: boolean; exceptRunId?: string }) {
  const o = useOrder(orderId ?? undefined).data;
  if (orderId && o) {
    const fx = effectOnOrder(o, loss, exceptRunId);
    return <p className="status warn" data-testid="failure-effect">{fx.drop > 0.005
      ? t('screens.production.effectOrder', { folio: o.number, reserve: money(fx.reserve), drop: money(fx.drop) })
      : t('screens.production.effectOrderCovered', { folio: o.number, reserve: money(fx.reserve) })}</p>;
  }
  if (orderId) return null;
  return <p className="status warn" data-testid="failure-effect">{t(forOrder ? 'screens.production.effectNone' : 'screens.production.effectLoss', { loss: money(loss) })}</p>;
}
