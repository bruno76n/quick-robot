// Read-only views created by a hand-written migration (docs/05 › Vistas calculadas).
import { date, pgView, text, uuid } from 'drizzle-orm/pg-core';
import { gramsCol, numericNumber } from './columns';

/** What is left per spool (sum of its ledger), excluding deleted spools. */
export const spoolLevels = pgView('spool_levels', {
  workspaceId: uuid('workspace_id').notNull(),
  spoolId: uuid('spool_id').notNull(),
  filamentId: uuid('filament_id').notNull(),
  remainingGrams: gramsCol('remaining_grams').notNull(),
}).existing();

/** Stock per supply (sum of its ledger), excluding deleted supplies. */
export const supplyLevels = pgView('supply_levels', {
  workspaceId: uuid('workspace_id').notNull(),
  supplyId: uuid('supply_id').notNull(),
  stock: numericNumber('stock', { precision: 14, scale: 2 }).notNull(),
}).existing();

/**
 * Physical pieces per product and combination of filaments (sum of its ledger, never below 0), excluding deleted products; `lastOn` is the
 * date of its last movement. A product without movements has one row (fil_key ''). Reserved comes from orders (docs/04 §5, ronda 10 §2.5).
 */
export const stockLevels = pgView('stock_levels', {
  workspaceId: uuid('workspace_id').notNull(),
  productId: uuid('product_id').notNull(),
  filKey: text('fil_key').notNull(),
  physical: numericNumber('physical', { precision: 14, scale: 0 }).notNull(),
  lastOn: date('last_on', { mode: 'string' }),
}).existing();
