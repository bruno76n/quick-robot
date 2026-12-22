// «Opciones al vender» of a piece (ronda 10 §3.1, reference/ronda-10/pieza-opciones.html; ronda 11 §2–§3, reference/ronda-11/grupo.html):
// groups (Correa, Teclas…), each obligatory or optional, of one or several picks (with or without repeats); an option uses a supply, a
// product of Existencias (in one of its filaments) or nothing (a typed cost), and has its extra price. They are saved with the piece.
import { useQuery } from '@tanstack/react-query';
import { filKeyOf, slotsOfKey } from '@app/core';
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
import { api } from '../../lib/api';
import { money2d } from '../../lib/format';
import { keys } from '../../lib/queries';
import { SlotLine } from '../filament/swap';
import { num, optionCost, optionUnits, productPieceCost, type Catalog, type Draft, type DraftGroup, type DraftOption } from './costing';

const L = es.screens.calculator;
const MAX_PICKS = 20;

/** «Obligatorio · elige 3 · se pueden repetir», «Opcional · hasta 1». */
export const groupPill = (g: Pick<DraftGroup, 'required' | 'pickCount' | 'allowRepeat'>) => {
  const n = Math.max(1, g.pickCount ?? 1);
  const head = t(g.required ? 'screens.calculator.groupRequired' : 'screens.calculator.groupOptional', { n });
  return n > 1 && g.allowRepeat ? `${head} · ${L.groupRepeat}` : head;
};

const productName = (c: Catalog, id: string | undefined) => c.products?.find((x) => x.id === id)?.displayName ?? '';

/** What an option uses, for the «Usa» column: «Insumo · Correa negra», «Producto · Base de muñeco · 1», «Nada». */
function usesText(o: DraftOption, c: Catalog) {
  if (o.kind === 'product') return `${L.usesProduct} · ${t('screens.calculator.productUnits', { name: productName(c, o.productId), units: optionUnits(o) })}`;
  const sup = c.supplies.find((x) => x.id === o.supplyId);
  return sup ? `${L.usesSupply} · ${sup.name}` : L.usesNothing;
}

/** «Hay»: what there is of its supply, or the free pieces of its product (its own shelf; another one as the server last said). */
function hasOf(o: DraftOption, c: Catalog): number | null {
  if (o.kind !== 'product') return c.supplies.find((x) => x.id === o.supplyId)?.stock ?? null;
  if (o.known && o.known.key === `${o.productId}/${o.filKey ?? ''}` && o.known.available !== undefined) return o.known.available;
  return o.filKey ? null : c.products?.find((x) => x.id === o.productId)?.free ?? null;
}

export function PieceOptions({ d, c, set, selfId }: { d: Draft; c: Catalog; set: (patch: Partial<Draft>) => void; selfId?: string | undefined }) {
  const [editing, setEditing] = useState<{ i: number; g: DraftGroup } | null>(null);
  const groups = d.groups ?? [];
  // «por llavero»: the first word of the piece's name.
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
      {groups.map((g, i) => {
        const product = g.options.find((o) => o.kind === 'product');
        return (
          <div className="op-g" key={g.id ?? `n${i}`} data-testid="option-group">
            <div className="op-gh"><b>{g.name}</b><Pill>{groupPill(g)}</Pill>
              <button type="button" className="link" aria-label={t('screens.calculator.editGroupOf', { name: g.name })} onClick={() => setEditing({ i, g })}>{L.editGroup}</button></div>
            <div className="tw"><table className="tbl sm fit op-t">
              <thead><tr><th>{L.colOption}</th><th className="hide-sm">{L.colOptionSupply}</th><th className="r">{L.colOptionCost}</th><th className="r">{L.colOptionDelta}</th><th className="r">{L.colOptionHas}</th></tr></thead>
              <tbody>{g.options.map((o, k) => {
                const has = hasOf(o, c);
                return <tr key={o.id ?? k}><td><b>{o.name}</b></td><td className="hide-sm">{usesText(o, c)}</td><td className="r num">{money2d(optionCost(o, c))}</td><td className="r num">{t('screens.calculator.delta', { amount: money2d(num(o.delta)) })}</td><td className="r num">{has === null ? '—' : has}</td></tr>;
              })}</tbody>
            </table></div>
            {product ? <p className="hint">{t('screens.calculator.productOwn', { product: productName(c, product.productId) })}</p> : null}
          </div>
        );
      })}
      <div className="btnrow"><Button size="sm" icon="plus" onClick={() => setEditing({ i: groups.length, g: { name: '', required: true, options: [{ name: '', supplyId: '', cost: '', delta: '' }] } })}>{L.addGroup}</Button></div>
      <p className="hint">{L.optionsHint}</p>
      {editing ? <GroupDialog initial={editing.g} isNew={editing.i >= groups.length} c={c} piece={piece} selfId={selfId} onClose={() => setEditing(null)} onSave={save} /> : null}
    </fieldset>
  );
}

