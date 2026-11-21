// Cotización (reference/ronda-7/cotizacion.html): items of a product (with filament only for this quote) or estimated pieces,
// «Comparar colores», total/cost/profit, customer and validity. It saves by itself a moment after each edit and shows what the
// server calculated (costs, minimum price); the total and the profit also follow the typing. A quote is not an order.
import type { QuoteView } from '@app/contract';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearch } from '@tanstack/react-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../../components/Button';
import { DocumentDialog } from '../../components/DocumentSheet';
import { PageHead } from '../../components/PageHead';
import { Panel } from '../../components/Panel';
import { Pill } from '../../components/Pill';
import { Field } from '../../components/Field';
import { toast } from '../../components/Toast';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { date, money2d, pct } from '../../lib/format';
import { errorText } from '../../lib/errors';
import { todayLocal } from '../../lib/input';
import { go } from '../../lib/nav';
import { useWrite } from '../../lib/mutate';
import { invalidate, keys, usePrinters, useProducts, useSettings, useSupplies } from '../../lib/queries';
import { customersApi } from '../customers/api';
import { useFilaments } from '../filament/api';
import '../corrections/corrections.css';
import { AcceptDialog } from './AcceptDialog';
import { quotesApi, useQuote } from './api';
import { ColorTable } from './ColorTable';
import { customerDoc, customerText, draftOf, draftValid, emptyDraft, estimatedItem, liveTotals, productItem, STATE_TONE, stateOf, toInput, type Draft, type DraftItem } from './helpers';
import { ItemCard, useOwnFilaments, type ItemLists } from './ItemCard';
import './quotes.css';

const L = es.screens.quotes;
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
type SaveState = 'idle' | 'saving' | 'saved' | 'failed' | 'invalid';

