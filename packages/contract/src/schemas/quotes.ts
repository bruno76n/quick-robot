// Quotes (docs/12 §7 › Cotizaciones, ronda 7 §2.7): a price for a customer that is not an order.
import { z } from 'zod';
import { calendarDate, cents, grams, id, LIMITS, note, optionalName } from './common';
import { variantLabel } from './products';

export const quoteStatus = z.enum(['draft', 'sent', 'accepted', 'lost']);

/** What changes in one item only for this quote; the product is not touched. */
export const quoteOverrides = z.object({
  filaments: z.array(z.object({ filamentId: id, grams: grams(LIMITS.movementGrams) })).max(LIMITS.filamentsPerProduct).optional(),
  hours: z.number().min(0).max(LIMITS.hours).optional(),
  printerId: id.nullable().optional(),
  extrasCents: cents(LIMITS.unitPriceCents).optional(),
  supplies: z.array(z.object({ supplyId: id, quantity: z.number().min(0).max(LIMITS.qtyPerItem) })).max(LIMITS.suppliesPerProduct).optional(),
}).strict();

export const quoteItemInput = z.object({
  /** null or absent = an estimated piece (`name` required). */
  productId: id.nullable().optional(),
  name: optionalName.optional(),
  quantity: z.number().int().min(1).max(LIMITS.qtyPerItem),
  priceCents: cents(LIMITS.unitPriceCents),
  overrides: quoteOverrides.optional(),
  /** Hours typed per color (filament id), remembered inside the quote for «Comparar colores». */
  colorHours: z.record(id, z.number().min(0).max(LIMITS.hours)).optional(),
});

export const quoteInput = z.object({
  customerId: id.nullable().optional(),
  customerName: optionalName.nullable().optional(),
  validUntil: calendarDate.optional(),
  note: note.nullable().optional(),
  items: z.array(quoteItemInput).max(LIMITS.itemsPerDocument),
});

export const quoteQuery = z.object({ status: quoteStatus.optional(), q: z.string().max(LIMITS.name).optional() });
export const quoteStatusInput = z.object({ status: z.enum(['sent', 'lost']) }).strict();

export const acceptQuoteInput = z.object({
  customerId: id.optional(),
  channelId: id.optional(),
  dueOn: calendarDate.optional(),
  depositCents: cents().optional(),
  /** An item with other filament, hours, printer, extras or supplies is saved as a variant of its product (label required); an estimated piece as a new product. */
  variants: z.array(z.object({ itemId: id, label: variantLabel.optional() })).max(LIMITS.itemsPerDocument).default([]),
});

export const quoteColorOption = z.object({
  filamentId: id, name: z.string(), hex: z.string(), hours: z.number(), costCents: z.number().int(), minPriceCents: z.number().int(), current: z.boolean(),
});
export const quoteItemView = z.object({
  id, position: z.number().int(), productId: id.nullable(), name: z.string(), quantity: z.number().int(), priceCents: z.number().int(), totalCents: z.number().int(),
  overrides: quoteOverrides, colorHours: z.record(id, z.number()), hours: z.number(), costCents: z.number().int(), minPriceCents: z.number().int(),
  /** Needs a variant (product with changes) or a product (estimated piece) to become an order. */
  needsProduct: z.enum(['variant', 'product']).nullable(), colorOptions: z.array(quoteColorOption),
});
export const quoteView = z.object({
  id, number: z.number().int(), folio: z.string(), customerId: id.nullable(), customerName: z.string().nullable(), status: quoteStatus, expired: z.boolean(),
  validUntil: calendarDate, note: z.string().nullable(), orderId: id.nullable(), orderNumber: z.number().int().nullable(), createdOn: calendarDate, sentOn: calendarDate.nullable(),
  items: z.array(quoteItemView), totalCents: z.number().int(), costCents: z.number().int(), profitCents: z.number().int(), marginPct: z.number(),
});

export type QuoteInput = z.infer<typeof quoteInput>;
export type QuoteItemInput = z.infer<typeof quoteItemInput>;
export type QuoteOverridesInput = z.infer<typeof quoteOverrides>;
export type QuoteStatusInput = z.infer<typeof quoteStatusInput>;
export type AcceptQuoteInput = z.infer<typeof acceptQuoteInput>;
export type QuoteView = z.infer<typeof quoteView>;
export type QuoteItemView = z.infer<typeof quoteItemView>;
