// «Fallos de impresión» of Reportes (reference/ronda-6/reportes.html): the real cost of the failures against the reserve charged in
// the sales, and what subtracts from the net profit. Drawn only when the period has something to say.
import { Panel } from '../../components/Panel';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { cents, pct } from '../../lib/format';
import type { Report } from './api';
import '../production/failures.css';

const L = es.screens.reports.fail;

export function FailuresPanel({ R, reservePct }: { R: Report; reservePct: number }) {
  const F = R.failures;
  if (!F.realCents && !F.reserveChargedCents && !F.withoutOrderCents && !F.openOrdersCents && !F.cancelledOrdersCents) return null;
  const gap = F.realCents - F.reserveChargedCents;
  const short = gap > 0;
  return (
    <Panel title={L.title} aside={R.workshop.failures ? <span className="meta">{t('screens.reports.fail.count', { count: R.workshop.failures })}</span> : undefined}>
      <div data-testid="report-failures">
        <dl className="flc-l big">
          <div><dt>{L.real}</dt><dd className="num">{cents(F.realCents)}</dd></div>
          <div><dt>{L.reserve}</dt><dd className="num">{cents(F.reserveChargedCents)}</dd></div>
          <div className="tot"><dt>{short ? L.short : L.over}</dt><dd className="num">{cents(Math.abs(gap))}</dd></div>
        </dl>
        <ul className="rkx">
          <li><span className="n"><b>{L.withoutOrder}</b><small>{L.withoutOrderMeta}</small></span><b className="v num">{cents(F.withoutOrderCents - F.cancelledOrdersCents)}</b></li>
          {F.cancelledOrdersCents > 0 ? <li data-testid="report-failures-cancelled"><span className="n"><b>{L.cancelled}</b><small>{L.cancelledMeta}</small></span><b className="v num">{cents(F.cancelledOrdersCents)}</b></li> : null}
          <li><span className="n"><b>{L.inOrders}</b><small>{L.inOrdersMeta}</small></span><b className="v num">{cents(F.inOrdersCents)}</b></li>
        </ul>
        {F.openOrdersCents > 0 ? <p className="meta mt">{t('screens.reports.fail.open', { amount: cents(F.openOrdersCents) })}</p> : null}
        <p className={`note mt ${short ? 'warn' : ''}`} data-testid="report-failures-note">
          {short ? t('screens.reports.fail.notReached', { pct: pct(reservePct) }) : L.reached}
        </p>
      </div>
    </Panel>
  );
}

/** «Anticipos retenidos» (ronda 7 §2.6): deposits of cancelled orders the business kept; income with no cost, inside the gross profit. */
export function RetainedPanel({ R }: { R: Report }) {
  if (R.retained.cents <= 0) return null;
  return (
    <Panel title={es.screens.reports.retained.title} aside={<span className="meta">{t('screens.reports.retained.count', { count: R.retained.count })}</span>}>
      <div data-testid="report-retained">
        <ul className="rkx">
          <li><span className="n"><b>{es.screens.reports.retained.row}</b><small>{es.screens.reports.retained.rowMeta}</small></span><b className="v num pos">{cents(R.retained.cents)}</b></li>
        </ul>
        <p className="meta mt">{es.screens.reports.retained.hint}</p>
      </div>
    </Panel>
  );
}