function GroupDialog({ initial, isNew, c, piece, selfId, onClose, onSave }: { initial: DraftGroup; isNew: boolean; c: Catalog; piece: string; selfId?: string | undefined; onClose: () => void; onSave: (g: DraftGroup | null) => void }) {
  const [g, setG] = useState<DraftGroup>(initial);
  const supplies = c.supplies.filter((x) => x.usedIn === 'piece');
  const products = (c.products ?? []).filter((x) => x.id !== selfId);
  const n = Math.max(1, g.pickCount ?? 1);
  const setOpt = (k: number, patch: Partial<DraftOption>) => setG({ ...g, options: g.options.map((o, j) => (j === k ? { ...o, ...patch } : o)) });
  const submit = () => {
    if (!g.name.trim()) { toast(L.groupNeedsName); return; }
    const named = g.options.filter((o) => o.name.trim());
    if (!named.length) { toast(L.groupNeedsOption); return; }
    if (g.required && !g.allowRepeat && n > named.length) { toast(t('screens.calculator.groupNeedsMore', { n })); return; }
    onSave({ ...g, options: named });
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
      <HowMany g={g} piece={piece} set={setG} />
      <p className="hint" data-testid="group-rule">{t(g.required ? 'screens.calculator.exactly' : 'screens.calculator.upTo', { n })}</p>
      <ul className="op-ed">
        {g.options.map((o, k) => <OptionRow key={k} o={o} k={k} c={c} supplies={supplies} products={products} canRemove={g.options.length > 1}
          set={(patch) => setOpt(k, patch)} remove={() => setG({ ...g, options: g.options.filter((_, j) => j !== k) })} />)}
      </ul>
      <div className="btnrow">
        <Button size="sm" icon="plus" onClick={() => setG({ ...g, options: [...g.options, { name: '', supplyId: '', cost: '', delta: '' }] })}>{L.addOption}</Button>
        {isNew ? null : <Button size="sm" variant="ghost" onClick={() => onSave(null)}>{L.removeGroup}</Button>}
      </div>
      <p className="hint">{L.optionSupplyHint} {L.groupSaveNote}</p>
    </Dialog>
  );
}

/** «¿Cuántas se eligen?» (ronda 11 §3): «Una» as before, or «Varias» with how many per piece and whether they repeat. */
function HowMany({ g, piece, set }: { g: DraftGroup; piece: string; set: (g: DraftGroup) => void }) {
  const n = Math.max(1, g.pickCount ?? 1);
  const several = n > 1;
  return (
    <div className="grid2">
      <div className="fld"><span>{L.howMany}</span>
        <div className="seg wide" role="group" aria-label={L.howMany}>
          <button type="button" className={several ? '' : 'on'} aria-pressed={!several} onClick={() => set({ ...g, pickCount: undefined, allowRepeat: undefined })}>{L.one}</button>
          <button type="button" className={several ? 'on' : ''} aria-pressed={several} onClick={() => set({ ...g, pickCount: Math.max(2, n) })}>{L.several}</button>
        </div>
        <small>{t('screens.calculator.howManyHint', { piece })}</small>
      </div>
      {several ? (
        <div className="fld">
          <span>{t('screens.calculator.pickCountLabel', { piece })}</span>
          <UnitInput unit={t('screens.calculator.perPiece', { piece })} inputMode="numeric" value={String(n)} aria-label={t('screens.calculator.pickCountLabel', { piece })}
            onChange={(e) => set({ ...g, pickCount: Math.min(MAX_PICKS, Math.max(2, Math.round(num(e.target.value, 2)) || 2)) })} />
          <label className="chk op-rep"><input type="checkbox" checked={!!g.allowRepeat} onChange={(e) => set({ ...g, allowRepeat: e.target.checked })} /> {L.repeat}</label>
          <small>{L.repeatHint}</small>
        </div>
      ) : null}
    </div>
  );
}

