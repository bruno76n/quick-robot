import { sql } from 'drizzle-orm';
import { check, date, foreignKey, index, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { correction } from './correction';
import { deletedAt, idCol, numericNumber, timestamps } from './columns';
import { workspace } from './workspace';

export const supplier = pgTable('supplier', {
  id: idCol(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspace.id),
  name: text('name').notNull(),
  phone: text('phone').notNull().default(''),
  brands: text('brands').notNull().default(''),
  note: text('note').notNull().default(''),
  ...timestamps,
  deletedAt: deletedAt(),
}, (t) => [unique('supplier_ws_id').on(t.workspaceId, t.id), index('supplier_ws_name').on(t.workspaceId, t.name)]);

export const supply = pgTable('supply', {
  id: idCol(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspace.id),
  name: text('name').notNull(),
  nameKey: text('name_key').notNull(),
  unit: text('unit').notNull().default(''),
  /** Cents with up to four decimals: a part of a split can cost $0.885 (ronda 7 §2.4). */
  costCents: numericNumber('cost_cents', { precision: 14, scale: 4 }).notNull(),
  minimum: numericNumber('minimum', { precision: 12, scale: 2 }).notNull(),
  note: text('note').notNull().default(''),
  supplierId: uuid('supplier_id'),
  /** Where it is used: 'piece' (per piece) or 'order' (once per order), ronda 5 §2.8. */
  usedIn: text('used_in').notNull().default('piece'),
  /** Set when the supply was split into parts (ronda 7 §2.4): hidden from lists and selectors, history kept. */
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  /** On each part: the supply it came from. */
  splitFrom: uuid('split_from'),
  ...timestamps,
  deletedAt: deletedAt(),
}, (t) => [
  unique('supply_ws_id').on(t.workspaceId, t.id),
  index('supply_ws_key').on(t.workspaceId, t.nameKey),
  index('supply_ws_split_from').on(t.workspaceId, t.splitFrom),
  check('supply_used_in', sql`${t.usedIn} in ('piece', 'order')`),
  foreignKey({ name: 'supply_supplier_fk', columns: [t.workspaceId, t.supplierId], foreignColumns: [supplier.workspaceId, supplier.id] }),
  foreignKey({ name: 'supply_split_from_fk', columns: [t.workspaceId, t.splitFrom], foreignColumns: [t.workspaceId, t.id] }),
]);

/** Supply ledger (docs/05): only inserted. */
export const supplyMovement = pgTable('supply_movement', {
  id: idCol(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspace.id),
  supplyId: uuid('supply_id').notNull(),
  on: date('on', { mode: 'string' }).notNull(),
  kind: text('kind').notNull(),
  qty: numericNumber('qty', { precision: 12, scale: 2 }).notNull(),
  note: text('note').notNull().default(''),
  refId: uuid('ref_id'),
  /** Only for adjustments: unregistered_use, count, lost, other. */
  reason: text('reason'),
  /** The correction that created this entry, and the one that replaced it: an entry is never deleted (ronda 7 §2.1). */
  correctionId: uuid('correction_id'),
  supersededBy: uuid('superseded_by'),
  /** On entries a correction wrote for one item of an order: which item spent it (no FK: sell.ts already imports this file). */
  lineItemId: uuid('line_item_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  foreignKey({ name: 'supply_movement_correction_fk', columns: [t.workspaceId, t.correctionId], foreignColumns: [correction.workspaceId, correction.id] }),
  foreignKey({ name: 'supply_movement_superseded_fk', columns: [t.workspaceId, t.supersededBy], foreignColumns: [correction.workspaceId, correction.id] }),
  foreignKey({ name: 'supply_movement_supply_fk', columns: [t.workspaceId, t.supplyId], foreignColumns: [supply.workspaceId, supply.id] }),
  index('supply_movement_ws_supply_on').on(t.workspaceId, t.supplyId, t.on),
  index('supply_movement_ws_correction').on(t.workspaceId, t.correctionId),
  index('supply_movement_ws_superseded').on(t.workspaceId, t.supersededBy),
  index('supply_movement_ws_item').on(t.workspaceId, t.lineItemId),
  check('supply_movement_kind', sql`${t.kind} in ('purchase', 'use', 'adjustment', 'waste')`),
]);
