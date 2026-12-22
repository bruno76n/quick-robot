// «Qué iba en la placa» (ronda 10 §2.3, reference/ronda-10/placa.html): one row per piece or part, with its amount, «¿Para qué?»,
// what it takes («4 × 12 min · 16 g») and, when something failed, how many failed.
import { Icon } from '../../components/Icon';
import { Picker } from '../../components/Picker';
import { UnitInput } from '../../components/UnitInput';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { grams as fmtGrams, minutesText } from '../../lib/format';
import { filamentName } from '../filament/spools';
import { SwapControl, swapNote } from '../filament/swap';
import { HasVariant, useSameVariant, variantLabelOf } from '../filament/sameVariant';
import { canSaveAsVariant, expandRows, partColour, qtyOf, unitOf, type RowDraft } from './plate';
import type { PlateForm } from './usePlateForm';
import { ColourList, ColoursSwitch } from './PlateColours';

const L = es.screens.plate;

export function PlateRows({ f }: { f: PlateForm }) {
  const options = f.products.map((p) => ({ value: p.id, label: p.displayName }));
  return (
    <div className="fsec">
      <div className="fsec-h"><b>{L.what}</b><span className="meta">{L.whatSub}</span></div>
      <ul className="pl-l">{f.rows.map((r) => <PlateRow key={r.key} f={f} r={r} options={options} />)}</ul>
      <button type="button" className="btn sm" onClick={f.addRow}><Icon name="plus" size={16} />{L.addPiece}</button>
    </div>
  );
}

/** Names of the parts of a piece: «Parte blanca», «Parte negra». */
export function partNames(f: Pick<PlateForm, 'fil'>, fils: readonly { filamentId: string }[]): string[] {
  const all = fils.map((x) => f.fil(x.filamentId) ?? { material: '', color: '' });
  return all.map((x) => partColour(x, all));
}

