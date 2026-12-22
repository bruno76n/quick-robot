import { sql } from 'drizzle-orm';
import { boolean, check, foreignKey, index, integer, jsonb, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';
import { deletedAt, gramsCol, hoursCol, idCol, numericNumber, pctCol, timestamps } from './columns';
import { filament } from './filament';
import { printer } from './printer';
import { file } from './settings';
import { supply } from './supply';
import { workspace } from './workspace';

export interface ProductSpec { layer?: string | undefined; infill?: string | undefined; walls?: string | undefined; supports?: string | undefined; nozzle?: string | undefined; bed?: string | undefined; file?: string | undefined; note?: string | undefined }

export const product = pgTable('product', {
  id: idCol(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspace.id),
  name: text('name').notNull(),
  /** Variant: always the root original (one level, mejoras/ronda-2.md §3.1). */
  parentId: uuid('parent_id'),
  /** Variant label (1–60), required when parent_id is set; displayName = "<original> · <label>". */
  variantLabel: text('variant_label'),
  mode: text('mode').notNull(),
  priceCents: integer('price_cents').notNull().default(0),
  marginPct: pctCol('margin_pct'),
  printerId: uuid('printer_id'),
  hours: hoursCol('hours').notNull(),
  batchSize: integer('batch_size').notNull().default(1),
  /** Preparation in minutes, counted once per plate (ronda 10 §2.1); `hours` is the time per piece. 0 = the costs of before. */
  prepMinutes: integer('prep_minutes').notNull().default(0),
  extrasCents: integer('extras_cents').notNull().default(0),
  tracksStock: boolean('tracks_stock').notNull().default(false),
  tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
  note: text('note').notNull().default(''),
  photoFileId: uuid('photo_file_id'),
  spec: jsonb('spec').$type<ProductSpec | null>(),
  ...timestamps,
  deletedAt: deletedAt(),
}, (t) => [
  unique('product_ws_id').on(t.workspaceId, t.id),
  index('product_ws_name').on(t.workspaceId, t.name),
  index('product_ws_parent').on(t.workspaceId, t.parentId),
  foreignKey({ name: 'product_parent_fk', columns: [t.workspaceId, t.parentId], foreignColumns: [t.workspaceId, t.id] }),
  foreignKey({ name: 'product_printer_fk', columns: [t.workspaceId, t.printerId], foreignColumns: [printer.workspaceId, printer.id] }),
  foreignKey({ name: 'product_photo_fk', columns: [t.workspaceId, t.photoFileId], foreignColumns: [file.workspaceId, file.id] }),
  check('product_mode', sql`${t.mode} in ('value', 'formula')`),
  check('product_prep_minutes', sql`${t.prepMinutes} >= 0 and ${t.prepMinutes} <= 100000`),
  check('product_variant_label', sql`(${t.variantLabel} is null or char_length(${t.variantLabel}) between 1 and 60) and (${t.parentId} is null or ${t.variantLabel} is not null)`),
]);

export const productFilament = pgTable('product_filament', {
  id: idCol(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspace.id),
  productId: uuid('product_id').notNull(),
  filamentId: uuid('filament_id').notNull(),
  grams: gramsCol('grams').notNull(),
  position: integer('position').notNull().default(0),
  /** The slicer's time of this colour, minutes (ronda 10 §2.2); null = not given. */
  minutes: integer('minutes'),
}, (t) => [
  check('product_filament_minutes', sql`${t.minutes} is null or (${t.minutes} >= 0 and ${t.minutes} <= 100000)`),
  foreignKey({ name: 'product_filament_product_fk', columns: [t.workspaceId, t.productId], foreignColumns: [product.workspaceId, product.id] }),
  foreignKey({ name: 'product_filament_filament_fk', columns: [t.workspaceId, t.filamentId], foreignColumns: [filament.workspaceId, filament.id] }),
  index('product_filament_ws_product').on(t.workspaceId, t.productId),
]);

export const productSupply = pgTable('product_supply', {
  id: idCol(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspace.id),
  productId: uuid('product_id').notNull(),
  supplyId: uuid('supply_id').notNull(),
  qty: numericNumber('qty', { precision: 12, scale: 2 }).notNull(),
  position: integer('position').notNull().default(0),
}, (t) => [
  foreignKey({ name: 'product_supply_product_fk', columns: [t.workspaceId, t.productId], foreignColumns: [product.workspaceId, product.id] }),
  foreignKey({ name: 'product_supply_supply_fk', columns: [t.workspaceId, t.supplyId], foreignColumns: [supply.workspaceId, supply.id] }),
  index('product_supply_ws_product').on(t.workspaceId, t.productId),
]);

export const collection = pgTable('collection', {
  id: idCol(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspace.id),
  name: text('name').notNull(),
  priceCents: integer('price_cents'),
  extrasCents: integer('extras_cents').notNull().default(0),
  tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
  note: text('note').notNull().default(''),
  ...timestamps,
  deletedAt: deletedAt(),
}, (t) => [unique('collection_ws_id').on(t.workspaceId, t.id), index('collection_ws_name').on(t.workspaceId, t.name)]);

export const collectionPart = pgTable('collection_part', {
  id: idCol(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspace.id),
  collectionId: uuid('collection_id').notNull(),
  productId: uuid('product_id').notNull(),
  qty: integer('qty').notNull(),
  position: integer('position').notNull().default(0),
}, (t) => [
  foreignKey({ name: 'collection_part_collection_fk', columns: [t.workspaceId, t.collectionId], foreignColumns: [collection.workspaceId, collection.id] }),
  foreignKey({ name: 'collection_part_product_fk', columns: [t.workspaceId, t.productId], foreignColumns: [product.workspaceId, product.id] }),
  index('collection_part_ws_collection').on(t.workspaceId, t.collectionId),
]);

/** A group of options chosen when selling a piece (Correa, Grabado…), ronda 10 §3.1. Part of the piece, replaced when it is saved. */
export const productOptionGroup = pgTable('product_option_group', {
  id: idCol(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspace.id),
  productId: uuid('product_id').notNull(),
  name: text('name').notNull(),
  required: boolean('required').notNull().default(true),
  position: integer('position').notNull().default(0),
  /** How many are chosen (ronda 11 §3): 1 = «Una», as every group before; 2–20 = «Varias». */
  pickCount: integer('pick_count').notNull().default(1),
  /** «Se pueden repetir»: the same option may count more than once (ronda 11 §3). */
  allowRepeat: boolean('allow_repeat').notNull().default(false),
}, (t) => [
  unique('product_option_group_ws_id').on(t.workspaceId, t.id),
  check('product_option_group_pick_count', sql`${t.pickCount} between 1 and 20`),
  foreignKey({ name: 'product_option_group_product_fk', columns: [t.workspaceId, t.productId], foreignColumns: [product.workspaceId, product.id] }),
  index('product_option_group_ws_product').on(t.workspaceId, t.productId),
]);

/**
 * One option of a group: what it uses (ronda 11 §2: a supply, one per piece; a product of Existencias, `units` pieces of its `fil_key` shelf;
 * or nothing, with a typed cost) and the price it adds.
 */
export const productOption = pgTable('product_option', {
  id: idCol(),
  workspaceId: uuid('workspace_id').notNull().references(() => workspace.id),
  groupId: uuid('group_id').notNull(),
  name: text('name').notNull(),
  hex: text('hex'),
  /** 'supply' | 'product' | 'none'. The options of ronda 10 are 'supply' with a supply and 'none' without one (the same numbers). */
  kind: text('kind').notNull().default('supply'),
  supplyId: uuid('supply_id'),
  productId: uuid('product_id'),
  /** The product's combination of filaments ('' = its own), like stock_movement.fil_key. */
  filKey: text('fil_key').notNull().default(''),
  units: integer('units').notNull().default(1),
  /** Typed cost, only when it uses no supply nor product. */
  costCents: integer('cost_cents'),
  priceDeltaCents: integer('price_delta_cents').notNull().default(0),
  position: integer('position').notNull().default(0),
}, (t) => [
  foreignKey({ name: 'product_option_group_fk', columns: [t.workspaceId, t.groupId], foreignColumns: [productOptionGroup.workspaceId, productOptionGroup.id] }),
  foreignKey({ name: 'product_option_supply_fk', columns: [t.workspaceId, t.supplyId], foreignColumns: [supply.workspaceId, supply.id] }),
  foreignKey({ name: 'product_option_product_fk', columns: [t.workspaceId, t.productId], foreignColumns: [product.workspaceId, product.id] }),
  index('product_option_ws_group').on(t.workspaceId, t.groupId),
  index('product_option_ws_supply').on(t.workspaceId, t.supplyId),
  index('product_option_ws_product').on(t.workspaceId, t.productId),
  check('product_option_kind', sql`${t.kind} in ('supply', 'product', 'none') and (${t.kind} <> 'product' or ${t.productId} is not null)`),
  check('product_option_units', sql`${t.units} between 1 and 1000`),
  check('product_option_amounts', sql`${t.priceDeltaCents} >= 0 and (${t.costCents} is null or ${t.costCents} >= 0)`),
]);
