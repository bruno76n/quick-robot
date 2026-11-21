// «Comparar colores» (reference/ronda-7/cotizacion.html): cost and minimum price of one piece in each filament of the same
// material. The hours per color are typed by the person (the system does not know how long each color takes); the costs come from the server.
import type { QuoteItemView } from '@app/contract';
import { Panel } from '../../components/Panel';
import { Swatch } from '../../components/Pill';
import { Table, Th, Td } from '../../components/Table';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { cents, money, pct } from '../../lib/format';
import { setColorHours, swapFilament, type DraftItem } from './helpers';
import { NumField } from './NumField';

const L = es.screens.quotes;

export function ColorTable({ item, view, own, perGram, minMarginPct, readOnly, onChange }: {
  item: DraftItem; view: QuoteItemView; own: readonly { filamentId: string; grams: number }[]; perGram: (id: string) => number; minMarginPct: number; readOnly: boolean; onChange: (it: DraftItem) => void;
}) {
  const current = view.colorOptions.find((o) => o.current)?.filamentId;
  return (
    <Panel title={L.compare} aside={<span className="meta">{item.name}</span>}>
      <Table fit head={<><Th>{t('screens.quotes.compareFor', { name: item.name })}</Th><Th r>{L.colHours}</Th><Th r>{L.colCost}</Th><Th r>{L.colMin}</Th><Th><span className="sr">{L.useColor}</span></Th></>}>
        {view.colorOptions.map((o) => (
          <tr key={o.filamentId} className={o.current ? 'sel' : undefined} data-testid="color-row">
            <Td><span className="q-color"><Swatch hex={o.hex} /><span><b>{o.name}</b><small className="blk meta">{t('screens.quotes.perGram', { price: money(perGram(o.filamentId)) })}</small></span></span></Td>
            <Td r><NumField name={`horas-color-${o.filamentId}`} className="sm q-h" unit="h" value={item.colorHours[o.filamentId] ?? o.hours} disabled={readOnly} label={t('screens.quotes.hoursColorAria', { color: o.name })}
              onChange={(n) => onChange(setColorHours(item, o.filamentId, n, current))} /></Td>
            <Td r className="num q-cost">{cents(o.costCents)}</Td>
            <Td r className="num">{money(o.minPriceCents / 100)}</Td>
            <Td r>{o.current ? <span className="meta">{L.inUse}</span>
              : <button type="button" className="link" disabled={readOnly} onClick={() => onChange(swapFilament(item, own, 0, o.filamentId))}>{L.useColor}</button>}</Td>
          </tr>
        ))}
      </Table>
      <p className="hint">{t('screens.quotes.compareHint', { pct: pct(minMarginPct) })}</p>
    </Panel>
  );
}
