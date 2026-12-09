// «En impresión» (ronda 9 · D, reference/ronda-9/produccion.html): per printer, its running job with progress and time left, what follows
// in its queue and «Terminó este trabajo» (finishQueueEntry, docs/12). A printer with no job says «Libre». The queue lives only here.
import type { PrinterView } from '@app/contract';
import { Button } from '../../components/Button';
import { Meter } from '../../components/Meter';
import { Panel } from '../../components/Panel';
import { Pill, Swatch } from '../../components/Pill';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { pct, queueDuration } from '../../lib/format';
import { useWrite } from '../../lib/mutate';
import { go } from '../../lib/nav';
import { ordersApi, ORDER_TOUCHES } from '../orders/api';
import { warningText } from '../orders/parts';
import { orderHref } from './runs';

const L = es.screens.production;

export function PrintingNow({ printers }: { printers: readonly PrinterView[] }) {
  const busy = printers.filter((p) => p.queue.length > 0).length;
  return (
    <Panel title={L.printingNow} aside={<span className="meta">{t('screens.production.printingOf', { count: busy, total: printers.length })}</span>}>
      <ul className={`prn-pp${printers.length > 1 ? ' two' : ''}`}>
        {printers.map((p) => <PrinterJob key={p.id} printer={p} />)}
      </ul>
    </Panel>
  );
}

function PrinterJob({ printer: p }: { printer: PrinterView }) {
  const [job, next] = p.queue;
  if (!job) return <li data-testid="printer-job"><div className="prn-h"><b>{p.name}</b><Pill tone="ok">{L.free}</Pill></div><span className="meta">{L.freeHint}</span></li>;
  const time = queueDuration(job.remainingMinutes);
  const after = next ? { time, text: next.text, folio: next.orderNumber } : null;
  const left = !after ? t('screens.production.leftLast', { time })
    : p.queue.length > 2 ? t('screens.production.leftNextMore', { ...after, count: p.queue.length - 2 }) : t('screens.production.leftNext', after);
  return (
    <li data-testid="printer-job">
      <div className="prn-h"><b>{p.name}</b><span className="num">{pct(job.progress)}</span></div>
      <span className="meta">{job.hexes?.length ? <span className="job-sw" data-testid="job-swatches">{job.hexes.map((h) => <Swatch key={h} hex={h} />)}</span> : null}{job.text} · <a className="link" href={orderHref(job.orderId)} onClick={(ev) => { ev.preventDefault(); go(orderHref(job.orderId)); }}>{t('screens.production.order', { folio: job.orderNumber })}</a></span>
      <Meter value={job.progress} />
      <span className="meta">{left}</span>
      <FinishJobButton printer={p} />
    </li>
  );
}

/** «Terminó este trabajo»: the same operation as always; with nothing left of the order in any printer the server marks it ready (docs/04 §7). */
function FinishJobButton({ printer }: { printer: PrinterView }) {
  const job = printer.queue[0]!;
  const next = printer.queue[1];
  const finish = useWrite(async () => ({ data: await ordersApi.finishJob(printer.id, job.id) }), {
    touches: [...ORDER_TOUCHES],
    ok: ({ data, warnings }) => [
      warnings.length ? warnings.map(warningText).join(' ') : t('screens.production.finished', { printer: printer.name, text: job.text }),
      data.readyTriggered ? t('screens.production.finishedReady', { folio: job.orderNumber }) : '',
      next ? t('screens.production.nowPrinting', { text: next.text }) : '',
    ].filter(Boolean).join(' '),
  });
  return <Button size="sm" className="prn-fin" busy={finish.isPending} onClick={() => finish.mutate(undefined)} data-testid="queue-finish">{L.finish}</Button>;
}
