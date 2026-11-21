// «Dividir un insumo» (ronda 7 §2.4, reference/ronda-7/dividir-1…3.html): 1 Partes · 2 Lo ya gastado · 3 Revisar.
// Step 3 asks the server for the effect with dryRun and "Aplicar corrección" sends the same request for real.
import type { CorrectionEffect, SplitPreview } from '@app/contract';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { Pill } from '../../components/Pill';
import { toast } from '../../components/Toast';
import { UnitInput } from '../../components/UnitInput';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { money, money2d, number1, cents, date } from '../../lib/format';
import { parseNumber } from '../../lib/input';
import { useWrite } from '../../lib/mutate';
import { keys, useSupplies } from '../../lib/queries';
import { Table, Td, Th } from '../../components/Table';
import { CORRECTION_TOUCHES, correctionsApi } from './api';
import { buildConsumption, defaultFill, partsValid, partTotal, quantityOk, resizeFill, sumMessage, sumState, type PartDraft } from './helpers';
import './corrections.css';

const L = es.screens.corrections.split;
const emptyPart = (unit: string): PartDraft => ({ name: '', unit, qty: '', cost: '' });

export function SplitDialog({ supplyId, onClose }: { supplyId: string; onClose: () => void }) {
  const { data } = useQuery({ queryKey: [...keys.supplies, 'split-preview', supplyId], queryFn: async () => (await correctionsApi.splitPreview(supplyId)).data, gcTime: 0 });
  if (!data) return null;
  return <SplitSteps pv={data} onClose={onClose} />;
}

