// Pedido (docs/06 §5.1): header with the next step, progress, money band and tabs Piezas · Cobro · Producción · Datos.
import { itemHours, itemLines, type LineItemData } from '@app/core';
import { useSearch } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { PageHead } from '../../components/PageHead';
import { Meter } from '../../components/Meter';
import { Panel } from '../../components/Panel';
import { Steps } from '../../components/Steps';
import { Button } from '../../components/Button';
import { ConfirmButton } from '../../components/ConfirmButton';
import { DocumentDialog, type DocumentKind } from '../../components/DocumentSheet';
import { Field } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { Pill } from '../../components/Pill';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { cents, centsTotal, date, daysBetween, grams as fmtGrams, hours, money, pct, queueDuration, relativeDay } from '../../lib/format';
import { timeText } from '../builder/batch';
import { todayLocal } from '../../lib/input';
import { useWrite } from '../../lib/mutate';
import { go } from '../../lib/nav';
import { useProducts, useSettings } from '../../lib/queries';
import { isActive, ordersApi, ORDER_TOUCHES, STEPS, useOrder, type OrderDetail, type OrderItem } from './api';
import { ItemFilamentDialog } from './ItemFilament';
import { ItemOptions } from '../sales/Breakdown';
import { usePieceFilaments } from './StartSpools';
import { useFilaments } from '../filament/api';
import { FailuresPanel } from './FailuresPanel';
import { CustomerPanel } from './OrderSide';
import { MatRows, Shortfall, useMaterial } from './Material';
import { fromStockOf, lineData, piecesOf, SuppliesDialog } from './OrderDialogs';
import { NextStepButton, StepDialogs, useStepRunner, type StepRunner } from './OrderSteps';
import { dueText } from './OrdersPage';
import { countTags, countText, itemRows, sumCounts, type PieceRow } from './origins';
import { Capas, CapasLegend, StatusChip, Where } from './parts';
import { RevisedNote, SpentPanel, costDelta } from '../corrections/OrderSpent';
import '../production/failures.css';
import './orders.css';

const L = es.screens.order;
type Tab = 'articulos' | 'pagos' | 'produccion' | 'datos';

export function OrderPage() {
  const search = useSearch({ strict: false }) as { id?: string; tab?: string };
  const q = useOrder(search.id);
  const runner = useStepRunner();
  if (q.isError || !search.id) return <><PageHead crumbs={CRUMBS} title={es.screens.orders.title} /><div className="panel empty-box"><p>{L.notFound}</p></div></>;
  if (!q.data) return null;
  return <Order o={q.data} runner={runner} tab={(search.tab ?? 'articulos') as Tab} />;
}

const CRUMBS = [{ label: es.screens.orders.title, to: '/pedidos' }];

