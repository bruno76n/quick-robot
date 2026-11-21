// «Recalcular lo gastado» (ajuste de la ronda 7 §2.1 y §5): compares, order by order, what today's recipe spends with what was
// taken and moves the difference of stock. It never touches costs or profit. Without differences it only says «Todo cuadra».
import { useEffect, useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { Pill } from '../../components/Pill';
import { Table, Td, Th } from '../../components/Table';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { number1 } from '../../lib/format';
import { useWrite } from '../../lib/mutate';
import { CORRECTION_TOUCHES, correctionsApi, useRecalcPreview } from './api';
import { recalcChecked, recalcRows } from './helpers';
import './corrections.css';

const L = es.screens.corrections.recalc;
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${number1(Math.abs(n))}`;

export function RecalcDialog({ onClose, onApplied }: { onClose: () => void; onApplied: () => void }) {
  const [since, setSince] = useState('');
  const [asked, setAsked] = useState('');
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => { const h = setTimeout(() => setAsked(since), 300); return () => clearTimeout(h); }, [since]);
  const { data } = useRecalcPreview(asked);
  const apply = useWrite((ids: string[]) => correctionsApi.recalc({ ...(asked ? { since: asked } : {}), supplyIds: ids }), {
    touches: [...CORRECTION_TOUCHES], ok: () => L.applied, onDone: onApplied,
  });
  if (!data) return null;

  // Nothing to recalculate at all (no date typed): the short dialog.
  if (!data.supplies.length && !asked && !since) {
    return (
      <Dialog open title={L.allMatchTitle} onClose={onClose} cancelLabel={L.close}>
        <p className="dlg-intro" data-testid="recalc-all-match">{L.allMatchBody}</p>
      </Dialog>
    );
  }

  const rows = recalcRows(data.supplies, off);
  const checked = recalcChecked(data.supplies, off);
  const toggle = (id: string) => setOff((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <Dialog open wide title={L.title} onClose={onClose} busy={apply.isPending} className="recalc-dlg"
      submitLabel={t('screens.corrections.recalc.apply', { count: checked.length })} submitDisabled={!checked.length} onSubmit={() => { if (checked.length) apply.mutate(checked); }}>
      <Field label={L.since} hint={L.sinceHint}><input type="date" name="desde" value={since} onChange={(e) => setSince(e.target.value)} /></Field>
      <div className="fsec">
        <div className="fsec-h"><b>{L.stockTitle}</b><span className="meta">{L.stockSub}</span></div>
        <Table small className="rc-stock" head={<><Th>{L.colSupply}</Th><Th r>{L.colNow}</Th><Th r>{L.colChange}</Th><Th r>{L.colAfter}</Th></>}>
          {rows.map((s) => (
            <tr key={s.supplyId} className={s.on ? undefined : 'rc-off'} data-testid="recalc-supply" data-on={s.on}>
              <Td>
                <label className="rc-pick"><input type="checkbox" name={`insumo-${s.supplyId}`} checked={s.on} onChange={() => toggle(s.supplyId)} aria-label={t('screens.corrections.recalc.pickAria', { name: s.name })} /><span>{s.name}</span></label>
                {s.on && s.negative ? <small className="blk meta neg-note">{L.negative}</small> : null}
              </Td>
              <Td r className="num nw">{number1(s.stockBefore)}<span className="rc-u"> {s.unit}</span></Td>
              <Td r className="num nw">{s.on ? signed(s.change) : '—'}</Td>
              <Td r className="num nw"><b>{number1(s.after)}</b><span className="rc-u"> {s.unit}</span> {s.on && s.negative ? <Pill tone="bad">{es.status.supply.out}</Pill> : null}</Td>
            </tr>
          ))}
          {data.matching.map((m) => (
            <tr key={m.supplyId} data-testid="recalc-match">
              <Td><span className="rc-pick rc-nobox"><span>{m.name}</span></span></Td>
              <Td r className="num nw">{number1(m.stock)}<span className="rc-u"> {m.unit}</span></Td>
              <Td r className="nw"><span className="meta">{L.matches}</span></Td>
              <Td r className="num nw">{number1(m.stock)}<span className="rc-u"> {m.unit}</span></Td>
            </tr>
          ))}
        </Table>
      </div>
      <div className="fsec">
        <div className="fsec-h"><b>{L.ordersTitle}</b><span className="meta">{L.ordersSub}</span></div>
        {rows.length ? rows.map((s) => (
          <div key={s.supplyId} className={`rc-sup${s.on ? '' : ' rc-off'}`} data-testid="recalc-orders" data-on={s.on}>
            <b className="rc-sup-n">{s.name}</b>
            <Table small head={<><Th>{L.colOrder}</Th><Th r>{L.colShould}</Th><Th r>{L.colTaken}</Th><Th r>{L.colMissing}</Th></>}>
              {s.rows.map((r) => (
                <tr key={`${r.lineItemId}`}>
                  <Td>{t('screens.corrections.recalc.orderLine', { n: r.orderNumber, product: r.product })}
                    {r.lessThanTaken ? <small className="blk meta">{L.lessThanTaken}</small> : null}</Td>
                  <Td r className="num nw">{number1(r.should)}</Td>
                  <Td r className="num nw">{number1(r.deducted)}</Td>
                  <Td r className="num nw"><b>{signed(r.diff)}</b></Td>
                </tr>
              ))}
            </Table>
          </div>
        )) : <p className="meta">{L.noDiffs}</p>}
      </div>
      <p className="note"><b>{L.costNote}</b> <span className="blk">{L.costNoteSub}</span></p>
      <p className="meta">{L.together}</p>
    </Dialog>
  );
}
