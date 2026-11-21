// «Cliente aceptó» (reference/ronda-7/cotizacion-aceptar.html): creates the order of the quote. An item with other filament,
// hours or supplies is saved as a variant of its product (the label is typed here); an estimated piece becomes a product.
import type { QuoteView } from '@app/contract';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { UnitInput } from '../../components/UnitInput';
import { Table, Td, Th } from '../../components/Table';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { grams, money2d, number1 } from '../../lib/format';
import { parseNumber, todayLocal } from '../../lib/input';
import { go } from '../../lib/nav';
import { useWrite } from '../../lib/mutate';
import { keys } from '../../lib/queries';
import { customersApi } from '../customers/api';
import { useFilaments } from '../filament/api';
import '../corrections/corrections.css';
import { ACCEPT_TOUCHES, quotesApi } from './api';

const L = es.screens.quotes;
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

/** What still blocks «Crear pedido»: the customer (when the quote has none) and the label of each item that becomes a variant. */
export function acceptBlockers(q: Pick<QuoteView, 'items'>, customerId: string, labels: Record<string, string>) {
  return {
    needsCustomer: !customerId,
    missingLabels: q.items.filter((it) => it.needsProduct === 'variant' && !(labels[it.id] ?? '').trim()).map((it) => it.id),
  };
}

/** The `variants` of the request: a label for the items that become variants, none for the estimated pieces. */
export function acceptVariants(q: Pick<QuoteView, 'items'>, labels: Record<string, string>) {
  return q.items.filter((it) => it.needsProduct).map((it) => (it.needsProduct === 'variant' ? { itemId: it.id, label: (labels[it.id] ?? '').trim() } : { itemId: it.id }));
}

export function AcceptDialog({ quote, onClose }: { quote: QuoteView; onClose: () => void }) {
  const customers = useQuery({ queryKey: [...keys.customers, 'list'], queryFn: async () => (await customersApi.list()).data });
  const filaments = useFilaments().data?.items ?? [];
  const [customerId, setCustomerId] = useState(quote.customerId ?? '');
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [dueOn, setDueOn] = useState(() => addDays(todayLocal(), 7));
  const [deposit, setDeposit] = useState('');
  const [tried, setTried] = useState(false);
  const block = acceptBlockers(quote, customerId, labels);
  const blocked = block.needsCustomer || block.missingLabels.length > 0;
  const accept = useWrite(() => quotesApi.accept(quote.id, {
    ...(customerId ? { customerId } : {}), ...(dueOn ? { dueOn } : {}), ...(parseNumber(deposit) > 0 ? { depositCents: Math.round(parseNumber(deposit) * 100) } : {}),
    variants: acceptVariants(quote, labels),
  }), {
    touches: [...ACCEPT_TOUCHES], ok: (out) => t('screens.quotes.created', { folio: out.order.number, quote: quote.folio }),
    onDone: (out) => { onClose(); go(`/pedidos/pedido?id=${out.order.id}`); },
  });
  const customerName = customers.data?.find((c) => c.id === customerId)?.name ?? quote.customerName ?? es.screens.quotes.noCustomer;
  const fname = (id: string) => filaments.find((f) => f.id === id);
  const submit = () => { if (blocked) { setTried(true); return; } accept.mutate(undefined); };
  return (
    <Dialog open wide title={L.acceptTitle} onClose={onClose} submitLabel={L.createOrder} submitDisabled={false} busy={accept.isPending} onSubmit={submit} className="q-accept">
      <p className="dlg-intro">{t('screens.quotes.acceptIntro', { folio: quote.folio, customer: customerName, total: money2d(quote.totalCents / 100) })}</p>
      <div className="fsec">
        <div className="fsec-h"><b>{L.acceptItems}</b></div>
        <Table small head={<><Th><span className="sr">{L.items}</span></Th><Th r><span className="sr">{L.colTotal}</span></Th></>}>
          {quote.items.map((it) => (
            <tr key={it.id} data-testid="accept-item">
              <Td>{it.quantity} × {it.name}
                <small className="blk meta">{it.needsProduct === 'variant' ? L.itemVariant : it.needsProduct === 'product' ? L.itemProduct : L.itemSame}</small></Td>
              <Td r className="num">{money2d(it.totalCents / 100)}</Td>
            </tr>
          ))}
        </Table>
        {quote.items.filter((it) => it.needsProduct === 'variant').map((it) => {
          const fils = it.overrides.filaments ?? [];
          const summary = t('screens.quotes.variantSummary', { filaments: fils.map((f) => `${fname(f.filamentId) ? `${fname(f.filamentId)!.material} ${fname(f.filamentId)!.color}` : ''} · ${grams(f.grams)}`).join(' · '), hours: `${number1(it.hours)} h` });
          const bad = tried && block.missingLabels.includes(it.id);
          return (
            <div className="f2" key={it.id} data-testid="accept-variant">
              <Field label={`${L.variantName} · ${it.name}`} error={bad ? L.variantNeeded : undefined}>
                <input name={`variante-${it.id}`} value={labels[it.id] ?? ''} maxLength={60} placeholder={L.variantPlaceholder} onChange={(e) => setLabels({ ...labels, [it.id]: e.target.value })} data-autofocus="" />
              </Field>
              <div className="fld"><span>{es.screens.quotes.filamentOnly}</span><b className="q-sum">{summary}</b></div>
            </div>
          );
        })}
      </div>
      <div className="f3">
        <Field label={L.acceptCustomer} error={tried && block.needsCustomer ? L.customerNeeded : undefined}>
          <select name="cliente" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
            <option value="">{L.chooseCustomer}</option>
            {(customers.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label={L.due}><input type="date" name="entrega" value={dueOn} onChange={(e) => setDueOn(e.target.value)} /></Field>
        <Field label={L.deposit}><UnitInput unit="$" name="anticipo" inputMode="decimal" value={deposit} onChange={(e) => setDeposit(e.target.value)} /></Field>
      </div>
      <p className="note ok">{L.acceptNote}</p>
    </Dialog>
  );
}