function Order({ o, runner, tab: asked }: { o: OrderDetail; runner: StepRunner; tab: Tab }) {
  const [doc, setDoc] = useState<DocumentKind | null>(null);
  const [supDlg, setSupDlg] = useState(false);
  const fin = o.status === 'delivered';
  const canc = o.status === 'cancelled';
  const T = o.totals;
  const prodHay = o.status === 'in_production' || (!fin && (o.material.needs.some((n) => n.grams > 0) || (fromStockOf(o) > 0 && (o.status === 'quoted' || o.status === 'accepted'))));
  const tab: Tab = asked === 'produccion' && !prodHay ? 'articulos' : asked;
  const setTab = (k: Tab) => go(`/pedidos/pedido?id=${o.id}${k === 'articulos' ? '' : `&tab=${k}`}`, true);
  const k = STEPS.indexOf(o.status);
  const tabs: [Tab, string][] = [['articulos', L.tabPieces], ['pagos', T.owedCents > 0 ? t('screens.order.tabPaymentsOwed', { amount: centsTotal(T.owedCents) }) : L.tabPayments], ...(prodHay ? [['produccion', L.tabProduction] as [Tab, string]] : []), ['datos', L.tabData]];
  const customer = o.customer?.name ?? es.screens.orders.noCustomer;
  const folio = t('screens.order.crumb', { folio: o.number });
  const c = o.cancellation;
  // D-1: a date only under the steps whose date is stored (Aceptado has none).
  const stepDate: Record<string, string | null> = { quoted: o.createdOn, accepted: null, in_production: o.productionOn, ready: o.readyOn, delivered: o.deliveredOn };
  const steps = STEPS.map((st) => ({ key: st, label: es.status.order[st], date: k >= STEPS.indexOf(st) && stepDate[st] ? date(stepDate[st]!) : undefined }));
  return (
    <>
      <PageHead crumbs={CRUMBS} title={<><span>{folio}</span><StatusChip status={o.status} /></>} short={folio} sub={customer} actions={<>
        {o.status === 'quoted' || o.status === 'accepted' ? <Button icon="edit" onClick={() => go(`/armar?modo=pedido&id=${o.id}`)}>{L.edit}</Button> : null}
        {o.status === 'in_production' || o.status === 'ready' ? <Button icon="edit" onClick={() => setSupDlg(true)} data-testid="edit-supplies">{L.editSupplies}</Button> : null}
        <NextStepButton order={o} runner={runner} primary />
      </>} />
      <div className="ped-grid">
        <div className="ped-main">
          <section className="panel ped-card">
            {canc && c ? (
              <p className="status bad"><Icon name="warn" size={16} /><span>{[
                c.reason ? t('screens.order.cancelledReason', { date: date(c.on), reason: c.reason }) : t('screens.order.cancelledOn', { date: date(c.on) }),
                c.refundCents > 0 ? t('screens.order.refunded', { amount: centsTotal(c.refundCents) }) : '',
                c.retainedCents ? t('screens.order.cancelRetained', { amount: centsTotal(c.retainedCents) }) : T.paidCents > 0 ? t('screens.order.kept', { amount: centsTotal(T.paidCents) }) : '',
                c.lossCents ? t('screens.order.cancelLossSaved', { amount: centsTotal(c.lossCents) }) : '', L.notSale].filter(Boolean).join(' ')}</span></p>
            ) : <Steps label={L.stepperAria} current={fin ? STEPS.length : k} steps={steps} />}
            <Figures o={o} runner={runner} tab={tab} />
          </section>
          <div className="seg tabs" role="tablist" aria-label={L.tabsAria}>
            {tabs.map(([key, label]) => <button key={key} type="button" role="tab" className={tab === key ? 'on' : ''} aria-selected={tab === key} onClick={() => setTab(key)}>{label}</button>)}
          </div>
          <div className="ped-t">
            {tab === 'articulos' ? <Pieces o={o} /> : tab === 'pagos' ? <Payments o={o} runner={runner} /> : tab === 'produccion' ? <><Production o={o} runner={runner} /><Material o={o} /></> : <Data o={o} runner={runner} />}
          </div>
        </div>
        <div className="ped-side">
          <CustomerPanel o={o} />
          <Panel title={L.costProfit}>
            <dl className={`ped-kv${o.failures.length ? ' two' : ''}`}>
              <div><dt>{L.cost}</dt><dd className="num">{centsTotal(T.costCents - o.failureExcessCents)}</dd></div>
              {o.failures.length ? <div data-testid="order-failure-row"><dt>{t('screens.order.failuresRow', { count: o.failures.length })}<small className="blk meta">{t('screens.order.failuresRowMeta', { real: cents(o.failures.reduce((a, f) => a + f.lossCents, 0)), reserve: cents(o.failures.reduce((a, f) => a + f.lossCents, 0) - o.failureExcessCents) })}</small></dt><dd className="num">{cents(o.failureExcessCents)}</dd></div> : null}
              <div><dt>{L.profit}{o.failureExcessCents > 0 ? <small className="blk meta">{t('screens.order.profitWithout', { count: o.failures.length, amount: centsTotal(T.profitCents + o.failureExcessCents) })}</small> : null}{costDelta(o.items) !== 0 ? <small className="blk meta" data-testid="profit-before">{t('screens.corrections.order.before', { amount: centsTotal(T.profitCents - costDelta(o.items)) })}</small> : null}</dt><dd className={`num ${T.profitCents >= 0 ? 'g' : 'bad'}`}>{centsTotal(T.profitCents)}</dd></div>
              <div><dt>{L.margin}</dt><dd className="num">{pct(T.totalCents > 0 ? (T.profitCents / T.totalCents) * 100 : 0)}</dd></div>
            </dl>
            <RevisedNote items={o.items} orderId={o.id} costCents={T.costCents - o.failureExcessCents} />
            <p className="meta">{T.commissionCents > 0 ? t('screens.order.plusCommission', { amount: centsTotal(T.commissionCents), channel: o.channel }) : L.costParts}{batched(o).length ? ` · ${t('screens.order.costBatch', { pieces: batched(o).map((it) => it.name).join(', ') })}` : ''}</p>
          </Panel>
          <SpentPanel o={o} />
          <FailuresPanel o={o} />
          {canc ? null : <Panel title={L.documents}><div className="btnrow"><Button icon="copy" onClick={() => setDoc(fin ? 'order_note' : 'quote')} data-testid="doc-open">{fin ? L.saleNote : L.quote}</Button></div></Panel>}
        </div>
      </div>
      <StepDialogs runner={runner} />
      {supDlg ? <SuppliesDialog o={o} onClose={() => setSupDlg(false)} /> : null}
      {doc ? <DocumentDialog kind={doc} id={o.id} onClose={() => setDoc(null)} /> : null}
    </>
  );
}