/** Page-level «Dividir un insumo»: picks the supply first (the one open in the drawer comes selected). */
export function SplitPicker({ initialId, onClose }: { initialId: string | null; onClose: () => void }) {
  const items = (useSupplies().data?.items ?? []).filter((s) => s.usedIn === 'piece');
  const [id, setId] = useState(initialId ?? '');
  const [chosen, setChosen] = useState<string | null>(null);
  if (chosen) return <SplitDialog supplyId={chosen} onClose={onClose} />;
  return (
    <Dialog open title={L.title} onClose={onClose} submitLabel={L.next} submitDisabled={!id} onSubmit={() => { if (id) setChosen(id); }}>
      {items.length ? (
        <Field label={L.pickLabel}><select name="insumo" value={id} onChange={(e) => setId(e.target.value)}><option value="">{L.pickChoose}</option>{items.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
      ) : <p className="meta">{L.pickNone}</p>}
      <p className="meta">{L.help}</p>
    </Dialog>
  );
}

function SplitSteps({ pv, onClose }: { pv: SplitPreview; onClose: () => void }) {
  const unit = pv.unit || es.screens.supplies.pza;
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [parts, setParts] = useState<PartDraft[]>([emptyPart(pv.unit), emptyPart(pv.unit)]);
  // What was paid per purchase, in pesos: quantity × the cost the supply has, until the person says otherwise.
  const [paid, setPaid] = useState<Record<string, string>>(() => Object.fromEntries(pv.purchases.map((p) => [p.purchaseId, String(Math.round(p.qty * pv.costCents) / 100)])));
  const [fill, setFill] = useState(() => defaultFill(pv.items, 2));
  const [effect, setEffect] = useState<CorrectionEffect | null>(null);
  // «Corregir también el costo de esos pedidos»: off by default; the dry run and the real apply send the same value.
  const [correctCost, setCorrectCost] = useState(false);

  const paidCents = pv.purchases.reduce((a, p) => a + Math.round(Math.max(0, parseNumber(paid[p.purchaseId])) * 100), 0);
  const sum = sumState(paidCents, parts);
  const msg = sumMessage(sum);
  const qtyTotal = pv.purchases.reduce((a, p) => a + p.qty, 0);
  const canNext1 = sum.matches && partsValid(parts) && pv.purchases.length > 0;
  const fillOk = pv.items.every((i) => (fill[i.lineItemId] ?? []).every(quantityOk));

  const setPart = (i: number, patch: Partial<PartDraft>) => setParts(parts.map((p, k) => (k === i ? { ...p, ...patch } : p)));
  const resize = (next: PartDraft[]) => { setParts(next); setFill(resizeFill(fill, pv.items, next.length)); };
  const request = (dryRun: boolean, cost = correctCost) => ({
    parts: parts.map((p) => ({ name: p.name.trim(), unit: p.unit.trim(), quantity: Math.round(parseNumber(p.qty) * 100) / 100, unitCostCents: Math.round(parseNumber(p.cost) * 10_000) / 100 })),
    purchases: pv.purchases.map((p) => ({ purchaseId: p.purchaseId, paidCents: Math.round(Math.max(0, parseNumber(paid[p.purchaseId])) * 100) })),
    consumption: buildConsumption(pv.items, fill), other: [], correctCost: cost, dryRun,
  });
  const review = useWrite((cost: boolean) => correctionsApi.split(pv.supplyId, request(true, cost)), { touches: [], onDone: (out) => { setEffect(out.effect); setStep(3); } });
  const apply = useWrite(() => correctionsApi.split(pv.supplyId, request(false)), { touches: [...CORRECTION_TOUCHES], ok: () => es.screens.corrections.applied, onDone: onClose });

  const submit = () => {
    if (step === 1) { if (canNext1) setStep(2); else toast(t('errors.SPLIT_TOTAL_MISMATCH', { diffCents: Math.abs(sum.diffCents) })); return; }
    if (step === 2) { if (fillOk) review.mutate(correctCost); return; }
    apply.mutate(undefined);
  };
  const intro = pv.purchases.length === 1
    ? t('screens.corrections.split.introOne', { name: pv.name, qty: number1(qtyTotal), unit, total: money2d(paidCents / 100), unitCost: money(paidCents / 100 / (qtyTotal || 1)), stock: number1(pv.stock) })
    : t('screens.corrections.split.introMany', { name: pv.name, count: pv.purchases.length, qty: number1(qtyTotal), unit, total: money2d(paidCents / 100), unitCost: money(paidCents / 100 / (qtyTotal || 1)), stock: number1(pv.stock) });
  const steps = [L.stepParts, L.stepSpent, L.stepReview];
  return (
    <Dialog open wide title={L.title} onClose={onClose} busy={review.isPending || apply.isPending} className="split-dlg"
      submitLabel={step === 3 ? L.apply : L.next} submitDisabled={step === 1 ? !canNext1 : step === 2 ? !fillOk : false} onSubmit={submit}
      {...(step > 1 ? { back: { label: L.back, onClick: () => setStep(step === 3 ? 2 : 1) } } : {})}>
      <ol className="wiz" aria-label={L.stepsAria}>
        {steps.map((label, i) => <li key={label} className={step === i + 1 ? 'on' : step > i + 1 ? 'done' : ''} aria-current={step === i + 1 ? 'step' : undefined}><span className="sn">{i + 1}</span>{label}</li>)}
      </ol>
      {step === 1 ? (
        <>
          <p className="dlg-intro">{intro}</p>
          <p className="meta">{L.lead}</p>
          <ul className="prts">
            {parts.map((p, i) => (
              <li className="prt" key={i} data-testid="split-part">
                <Field label={L.partName} className="prt-n"><input name={`parte-${i}`} value={p.name} onChange={(e) => setPart(i, { name: e.target.value })} placeholder={L.namePlaceholder} aria-label={t('screens.corrections.split.partNameAria', { n: i + 1 })} data-autofocus={i === 0 ? '' : undefined} /></Field>
                <Field label={L.qty}><UnitInput unit={unit} name={`cantidad-${i}`} inputMode="decimal" value={p.qty} onChange={(e) => setPart(i, { qty: e.target.value })} aria-label={t('screens.corrections.split.qtyAria', { name: p.name || i + 1 })} /></Field>
                <Field label={L.unitCost}><UnitInput unit="$" name={`costo-${i}`} inputMode="decimal" value={p.cost} onChange={(e) => setPart(i, { cost: e.target.value })} aria-label={t('screens.corrections.split.unitCostAria', { name: p.name || i + 1 })} /></Field>
                <div className="prt-s">
                  <b className="num prt-t" aria-label={t('screens.corrections.split.partTotal', { name: p.name || i + 1 })}>{money2d(partTotal(p))}</b>
                  {parts.length > 2 ? <button type="button" className="link prt-x" onClick={() => resize(parts.filter((_, k) => k !== i))}>{L.removePart}</button> : null}
                </div>
              </li>
            ))}
          </ul>
          {parts.length < 10 ? <div><button type="button" className="link" onClick={() => resize([...parts, emptyPart(pv.unit)])}>{L.addPart}</button></div> : null}
          <div className="paid">
            {pv.purchases.map((p) => (
              <Field key={p.purchaseId} label={pv.purchases.length > 1 ? `${L.paid} · ${t('screens.corrections.split.purchaseOf', { date: date(p.on) })}` : L.paid} hint={L.paidHint}>
                <UnitInput unit="$" name={`pagado-${p.purchaseId}`} inputMode="decimal" value={paid[p.purchaseId] ?? ''} onChange={(e) => setPaid({ ...paid, [p.purchaseId]: e.target.value })} />
              </Field>
            ))}
          </div>
          {pv.purchases.length ? <p className={`note${sum.matches ? ' ok' : ' warn'}`} role="status" aria-live="polite" data-testid="split-sum">{t(`screens.corrections.split.${msg.key}`, { a: money2d(msg.aCents / 100), b: money2d(msg.bCents / 100), x: money2d(msg.xCents / 100) })}</p>
            : <p className="note warn">{es.errors.CORRECTION_INVALID}</p>}
          <p className="meta">{t('screens.corrections.split.archiveNote', { name: pv.name })}</p>
        </>
      ) : step === 2 ? (
        <>
          <p className="meta">{pv.items.length ? t('screens.corrections.split.spentLead', { name: pv.name }) : L.spentNone}</p>
          <ul className="gas">
            {pv.items.map((i) => (
              <li className="ga" key={i.lineItemId} data-testid="split-item">
                <div className="ga-h"><b>{t('screens.corrections.split.orderLine', { n: i.number, name: i.name })}</b>
                  <span className="meta">{i.on ? t('screens.corrections.split.itemMetaOn', { qty: i.qty, status: es.status.order[i.status as keyof typeof es.status.order], date: date(i.on) }) : t('screens.corrections.split.itemMeta', { qty: i.qty, status: es.status.order[i.status as keyof typeof es.status.order] })}</span></div>
                <p className="meta">{t('screens.corrections.split.tookLine', { qty: number1(i.taken), name: pv.name })}</p>
                <div className="f3">
                  {parts.map((p, n) => (
                    <Field key={n} label={p.name.trim() || String(n + 1)}>
                      <UnitInput unit={unit} name={`g-${i.lineItemId}-${n}`} inputMode="decimal" value={fill[i.lineItemId]?.[n] ?? ''} aria-label={`${p.name} · ${t('screens.corrections.split.orderLine', { n: i.number, name: i.name })}`}
                        onChange={(e) => setFill({ ...fill, [i.lineItemId]: (fill[i.lineItemId] ?? []).map((q, k) => (k === n ? e.target.value : q)) })} />
                    </Field>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <p className="meta">{pv.others.length ? t('screens.corrections.split.othersSome', { count: pv.others.length }) : L.othersNone}</p>
        </>
      ) : effect ? <Review pv={pv} effect={effect} correctCost={correctCost} busy={review.isPending} onToggle={(v) => { setCorrectCost(v); review.mutate(v); }} /> : null}
    </Dialog>
  );
}

function Review({ pv, effect, correctCost, busy, onToggle }: { pv: SplitPreview; effect: CorrectionEffect; correctCost: boolean; busy: boolean; onToggle: (v: boolean) => void }) {
  const nameOf = new Map(pv.items.map((i) => [i.orderId, i.name]));
  const archivedId = pv.supplyId;
  const archivedBefore = effect.stock.find((s) => s.supplyId === archivedId)?.before ?? 0;
  const stockAfter = effect.stock.filter((s) => s.supplyId !== archivedId).reduce((a, s) => a + s.after, 0);
  return (
    <>
      <div className="fsec">
        <div className="fsec-h"><b>{L.stockTitle}</b><span className="meta">{L.stockSub}</span></div>
        <Table small head={<><Th><span className="sr">{es.screens.supplies.colSupply}</span></Th><Th r>{L.colBefore}</Th><Th r>{L.colAfter}</Th></>}>
          {effect.stock.map((s) => (
            <tr key={s.supplyId}>
              <Td>{s.name}</Td>
              <Td r className="num">{s.supplyId === archivedId ? number1(s.before) : ''}</Td>
              <Td r className="num">{s.supplyId === archivedId ? L.archived : <>{number1(s.after)} {s.after <= 0 ? <Pill tone="bad">{es.status.supply.out}</Pill> : null}</>}</Td>
            </tr>
          ))}
        </Table>
        {Math.round((stockAfter - archivedBefore) * 100) !== 0 ? <p className="meta" data-testid="split-real-stock">{t('screens.corrections.split.realStock', { before: number1(archivedBefore), unit: pv.unit, after: number1(stockAfter) })}</p> : null}
      </div>
      <div className="fsec">
        <div className="fsec-h"><b>{L.ordersTitle}</b><span className="meta">{L.ordersSub}</span></div>
        {pv.items.length ? (
          <label className="chk sp-cost"><input type="checkbox" name="corregir-costo" checked={correctCost} disabled={busy} onChange={(e) => onToggle(e.target.checked)} data-testid="split-correct-cost" /><span>{L.correctCost}</span><small>{L.correctCostHint}</small></label>
        ) : null}
        {pv.items.length && !correctCost ? (
          <p className="msg ok" data-testid="split-cost-unchanged"><span>{t('screens.corrections.split.costUnchanged', { orders: [...new Set(pv.items.map((i) => i.number))].sort((a, b) => a - b).map((n) => `#${n}`) })}</span></p>
        ) : effect.orders.length ? (
          <Table small head={<><Th><span className="sr">{es.screens.orders.title}</span></Th><Th r>{L.colCost}</Th><Th r>{L.colProfit}</Th></>}>
            {effect.orders.map((o) => {
              const same = o.costBeforeCents === o.costAfterCents;
              return (
                <tr key={o.orderId} data-testid="split-order">
                  <Td>{t('screens.corrections.split.orderLine', { n: o.number, name: nameOf.get(o.orderId) ?? '' })}
                    <small className="blk meta">{same ? L.noChange : t('screens.corrections.split.beforeAfter', { before: cents(o.costBeforeCents), after: cents(o.costAfterCents) })}</small></Td>
                  <Td r className="num">{same ? L.same : cents(o.costAfterCents)}</Td>
                  <Td r className={`num${same ? '' : ' pos'}`}>{same ? L.same : cents(o.profitAfterCents)}</Td>
                </tr>
              );
            })}
          </Table>
        ) : <p className="meta">{L.noOrders}</p>}
        {correctCost ? <p className="meta">{L.profitNote}</p> : null}
      </div>
      <p className="msg warn"><span>{L.together}</span></p>
    </>
  );
}
