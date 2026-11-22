// «Dinero que entró y salió» (ronda 9 §2.6, reference/ronda-9/reportes.html): what was collected against everything that went out in the period.
// It is not the profit: the purchases of material count when they are paid, and only what was already paid to the business.
import { Kpis } from '../../components/Kpis';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { centsSigned, centsTotal } from '../../lib/format';
import type { Report } from './api';

const L = es.screens.reports;

export function Cash({ R }: { R: Report }) {
  return (
    <section className="rp-cash" data-testid="cash">
      <h2 className="rp-h">{L.cash} <small>{L.cashSub}</small></h2>
      <Kpis label={L.cash} items={[
        { label: L.kCollected, value: centsTotal(R.collectedCents), sub: L.kCollectedSub },
        { label: L.kOutflows, value: centsTotal(R.outflowsCents), sub: t('screens.reports.kOutflowsSub', { operating: centsTotal(R.operatingExpensesCents), material: centsTotal(R.materialPurchasesCents) }) },
        { label: L.kDiff, value: centsSigned(R.cashDiffCents), tone: R.cashDiffCents < 0 ? 'bad' : 'net' },
      ]} />
      <p className="meta mt">{L.cashNote}</p>
    </section>
  );
}