export function QuotePage() {
  const search = useSearch({ strict: false }) as { id?: string };
  const settings = useSettings().data;
  const qc = useQueryClient();
  const loaded = useQuote(search.id);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [view, setView] = useState<QuoteView | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [dialog, setDialog] = useState<'accept' | 'sheet' | null>(null);
  const draftRef = useRef<Draft | null>(null);
  const idRef = useRef<string | undefined>(search.id);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const timer = useRef<number | undefined>(undefined);
  const pending = useRef(false);

  // The first draft: the saved quote, or an empty one with the validity of Ajustes (set while rendering, once).
  const first = draft ? null : search.id ? (loaded.data ? draftOf(loaded.data) : null) : settings ? emptyDraft(addDays(todayLocal(), settings.settings.business.quoteValidDays)) : null;
  if (first) { setDraft(first); setView(loaded.data ?? null); }
  useEffect(() => { draftRef.current = draft; }, [draft]);

  const flush = () => {
    pending.current = false;
    chain.current = chain.current.then(async () => {
      const d = draftRef.current;
      if (!d || !draftValid(d)) return;
      try {
        const input = toInput(d);
        const out = idRef.current ? await quotesApi.update(idRef.current, input) : await quotesApi.create(input);
        if (!idRef.current) { idRef.current = out.data.id; go(`/pedidos/cotizacion?id=${out.data.id}`, true); }
        setView(out.data);
        setSaveState(draftRef.current === d && !pending.current ? 'saved' : 'saving');
        void invalidate(qc, 'quotes', 'search', 'home');
      } catch (e) { setSaveState('failed'); toast(errorText(e).text); }
    });
  };
  const schedule = () => {
    window.clearTimeout(timer.current);
    const d = draftRef.current;
    if (!d || !draftValid(d)) { setSaveState(d && d.items.length ? 'invalid' : 'idle'); return; }
    pending.current = true; setSaveState('saving');
    timer.current = window.setTimeout(flush, 450);
  };
  /** Saves what is waiting and returns when it is done (before a status change or accepting). */
  const settle = async () => { window.clearTimeout(timer.current); if (pending.current) flush(); await chain.current; };
  useEffect(() => () => { window.clearTimeout(timer.current); if (pending.current) flush(); }, []);

  const edit = (fn: (d: Draft) => Draft) => { const d = draftRef.current; if (!d) return; const n = fn(d); draftRef.current = n; setDraft(n); schedule(); };
  const editItem = (i: number, it: DraftItem) => edit((d) => ({ ...d, items: d.items.map((x, k) => (k === i ? it : x)) }));

  // Lists for the selectors
  const filaments = useFilaments().data?.items ?? [];
  const printers = usePrinters().data?.items ?? [];
  const supplies = useSupplies().data?.items ?? [];
  const products = useProducts().data?.items ?? [];
  const customers = useQuery({ queryKey: [...keys.customers, 'list'], queryFn: async () => (await customersApi.list()).data }).data ?? [];
  const lists: ItemLists = useMemo(() => ({
    filaments: filaments.map((f) => ({ id: f.id, label: `${f.material} ${f.color}`, material: f.material })),
    printers: printers.map((p) => ({ id: p.id, label: p.name })), supplies: supplies.map((s) => ({ id: s.id, label: s.name })),
  }), [filaments, printers, supplies]);

  const setStatus = useWrite((status: 'sent' | 'lost') => quotesApi.setStatus(view!.id, status), {
    touches: ['quotes', 'search', 'home'], ok: (out, status) => t(status === 'sent' ? 'screens.quotes.sentToast' : 'screens.quotes.lostToast', { folio: out.folio }), onDone: (out) => setView(out),
  });
  const remove = useWrite(() => quotesApi.remove(view!.id).then((r) => ({ ...r, data: view! })), {
    touches: ['quotes', 'search', 'home'], ok: (q) => t('screens.quotes.deleted', { folio: q.folio }), undo: (q) => () => quotesApi.restore(q.id), onDone: () => go('/pedidos/cotizaciones', true),
  });

  if (search.id && loaded.isError && !draft) return <><PageHead crumbs={[{ label: L.crumb, to: '/pedidos/cotizaciones' }]} title={L.title} /><div className="panel empty-box"><p>{L.notFound}</p></div></>;
  if (!draft) return <PageHead crumbs={[{ label: L.crumb, to: '/pedidos/cotizaciones' }]} title={L.titleNew} />;

  const readOnly = view?.status === 'accepted';
  const totals = liveTotals(draft, view?.items.map((i) => i.costCents) ?? []);
  const state = view ? stateOf(view) : 'draft';
  const customerName = (draft.customerId ? customers.find((c) => c.id === draft.customerId)?.name : draft.customerName.trim()) ?? '';
  const title = view ? t('screens.quotes.titleFolio', { folio: view.folio }) : L.titleNew;
  const sub = readOnly && view?.orderNumber ? t('screens.quotes.subOrder', { state: L.state[state], customer: customerName || L.noCustomer, folio: view.orderNumber })
    : customerName ? t('screens.quotes.subCustomer', { state: L.state[state], customer: customerName, date: date(draft.validUntil) }) : t('screens.quotes.subDraft', { state: L.state[state], date: date(draft.validUntil) });
  const ready = !!view && draftValid(draft) && saveState !== 'failed';
  const copyText = async () => {
    await settle();
    const q = view; const b = settings?.settings.business;
    if (!q || !b) return;
    try { await navigator.clipboard.writeText(customerText(q, b)); toast(t('toast.copy.done', { what: L.copied })); } catch { toast(es.toast['copy.failed']); }
  };
  const own = (id: string) => filaments.find((f) => f.id === id)?.costPerGram ?? 0;

  return (
    <>
      <PageHead crumbs={[{ label: L.crumb, to: '/pedidos/cotizaciones' }]} title={<><span>{title}</span>{view ? <Pill tone={STATE_TONE[state]}>{L.state[state]}</Pill> : null}</>} short={title} sub={sub}
        actions={<>
          <Button disabled={!ready} onClick={() => void copyText()}>{L.copyText}</Button>
          <Button disabled={!ready} onClick={() => void settle().then(() => setDialog('sheet'))}>{L.sheet}</Button>
          {!readOnly ? <Button variant="primary" disabled={!ready} onClick={() => void settle().then(() => setDialog('accept'))}>{L.accepted}</Button> : null}
        </>} />
      {readOnly && view?.orderId ? <p className="note ok" data-testid="quote-order-note">{t('screens.quotes.readOnly', { folio: view.orderNumber ?? '' })} <button type="button" className="link" onClick={() => go(`/pedidos/pedido?id=${view.orderId}`)}>{L.openOrder}</button></p> : null}

      <Panel title={L.items}>
        <ul className="qis">
          {draft.items.map((it, i) => <ItemCard key={it.key} item={it} view={view?.items[i]} index={i} lists={lists} readOnly={!!readOnly} onChange={(n) => editItem(i, n)} onRemove={() => edit((d) => ({ ...d, items: d.items.filter((_, k) => k !== i) }))} />)}
        </ul>
        {!readOnly ? (
          <p className="qi-add">
            <select name="agregar-producto" aria-label={L.productAria} value="" onChange={(e) => { const p = products.find((x) => x.id === e.target.value); if (p) edit((d) => ({ ...d, items: [...d.items, productItem(p)] })); }}>
              <option value="">{L.addProduct}</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.displayName}</option>)}
            </select>
            <Button size="sm" onClick={() => edit((d) => ({ ...d, items: [...d.items, estimatedItem()] }))}>{L.addEstimated}</Button>
          </p>
        ) : null}
        <p className="hint">{draft.items.length ? L.estimatedHint : L.needItems}</p>
      </Panel>

      {view ? draft.items.map((it, i) => (view.items[i] && view.items[i]!.colorOptions.length > 1
        ? <ColorTables key={it.key} item={it} view={view.items[i]!} perGram={own} minMarginPct={settings?.settings.minMarginPct ?? 0} readOnly={!!readOnly} onChange={(n) => editItem(i, n)} /> : null)) : null}

      <Panel title={L.totals} aside={<span className="meta" role="status" aria-live="polite" data-testid="save-state">{saveState === 'saving' ? L.saving : saveState === 'saved' ? L.saved : saveState === 'failed' || saveState === 'invalid' ? L.saveFailed : ''}</span>}>
        <dl className="fcost-l big">
          <div><dt>{L.totalK}</dt><dd className="num" data-testid="quote-total">{money2d(totals.total)}</dd></div>
          <div><dt>{L.costK}</dt><dd className="num q-cost" data-testid="quote-cost">{money2d(totals.cost)}</dd></div>
          <div className="tot"><dt>{L.profitK} <span className="meta">{pct(totals.marginPct)}</span></dt><dd className="num pos" data-testid="quote-profit">{money2d(totals.profit)}</dd></div>
        </dl>
        <p className="meta">{L.costNote}</p>
      </Panel>

      <Panel title={L.details}>
        <div className="f3">
          <Field label={L.customer}>
            <select name="cliente" value={draft.customerId} disabled={readOnly} onChange={(e) => edit((d) => ({ ...d, customerId: e.target.value }))}>
              <option value="">{L.noneCustomer}</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          {!draft.customerId ? <Field label={L.customerName}><input name="nombre-cliente" value={draft.customerName} disabled={readOnly} placeholder={L.customerNamePlaceholder} onChange={(e) => edit((d) => ({ ...d, customerName: e.target.value }))} /></Field> : null}
          <Field label={L.validity}><input type="date" name="vigencia" value={draft.validUntil} disabled={readOnly} onChange={(e) => edit((d) => ({ ...d, validUntil: e.target.value }))} /></Field>
        </div>
        <Field label={L.note}><textarea name="nota" rows={2} value={draft.note} disabled={readOnly} placeholder={L.notePlaceholder} onChange={(e) => edit((d) => ({ ...d, note: e.target.value }))} /></Field>
        {view && !readOnly ? (
          <div className="btnrow">
            {view.status !== 'sent' ? <Button busy={setStatus.isPending} onClick={() => void settle().then(() => setStatus.mutate('sent'))}>{L.markSent}</Button> : null}
            {view.status !== 'lost' ? <Button busy={setStatus.isPending} onClick={() => void settle().then(() => setStatus.mutate('lost'))}>{L.markLost}</Button> : null}
            <Button danger busy={remove.isPending} onClick={() => void settle().then(() => remove.mutate(undefined))}>{L.deleteQuote}</Button>
          </div>
        ) : null}
      </Panel>
      <p className="hint">{L.notice}</p>

      {dialog === 'accept' && view ? <AcceptDialog quote={view} onClose={() => setDialog(null)} /> : null}
      {dialog === 'sheet' && view ? <DocumentDialog kind="quote" id={view.id} source={customerDoc(view)} onClose={() => setDialog(null)} /> : null}
    </>
  );
}

/** Reads the product's own filaments for the swap (a product item without changes has none in the quote). */
function ColorTables(p: Omit<Parameters<typeof ColorTable>[0], 'own'>) {
  const own = useOwnFilaments(p.item.productId);
  return <ColorTable {...p} own={own} />;
}
