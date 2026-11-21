// Typed client of Cotizaciones (docs/12 §7 › Cotizaciones, ronda 7 §2.7).
import type { AcceptQuoteInput, QuoteInput, QuoteView } from '@app/contract';
import { useQuery } from '@tanstack/react-query';
import { qs, request } from '../../lib/api';
import { keys } from '../../lib/queries';
import type { OrderDetail } from '../orders/api';

const enc = encodeURIComponent;
export type QuoteStatus = QuoteView['status'];
export const quotesApi = {
  list: (status?: QuoteStatus) => request<{ items: QuoteView[] }>('GET', `/quotes${qs({ status })}`),
  get: (id: string) => request<QuoteView>('GET', `/quotes/${enc(id)}`),
  create: (input: QuoteInput) => request<QuoteView>('POST', '/quotes', input),
  update: (id: string, input: QuoteInput) => request<QuoteView>('PATCH', `/quotes/${enc(id)}`, input),
  setStatus: (id: string, status: 'sent' | 'lost') => request<QuoteView>('POST', `/quotes/${enc(id)}/status`, { status }),
  accept: (id: string, input: AcceptQuoteInput) => request<{ quote: QuoteView; order: OrderDetail }>('POST', `/quotes/${enc(id)}/accept`, input),
  remove: (id: string) => request<void>('DELETE', `/quotes/${enc(id)}`),
  restore: (id: string) => request<QuoteView>('POST', `/quotes/${enc(id)}/restore`),
};

/** The whole list (it is small); the filters and counts are made on the screen. */
export const useQuotes = () => useQuery({ queryKey: [...keys.quotes, 'list'], queryFn: async () => (await quotesApi.list()).data.items });
export const useQuote = (id: string | undefined) => useQuery({ queryKey: [...keys.quotes, 'detail', id], queryFn: async () => (await quotesApi.get(id!)).data, enabled: !!id });

/** What accepting touches: the new order and its variants or products, the customer, Inicio and search. */
export const ACCEPT_TOUCHES = ['quotes', 'orders', 'products', 'customers', 'home', 'stock', 'search', 'collections'] as const;
