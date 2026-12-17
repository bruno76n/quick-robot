// «Opciones al vender» of a piece (ronda 10 §3.1, reference/ronda-10/pieza-opciones.html): groups (Correa, Grabado…), each obligatory or
// optional with one option per piece; an option has the supply it uses (or a typed cost) and its extra price. They are saved with the piece.
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { Pill } from '../../components/Pill';
import { toast } from '../../components/Toast';
import { UnitInput } from '../../components/UnitInput';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { money2d } from '../../lib/format';
import { num, optionCost, type Catalog, type Draft, type DraftGroup } from './costing';

const L = es.screens.calculator;

export function PieceOptions({ d, c, set }: { d: Draft; c: Catalog; set: (patch: Partial<Draft>) => void }) {
  const [editing, setEditing] = useState<{ i: number; g: DraftGroup } | null>(null);
  const groups = d.groups ?? [];
  // «una por llavero»: the first word of the piece's name.
  const piece = d.name.trim().split(/\s+/)[0]?.toLowerCase() || L.pieceWord;
  const save = (g: DraftGroup | null) => {
    if (!editing) return;
    const next = g ? (editing.i < groups.length ? groups.map((x, k) => (k === editing.i ? g : x)) : [...groups, g]) : groups.filter((_, k) => k !== editing.i);
    set({ groups: next });
    setEditing(null);
  };
  return (
    <fieldset className="blk">
      <legend>{L.options}</legend>
      <p className="hint">{L.optionsSub}</p>
      {groups.map((g, i) => (
        <div className="op-g" key={g.id ?? `n${i}`} data-testid="option-group">
          <div className="op-gh"><b>{g.name}</b><Pill>{t(g.required ? 'screens.calculator.groupRequired' : 'screens.calculator.groupOptional', { piece })}</Pill>
            <button type="button" className="link" aria-label={t('screens.calculator.editGroupOf', { name: g.name })} onClick={() => setEditing({ i, g })}>{L.editGroup}</button></div>
          <div className="tw"><table className="tbl sm fit op-t">
            <thead><tr><th>{L.colOption}</th><th className="hide-sm">{L.colOptionSupply}</th><th className="r">{L.colOptionCost}</th><th className="r">{L.colOptionDelta}</th><th className="r">{L.colOptionHas}</th></tr></thead>
            <tbody>{g.options.map((o, k) => {
              const sup = c.supplies.find((x) => x.id === o.supplyId);
              return <tr key={o.id ?? k}><td><b>{o.name}</b></td><td className="hide-sm">{sup?.name ?? L.noSupply}</td><td className="r num">{money2d(optionCost(o, c))}</td><td className="r num">{t('screens.calculator.delta', { amount: money2d(num(o.delta)) })}</td><td className="r num">{sup ? sup.stock : '—'}</td></tr>;
            })}</tbody>
          </table></div>
        </div>
      ))}
      <div className="btnrow"><Button size="sm" icon="plus" onClick={() => setEditing({ i: groups.length, g: { name: '', required: true, options: [{ name: '', supplyId: '', cost: '', delta: '' }] } })}>{L.addGroup}</Button></div>
      <p className="hint">{L.optionsHint}</p>
      {editing ? <GroupDialog initial={editing.g} isNew={editing.i >= groups.length} c={c} onClose={() => setEditing(null)} onSave={save} /> : null}
    </fieldset>
  );
}

function GroupDialog({ initial, isNew, c, onClose, onSave }: { initial: DraftGroup; isNew: boolean; c: Catalog; onClose: () => void; onSave: (g: DraftGroup | null) => void }) {
  const [g, setG] = useState<DraftGroup>(initial);
  const supplies = c.supplies.filter((x) => x.usedIn === 'piece');
  const setOpt = (k: number, patch: Partial<DraftGroup['options'][number]>) => setG({ ...g, options: g.options.map((o, j) => (j === k ? { ...o, ...patch } : o)) });
  const submit = () => {
    if (!g.name.trim()) { toast(L.groupNeedsName); return; }
    if (!g.options.some((o) => o.name.trim())) { toast(L.groupNeedsOption); return; }
    onSave({ ...g, options: g.options.filter((o) => o.name.trim()) });
  };
  return (
    <Dialog open wide title={isNew ? L.groupNew : t('screens.calculator.groupTitle', { name: initial.name })} submitLabel={L.saveGroup} onClose={onClose} onSubmit={submit}>
      <div className="grid2">
        <Field label={L.groupName}><input value={g.name} onChange={(e) => setG({ ...g, name: e.target.value })} placeholder={L.groupNamePlaceholder} data-autofocus="" /></Field>
        <div className="fld"><span>{L.requiredLabel}</span>
          <div className="seg wide" role="group" aria-label={L.requiredLabel}>
            <button type="button" className={g.required ? 'on' : ''} aria-pressed={g.required} onClick={() => setG({ ...g, required: true })}>{L.required}</button>
            <button type="button" className={g.required ? '' : 'on'} aria-pressed={!g.required} onClick={() => setG({ ...g, required: false })}>{L.optional}</button>
          </div>
          <small>{L.requiredHint}</small>
        </div>
      </div>
      <ul className="op-ed">
        {g.options.map((o, k) => {
          const label = o.name.trim() || t('screens.calculator.optionNth', { n: k + 1 });
          return (
            <li key={k} data-testid="option-row">
              <input aria-label={L.optionName} value={o.name} onChange={(e) => setOpt(k, { name: e.target.value })} placeholder={L.optionNamePlaceholder} />
              <select aria-label={t('screens.calculator.optionSupply', { name: label })} value={o.supplyId} onChange={(e) => setOpt(k, { supplyId: e.target.value })}>
                <option value="">{L.noSupply}</option>
                {supplies.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
              {o.supplyId ? <span className="num op-c">{money2d(optionCost(o, c))}</span>
                : <UnitInput unit="$" inputMode="decimal" value={o.cost} onChange={(e) => setOpt(k, { cost: e.target.value })} placeholder="0" aria-label={t('screens.calculator.optionCost', { name: label })} />}
              <UnitInput unit="+$" inputMode="decimal" value={o.delta} onChange={(e) => setOpt(k, { delta: e.target.value })} placeholder="0" aria-label={t('screens.calculator.optionDelta', { name: label })} />
              <button type="button" className="btn ghost icon" aria-label={L.removeOption} disabled={g.options.length < 2} onClick={() => setG({ ...g, options: g.options.filter((_, j) => j !== k) })}><Icon name="x" size={16} /></button>
            </li>
          );
        })}
      </ul>
      <div className="btnrow">
        <Button size="sm" icon="plus" onClick={() => setG({ ...g, options: [...g.options, { name: '', supplyId: '', cost: '', delta: '' }] })}>{L.addOption}</Button>
        {isNew ? null : <Button size="sm" variant="ghost" onClick={() => onSave(null)}>{L.removeGroup}</Button>}
      </div>
      <p className="hint">{L.optionSupplyHint} {L.groupSaveNote}</p>
    </Dialog>
  );
}
