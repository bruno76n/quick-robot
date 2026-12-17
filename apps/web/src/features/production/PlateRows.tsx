// «Qué iba en la placa» (ronda 10 §2.3, reference/ronda-10/placa.html): one row per piece or part, with its amount, «¿Para qué?»,
// what it takes («4 × 12 min · 16 g») and, when something failed, how many failed.
import { Icon } from '../../components/Icon';
import { Picker } from '../../components/Picker';
import { UnitInput } from '../../components/UnitInput';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { grams as fmtGrams, minutesText } from '../../lib/format';
import { partColour, qtyOf, unitOf, type RowDraft } from './plate';
import type { PlateForm } from './usePlateForm';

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
  const u = p ? unitOf(p, r.part) : null;
  const qty = qtyOf(r);
  const g = u ? Object.values(u.grams).reduce((a, b) => a + b, 0) : 0;
  const filNames = u ? Object.keys(u.grams).map((id) => { const x = f.fil(id); return x ? `${x.material} ${x.color}` : ''; }).filter(Boolean).join(' + ') : '';
  const items = f.openOrders.flatMap((o) => o.items.filter((it) => it.productId === r.productId || it.parts.some((x) => x.productId === r.productId)).map((it) => ({ id: it.id, folio: o.number })));
  return (
    <li className="pl-r" data-testid="plate-row">
      <div className="pl-a">
        <div className="fld"><Picker label={L.piece} value={r.productId} options={options} placeholder={L.choosePiece} onChange={(v) => f.setRow(r.key, { productId: v, part: null, dest: 'stock' })} /></div>
        {names.length >= 2 ? (
          <select aria-label={t('screens.plate.part', { name })} value={r.part === null ? '' : String(r.part)} onChange={(e) => f.setRow(r.key, { part: e.target.value === '' ? null : Number(e.target.value) })}>
            <option value="">{L.complete}</option>
            {names.map((c, i) => <option key={i} value={i}>{t('screens.plate.partOf', { color: c })}</option>)}
          </select>
        ) : null}
        <span className="meta pl-f">{filNames}</span>
        <button type="button" className="btn ghost icon" aria-label={name ? t('screens.plate.remove', { name }) : L.removeAny} disabled={f.rows.length < 2} onClick={() => f.removeRow(r.key)}><Icon name="x" size={16} /></button>
      </div>
      <div className="pl-b">
        <UnitInput unit={L.pieces} inputMode="numeric" value={r.qty} onChange={(e) => f.setRow(r.key, { qty: e.target.value })} aria-label={name ? t('screens.plate.qty', { name }) : L.qtyAny} />
        <select aria-label={t('screens.plate.why', { name })} value={r.dest} onChange={(e) => f.setRow(r.key, { dest: e.target.value })}>
          <option value="stock">{L.stock}</option>
          {items.map((it) => <option key={it.id} value={`order:${it.id}`}>{t('screens.plate.order', { folio: it.folio })}</option>)}
          <option value="test">{L.test}</option>
        </select>
        {u && qty > 0 ? <span className="meta pl-c">{t('screens.plate.calc', { qty, time: minutesText(u.minutes), grams: fmtGrams(g) })}</span> : <span />}
        {f.failed ? <UnitInput unit={L.failedUnit} inputMode="numeric" value={r.failed} onChange={(e) => f.setRow(r.key, { failed: e.target.value })} placeholder="0" aria-label={t('screens.plate.failedOf', { name })} /> : null}
      </div>
    </li>
  );
}
