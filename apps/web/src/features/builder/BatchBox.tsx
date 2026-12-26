// «Impresión de N piezas» of an order item (ronda-5 §5, reference/ronda-5/pedido-nuevo.html): the plate's time and grams
// as the slicer says them, next to what the piece's own data would give, and the cost of one piece both ways.
import type { FilamentListItem } from '@app/contract';
import { useState } from 'react';
import './batch.css';
import { Icon } from '../../components/Icon';
import { Pill, Swatch } from '../../components/Pill';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { date, grams, money2d, number1, pct } from '../../lib/format';
import type { CostBreakdown } from '@app/core';
import { activeBatch, draftFromLastPlate, draftFromPiece, timeText, type ActiveBatch, type BatchDraft, type LastPlateHint } from './batch';


const B = es.screens.builder.batch;

/** What the box needs of a piece; `view` (cost breakdown) is optional: without it the box shows only time and grams. */
export interface BatchPiece {
  hours: number; filaments?: readonly { filamentId: string; grams: number }[]; view?: { piece: CostBreakdown; batch: (b: ActiveBatch) => CostBreakdown };
  /** Ronda 12 §4: the piece's last plate, for «Usar lo de la última placa». */
  last?: LastPlateHint | undefined;
}
export interface BatchBoxProps {
  piece: BatchPiece; printN: number; draft: BatchDraft | undefined; filaments: readonly FilamentListItem[]; purgePct: number; failurePct: number;
  onChange: (d: BatchDraft | null) => void;
}

const sumGrams = (g: Readonly<Record<string, number>>) => Object.values(g).reduce((a, b) => a + b, 0);

