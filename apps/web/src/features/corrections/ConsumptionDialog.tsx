// «Corregir lo gastado» (ronda 7 §2.3, reference/ronda-7/pedido-corregir.html): what the system took against what was really
// used, per supply of one item of an order; the cost and the change in profit come from the server (dryRun) while typing.
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { Table, Td, Th } from '../../components/Table';
import { UnitInput } from '../../components/UnitInput';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { cents, centsTotal, number1 } from '../../lib/format';
import { parseNumber } from '../../lib/input';
import { useWrite } from '../../lib/mutate';
import { keys, useSupplies } from '../../lib/queries';
import { isCorrectableItem } from './rules';
import type { OrderDetail } from '../orders/api';
import { CORRECTION_TOUCHES, correctionsApi } from './api';
import { qty2, quantityOk, type Reason } from './helpers';
import './corrections.css';

const L = es.screens.corrections.order;
const REASONS: Reason[] = ['recipe', 'count', 'lost', 'other'];
export const signed = (c: number) => `${c > 0 ? '+' : c < 0 ? '−' : ''}${cents(Math.abs(c))}`;

interface Row { supplyId: string; name: string; unit: string; system: number }

export function ConsumptionDialog({ o, itemId, onClose }: { o: OrderDetail; itemId?: string; onClose: () => void }) {
  const items = o.items.filter(isCorrectableItem);
  const [id, setId] = useState(itemId && items.some((i) => i.id === itemId) ? itemId : items[0]?.id ?? '');
  const item = items.find((i) => i.id === id);
  const supplies = useSupplies().data?.items ?? [];
  const [added, setAdded] = useState<Row[]>([]);
  const [real, setReal] = useState<Record<string, string>>({});
  const [reason, setReason] = useState<Reason | ''>('');
  const [note, setNote] = useState('');
  const rows: Row[] = [...(item?.spentSupplies ?? []).map((s) => ({ supplyId: s.supplyId, name: s.name, unit: s.unit, system: s.quantity })), ...added.filter((a) => !item?.spentSupplies.some((s) => s.supplyId === a.supplyId))];
  const valueOf = (r: Row) => real[`${id}:${r.supplyId}`] ?? String(r.system);
  const changed = rows.filter((r) => quantityOk(valueOf(r)) && qty2(parseNumber(valueOf(r))) !== r.system).map((r) => ({ supplyId: r.supplyId, quantity: qty2(parseNumber(valueOf(r))) }));
  const allOk = rows.every((r) => quantityOk(valueOf(r)));
  const payload = JSON.stringify(changed);
  // The effect is asked a moment after the last key.
  const [asked, setAsked] = useState(payload);
  useEffect(() => { const h = setTimeout(() => setAsked(payload), 300); return () => clearTimeout(h); }, [payload]);
  const preview = useQuery({
    queryKey: [...keys.orders, 'consumption-preview', o.id, id, asked], gcTime: 0, retry: false, enabled: Boolean(item) && changed.length > 0 && allOk && asked === payload,
    queryFn: async () => (await correctionsApi.consumption(o.id, { lineItemId: id, supplies: changed, reason: reason || 'count', dryRun: true })).data.effect,
  });
  const e = changed.length > 0 && allOk ? preview.data : undefined;
  const row = e?.orders[0];
  const save = useWrite(() => correctionsApi.consumption(o.id, { lineItemId: id, supplies: changed, reason: reason as Reason, ...(note.trim() ? { note: note.trim() } : {}), dryRun: false }), {
    touches: [...CORRECTION_TOUCHES], ok: () => es.screens.corrections.applied, onDone: onClose,
  });
  const free = supplies.filter((s) => s.usedIn === 'piece' && !rows.some((r) => r.supplyId === s.id));
  return (
    <Dialog open title={L.fixTitle} onClose={onClose} busy={save.isPending} submitLabel={L.save} submitDisabled={!item || !changed.length || !allOk || !reason} onSubmit={() => save.mutate(undefined)}>
      {items.length > 1 ? (
        <Field label={L.item}><select name="articulo" value={id} onChange={(ev) => { setId(ev.target.value); setAdded([]); }}>{items.map((i) => <option key={i.id} value={i.id}>{`${i.name} × ${i.qty}`}</option>)}</select></Field>
      ) : null}
      {item ? <p className="dlg-intro">{t('screens.corrections.order.intro', { name: item.name, qty: item.qty, n: o.number, status: es.status.order[o.status], total: centsTotal(item.qty * item.priceCents) })}</p> : null}
      <Table small className="cg" head={<><Th>{L.colSupply}</Th><Th r>{L.colSystem}</Th><Th r>{L.colReal}</Th></>}>
        {rows.map((r) => (
          <tr key={r.supplyId}>
            <Td>{r.name}</Td>
            <Td r className="num">{number1(r.system)} {r.unit}</Td>
            <Td r className="cg-in"><UnitInput unit={r.unit || es.screens.supplies.pza} name={`real-${r.supplyId}`} inputMode="decimal" value={valueOf(r)} aria-label={t('screens.corrections.order.realAria', { name: r.name })}
              onChange={(ev) => setReal({ ...real, [`${id}:${r.supplyId}`]: ev.target.value })} /></Td>
          </tr>
        ))}
        {!rows.length ? <tr><td colSpan={3} className="empty-td">{L.none}</td></tr> : null}
      </Table>
      {free.length ? (
        <Field label={L.addSupply}>
          <select name="agregar" value="" onChange={(ev) => { const s = supplies.find((x) => x.id === ev.target.value); if (s) setAdded([...added, { supplyId: s.id, name: s.name, unit: s.unit, system: 0 }]); }}>
            <option value="">{L.chooseSupply}</option>{free.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
      ) : null}
      {!o.runsLogged && o.status !== 'delivered' ? <p className="meta">{L.notSpent}</p> : null}
      <div className="grid2">
        <Field label={L.reason}><select name="razon" value={reason} onChange={(ev) => setReason(ev.target.value as Reason)}><option value="">{L.reasonPick}</option>{REASONS.map((k) => <option key={k} value={k}>{es.screens.corrections.reasons[k]}</option>)}</select></Field>
        <Field label={L.note}><input name="nota" value={note} onChange={(ev) => setNote(ev.target.value)} /></Field>
      </div>
      <dl className="fcost-l" aria-live="polite" data-testid="consumption-effect">
        <div><dt>{L.costOrder}</dt><dd className="num cst">{row ? cents(row.costAfterCents) : '—'}</dd></div>
        <div><dt>{L.costBefore}</dt><dd className="num">{row ? cents(row.costBeforeCents) : '—'}</dd></div>
        <div className="tot"><dt>{L.profitChange}</dt><dd className={`num ${e && e.profitDeltaCents > 0 ? 'pos' : e && e.profitDeltaCents < 0 ? 'neg' : ''}`}>{e ? signed(e.profitDeltaCents) : '—'}</dd></div>
      </dl>
      <p className="meta">{L.hint}</p>
    </Dialog>
  );
}
