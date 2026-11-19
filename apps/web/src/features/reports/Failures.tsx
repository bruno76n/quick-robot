// «Fallos de impresión» of Reportes (reference/ronda-6/reportes.html): the real cost of the failures against the reserve charged in
// the sales, and what subtracts from the net profit. Drawn only when the period has something to say.
import { Panel } from '../../components/Panel';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { cents, pct } from '../../lib/format';
import { go } from '../../lib/nav';
import type { Report } from './api';
import '../production/failures.css';

const L = es.screens.reports.fail;

export function FailuresPanel({ R, reservePct }: { R: Report; reservePct: number }) {
  const F = R.failures;
  if (!F.realCents && !F.reserveChargedCents && !F.withoutOrderCents && !F.openOrdersCents) return null;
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
          <li><span className="n"><b>{L.withoutOrder}</b><small>{L.withoutOrderMeta}</small></span><b className="v num">{cents(F.withoutOrderCents)}</b></li>
          <li><span className="n"><b>{L.inOrders}</b><small>{L.inOrdersMeta}</small></span><b className="v num">{cents(F.inOrdersCents)}</b></li>
        </ul>
        {F.openOrdersCents > 0 ? <p className="meta mt">{t('screens.reports.fail.open', { amount: cents(F.openOrdersCents) })}</p> : null}
        <p className={`note mt ${short ? 'warn' : ''}`} data-testid="report-failures-note">
          {short ? t('screens.reports.fail.notReached', { pct: pct(reservePct) }) : L.reached}
          {short ? <> <a href="/ajustes" onClick={(e) => { e.preventDefault(); go('/ajustes'); }}>{es.screens.reports.settingsLink}</a></> : null}
        </p>
      </div>
    </Panel>
  );
}
