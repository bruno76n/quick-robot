// One item of a quote (reference/ronda-7/cotizacion.html `.qi`): a product with changes only for this quote, or an estimated piece.
import type { QuoteItemView } from '@app/contract';
import { useQuery } from '@tanstack/react-query';
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { api } from '../../lib/api';
import { cents, grams as gramsText } from '../../lib/format';
import { keys } from '../../lib/queries';
import { filamentsOf, swapFilament, type DraftItem } from './helpers';
import { NumField } from './NumField';

const L = es.screens.quotes;
export interface Opt { id: string; label: string }
export interface ItemLists { filaments: readonly (Opt & { material: string })[]; printers: readonly Opt[]; supplies: readonly Opt[] }

/** The product's own filaments (what an item without changes uses). */
export function useOwnFilaments(productId: string | null) {
  return useQuery({ queryKey: [...keys.products, 'detail', productId], queryFn: async () => (await api.products.get(productId!)).data, enabled: !!productId, staleTime: 60_000 }).data?.filaments ?? [];
}

export function ItemCard({ item, view, index, lists, readOnly, onChange, onRemove }: {
  item: DraftItem; view: QuoteItemView | undefined; index: number; lists: ItemLists; readOnly: boolean; onChange: (it: DraftItem) => void; onRemove: () => void;
}) {
  const own = useOwnFilaments(item.productId);
  const estimated = item.productId === null;
  const fils = filamentsOf(item, own);
  const name = item.name || L.kindEstimated;
  const label = (id: string) => lists.filaments.find((f) => f.id === id)?.label ?? '';
  const set = (patch: Partial<DraftItem>) => onChange({ ...item, ...patch });
  const setOver = (patch: Partial<DraftItem['overrides']>) => onChange({ ...item, overrides: { ...item.overrides, ...patch } });
  const setFil = (i: number, patch: { filamentId?: string; grams?: number }) => setOver({ filaments: fils.map((f, k) => (k === i ? { ...f, ...patch } : f)) });
  const sup = item.overrides.supplies ?? [];
  return (
    <li className={`qi${estimated ? ' est' : ''}`} data-testid="quote-item" aria-label={t('screens.quotes.itemAria', { n: index + 1 })}>
      <div className="qi-n">
        {estimated && !readOnly
          ? <Field label={L.pieceName}><input name={`nombre-${index}`} value={item.name} placeholder={L.pieceNamePlaceholder} onChange={(e) => set({ name: e.target.value })} /></Field>
          : <b>{item.name}</b>}
        <span className="meta">{estimated ? L.kindEstimated : t('screens.quotes.productMeta', { parts: fils.map((f) => t('screens.quotes.filamentsMeta', { grams: gramsText(f.grams), material: label(f.filamentId) })).join(' · ') || '—' })}</span>
        {!estimated && fils.length > 0 ? (
          <div className="qi-opt">
            <span className="meta">{L.filamentOnly}</span>
            {fils.map((f, i) => (
              <select key={i} name={`filamento-${index}-${i}`} value={f.filamentId} disabled={readOnly} aria-label={t('screens.quotes.filamentAria', { n: i + 1, name })}
                onChange={(e) => onChange(swapFilament(item, own, i, e.target.value))}>
                {lists.filaments.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            ))}
          </div>
        ) : null}
      </div>
      <div className="qi-c"><span className="meta">{L.qty}</span><NumField name={`cantidad-${index}`} className="sm" value={item.qty} disabled={readOnly} label={t('screens.quotes.qtyAria', { name })} onChange={(n) => set({ qty: n === null ? 0 : Math.round(n) })} /></div>
      <div className="qi-c"><span className="meta">{L.hours}</span><NumField name={`horas-${index}`} className="sm" unit="h" value={item.hours} disabled={readOnly} label={t('screens.quotes.hoursAria', { name })} onChange={(n) => set({ hours: n ?? 0 })} /></div>
      <div className="qi-c"><span className="meta">{L.priceEach}</span><NumField name={`precio-${index}`} className="sm" unit="$" value={item.price} disabled={readOnly} label={t('screens.quotes.priceAria', { name })} onChange={(n) => set({ price: n ?? 0 })} /></div>
      <div className="qi-c"><span className="meta">{L.costEach}</span><b className="num q-cost" data-testid="item-cost">{view ? cents(view.costCents) : '—'}</b></div>
      {!readOnly ? <div className="qi-x"><Button size="sm" variant="ghost" onClick={onRemove} aria-label={t('screens.quotes.removeItemAria', { name })}>{L.removeItem}</Button></div> : null}
      {estimated && !readOnly ? (
        <div className="qi-est">
          <div className="qi-rows">
            {fils.map((f, i) => (
              <div className="qi-row" key={i}>
                <select name={`filamento-${index}-${i}`} value={f.filamentId} aria-label={t('screens.quotes.filamentAria', { n: i + 1, name })} onChange={(e) => setFil(i, { filamentId: e.target.value })}>
                  <option value="" disabled>{L.chooseFilament}</option>
                  {lists.filaments.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
                <NumField name={`gramos-${index}-${i}`} className="sm" unit="g" value={f.grams} label={t('screens.quotes.gramsAria', { n: i + 1, name })} onChange={(n) => setFil(i, { grams: n ?? 0 })} />
                <Button size="sm" variant="ghost" onClick={() => setOver({ filaments: fils.filter((_, k) => k !== i) })}>{L.removeFilament}</Button>
              </div>
            ))}
            <div><Button size="sm" disabled={!lists.filaments.length} onClick={() => setOver({ filaments: [...fils, { filamentId: lists.filaments[0]!.id, grams: 10 }] })}>{L.addFilament}</Button></div>
          </div>
          <div className="qi-rows">
            {sup.map((s, i) => (
              <div className="qi-row" key={i}>
                <select name={`insumo-${index}-${i}`} value={s.supplyId} aria-label={L.suppliesLabel} onChange={(e) => setOver({ supplies: sup.map((x, k) => (k === i ? { ...x, supplyId: e.target.value } : x)) })}>
                  {lists.supplies.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
                <NumField name={`insumo-cantidad-${index}-${i}`} className="sm" value={s.quantity} label={L.supplyQty} onChange={(n) => setOver({ supplies: sup.map((x, k) => (k === i ? { ...x, quantity: n ?? 0 } : x)) })} />
                <Button size="sm" variant="ghost" onClick={() => setOver({ supplies: sup.filter((_, k) => k !== i) })}>{L.removeSupply}</Button>
              </div>
            ))}
            <div><Button size="sm" disabled={!lists.supplies.length} onClick={() => setOver({ supplies: [...sup, { supplyId: lists.supplies[0]!.id, quantity: 1 }] })}>{L.addSupply}</Button></div>
          </div>
          <div className="qi-row2">
            <Field label={L.printer}>
              <select name={`impresora-${index}`} value={item.overrides.printerId ?? ''} onChange={(e) => setOver({ printerId: e.target.value || null })}>
                <option value="">{L.noPrinter}</option>
                {lists.printers.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </Field>
            <Field label={L.extras} hint={L.extrasHint}><NumField name={`extras-${index}`} unit="$" value={(item.overrides.extrasCents ?? 0) / 100} label={L.extras} onChange={(n) => setOver({ extrasCents: Math.round((n ?? 0) * 100) })} /></Field>
          </div>
        </div>
      ) : null}
    </li>
  );
}