/** The four figures of the order (mockup .ui-figs): Total, Pagado, Saldo with its payment button, Fecha de entrega. */
function Figures({ o, runner, tab }: { o: OrderDetail; runner: StepRunner; tab: Tab }) {
  const today = todayLocal();
  const T = o.totals;
  const fin = o.status === 'delivered';
  const canc = o.status === 'cancelled';
  const n = daysBetween(today, o.dueOn);
  const pieces = o.items.reduce((a, it) => a + piecesOf(it), 0);
  return (
    <section className="ped-figs" aria-label={L.bandAria}><dl>
      <div><dt>{L.total}</dt><dd className="num">{centsTotal(T.totalCents)}</dd><dd className="x"><small>{t('screens.order.piecesIn', { pieces, items: o.items.length })}</small></dd></div>
      <div><dt>{canc ? L.collectedK : L.paid}</dt><dd className="num">{centsTotal(T.paidCents)}</dd>{canc ? <dd className="x"><small>{L.afterRefund}</small></dd> : null}</div>
      <div className={T.owedCents > 0 ? 'f-due' : ''}><dt>{L.owed}</dt><dd className="num">{centsTotal(T.owedCents)}</dd>
        {T.owedCents > 0 ? null : canc ? null : <dd className="x"><small>{L.fullyPaid}</small></dd>}
        {/* Ronda-2 §12, D7: the payment at hand from any tab (Cobro keeps its own button, so it is not repeated there). */}
        {T.owedCents > 0 && isActive(o.status) && tab !== 'pagos' ? <dd className="x"><Button size="sm" className="band-pay" onClick={() => runner.setDlg({ kind: 'pay', id: o.id })}>{L.recordPayment}</Button></dd> : null}</div>
      <div className={!fin && !canc && n <= 2 ? (n < 0 ? 'f-due' : 'f-warn') : ''}><dt>{fin ? L.deliveredK : L.dueK}</dt><dd className="num">{date(fin ? o.deliveredOn ?? o.dueOn : o.dueOn)}</dd>
        <dd className="x"><small>{fin ? L.saleInSales : canc ? '' : relativeDay(o.dueOn, today)}</small></dd></div>
    </dl></section>
  );
}

/** Items printed with the slicer's time and grams. */
const batched = (o: OrderDetail) => o.items.filter((it) => it.printBatches.length > 0);
const batchSum = (it: OrderDetail['items'][number]) => ({ minutes: it.printBatches.reduce((a, b) => a + b.minutes, 0), grams: it.printBatches.reduce((a, b) => a + b.grams.reduce((x, g) => x + g.grams, 0), 0) });

// ---------- Piezas ----------
function rowsOf(o: OrderDetail) {
  const jobs = o.queue.map((q) => ({ printerId: q.printerId, printerName: q.printerName, progress: q.progress, waitMinutes: q.waitMinutes, position: q.position }));
  return o.items.map((it) => itemRows(it, o.status, jobs));
}

