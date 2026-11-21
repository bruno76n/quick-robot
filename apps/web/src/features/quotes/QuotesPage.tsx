// Pedidos › Cotizaciones (reference/ronda-7/cotizaciones.html): folio C-n, customer, items, total, profit, validity and state.
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Mascot } from '../../components/Mascot';
import { PageHead } from '../../components/PageHead';
import { Panel } from '../../components/Panel';
import { Pill } from '../../components/Pill';
import { Table, Td, Th } from '../../components/Table';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { date, money2d } from '../../lib/format';
import { todayLocal } from '../../lib/input';
import { go } from '../../lib/nav';
import { useQuotes } from './api';
import { countOf, FILTERS, matches, STATE_TONE, stateOf, type QuoteFilter } from './helpers';
import { PedidosTabs } from './Tabs';
import './quotes.css';

const L = es.screens.quotes;
const FILTER_LABEL: Record<QuoteFilter, string> = { all: L.fAll, draft: L.fDraft, sent: L.fSent, accepted: L.fAccepted, lost: L.fLost };
const open = (id: string) => go(`/pedidos/cotizacion?id=${id}`);

export function QuotesPage() {
  const list = useQuotes();
  const [filter, setFilter] = useState<QuoteFilter>('all');
  const today = todayLocal();
  const all = list.data ?? [];
  const rows = all.filter((q) => matches(q, filter));
  return (
    <>
      <PageHead title={L.title} sub={L.sub} actions={<><PedidosTabs active="quotes" /><Button variant="primary" icon="plus" onClick={() => go('/pedidos/cotizacion')}>{L.newQuote}</Button></>} />
      {list.data ? (
        all.length === 0 ? (
          <div className="empty-box"><Mascot size={56} /><p>{L.empty}</p><Button variant="primary" onClick={() => go('/pedidos/cotizacion')}>{L.newQuote}</Button></div>
        ) : (
          <>
            <div className="tags" role="group" aria-label={L.filterAria}>
              {FILTERS.map((f) => <button key={f} type="button" className={`tag${filter === f ? ' on' : ''}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>{FILTER_LABEL[f]} {countOf(all, f)}</button>)}
            </div>
            <Panel flush>
              <Table fit head={<><Th>{L.colFolio}</Th><Th>{L.colCustomer}</Th><Th r>{L.colTotal}</Th><Th r hideSm>{L.colProfit}</Th><Th hideSm>{L.colValid}</Th><Th>{L.colState}</Th></>}>
                {rows.map((q) => {
                  const state = stateOf(q);
                  const items = q.items.map((it) => `${it.quantity > 1 ? `${it.quantity} × ` : '1 × '}${it.name}`).join(' · ');
                  return (
                    <tr key={q.id} className="click" tabIndex={0} onClick={() => open(q.id)} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open(q.id); }} data-testid="quote-row">
                      <Td className="num nw"><a href={`/pedidos/cotizacion?id=${q.id}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); open(q.id); }}>{q.folio}</a></Td>
                      <Td><b>{q.customerName || L.noCustomer}</b><small className="blk meta">{items}</small></Td>
                      <Td r className="num">{money2d(q.totalCents / 100)}</Td>
                      <Td r hideSm className="num pos">{money2d(q.profitCents / 100)}</Td>
                      <Td hideSm className="nw">{q.status === 'accepted' && q.orderNumber ? t('screens.quotes.orderRef', { folio: q.orderNumber }) : q.validUntil < today ? t('screens.quotes.expiredOn', { date: date(q.validUntil) }) : t('screens.quotes.validUntil', { date: date(q.validUntil) })}</Td>
                      <Td><Pill tone={STATE_TONE[state]}>{es.screens.quotes.state[state]}</Pill></Td>
                    </tr>
                  );
                })}
                {!rows.length ? <tr><td colSpan={6} className="empty-td"><p>{L.emptyFilter}</p></td></tr> : null}
              </Table>
            </Panel>
            <p className="hint">{L.notice}</p>
          </>
        )
      ) : null}
    </>
  );
}