export function BatchBox({ piece, printN, draft, filaments, purgePct, failurePct, onChange }: BatchBoxProps) {
  const [open, setOpen] = useState(false);
  const fils = piece.filaments ?? [];
  const ids = fils.map((f) => f.filamentId);
  const byId = new Map(filaments.map((f) => [f.id, f]));
  const own = { minutes: Math.round(piece.hours * printN * 60), grams: Object.fromEntries(fils.map((f) => [f.filamentId, f.grams * printN])) as Record<string, number> };
  const ownSum = t('screens.builder.batch.perPiece', { time: timeText(own.minutes), grams: grams(sumGrams(own.grams)) });
  const title = t('screens.builder.batch.title', { count: printN });
  const act = activeBatch(draft, printN, ids);
  const zero = Boolean(draft) && draft!.n === printN && !act;
  const useLast = piece.last ? <LastPlate last={piece.last} onUse={() => { onChange(draftFromLastPlate(piece.last!, printN)); setOpen(true); }} /> : null;
  if (!draft) {
    return (
      <div className="lote" data-testid="batch-box">
        <div className="lote-c"><Icon name="clock" size={18} /><span className="lote-ct"><b>{title} · <span className="num">{ownSum}</span></b><small className="meta">{B.pieceOnly}</small></span>
          <button type="button" className="btn" data-testid="batch-put" onClick={() => { onChange(draftFromPiece(piece.hours, fils, printN)); setOpen(true); }}>{B.put}</button></div>
        {useLast}
      </div>
    );
  }
  const set = (patch: Partial<BatchDraft>) => onChange({ ...draft, ...patch });
  if (!open && act) {
    const sum = t('screens.builder.batch.perPiece', { time: timeText(act.minutes), grams: grams(sumGrams(act.grams)) });
    return (
      <div className="lote" data-testid="batch-box">
        <div className="lote-c"><Icon name="clock" size={18} /><span className="lote-ct"><b>{t('screens.builder.batch.fromSlicerSum', { sum })}</b><small className="meta">{t('screens.builder.batch.fromSlicerMeta', { count: printN, sum: ownSum })}</small></span>
          <button type="button" className="btn" data-testid="batch-change" onClick={() => setOpen(true)}>{B.change}</button></div>
      </div>
    );
  }
  const mine = act ?? { n: printN, minutes: own.minutes, grams: own.grams };
  const view = piece.view;
  const cost = view?.batch({ n: printN, minutes: mine.minutes, grams: mine.grams });
  const cp = view?.piece;
  const eachOwn = t('screens.builder.batch.perPiece', { time: timeText(Math.round(own.minutes / printN)), grams: `${number1(sumGrams(own.grams) / printN)} g` });
  const eachMine = t('screens.builder.batch.perPiece', { time: timeText(Math.round(mine.minutes / printN)), grams: `${number1(sumGrams(mine.grams) / printN)} g` });
  const f = (k: 'M' | 'L' | 'Q' | 'E' | 'F') => [money2d(cp![k]), money2d(cost![k])] as const;
  const rows: [string, readonly [string, string]][] = !view ? [] : [[B.filament, f('M')], [B.power, f('L')], [B.machine, f('Q')], [B.extras, f('E')], [t('screens.builder.batch.failures', { pct: pct(failurePct) }), f('F')]];
  return (
    <div className="lote open" data-testid="batch-box">
      <div className="lote-xh"><b>{title}</b><Pill tone="info">{draft.fromLast ? B.fromLast : B.fromSlicer}</Pill></div>
      {draft.fromLast ? null : useLast}
      <div className="lote-tw">
        <table className="lote-t">
          <thead><tr><th><span className="sr">{B.concept}</span></th><th>{B.withPiece}</th><th>{draft.fromLast ? B.fromLast : B.fromSlicer}</th></tr></thead>
          <tbody>
            <tr className="grp"><th colSpan={3}>{printN === 1 ? B.onePiece : t('screens.builder.batch.allPieces', { count: printN })}</th></tr>
            <tr>
              <th>{B.time}</th><td className="num">{timeText(own.minutes)}</td>
              <td><span className={`unit hm${zero ? ' bad' : ''}`}>
                <input inputMode="numeric" data-testid="batch-h" value={draft.h} aria-label={B.hoursAria} onChange={(e) => set({ h: e.target.value })} /><i>{B.hours}</i>
                <input inputMode="numeric" data-testid="batch-m" value={draft.m} aria-label={B.minutesAria} onChange={(e) => set({ m: e.target.value })} /><i>{B.minutes}</i>
              </span></td>
            </tr>
            {fils.map((fl) => {
              const f2 = byId.get(fl.filamentId);
              const name = f2 ? `${f2.material} ${f2.color}`.trim() : '';
              return (
                <tr key={fl.filamentId}>
                  <th>{f2 ? <Swatch hex={f2.hex} /> : null}{name}</th><td className="num">{grams(own.grams[fl.filamentId] ?? 0)}</td>
                  <td><span className="unit"><input inputMode="decimal" data-testid="batch-g" value={draft.grams[fl.filamentId] ?? ''} aria-label={t('screens.builder.batch.gramsAria', { name })}
                    onChange={(e) => set({ grams: { ...draft.grams, [fl.filamentId]: e.target.value } })} /><i>{B.grams}</i></span></td>
                </tr>
              );
            })}
            <tr className="grp"><th colSpan={3}>{B.eachPiece}</th></tr>
            <tr><th>{B.timeMaterial}</th><td className="num">{eachOwn}</td><td className="num" data-testid="batch-per">{eachMine}</td></tr>
            {rows.map(([label, [a, b]]) => <tr key={label} className="bk"><th>{label}</th><td className="num">{a}</td><td className="num">{b}</td></tr>)}
            {cp && cost ? <tr className="tot"><th>{B.costPer}</th><td className="num">{money2d(cp.total)}</td><td className="num"><b data-testid="batch-cost">{money2d(cost.total)}</b></td></tr> : null}
          </tbody>
        </table>
      </div>
      {zero ? <p className="note warn" role="status">{B.zeroTime}</p> : null}
      <div className="lote-f"><small className="meta">{t('screens.builder.batch.purgeNote', { pct: pct(purgePct) })}</small>
        <span>{act ? <button type="button" className="link" onClick={() => setOpen(false)}>{es.common.close}</button> : null}{' '}
          <button type="button" className="link" data-testid="batch-reset" onClick={() => { onChange(null); setOpen(false); }}>{B.usePiece}</button></span></div>
    </div>
  );
}

/** «Usar lo de la última placa · 12 dic · 20 piezas · 3 h · 200 g → 9 min y 10 g c/u» (reference/ronda-12/pedido-lote.html). */
function LastPlate({ last, onUse }: { last: LastPlateHint; onUse: () => void }) {
  const g = Object.values(last.grams).reduce((a, b) => a + b, 0);
  const q = Math.max(1, last.qty);
  const each = t('screens.builder.batch.lastEach', { time: timeText(Math.round(last.minutes / q)), grams: `${number1(Math.round((g / q) * 10) / 10)} g` });
  const meta = last.parts ? t('screens.builder.batch.lastMetaParts', { each }) : t('screens.builder.batch.lastMeta', { date: date(last.on), count: last.qty, time: timeText(last.minutes), grams: `${number1(g)} g`, each });
  return (
    <div className="lote-sg" data-testid="batch-last">
      <span className="lote-ct"><b>{B.useLast}</b><small className="meta">{meta}</small></span>
      <button type="button" className="btn primary" data-testid="batch-use-last" onClick={onUse}>{B.use}</button>
    </div>
  );
}
