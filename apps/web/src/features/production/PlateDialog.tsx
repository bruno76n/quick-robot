// «Registrar placa» (ronda 10 §2.3, reference/ronda-10/placa.html): several pieces or parts printed together in one printer.
// Printer and date, «Qué iba en la placa», «Tiempo y material de la placa» with «Del laminador», the spools, «¿Cómo salió?» and
// «Lo que va a pasar». A plate of one row is still saved by «Registrar placa» of one piece (PrintRunDialog), as before.
import { Dialog } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { UnitInput } from '../../components/UnitInput';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { grams as fmtGrams, minutesText } from '../../lib/format';
import { SpoolUse } from '../filament/SpoolUse';
import { plateAdjustment } from '@app/core';
import { PlateOutcome } from './PlateOutcome';
import { PlateRows } from './PlateRows';
import { usePlateForm, type PlateForm, type PlateSeed } from './usePlateForm';
import './plate.css';

const L = es.screens.plate;
const P = es.screens.production;

export function PlateDialog({ seed, onClose, onDone }: { seed?: PlateSeed | undefined; onClose: () => void; onDone?: (() => void) | undefined }) {
  const f = usePlateForm({ seed, onClose, onDone });
  return (
    <Dialog open wide className="sheet r4w plate" title={L.title} submitLabel={L.title} onClose={onClose} onSubmit={f.submit} busy={f.save.isPending}>
      <div className="grid2">
        <Field label={L.printer}><select value={f.printerId} onChange={(e) => f.setPrinter(e.target.value)}>{f.printers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        <Field label={L.date}><input type="date" value={f.on} onChange={(e) => f.setOn(e.target.value)} /></Field>
      </div>
      <PlateRows f={f} />
      <PlateTotals f={f} />
      <div className="fld">
        <span>{L.how}</span>
        <div className="seg wide">
          <label className="rad"><input type="radio" name="placa-res" checked={!f.failed} onChange={() => f.setFailed(false)} /><span>{L.allOk}</span></label>
          <label className="rad"><input type="radio" name="placa-res" checked={f.failed} onChange={() => f.setFailed(true)} /><span>{L.someFailed}</span></label>
        </div>
        {f.failed ? <small>{L.failHint}</small> : null}
      </div>
      <PlateOutcome f={f} />
    </Dialog>
  );
}

/** «Tiempo y material de la placa»: preparation once, printing, computed; what the slicer said; one spool per filament. */
function PlateTotals({ f }: { f: PlateForm }) {
  const s = f.split;
  const totalG = Object.values(s.gramsComputed).reduce((a, b) => a + b, 0);
  const adj = plateAdjustment(s);
  const wrote = f.realNow.minutes !== null || f.realNow.grams !== null;
  const phrase = (pct: number, less: string, more: string, same: string) => (pct < 0 ? t(less, { pct: -pct }) : pct > 0 ? t(more, { pct }) : t(same));
  const name = (id: string) => { const x = f.fil(id); return x ? `${x.material} ${x.color}` : ''; };
  return (
    <div className="fsec pl-tot">
      <div className="fsec-h"><b>{L.totals}</b></div>
      <dl className="pl-sum">
        <div><dt>{L.prep} <span className="meta">{L.prepSub}</span></dt><dd className="num">{minutesText(s.prep)}</dd></div>
        <div><dt>{L.printing} <span className="meta">{L.printingSub}</span></dt><dd className="num">{minutesText(s.printing)}</dd></div>
        <div className="tot"><dt>{L.computed}</dt><dd className="num">{t('screens.plate.computedValue', { time: minutesText(s.computed), grams: fmtGrams(totalG) })}</dd></div>
      </dl>
      <div className="fld">
        <span>{L.real} <span className="meta">{L.realSub}</span></span>
        <div className="pl-real">
          <UnitInput unit="h" inputMode="numeric" value={f.real.h} onChange={(e) => f.setReal({ ...f.real, h: e.target.value })} placeholder={String(Math.floor(s.computed / 60))} aria-label={L.realH} />
          <UnitInput unit="min" inputMode="numeric" value={f.real.m} onChange={(e) => f.setReal({ ...f.real, m: e.target.value })} placeholder={String(Math.round(s.computed % 60))} aria-label={L.realM} />
        </div>
      </div>
      {/* The grams of the plate go in each filament's card, written with what was computed and editable, as in «Registrar impresión»
          of one piece: untouched, the computed grams; written, the plate's grams of that filament, split in proportion (§2.4). */}
      {f.plateFilaments.length ? (
        <div className="fld">
          <span>{P.gramsUsed}</span>
          <div className="fsecs">
            {f.plateFilaments.map((id) => {
              const x = f.fil(id);
              if (!x) return null;
              const input = <UnitInput unit="g" className="g" inputMode="decimal" value={f.real.g[id] ?? String(s.gramsComputed[id] ?? 0)} onChange={(e) => f.setReal({ ...f.real, g: { ...f.real.g, [id]: e.target.value } })}
                placeholder={String(s.gramsComputed[id] ?? 0)} aria-label={f.plateFilaments.length > 1 ? t('screens.plate.realGOf', { name: name(id) }) : L.realG} />;
              return <SpoolUse key={id} fold f={x} grams={s.gramsTotal[id] ?? 0} purgePct={f.purge} choice={f.choices[id]} onChange={f.choose(id)} gramsInput={input} />;
            })}
          </div>
          <small>{P.gramsHint}</small>
        </div>
      ) : null}
      {wrote ? <small>{t('screens.plate.scale', { time: phrase(adj.timePct, 'screens.plate.timeLess', 'screens.plate.timeMore', 'screens.plate.timeSame'), grams: phrase(adj.gramsPct, 'screens.plate.gramsLess', 'screens.plate.gramsMore', 'screens.plate.gramsSame') })}</small> : null}
    </div>
  );
}
