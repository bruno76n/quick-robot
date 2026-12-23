// «Varios colores» in a row of «Registrar placa» (ronda 11 §4, reference/ronda-11/placa-colores.html): which filament of the piece changes
// and how many pieces of each colour, with «Otro color». It is saved as one row per colour (plate.ts › expandRows; case C1).
import { Icon } from '../../components/Icon';
import { Picker } from '../../components/Picker';
import { Swatch } from '../../components/Pill';
import { UnitInput } from '../../components/UnitInput';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { filamentName } from '../filament/spools';
import type { ColourDraft, PieceInfo, RowDraft } from './plate';
import type { PlateForm } from './usePlateForm';

const L = es.screens.plate;
let seq = 0;
export const colour = (filamentId: string, qty: string): ColourDraft => ({ key: `c${++seq}`, filamentId, qty, failed: '' });

/** «Un color · Varios colores»: going to several keeps the row's amount in the colour it had; back to one, the sum in the first colour. */
export function ColoursSwitch({ f, r, p, name }: { f: PlateForm; r: RowDraft; p: PieceInfo; name: string }) {
  const many = Boolean(r.colours);
  const toMany = () => {
    const slot = p.filaments.length - 1;
    const cur = f.overOf(r).find((o) => o.slot === slot)?.filamentId ?? p.filaments[slot]!.filamentId;
    f.setRow(r.key, { colours: { slot, list: [colour(cur, r.qty), colour('', '')] }, asVariant: undefined });
  };
  const toOne = () => {
    const list = r.colours?.list.filter((c) => c.filamentId) ?? [];
    const total = list.reduce((a, c) => a + Math.max(0, Math.round(Number(c.qty) || 0)), 0);
    f.setRow(r.key, { colours: undefined, qty: String(total || 1) });
    if (r.colours && list[0]) f.setSwap({ ...r, colours: undefined }, r.colours.slot, list[0].filamentId);
  };
  return <ColoursSeg name={name} many={many} onOne={() => (many ? toOne() : undefined)} onMany={() => (many ? undefined : toMany())} />;
}

/** The «Un color · Varios colores» buttons; also in «Registrar placa» with one piece, where «Varios colores» opens the rows (ronda 11 §4). */
export function ColoursSeg({ name, many, onOne, onMany }: { name: string; many: boolean; onOne: () => void; onMany: () => void }) {
  return (
    <div className="seg" role="group" aria-label={t('screens.plate.coloursOf', { name })} data-testid="plate-colours-switch">
      <button type="button" className={many ? '' : 'on'} aria-pressed={!many} onClick={onOne}>{L.oneColour}</button>
      <button type="button" className={many ? 'on' : ''} aria-pressed={many} onClick={onMany}>{L.manyColours}</button>
    </div>
  );
}

/** The colours of the row: «Cambia: PLA Negro» (when the piece has more than one filament) and a line per colour with its pieces. */
export function ColourList({ f, r, p, name }: { f: PlateForm; r: RowDraft; p: PieceInfo; name: string }) {
  const c = r.colours!;
  const set = (list: ColourDraft[], slot = c.slot) => f.setRow(r.key, { colours: { slot, list } });
  const own = p.filaments[c.slot]!.filamentId;
  const options = f.swapChoices.map((x) => ({ value: x.id, label: filamentName(x) }));
  return (
    <div className="pl-cs" data-testid="plate-colours">
      {p.filaments.length > 1 ? (
        <label className="pl-ch"><span>{L.changes}</span>
          <select aria-label={t('screens.plate.changesOf', { name })} value={String(c.slot)} onChange={(e) => set(c.list.map((x, i) => (i === 0 ? { ...x, filamentId: p.filaments[Number(e.target.value)]!.filamentId } : x)), Number(e.target.value))}>
            {p.filaments.map((x, slot) => { const fl = f.fil(x.filamentId); return <option key={slot} value={slot}>{t('screens.plate.changesSlot', { name: fl ? filamentName(fl) : '' })}</option>; })}
          </select>
        </label>
      ) : null}
      {c.list.map((x, i) => {
        const fl = f.fil(x.filamentId);
        const label = fl ? filamentName(fl) : t('screens.plate.colour', { n: i + 1 });
        return (
          <div className="pl-co" key={x.key} data-testid="plate-colour">
            {fl ? <Swatch hex={fl.hex} /> : <span />}
            <div className="fld"><Picker label={t('screens.plate.colour', { n: i + 1 })} value={x.filamentId} options={options} placeholder={L.chooseColour} onChange={(v) => set(c.list.map((y) => (y.key === x.key ? { ...y, filamentId: v } : y)))} /></div>
            {x.filamentId === own ? <span className="meta">{L.ownColour}</span> : <span />}
            <UnitInput unit={L.pieces} inputMode="numeric" value={x.qty} onChange={(e) => set(c.list.map((y) => (y.key === x.key ? { ...y, qty: e.target.value } : y)))} aria-label={t('screens.plate.colourQty', { name: label })} />
            {f.failed ? <UnitInput unit={L.failedUnit} inputMode="numeric" value={x.failed} placeholder="0" onChange={(e) => set(c.list.map((y) => (y.key === x.key ? { ...y, failed: e.target.value } : y)))} aria-label={t('screens.plate.colourFailed', { name: label })} /> : null}
            <button type="button" className="btn ghost icon" aria-label={t('screens.plate.removeColour', { name: label })} disabled={c.list.length < 2} onClick={() => set(c.list.filter((y) => y.key !== x.key))}><Icon name="x" size={14} /></button>
          </div>
        );
      })}
      <button type="button" className="btn sm" onClick={() => set([...c.list, colour('', '')])}><Icon name="plus" size={14} />{L.otherColour}</button>
    </div>
  );
}
