// Corrections (docs/05, ronda 7 §3): one row per action of the person that fixes the past; what it moved is in
// supply_movement (correction_id / superseded_by) and cost_revision.
import { sql } from 'drizzle-orm';
import { check, foreignKey, index, jsonb, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { idCol, numericNumber } from './columns';
import { workspace } from './workspace';

export const correction = pgTable('correction', {
  id: idCol(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspace.id),
  kind: text('kind').notNull(),
  reason: text('reason'),
  note: text('note'),
  /** What was shown when the person confirmed (stock and cost before and after). */
  summary: jsonb('summary').$type<Record<string, unknown>>().notNull().default({}),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  undoneAt: timestamp('undone_at', { withTimezone: true }),
  undoneBy: uuid('undone_by'),
}, (t) => [
  unique('correction_ws_id').on(t.workspaceId, t.id),
  index('correction_ws_created').on(t.workspaceId, t.createdAt),
  check('correction_kind', sql`${t.kind} in ('split_supply', 'order_consumption', 'recipe_change', 'recalc_consumption')`),
]);

/** The unit cost of an order or sale item before and after a correction (4 decimals, like line_item.cost_cents). */
export const costRevision = pgTable('cost_revision', {
  id: idCol(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspace.id),
  correctionId: uuid('correction_id').notNull(),
  lineItemId: uuid('line_item_id').notNull(),
  saleItemId: uuid('sale_item_id'),
  beforeCents: numericNumber('before_cents', { precision: 14, scale: 4 }).notNull(),
  afterCents: numericNumber('after_cents', { precision: 14, scale: 4 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  foreignKey({ name: 'cost_revision_correction_fk', columns: [t.workspaceId, t.correctionId], foreignColumns: [correction.workspaceId, correction.id] }),
  index('cost_revision_ws_correction').on(t.workspaceId, t.correctionId),
  index('cost_revision_ws_item').on(t.workspaceId, t.lineItemId),
]);
