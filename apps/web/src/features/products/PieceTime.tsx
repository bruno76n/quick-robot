// Ronda 10 §2.1–2.2 (reference/ronda-10/pieza-partes.html, pieza-opciones.html): the time of a piece in the editor.
// «Tiempo por pieza» (the sum of the colours when every colour has its time, then read-only), «Preparación» (once per plate)
// and «Piezas por placa»; the line that explains them; and the note that a piece of several colours can be printed in parts.
import { Field } from '../../components/Field';
import { UnitInput } from '../../components/UnitInput';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { minutesText } from '../../lib/format';
import { coloursMinutes, draftHours, draftPrep, num, type Draft } from './costing';

const L = es.screens.calculator;

export function PieceTime({ d, set }: { d: Draft; set: (patch: Partial<Draft>) => void }) {
  const summed = d.filaments.filter((f) => f.filamentId).length >= 2 ? coloursMinutes(d) : null;
  const shown = summed !== null ? { hours: String(Math.floor(summed / 60)), minutes: String(Math.round((summed % 60) * 10) / 10) } : { hours: d.hours, minutes: d.minutes };
  const prep = draftPrep(d);
  const per = draftHours(d) * 60;
  const parts = d.filaments.filter((f) => f.filamentId).map((f) => minutesText(num(f.minutes))).join(' + ');
  const line = summed !== null
    ? (prep > 0 ? t('screens.calculator.colourSum', { parts, prep: minutesText(prep), time: minutesText(per), total: minutesText(prep + per) }) : t('screens.calculator.colourSumNoPrep', { parts }))
    : prep > 0 ? L.prepHint : '';
  return (
    <>
      <div className="grid3 pz-time prep">
        <div className="fld pz-hm"><span>{L.time}</span><div className="hm">
          <UnitInput unit="h" inputMode="numeric" value={shown.hours} readOnly={summed !== null} onChange={(e) => set({ hours: e.target.value })} placeholder="0" aria-label={L.hoursLabel} />
          <UnitInput unit="min" inputMode="numeric" value={shown.minutes} readOnly={summed !== null} onChange={(e) => set({ minutes: e.target.value })} placeholder="0" aria-label={L.minutesLabel} />
        </div></div>
        <Field label={L.prep}><UnitInput unit="min" inputMode="numeric" value={d.prep ?? ''} onChange={(e) => set({ prep: e.target.value })} placeholder="0" /></Field>
        <Field label={L.perPlate}><input inputMode="numeric" value={d.batch} onChange={(e) => set({ batch: e.target.value })} /></Field>
      </div>
      <p className="hint">{L.printerHint} {L.perPlateHint}.</p>
      {line ? <p className="hint">{line}</p> : null}
    </>
  );
}

/** Under the filaments of a piece with two or more colours: it can be printed in parts (ronda 10 §2.2). */
export function PartsNote({ n }: { n: number }) {
  if (n < 2) return null;
  return <p className="note"><b>{t('screens.calculator.parts', { n })}</b> {L.partsMore}</p>;
}
