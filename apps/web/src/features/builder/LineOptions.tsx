// The options of a line of a piece (ronda 10 §3.2, reference/ronda-10/vender-opciones.html): one switch per group with what there is of
// each option, «agotada» when its supply is at 0, and «Otra correa» to add a line of the same piece with another choice.
import type { OptionGroup } from '@app/core';
import { Button } from '../../components/Button';
import { Swatch } from '../../components/Pill';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { moneyTotal } from '../../lib/format';
import { chooseOption, type Line } from './calc';

const L = es.screens.saleOptions;
export interface OptionInfo { hex: string | null; available: number | null }

/** «Otra correa», «Otro grabado» (simple rule: a name ending in -a or -ión is feminine). */
export const anotherOf = (group: string) => { const g = group.trim().toLowerCase(); return t(/(a|ión)$/.test(g) ? 'screens.saleOptions.anotherF' : 'screens.saleOptions.anotherM', { group: g }); };

export function LineOptions({ line, groups, info, onChange, onAnother }: { line: Line; groups: readonly OptionGroup[]; info: ReadonlyMap<string, OptionInfo>; onChange: (l: Line) => void; onAnother: () => void }) {
  const label = (o: OptionGroup['options'][number]) => {
    const n = info.get(o.id)?.available ?? null;
    if (n !== null && n <= 0) return t('screens.saleOptions.soldOut', { name: o.name });
    const amount = moneyTotal(o.priceDelta);
    if (n === null) return o.priceDelta > 0 ? t('screens.saleOptions.optionNoStockDelta', { name: o.name, amount }) : o.name;
    return o.priceDelta > 0 ? t('screens.saleOptions.optionDelta', { name: o.name, amount, count: n }) : t('screens.saleOptions.option', { name: o.name, count: n });
  };
  const first = groups.find((g) => g.required) ?? groups[0];
  return (
    <div className="ln-fil ln-op" data-testid="line-options">
      {groups.map((g) => {
        const cur = g.options.find((o) => line.opts?.includes(o.id))?.id ?? null;
        return (
          <div className="fld" key={g.id}>
            <span>{g.name}</span>
            <div className="seg" role="radiogroup" aria-label={g.name}>
              {g.required ? null : <button type="button" role="radio" aria-checked={cur === null} className={cur === null ? 'on' : ''} onClick={() => onChange(chooseOption(line, groups, null, g.id))}>{L.none}</button>}
              {g.options.map((o) => {
                const out = (info.get(o.id)?.available ?? 1) <= 0;
                const hex = info.get(o.id)?.hex;
                return (
                  <button key={o.id} type="button" role="radio" aria-checked={cur === o.id} className={cur === o.id ? 'on' : ''} disabled={out && cur !== o.id} data-testid="option-choice"
                    onClick={() => onChange(chooseOption(line, groups, o.id, g.id))}>{hex ? <Swatch hex={hex} /> : null}{hex ? ' ' : ''}{label(o)}</button>
                );
              })}
            </div>
          </div>
        );
      })}
      <div className="ln-op-f">
        <small>{L.hint}</small>
        {first ? <Button size="sm" icon="plus" onClick={onAnother}>{anotherOf(first.name)}</Button> : null}
      </div>
    </div>
  );
}
