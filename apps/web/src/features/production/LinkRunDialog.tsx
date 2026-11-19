// «Ligar a un pedido» (reference/ronda-6/fallo-ligar.html): charges a failed print to an open order, moves it to another one
// or lets it go. The effect is previewed with core; the server recalculates the cost of the orders involved.
import { failureExcess } from '@app/core';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { centsTotal, date, grams, money, number1 } from '../../lib/format';
import { useOrder, useOrderList } from '../orders/api';
import { productionApi, usePrintRun } from './api';
import { OPEN_FOR_FAILURES, OrderPick } from './FailureParts';
import { runName } from './runs';
import { useWriteWithWarnings } from './write';

const L = es.screens.production;

export function LinkRunDialog({ runId, onClose }: { runId: string; onClose: () => void }) {
  const run = usePrintRun(runId).data;
  const orders = (useOrderList('list').data?.items ?? []).filter((o) => (OPEN_FOR_FAILURES as readonly string[]).includes(o.status)).sort((a, b) => b.number - a.number);
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const first = run ? orders.find((o) => o.id === run.orderId) ?? orders.find((o) => o.items.some((it) => it.productId === run.productId || it.parts.some((x) => x.productId === run.productId))) ?? orders[0] : undefined;
  const sel = picked ?? first?.id ?? null;
  const detail = useOrder(sel ?? undefined).data;
  const save = useWriteWithWarnings((orderId: string | null) => productionApi.link(runId, orderId), {
    touches: ['printRuns', 'orders', 'reports', 'home'],
    ok: (_o, _w, orderId) => (orderId ? t('screens.production.linked', { folio: detail?.number ?? '' }) : L.unlinked),
    onDone: onClose,
  });
  const loss = (run?.lossCents ?? 0) / 100;
  let fx: { reserve: number; withThis: number; drop: number; from: number; to: number } | null = null;
  if (detail) {
    const reserve = detail.failureReserveCents / 100;
    const others = detail.failures.filter((x) => x.runId !== runId).map((x) => x.lossCents / 100);
    const without = failureExcess(others, reserve);
    const drop = failureExcess([...others, loss], reserve) - without;
    const from = detail.totals.profitCents / 100 + detail.failureExcessCents / 100 - (detail.failures.some((x) => x.runId === runId) ? without + drop : without);
    fx = { reserve, withThis: others.reduce((a, x) => a + x, 0) + loss, drop, from, to: from - drop };
  }
  const linked = Boolean(run?.orderId);
  return (
    <Dialog open className="sheet" title={linked ? L.changeTitle : L.linkTitle} submitLabel={L.linkTo} onClose={onClose} onSubmit={() => sel && save.mutate(sel)} busy={save.isPending} submitDisabled={!sel || sel === run?.orderId}>
      {run ? (
        <>
          <p className="dlg-intro"><b>{runName(run)}</b> · {t('screens.production.linkIntro', { date: date(run.on), grams: grams(run.grams), hours: number1(run.hours), loss: money(loss) })}</p>
          {orders.length ? <div className="fsec-o"><div className="fsec-oh"><b>{L.linkPedido}</b></div><OrderPick orders={orders} value={sel} onChange={setPicked} /></div> : <p className="note">{L.linkNoOrders}</p>}
          {fx && detail ? (
            <>
              <dl className="flc-l big mt" data-testid="link-effect">
                <div><dt>{t('screens.production.linkReserve', { folio: detail.number })}</dt><dd className="num">{money(fx.reserve)}</dd></div>
                <div><dt>{L.linkWith}</dt><dd className="num">{money(fx.withThis)}</dd></div>
                <div className="tot"><dt>{L.linkDrops}</dt><dd className="num">{fx.drop > 0.005 ? `−${money(fx.drop)}` : money(0)}</dd></div>
              </dl>
              <p className="meta">{t('screens.production.linkProfit', { from: centsTotal(Math.round(fx.from * 100)), to: centsTotal(Math.round(fx.to * 100)) })}</p>
            </>
          ) : null}
          {linked ? <div className="btnrow mt"><Button variant="ghost" onClick={() => save.mutate(null)} busy={save.isPending}>{L.unlink}</Button></div> : null}
        </>
      ) : <div className="skel" />}
    </Dialog>
  );
}