function Pieces({ o }: { o: OrderDetail }) {
  const rows = rowsOf(o);
  const count = sumCounts(rows.map(countTags));
  const [fil, setFil] = useState<OrderItem | null>(null);
  // Only an order with an item in another filament reads its pieces and the filaments (to name the one it replaces).
  const swapped = o.items.filter((it) => it.filamentOverrides?.length);
  const own = usePieceFilaments(swapped);
  const filaments = useFilaments(swapped.length > 0).data?.items ?? [];
  const nameOf = (id: string) => { const f = filaments.find((x) => x.id === id); return f ? `${f.material} ${f.color}`.trim() : ''; };
  const de = fromStockOf(o);
  const stk = Object.values(o.stockReserved ?? {}).reduce((a, x) => a + x, 0);
  const note = o.status === 'quoted' && de ? t('screens.order.apartQuoted', { count: de })
    : (o.status === 'accepted' || o.status === 'in_production') && de ? t('screens.order.apartActive', { count: de })
      : o.status === 'ready' && stk ? t('screens.order.apartReady', { count: stk }) : '';
  return (
    <fieldset className="blk dsg-blk"><legend>{L.breakdown}</legend>
      <div className="dsg-sum"><Capas count={count} /><CapasLegend count={count} /></div>
      <Breakdown o={o} rows={rows} extra={(it) => <><ItemOptions it={it} />{it.optionOf ? <small className="blk" data-testid="option-of">{t('screens.order.optionOf', { name: o.items.find((x) => x.id === it.optionOf)?.name ?? '' })}</small> : null}<ItemFilament o={o} it={it} own={own} name={nameOf} onChange={() => setFil(it)} /></>} />
      {note ? <p className="hint">{note}</p> : null}
      {fil ? <ItemFilamentDialog o={o} it={fil} onClose={() => setFil(null)} /> : null}
    </fieldset>
  );
}

/**
 * Ronda 10: under a piece item, the slots it prints in another filament («PETG Blanco · en lugar de PLA Verde · 51.2 g por pieza»)
 * and, while the order is quoted or accepted, «Cambiar filamento». Nothing else changes for an item in the piece's own filament.
 */
function ItemFilament({ o, it, own, name, onChange }: { o: OrderDetail; it: OrderItem; own: (pid: string) => readonly { filamentId: string }[]; name: (id: string) => string; onChange: () => void }) {
  if (it.kind !== 'piece' || !it.productId) return null;
  const pid = it.productId;
  const changed = (it.filaments ?? []).filter((x) => x.changed);
  const open = !it.optionOf && (o.status === 'quoted' || o.status === 'accepted');
  if (!changed.length && !open) return null;
  return (
    <small className="blk itm-fil" data-testid="item-filaments">
      {changed.map((x) => <span key={x.slot} className="blk">{t('screens.filSwap.perPiece', { name: x.name, own: name(own(pid)[x.slot]?.filamentId ?? ''), grams: fmtGrams(x.grams) })}</span>)}
      {open ? <button type="button" className="link" data-testid="item-filament-change" aria-label={t('screens.filSwap.changeAria', { name: it.name })} onClick={onChange}>{es.screens.filSwap.change}</button> : null}
    </small>
  );
}

function vsList(list: number, price: number) {
  const d = list > 0 ? (1 - price / list) * 100 : 0;
  return Math.abs(d) >= 1 ? <small className="blk">{t(d > 0 ? 'screens.order.belowList' : 'screens.order.aboveList', { n: Math.round(Math.abs(d)) })}</small> : null;
}

