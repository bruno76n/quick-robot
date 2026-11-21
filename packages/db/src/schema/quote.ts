// Quotes (docs/05, ronda 7 §2.7): a price for a customer that is not an order.
import { sql } from 'drizzle-orm';
import { check, date, foreignKey, index, integer, jsonb, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';
import { deletedAt, idCol, timestamps } from './columns';
import { product } from './product';
import { customer, order } from './sell';
import { workspace } from './workspace';

/** What changes in one item only for this quote; the product is not touched. */
export interface QuoteOverrides {
  filaments?: { filamentId: string; grams: number }[] | undefined;
  hours?: number | undefined;
  printerId?: string | null | undefined;
  extrasCents?: number | undefined;
  supplies?: { supplyId: string; quantity: number }[] | undefined;
}

export const quote = pgTable('quote', {
  id: idCol(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspace.id),
  number: integer('number').notNull(),
  customerId: uuid('customer_id'),
  customerName: text('customer_name'),
  status: text('status').notNull().default('draft'),
  validUntil: date('valid_until', { mode: 'string' }).notNull(),
  note: text('note'),
  orderId: uuid('order_id'),
  createdOn: date('created_on', { mode: 'string' }).notNull(),
  sentOn: date('sent_on', { mode: 'string' }),
  ...timestamps,
  deletedAt: deletedAt(),
}, (t) => [
  unique('quote_ws_id').on(t.workspaceId, t.id),
  unique('quote_ws_number').on(t.workspaceId, t.number),
  index('quote_ws_status').on(t.workspaceId, t.status),
  index('quote_ws_customer').on(t.workspaceId, t.customerId),
  index('quote_ws_order').on(t.workspaceId, t.orderId),
  foreignKey({ name: 'quote_customer_fk', columns: [t.workspaceId, t.customerId], foreignColumns: [customer.workspaceId, customer.id] }),
  foreignKey({ name: 'quote_order_fk', columns: [t.workspaceId, t.orderId], foreignColumns: [order.workspaceId, order.id] }),
  check('quote_status', sql`${t.status} in ('draft', 'sent', 'accepted', 'lost')`),
]);

export const quoteItem = pgTable('quote_item', {
  id: idCol(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspace.id),
  quoteId: uuid('quote_id').notNull(),
  position: integer('position').notNull().default(0),
  /** null = an estimated piece that is not a product yet. */
  productId: uuid('product_id'),
  name: text('name').notNull(),
  quantity: integer('quantity').notNull(),
  priceCents: integer('price_cents').notNull(),
  overrides: jsonb('overrides').$type<QuoteOverrides>().notNull().default({}),
  /** Hours typed per color, remembered inside the quote (ronda 7 §2.7). */
  colorHours: jsonb('color_hours').$type<Record<string, number>>().notNull().default({}),
}, (t) => [
  foreignKey({ name: 'quote_item_quote_fk', columns: [t.workspaceId, t.quoteId], foreignColumns: [quote.workspaceId, quote.id] }),
  foreignKey({ name: 'quote_item_product_fk', columns: [t.workspaceId, t.productId], foreignColumns: [product.workspaceId, product.id] }),
  index('quote_item_ws_quote').on(t.workspaceId, t.quoteId),
  index('quote_item_ws_product').on(t.workspaceId, t.productId),
  check('quote_item_quantity', sql`${t.quantity} > 0`),
]);
