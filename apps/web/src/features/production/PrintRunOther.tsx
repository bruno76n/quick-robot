// «Otra cosa» of «Registrar impresión» (ronda 7 §2.8, ronda 9 · D): a test, waste or a failure with its own name, filaments and printer. Always a loss.
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';
import { HoursMinutes } from '../../components/HoursMinutes';
import { UnitInput } from '../../components/UnitInput';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { grams as fmtGrams } from '../../lib/format';
import { parseGrams } from '../../lib/input';
import { SpoolUse } from '../filament/SpoolUse';
import { LossBlock } from './LossBlock';
import type { FilamentRow, PrintRunForm } from './usePrintRunForm';

const L = es.screens.production;

export function PrintRunOther({ f }: { f: PrintRunForm }) {
  const { npRows, setNpRows, withSpools, fil } = f;
  return (
    <>
      <Field label={L.noPieceName}><input name="np-nombre" maxLength={80} value={f.npName} onChange={(e) => f.setNpName(e.target.value)} placeholder={L.noPieceNamePlaceholder} data-autofocus="" /></Field>
      <div className="fld">
        <span>{L.kind}</span>
        <div className="seg wide">
          {(['test', 'waste', 'fail'] as const).map((k) => <label key={k} className="rad"><input type="radio" name="np-tipo" value={k} checked={f.npKind === k} onChange={() => f.setNpKind(k)} /><span>{es.status.printRunKind[k]}</span></label>)}
        </div>
      </div>
      <div className="grid2">
        <Field label={L.printer}><select name="np-imp" value={f.npPrinterId} onChange={(e) => f.setNpPrinter(e.target.value)}><option value="">{L.noPrinter}</option>{f.printers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        <Field label={L.realTime}><HoursMinutes name="np-horas" value={f.npHours} onChange={f.setNpHours} /></Field>
      </div>
      <div className="fsecs">
        {npRows.map((r, i) => {
          const x = fil(r.filamentId);
          const set = (patch: Partial<FilamentRow>) => setNpRows(npRows.map((y, j) => (j === i ? { ...y, ...patch } : y)));
          const input = <UnitInput unit="g" className="g" name={`np-gramos-${i}`} inputMode="decimal" value={r.grams} onChange={(e) => set({ grams: e.target.value })} aria-label={t('screens.production.gramsOf', { name: x ? `${x.material} ${x.color}` : '' })} />;
          return (
            <div key={i} className="np-row">
              <Field label={L.filament}><select name={`np-fil-${i}`} value={r.filamentId} onChange={(e) => set({ filamentId: e.target.value })}>{withSpools.map((o) => <option key={o.id} value={o.id}>{t('screens.production.filamentOption', { name: `${o.material} ${o.color}`, grams: fmtGrams(o.remainingGrams) })}</option>)}</select></Field>
              {x ? <SpoolUse fold f={x} grams={parseGrams(r.grams)} purgePct={f.purge} choice={f.choices[r.filamentId]} onChange={f.choose(r.filamentId)} gramsInput={input} /> : null}
              {npRows.length > 1 ? <Button size="sm" variant="ghost" onClick={() => setNpRows(npRows.filter((_, j) => j !== i))}>{L.removeFilament}</Button> : null}
            </div>
          );
        })}
        {npRows.length < withSpools.length ? <div><Button size="sm" icon="plus" onClick={() => setNpRows([...npRows, { filamentId: withSpools.find((o) => !npRows.some((r) => r.filamentId === o.id))?.id ?? withSpools[0]?.id ?? '', grams: '' }])}>{L.addFilament}</Button></div> : null}
      </div>
      {f.loss ? <LossBlock cost={f.loss} orders={f.openOrders} orderId={f.orderId} onPick={f.setPickedOrder} /> : null}
      <p className="meta">{L.noPieceNotice}</p>
    </>
  );
}
