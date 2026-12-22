// The options of a line of a piece (ronda 10 §3.2, reference/ronda-10/vender-opciones.html): one switch per group with what there is of
// each option, «agotada» when its supply is at 0, and «Otra correa» to add a line of the same piece with another choice.
// Ronda 11 §3 (reference/ronda-11/vender-llavero.html): a group of «Varias» is chosen with − and + per option and «Elige 3 · llevas 2».
// An option of a product says what is free of it; in an order it is never «agotada» (what is missing is printed).
import { pickCountOf, type OptionGroup } from '@app/core';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { Swatch } from '../../components/Pill';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { moneyTotal } from '../../lib/format';
import { chooseOption, stepOption, type Line } from './calc';

const L = es.screens.saleOptions;
export interface OptionInfo { hex: string | null; available: number | null; product?: boolean }

/** «Otra correa», «Otro grabado» (simple rule: a name ending in -a or -ión is feminine). */
export const anotherOf = (group: string) => { const g = group.trim().toLowerCase(); return t(/(a|ión)$/.test(g) ? 'screens.saleOptions.anotherF' : 'screens.saleOptions.anotherM', { group: g }); };

export function LineOptions({ line, groups, info, order = false, onChange, onAnother }: { line: Line; groups: readonly OptionGroup[]; info: ReadonlyMap<string, OptionInfo>; order?: boolean; onChange: (l: Line) => void; onAnother: () => void }) {
  // An option is out when there is none of it; a product in an order is printed when missing.
  const isOut = (id: string) => { const x = info.get(id); return (x?.available ?? 1) <= 0 && !(order && x?.product); };
  const label = (o: OptionGroup['options'][number]) => {
    const n = info.get(o.id)?.available ?? null;
    if (n !== null && isOut(o.id)) return t('screens.saleOptions.soldOut', { name: o.name });
    const amount = moneyTotal(o.priceDelta);
    if (n === null) return o.priceDelta > 0 ? t('screens.saleOptions.optionNoStockDelta', { name: o.name, amount }) : o.name;
    return o.priceDelta > 0 ? t('screens.saleOptions.optionDelta', { name: o.name, amount, count: n }) : t('screens.saleOptions.option', { name: o.name, count: n });
  };
  const first = groups.find((g) => g.required && pickCountOf(g) === 1) ?? groups.find((g) => pickCountOf(g) === 1);
  // Ronda 11 (reference/ronda-11/vender-muneco.html): a piece with options of products or of several picks says «Otra línea».
  const r11 = groups.some((g) => pickCountOf(g) > 1 || g.options.some((o) => o.kind === 'product'));
  return (
    <div className="ln-fil ln-op" data-testid="line-options">
      {groups.map((g) => (pickCountOf(g) > 1 ? <ManyPicks key={g.id} line={line} g={g} groups={groups} info={info} isOut={isOut} onChange={onChange} /> : (
        <div className="fld" key={g.id}>
          <span>{g.name}</span>
          <div className="seg" role="radiogroup" aria-label={g.name}>
            {g.required ? null : <button type="button" role="radio" aria-checked={!g.options.some((o) => line.opts?.includes(o.id))} className={g.options.some((o) => line.opts?.includes(o.id)) ? '' : 'on'} onClick={() => onChange(chooseOption(line, groups, null, g.id))}>{L.none}</button>}
            {g.options.map((o) => {
              const cur = line.opts?.includes(o.id) ?? false;
              const hex = info.get(o.id)?.hex;
              return (
                <button key={o.id} type="button" role="radio" aria-checked={cur} className={cur ? 'on' : ''} disabled={isOut(o.id) && !cur} data-testid="option-choice"
                  onClick={() => onChange(chooseOption(line, groups, o.id, g.id))}>{hex ? <Swatch hex={hex} /> : null}{hex ? ' ' : ''}{label(o)}</button>
              );
            })}
          </div>
        </div>
      )))}
      <div className="ln-op-f">
        <small>{L.hint}</small>
        {first || r11 ? <Button size="sm" icon="plus" onClick={onAnother}>{r11 ? L.anotherLine : anotherOf(first!.name)}</Button> : null}
      </div>
    </div>
  );
}

/** A group of «Varias»: each option with what there is, − its count +, and «Elige 3 · llevas 2» (ronda 11 §3). */
function ManyPicks({ line, g, groups, info, isOut, onChange }: { line: Line; g: OptionGroup; groups: readonly OptionGroup[]; info: ReadonlyMap<string, OptionInfo>; isOut: (id: string) => boolean; onChange: (l: Line) => void }) {
  const n = pickCountOf(g);
  const countOf = (id: string) => (line.opts ?? []).filter((x) => x === id).length;
  const total = g.options.reduce((a, o) => a + countOf(o.id), 0);
  return (
    <div className="fld op-many" role="group" aria-label={g.name} data-testid="option-many">
      <span>{g.name} <small className={total === n || !g.required ? 'op-ok' : 'op-short'} aria-live="polite" data-testid="option-tally">{t('screens.saleOptions.pickHead', { n, m: total })}</small></span>
      <ul>
        {g.options.map((o) => {
          const c = countOf(o.id);
          const x = info.get(o.id);
          const full = total >= n || (c >= 1 && !g.allowRepeat) || isOut(o.id);
          return (
            <li key={o.id}>
              <span className="op-n">{x?.hex ? <Swatch hex={x.hex} /> : null} <b>{o.name}</b>{o.priceDelta > 0 ? ` +${moneyTotal(o.priceDelta)}` : ''}{x?.available != null ? <small> {isOut(o.id) ? L.out : t('screens.saleOptions.has', { count: x.available })}</small> : null}</span>
              <span className="op-step">
                <button type="button" className="btn ghost icon" aria-label={t('screens.saleOptions.less', { name: o.name })} disabled={c === 0} onClick={() => onChange(stepOption(line, groups, o.id, -1))}><Icon name="minus" size={14} /></button>
                <b className="num" data-testid="option-count">{c}</b>
                <button type="button" className="btn ghost icon" aria-label={t('screens.saleOptions.more', { name: o.name })} disabled={full} onClick={() => onChange(stepOption(line, groups, o.id, 1))}><Icon name="plus" size={14} /></button>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
