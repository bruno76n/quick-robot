// «Fallos de impresión» of an order (reference/ronda-6/pedido.html): each failure charged to it, with «Cambiar de pedido» and «Desligar»
// while the order is open. Without failures nothing is drawn.
import { useState } from 'react';
import { Panel } from '../../components/Panel';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { date, grams, money, number1 } from '../../lib/format';
import { productionApi, usePrintRuns } from '../production/api';
import { LinkRunDialog } from '../production/LinkRunDialog';
import { useWriteWithWarnings } from '../production/write';
import { isActive, type OrderDetail } from './api';

const L = es.screens.order;
const P = es.screens.production;

export function FailuresPanel({ o }: { o: OrderDetail }) {
  const runs = usePrintRuns().data?.items ?? [];
  const [linking, setLinking] = useState<string | null>(null);
  const unlink = useWriteWithWarnings((runId: string) => productionApi.link(runId, null), { touches: ['printRuns', 'orders', 'reports', 'home'], ok: () => P.unlinked });
  if (!o.failures.length) return null;
  const open = isActive(o.status);
  return (
    <Panel title={L.failuresTitle}>
      <ul className="pp-fail" data-testid="order-failures">
        {o.failures.map((f) => {
          const r = runs.find((x) => x.id === f.runId);
          const what = r ? r.filaments.map((x) => `${grams(x.grams)} de ${x.name}`).join(' + ') : '';
          return (
            <li key={f.runId}>
              <div className="pp-h"><b>{date(f.on)}{r?.printerName ? ` · ${r.printerName}` : ''}</b><b className="num">{money(f.lossCents / 100)}</b></div>
              {r ? <span className="meta">{t('screens.order.failureMeta', { what, hours: number1(r.hours) })}{f.on < o.createdOn ? ` · ${L.failureBefore}` : ''}</span> : null}
              {open ? <span className="meta"><button type="button" className="run-link" onClick={() => setLinking(f.runId)}>{P.changeOrder}</button> · <button type="button" className="run-link" onClick={() => unlink.mutate(f.runId)} disabled={unlink.isPending}>{P.unlink}</button></span> : null}
            </li>
          );
        })}
      </ul>
      <p className="meta hint mt">{L.failuresHint}</p>
      {linking ? <LinkRunDialog runId={linking} onClose={() => setLinking(null)} /> : null}
    </Panel>
  );
}