function Breakdown({ o, rows, extra }: { o: OrderDetail; rows: PieceRow[][]; extra?: (it: OrderItem) => ReactNode }) {
  const cm = o.commissionPct / 100;
  const sum = { total: 0, cost: 0, gain: 0 };
  const hasSet = o.items.some((it) => it.kind === 'set' && it.parts.length > 0);
  const bodies = o.items.map((it, i) => {
    const total = (it.qty * it.priceCents) / 100;
    const cost = (it.qty * it.costCents) / 100;
    const gain = total * (1 - cm) - cost;
    sum.total += total; sum.cost += cost; sum.gain += gain;
    const r = rows[i]!;
    const cls = (g: number) => `r num c-gan ${g >= 0 ? 'pos' : 'neg'}`;
    if (!(it.kind === 'set' && it.parts.length)) {
      return <tbody className="dg" key={it.id}><tr>
        <td className="pz-n"><b>{it.name}</b>{it.printBatches.length ? <small className="blk" data-testid="batch-mark">{t('screens.order.batchTag', { time: timeText(batchSum(it).minutes), grams: fmtGrams(batchSum(it).grams) })}</small> : null}{extra?.(it)}</td><td className="r num">{r[0]?.qty ?? it.qty}</td>
        <td className="r num c-pre">{money(it.priceCents / 100)}{vsList(it.listCents, it.priceCents)}</td><td className="r num c-tot">{money(total)}</td>
        <td className="r num c-cos">{centsTotal(cost * 100)}</td><td className={cls(gain)}>{centsTotal(gain * 100)}</td><td className="c-ori"><Where tags={r[0]?.tags ?? []} /></td>
      </tr></tbody>;
    }
    const lines = itemLines(lineData(it));
    const np = r.reduce((a, x) => a + x.qty, 0);
    const cnt = countTags(r);
    return (
      <tbody className="dg abre" key={it.id}>
        <tr className="gh">
          <td className="pz-n"><b>{it.name}</b> <span className="tg-set">{L.setTag}</span><small className="blk">{t('screens.order.setPieces', { count: np })}</small>{it.printBatches.length ? <small className="blk" data-testid="batch-mark">{t('screens.order.batchTag', { time: timeText(batchSum(it).minutes), grams: fmtGrams(batchSum(it).grams) })}</small> : null}</td>
          <td className="r num">{it.qty}<small className="blk">{t('screens.order.sets', { count: it.qty })}</small></td>
          <td className="r num c-pre">{money(it.priceCents / 100)}{vsList(it.listCents, it.priceCents)}</td><td className="r num c-tot">{money(total)}</td>
          <td className="r num c-cos">{centsTotal(cost * 100)}</td><td className={cls(gain)}>{centsTotal(gain * 100)}</td>
          <td className="c-ori"><Capas count={cnt} sm /><small className="blk">{countText(cnt)}</small></td>
        </tr>
        {r.map((row, j) => {
          const ln = lines[j];
          const inc = ln?.income ?? 0;
          const g = inc * (1 - cm) - (ln?.cost ?? 0);
          return <tr className="pz" key={j}>
            <td className="pz-n"><span className="tree" aria-hidden="true" /><b>{row.name}</b></td><td className="r num">{row.qty}</td>
            <td className="r num c-pre">{money(row.qty ? inc / row.qty : 0)}</td><td className="r num c-tot">{money(inc)}</td>
            <td className="r num c-cos">{centsTotal((ln?.cost ?? 0) * 100)}</td><td className={cls(g)}>{centsTotal(g * 100)}</td><td className="c-ori"><Where tags={row.tags} /></td>
          </tr>;
        })}
      </tbody>
    );
  });
  const sc = o.suppliesCostCents / 100;
  sum.cost += sc; sum.gain -= sc;
  const supRow = o.supplies.length ? (
    <tbody className="dg" key="supplies" data-testid="order-supplies-row"><tr>
      <td className="pz-n"><b>{L.suppliesRow}</b><small className="blk">{o.supplies.map((x) => t('screens.order.supplyLine', { name: x.name, qty: x.quantity, unit: x.unit || es.screens.supplies.pza })).join(' · ')}</small></td><td className="r num" /><td className="r num c-pre" /><td className="r num c-tot">{centsTotal(0)}</td>
      <td className="r num c-cos">{centsTotal(o.suppliesCostCents)}</td><td className="r num c-gan neg">{centsTotal(-o.suppliesCostCents)}</td><td className="c-ori" />
    </tr></tbody>
  ) : null;
  const pieces = o.items.reduce((a, it) => a + piecesOf(it), 0);
  return (
    <>
      <div className="tw"><table className="tbl dsg">
        <thead><tr><th>{L.colPiece}</th><th className="r">{L.colQty}</th><th className="r c-pre">{L.colUnit}</th><th className="r c-tot">{L.colTotal}</th><th className="r c-cos">{L.colCost}</th><th className="r c-gan">{L.colProfit}</th><th className="c-ori">{L.colWhere}</th></tr></thead>
        {bodies}
        {supRow}
        <tfoot><tr className="tot">
          <td>{L.totalRow}</td><td className="r num">{pieces}<small className="blk">{t('screens.order.pieces', { count: pieces })}</small></td><td className="c-pre" />
          <td className="r num c-tot">{centsTotal(sum.total * 100)}</td><td className="r num c-cos">{centsTotal(sum.cost * 100)}</td>
          <td className={`r num c-gan ${sum.gain >= 0 ? 'pos' : 'neg'}`}>{centsTotal(sum.gain * 100)}</td><td className="c-ori" />
        </tr></tfoot>
      </table></div>
      {hasSet ? <p className="hint">{L.setHint}</p> : null}
      {(o.status === 'quoted' || o.status === 'accepted') && (batched(o).length || o.items.some((it) => it.toPrint > 0)) ? <p className="hint">{L.batchHint}</p> : null}
    </>
  );
}

