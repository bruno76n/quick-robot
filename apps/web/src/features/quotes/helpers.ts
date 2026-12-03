// Pure helpers of Cotizaciones (ronda 7 §2.7): status labels, filters, the editable draft and what the customer sees.
// Cost, minimum price and the colors table always come from the server; here only the totals are added up while typing.
import type { QuoteInput, QuoteOverridesInput, QuoteView } from '@app/contract';
import { quoteTotals } from '@app/core';
import type { Business, DocSource } from '../../components/DocumentSheet';
import { documentText } from '../../components/DocumentSheet';
import { parseGrams } from '../../lib/input';

export type QuoteState = 'draft' | 'sent' | 'expired' | 'accepted' | 'lost';
export type QuoteFilter = 'all' | 'draft' | 'sent' | 'accepted' | 'lost';
export const FILTERS: readonly QuoteFilter[] = ['all', 'draft', 'sent', 'accepted', 'lost'];

/** «Vencida» is not a status: it is a sent quote whose validity passed (`expired` from the server). */
export function stateOf(q: Pick<QuoteView, 'status' | 'expired'>): QuoteState {
  return q.status === 'sent' && q.expired ? 'expired' : q.status;
}
export const STATE_TONE: Record<QuoteState, 'plain' | 'info' | 'ok' | 'warn' | 'bad'> = { draft: 'plain', sent: 'info', expired: 'warn', accepted: 'ok', lost: 'bad' };

export function matches(q: Pick<QuoteView, 'status'>, f: QuoteFilter): boolean {
  return f === 'all' || q.status === f;
}
export const countOf = (items: readonly Pick<QuoteView, 'status'>[], f: QuoteFilter) => items.filter((q) => matches(q, f)).length;

// ---------- The editable draft ----------
export interface DraftItem {
  key: string;
  productId: string | null;
  name: string;
  qty: number;
  /** Pesos. */
  price: number;
  /** Hours per piece (the product's own until the person types others). */
  hours: number;
  /** What this quote changes: the filaments, the printer, the extras (cents) and the supplies. Hours live in `hours`. */
  overrides: Omit<QuoteOverridesInput, 'hours'>;
  /** Hours typed per color (filament id), remembered inside the quote. */
  colorHours: Record<string, number>;
}
export interface Draft { customerId: string; customerName: string; validUntil: string; note: string; items: DraftItem[] }

let seq = 0;
export const newKey = () => `k${++seq}`;

export function draftOf(q: QuoteView): Draft {
  return {
    customerId: q.customerId ?? '', customerName: q.customerId ? '' : q.customerName ?? '', validUntil: q.validUntil, note: q.note ?? '',
    items: q.items.map((it) => {
      const { hours: _own, ...rest } = it.overrides;
      return { key: newKey(), productId: it.productId, name: it.name, qty: it.quantity, price: it.priceCents / 100, hours: it.hours, overrides: rest, colorHours: it.colorHours };
    }),
  };
}

export const emptyDraft = (validUntil: string): Draft => ({ customerId: '', customerName: '', validUntil, note: '', items: [] });

export function productItem(p: { id: string; displayName: string; listCents: number; hours: number }): DraftItem {
  return { key: newKey(), productId: p.id, name: p.displayName, qty: 1, price: p.listCents / 100, hours: p.hours, overrides: {}, colorHours: {} };
}
export const estimatedItem = (): DraftItem => ({ key: newKey(), productId: null, name: '', qty: 1, price: 0, hours: 1, overrides: { filaments: [], supplies: [] }, colorHours: {} });

export function itemValid(it: DraftItem): boolean {
  return Number.isInteger(it.qty) && it.qty >= 1 && it.qty <= 100_000 && it.price >= 0 && it.hours >= 0 && (it.productId !== null || it.name.trim().length > 0);
}
export const draftValid = (d: Draft) => d.items.length > 0 && d.items.every(itemValid);

/** The request body; the server decides what really changed against the product. */
export function toInput(d: Draft): QuoteInput {
  return {
    customerId: d.customerId || null, customerName: d.customerId ? null : d.customerName.trim() || null, ...(d.validUntil ? { validUntil: d.validUntil } : {}), note: d.note.trim() || null,
    items: d.items.map((it) => ({
      productId: it.productId, ...(it.productId ? {} : { name: it.name.trim() }), quantity: it.qty, priceCents: Math.round(it.price * 100),
      overrides: { ...it.overrides, ...(it.overrides.filaments ? { filaments: it.overrides.filaments.map((f) => ({ ...f, grams: parseGrams(f.grams) })) } : {}), hours: it.hours }, colorHours: it.colorHours,
    })),
  };
}

/** Total, cost and profit while typing: the draft's quantities and prices against the cost per piece the server gave. */
export function liveTotals(d: Draft, costCentsByIndex: readonly number[]) {
  return quoteTotals(d.items.map((it, i) => ({ qty: Math.max(0, it.qty || 0), price: Math.max(0, it.price || 0), cost: (costCentsByIndex[i] ?? 0) / 100 })));
}

type Own = readonly { filamentId: string; grams: number }[];
/** The piece's filaments for this quote: what the quote changed, else the product's own. */
export const filamentsOf = (it: DraftItem, own: Own) => it.overrides.filaments ?? own;

/** Swaps the filament at `index` for another, keeping the grams (ronda 7 §2.7: «Filamento solo en esta cotización»).
 *  The hours typed for that color come along; without them the hours stay. */
export function swapFilament(it: DraftItem, own: Own, index: number, filamentId: string): DraftItem {
  const next = filamentsOf(it, own).map((f, i) => (i === index ? { ...f, filamentId } : f));
  const typed = index === 0 ? it.colorHours[filamentId] : undefined;
  return { ...it, overrides: { ...it.overrides, filaments: next }, ...(typed !== undefined ? { hours: typed } : {}) };
}

/** Hours typed in the colors table: remembered for that color, and they are the item's hours if that color is the one in use. */
export function setColorHours(it: DraftItem, filamentId: string, value: number | null, currentId: string | undefined): DraftItem {
  const colorHours = { ...it.colorHours };
  if (value === null) delete colorHours[filamentId]; else colorHours[filamentId] = value;
  return { ...it, colorHours, ...(filamentId === currentId && value !== null ? { hours: value } : {}) };
}

// ---------- What the customer sees ----------
/** A quote as a document for the customer: pieces, quantities, prices, total and validity. It carries no cost and no profit. */
export function customerDoc(q: QuoteView): DocSource {
  return {
    number: null, ref: q.folio, validUntil: q.validUntil, on: q.sentOn ?? q.createdOn, customerId: q.customerId, customerName: q.customerName ?? '',
    items: q.items.map((it) => ({ kind: 'piece' as const, name: it.name, qty: it.quantity, priceCents: it.priceCents, parts: [] })),
    totalCents: q.totalCents, paidCents: 0, owedCents: 0, dueOn: null, note: q.note ?? '',
  };
}
export const customerText = (q: QuoteView, b: Business) => documentText('quote', customerDoc(q), b);
