// «Insumos del pedido» (ronda-5 §2.7, §5): supplies of use "Pedidos", each with a quantity; the cost goes whole to the order.
import type { SupplyListItem } from '@app/contract';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Picker } from '../../components/Picker';
import './batch.css';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { money2d, number1 } from '../../lib/format';
import { parseNumber } from '../../lib/input';

const S = es.screens.builder.supplies;
export interface SupplyRow { supplyId: string; qty: string }
export const suppliesCost = (rows: readonly SupplyRow[], supplies: readonly SupplyListItem[]) =>
  rows.reduce((a, r) => a + Math.max(0, parseNumber(r.qty)) * ((supplies.find((s) => s.id === r.supplyId)?.costCents ?? 0) / 100), 0);

export function OrderSupplies({ rows, supplies, onChange }: { rows: SupplyRow[]; supplies: SupplyListItem[]; onChange: (rows: SupplyRow[]) => void }) {
  const [fresh, setFresh] = useState<number | null>(null);
  const available = supplies.filter((s) => s.usedIn === 'order');
  const taken = new Set(rows.map((r) => r.supplyId));
  const set = (i: number, patch: Partial<SupplyRow>) => onChange(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  return (
    <fieldset className="blk" data-testid="order-supplies">
      <legend>{S.title}</legend>
      <p className="hint">{S.intro}</p>
      {rows.length ? (
        <ul className="sups">
          {rows.map((r, i) => {
            const s = supplies.find((x) => x.id === r.supplyId);
            const q = Math.max(0, parseNumber(r.qty));
            const left = (s?.stock ?? 0) - q;
            const unit = s?.unit || es.screens.supplies.pza;
            return (
              <li key={i} className="sup" data-testid="order-supply">
                <span className="sup-n">
                  <Picker label={S.choose} value={r.supplyId} placeholder={S.choose} autoOpen={fresh === i}
                    options={available.filter((o) => o.id === r.supplyId || !taken.has(o.id)).map((o) => ({ value: o.id, label: o.name }))} onChange={(v) => set(i, { supplyId: v })} />
                  {s ? <small className={`meta${left < 0 ? ' warn-t' : ''}`}>{left < 0
                    ? t('screens.builder.supplies.perUnitShort', { cost: money2d(s.costCents / 100), unit, have: number1(s.stock), missing: number1(-left) })
                    : t('screens.builder.supplies.perUnit', { cost: money2d(s.costCents / 100), unit, have: number1(s.stock), left: number1(left) })}</small> : null}
                </span>
                <label className="fld"><span>{S.qty}</span>
                  <span className="unit"><input data-testid="order-supply-qty" inputMode="decimal" value={r.qty} aria-label={t('screens.builder.supplies.qtyAria', { name: s?.name ?? '' })} onChange={(e) => set(i, { qty: e.target.value })} /><i>{unit}</i></span>
                </label>
                <b className="num sup-t">{s ? money2d(q * (s.costCents / 100)) : ''}</b>
                <button type="button" className="btn ghost icon" aria-label={S.remove} onClick={() => onChange(rows.filter((_, k) => k !== i))}><Icon name="x" size={16} /></button>
              </li>
            );
          })}
        </ul>
      ) : <p className="meta">{available.length ? S.none : S.noneAvailable}</p>}
      {available.length && available.some((o) => !taken.has(o.id)) ? (
        <div className="btnrow sup-add"><Button size="sm" icon="plus" onClick={() => { setFresh(rows.length); onChange([...rows, { supplyId: '', qty: '1' }]); }}>{rows.length ? S.add : S.addFirst}</Button></div>
      ) : null}
    </fieldset>
  );
}