// ---------- Cobro ----------
function Payments({ o, runner }: { o: OrderDetail; runner: StepRunner }) {
  const T = o.totals;
  const remove = useWrite((pid: string) => ordersApi.removePayment(o.id, pid), {
    touches: [...ORDER_TOUCHES],
    ok: (out, pid) => t('toast.order.paymentRemoved', { amount: centsTotal(o.payments.find((p) => p.id === pid)?.amountCents ?? 0), balance: centsTotal(out.totals.owedCents) }),
  });
  const paidPct = T.totalCents > 0 ? Math.min(100, (T.paidCents / T.totalCents) * 100) : 0;
  return (
    <fieldset className="blk"><legend>{L.payments}</legend>
      <Meter value={T.paidCents} max={T.totalCents} label={t('screens.order.paidAria', { n: Math.round(paidPct) })} className="ped-paid" />
      {o.payments.length ? (
        <ul className="pagos">{o.payments.map((p) => (
          <li key={p.id}><span className="mut">{date(p.on)}</span><span>{p.note}</span><b className="num">{centsTotal(p.amountCents)}</b>
            {isActive(o.status) ? <RemoveLink label={t('screens.order.removeAria', { amount: centsTotal(p.amountCents) })} onConfirm={() => remove.mutate(p.id)} /> : <span />}</li>
        ))}</ul>
      ) : <p className="hint">{L.noPayments}</p>}
      {T.owedCents > 0 && isActive(o.status) ? <div className="btnrow"><Button size="sm" onClick={() => runner.setDlg({ kind: 'pay', id: o.id })}>{L.recordPayment}</Button></div> : null}
    </fieldset>
  );
}