function PlateRow({ f, r, options }: { f: PlateForm; r: RowDraft; options: { value: string; label: string }[] }) {
  const p = f.pieces.get(r.productId);
  const name = f.products.find((x) => x.id === r.productId)?.displayName ?? '';
  const names = p ? partNames(f, p.filaments) : [];
  // Ronda 11 §4: a row of «Varios colores» shows the sum and what one piece of its first colour takes.
  const many = Boolean(r.colours && p);
  const first = many ? expandRows([r], f.pieces, f.gramsOf, f.overOf)[0] : undefined;
  const over = first?.over ?? f.overOf(r);
  const u = p ? unitOf(p, r.part, over) : null;
  const qty = many ? r.colours!.list.reduce((a, c) => a + (c.filamentId ? qtyOf(c) : 0), 0) : qtyOf(r);
  // What one piece took: the piece's numbers, or, with the slicer's written, the same in proportion (100 g for 10 llaveros of 45 g → 10 g).
  const s = f.split;
  const ratio = (id: string) => (f.realNow.grams?.[id] !== undefined && (s.gramsComputed[id] ?? 0) > 0 ? (s.gramsTotal[id] ?? 0) / s.gramsComputed[id]! : 1);
  const g = u ? Object.entries(u.grams).reduce((a, [id, x]) => a + x * ratio(id), 0) : 0;
  const minutes = u ? u.minutes * (f.realNow.minutes !== null ? s.k : 1) : 0;
  // The slots the row prints (all, or its part), each with its filament and «Cambiar» (ronda 10 §4).
  const slots = p && !many ? p.filaments.map((x, slot) => ({ slot, own: x })).filter((x) => r.part === null || x.slot === r.part) : [];
  const notes = slots.flatMap(({ slot, own }) => { const o = over.find((x) => x.slot === slot); const n = o ? swapNote(f.fil(own.filamentId), f.fil(o.filamentId), own.grams, f.densityOf) : null; return n ? [n] : []; });
  const items = f.openOrders.flatMap((o) => o.items.filter((it) => it.productId === r.productId || it.parts.some((x) => x.productId === r.productId)).map((it) => ({ id: it.id, folio: o.number })));
  return (
    <li className="pl-r" data-testid="plate-row">
      <div className="pl-a">
        <div className="fld"><Picker label={L.piece} value={r.productId} options={options} placeholder={L.choosePiece} onChange={(v) => f.setRow(r.key, { productId: v, part: null, dest: 'stock', over: undefined, colours: undefined })} /></div>
        {names.length >= 2 ? (
          <select aria-label={t('screens.plate.part', { name })} value={r.part === null ? '' : String(r.part)} onChange={(e) => f.setRow(r.key, { part: e.target.value === '' ? null : Number(e.target.value), colours: undefined })}>
            <option value="">{L.complete}</option>
            {names.map((c, i) => <option key={i} value={i}>{t('screens.plate.partOf', { color: c })}</option>)}
          </select>
        ) : null}
        {slots.map(({ slot, own }) => {
          const ownF = f.fil(own.filamentId);
          const cur = f.fil(over.find((x) => x.slot === slot)?.filamentId ?? own.filamentId);
          return ownF && cur ? <span key={slot} className="meta pl-f" data-testid="plate-fil">{filamentName(cur)} <SwapControl own={ownF} current={cur.id} filaments={f.swapChoices} onChange={(id) => f.setSwap(r, slot, id)} /></span> : null;
        })}
        {p && r.part === null ? <ColoursSwitch f={f} r={r} p={p} name={name} /> : null}
        <button type="button" className="btn ghost icon" aria-label={name ? t('screens.plate.remove', { name }) : L.removeAny} disabled={f.rows.length < 2} onClick={() => f.removeRow(r.key)}><Icon name="x" size={16} /></button>
      </div>
      {many ? <ColourList f={f} r={r} p={p!} name={name} /> : null}
      <div className="pl-b">
        {many ? <span className="num pl-sum" data-testid="plate-colours-total">{qty} {L.pieces}</span> : <UnitInput unit={L.pieces} inputMode="numeric" value={r.qty} onChange={(e) => f.setRow(r.key, { qty: e.target.value })} aria-label={name ? t('screens.plate.qty', { name }) : L.qtyAny} />}
        <select aria-label={t('screens.plate.why', { name })} value={r.dest} onChange={(e) => f.setRow(r.key, { dest: e.target.value })}>
          <option value="stock">{L.stock}</option>
          {items.map((it) => <option key={it.id} value={`order:${it.id}`}>{t('screens.plate.order', { folio: it.folio })}</option>)}
          <option value="test">{L.test}</option>
        </select>
        {u && qty > 0 ? <span className="meta pl-c">{t('screens.plate.calc', { qty, time: minutesText(minutes), grams: fmtGrams(g) })}</span> : <span />}
        {notes.map((n) => <p key={n} className="note pl-note" data-testid="fil-note">{n}</p>)}
        {canSaveAsVariant(r) && !many ? <RowVariant f={f} r={r} /> : null}
        {f.failed && !many ? <UnitInput unit={L.failedUnit} inputMode="numeric" value={r.failed} onChange={(e) => f.setRow(r.key, { failed: e.target.value })} placeholder="0" aria-label={t('screens.plate.failedOf', { name })} /> : null}
      </div>
    </li>
  );
}

/** Ronda 10 §4.6: a complete row for Existencias in another filament: «Ya tienes la variante» with «Usarla», or «Guardar también como variante». */
function RowVariant({ f, r }: { f: PlateForm; r: RowDraft }) {
  const same = useSameVariant(r.productId, r.over ?? []);
  if (same.variant) return <div className="pl-note"><HasVariant label={same.variant.label} onUse={() => f.setRow(r.key, { productId: same.variant!.id, over: undefined, asVariant: undefined })} /></div>;
  const label = variantLabelOf(r.over ?? [], f.fil);
  if (same.checking || !label) return null;
  const on = r.asVariant?.filKey === same.filKey;
  return (
    <label className="chk pl-note"><input type="checkbox" data-testid="save-as-variant" checked={on} onChange={(e) => f.setRow(r.key, { asVariant: e.target.checked ? { filKey: same.filKey, label } : undefined })} />
      <span>{t('screens.filSwap.saveAsVariant', { label })}</span><small>{es.screens.filSwap.saveAsVariantHint}</small></label>
  );
}