/** One option of the group: its name, what it uses (nothing, a supply or a product), its cost or pieces, its extra price. */
function OptionRow({ o, k, c, supplies, products, canRemove, set, remove }: { o: DraftOption; k: number; c: Catalog; supplies: Catalog['supplies']; products: NonNullable<Catalog['products']>; canRemove: boolean; set: (patch: Partial<DraftOption>) => void; remove: () => void }) {
  const label = o.name.trim() || t('screens.calculator.optionNth', { n: k + 1 });
  // «¿Qué usa?»: nothing (a typed cost), a supply or a product (ronda 11 §2), in one list.
  const value = o.kind === 'product' ? `p:${o.productId ?? ''}` : o.supplyId;
  const setUses = (v: string) => set(v.startsWith('p:') ? { kind: 'product', productId: v.slice(2), filKey: '', supplyId: '', units: '1' } : { kind: undefined, productId: undefined, filKey: undefined, units: undefined, supplyId: v });
  return (
    <li data-testid="option-row">
      <input aria-label={L.optionName} value={o.name} onChange={(e) => set({ name: e.target.value })} placeholder={L.optionNamePlaceholder} />
      <select aria-label={t('screens.calculator.usesOf', { name: label })} value={value} onChange={(e) => setUses(e.target.value)}>
        <option value="">{L.nothing}</option>
        {supplies.length ? <optgroup label={L.aSupply}>{supplies.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup> : null}
        {products.length ? <optgroup label={L.aProduct}>{products.map((x) => <option key={x.id} value={`p:${x.id}`}>{x.displayName}</option>)}</optgroup> : null}
      </select>
      {o.kind === 'product'
        ? <UnitInput unit="pza" inputMode="numeric" value={o.units ?? '1'} onChange={(e) => set({ units: e.target.value })} aria-label={t('screens.calculator.unitsOf', { product: productName(c, o.productId), name: label })} />
        : o.supplyId ? <span className="num op-c">{money2d(optionCost(o, c))}</span>
        : <UnitInput unit="$" inputMode="decimal" value={o.cost} onChange={(e) => set({ cost: e.target.value })} placeholder="0" aria-label={t('screens.calculator.optionCost', { name: label })} />}
      <UnitInput unit="+$" inputMode="decimal" value={o.delta} onChange={(e) => set({ delta: e.target.value })} placeholder="0" aria-label={t('screens.calculator.optionDelta', { name: label })} />
      <button type="button" className="btn ghost icon" aria-label={L.removeOption} disabled={!canRemove} onClick={remove}><Icon name="x" size={16} /></button>
      {o.kind === 'product' && o.productId ? <OptionProduct o={o} c={c} onChange={(filKey) => set({ filKey })} /> : null}
    </li>
  );
}

/**
 * The product of an option (ronda 11 §2): its filaments, each with «Cambiar filamento» (the same control as everywhere, ronda 10), what
 * there is of it and its cost. The combination is the shelf of Existencias the option takes from.
 */
function OptionProduct({ o, c, onChange }: { o: DraftOption; c: Catalog; onChange: (filKey: string) => void }) {
  const q = useQuery({ queryKey: [...keys.products, 'detail', o.productId], queryFn: async () => (await api.products.get(o.productId!)).data });
  const p = q.data;
  if (!p) return null;
  const changed = slotsOfKey(o.filKey ?? '');
  const filament = (id: string) => c.filaments.find((f) => f.id === id);
  const setSlot = (slot: number, filamentId: string) => {
    const own = p.filaments[slot]?.filamentId;
    onChange(filKeyOf([...changed.filter((x) => x.slot !== slot), ...(filamentId && filamentId !== own ? [{ slot, filamentId }] : [])]));
  };
  const has = hasOf(o, c);
  return (
    <div className="op-p" data-testid="option-product">
      {p.filaments.map((f, slot) => {
        const own = filament(f.filamentId);
        const cur = filament(changed.find((x) => x.slot === slot)?.filamentId ?? f.filamentId) ?? own;
        return own && cur ? <SlotLine key={slot} own={own} current={cur} filaments={c.filaments} onChange={(id) => setSlot(slot, id)} /> : null;
      })}
      <p className="hint">{t('screens.calculator.productHint', { product: p.displayName, free: has === null ? '—' : has, cost: money2d(productPieceCost(o, c)) })}</p>
    </div>
  );
}