/** "Quitar" → "¿Quitar?" → removes (two taps, docs/13 §7), with the small link style of the mockup. */
function RemoveLink({ label, onConfirm }: { label: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  return <button type="button" className="link quitar" aria-label={label} onBlur={() => setArmed(false)} onClick={() => { if (armed) { setArmed(false); onConfirm(); } else setArmed(true); }}>{armed ? es.confirm.removeQuestion : L.remove}</button>;
}

// ---------- Producción ----------
function Production({ o, runner }: { o: OrderDetail; runner: StepRunner }) {
  if (o.status !== 'in_production') return null;
  const jobs = [...o.queue].sort((a, b) => a.printerName.localeCompare(b.printerName));
  return (
    <fieldset className="blk"><legend>{L.inProduction}</legend>
      {jobs.length ? jobs.map((j) => (
        <div className="pj" key={j.id}>
          <div className="pj-h"><b>{j.printerName}</b><Pill tone={j.position === 0 ? 'info' : ''}>{j.position === 0 ? L.printingChip : L.queuedChip}</Pill></div>
          <p>{j.text}</p>
          {j.position === 0 ? <><Meter value={j.progress} /><small>{t('screens.order.jobLeft', { n: j.progress, time: queueDuration(j.remainingMinutes) })} <span className="mut">{L.estimated}</span></small></>
            : <small>{t('screens.order.waitLine', { time: queueDuration(j.waitMinutes), count: j.position })}</small>}
        </div>
      )) : <p className="note warn">{L.noPrinter}</p>}
      <div className="btnrow"><Button size="sm" onClick={() => runner.setDlg({ kind: 'reassign', id: o.id })}>{L.changePrinters}</Button></div>
      <p className="hint">{L.finishHint}</p>
    </fieldset>
  );
}

function Material({ o }: { o: OrderDetail }) {
  const fin = o.status === 'delivered';
  const products = useProducts().data?.items ?? [];
  const hoursOf = new Map(products.map((p) => [p.id, p.hours]));
  const mat = useMaterial(o.material.needs);
  const purge = useSettings().data?.settings.purgePct ?? 0;
  const de = fromStockOf(o);
  if (fin) return null;
  if (!mat.lines.length && de > 0 && (o.status === 'quoted' || o.status === 'accepted')) {
    return <fieldset className="blk"><legend>{L.material}</legend><p className="status good"><Icon name="check" size={16} /><span>{L.allStock} {o.status === 'accepted' ? L.allStockAccepted : L.allStockQuoted}</span></p></fieldset>;
  }
  if (!mat.lines.length) return null;
  const h = o.items.reduce((a, it) => a + itemHours(lineData(it), (pid) => hoursOf.get(pid) ?? 0), 0);
  const own = (it: OrderDetail['items'][number]) => itemHours({ ...(lineData(it) as LineItemData), printBatches: [] }, (pid) => hoursOf.get(pid) ?? 0);
  return (
    <fieldset className="blk"><legend>{L.material}</legend><div className="calc">
      <div className="mats"><span className="k">{t(de ? 'screens.order.materialLabelPrinted' : 'screens.order.materialLabel', { pct: purge })}</span><MatRows lines={mat.lines} stock={!o.filamentDeducted} /></div>
      <dl className="kv"><div><dt>{L.printTime}</dt><dd>{hours(h)}</dd></div></dl>
      {batched(o).map((it) => <p key={it.id} className="calc-lote hint" data-testid="batch-time">{t('screens.order.batchTime', { piece: it.name, time: timeText(batchSum(it).minutes), own: timeText(Math.round(own(it) * 60)) })}</p>)}
      {o.filamentDeducted ? <p className="status good"><Icon name="check" size={16} /><span>{L.deducted}</span></p>
        : mat.short.length ? <Shortfall lines={mat.short} /> : <p className="note">{L.enough}</p>}
    </div></fieldset>
  );
}

// ---------- Datos ----------
function Data({ o, runner }: { o: OrderDetail; runner: StepRunner }) {
  const today = todayLocal();
  const channels = useSettings().data?.channels ?? [];
  const del = useWrite(() => ordersApi.remove(o.id), {
    touches: [...ORDER_TOUCHES],
    ok: () => [t('toast.order.deleted', { folio: o.number }), o.filamentDeducted ? L.filamentKeptToast : ''].filter(Boolean).join(' '),
    undo: () => () => ordersApi.restore(o.id),
    onDone: () => go('/pedidos'),
  });
  const closed = !isActive(o.status);
  return (
    <>
      <fieldset className="blk"><legend>{L.deliveryChannel}</legend><div className="grid2">
        <Field label={L.due} hint={closed ? undefined : dueText(o, today)}><input type="date" value={o.dueOn} disabled readOnly /></Field>
        <Field label={L.channel}><select value={o.channelId} disabled>{(channels.some((x) => x.id === o.channelId) ? channels : [{ id: o.channelId, name: o.channel }]).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
      </div></fieldset>
      <fieldset className="blk"><legend>{L.notes}</legend><label className="fld"><span className="sr">{L.notesLabel}</span><textarea rows={2} value={o.note} readOnly disabled={closed} placeholder={L.noNotes} /></label>
        {closed ? null : <p className="hint">{L.dataHint}</p>}</fieldset>
      <div className="btnrow ped-z">
        {isActive(o.status) ? <Button onClick={() => runner.setDlg({ kind: 'cancel', id: o.id })} data-testid="cancel-order">{L.cancelOrder}</Button> : null}
        <ConfirmButton variant="ghost" danger confirmText={es.confirm.tapAgainDelete} onConfirm={() => del.mutate(undefined)}>{L.deleteOrder}</ConfirmButton>
      </div>
    </>
  );
}
