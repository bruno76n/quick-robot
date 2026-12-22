// Stock, customers, sales, orders, production, expenses, reports and home (docs/12 §6, §7, §8 › Producción, §9).
import { z } from 'zod';
import { calendarDate, cents, filamentOverrides, filKey, grams, id, LIMITS, name, note, pageQuery, short } from './common';
import { variantLabel } from './products';

const qty = z.number().int().min(1).max(LIMITS.qtyPerItem);
const fromStock = z.record(id, z.number().int().min(0).max(LIMITS.qtyPerItem));

// ---------- Stock ----------
/** `filKey`: the shelf of the piece (ronda 10 §2.5); absent or '' = the piece's own filament. */
export const enableStockInput = z.object({ initialCount: z.number().int().min(0).max(LIMITS.qtyPerItem), filKey: filKey.optional() });
export const adjustStockInput = z.object({ mode: z.enum(['count', 'delta']), value: z.number().int().min(-LIMITS.qtyPerItem).max(LIMITS.qtyPerItem), note: note.optional(), filKey: filKey.optional() });
export const stockDetailQuery = z.object({ filKey: filKey.optional() });

// ---------- Customers ----------
export const customerInput = z.object({ name, type: short.min(1), phone: short.optional(), note: note.optional(), logoFileId: id.nullable().optional(), hasLogo: z.boolean().optional() });
export const customerPatch = customerInput.partial();

// ---------- Line items ----------
/**
 * The slicer's time and grams of the plate of one piece (ronda-5 §2.1). Shape only: the ranges are checked by core
 * (`validateBatch`) so each wrong field answers BATCH_INVALID with its `field`.
 */
export const printBatchInput = z.object({
  productId: id, minutes: z.number().finite(),
  grams: z.array(z.object({ filamentId: id, grams: z.number().finite() })).max(LIMITS.filamentsPerProduct),
}).strict();
const printBatches = z.array(printBatchInput).max(LIMITS.itemsPerDocument);

/**
 * What the interface sends; name, list, cost and parts are the server's photo of the moment (docs/12 §3). A piece item may be in another
 * filament (`filamentOverrides`, ronda 10 §2.2): it is costed with it and its pieces come from, or go to, that filament's shelf.
 */
export const lineItemInput = z.object({
  kind: z.enum(['piece', 'set']), productId: id.optional(), collectionId: id.optional(), qty,
  priceCents: cents(LIMITS.unitPriceCents), fromStock: fromStock.optional(), printBatches: printBatches.optional(), filamentOverrides: filamentOverrides.optional(),
  /**
   * The options chosen for a piece item (ronda 10 §3.2): their ids, one per group. Ronda 11 §3: a pick may say how many times
   * (`{ optionId, count }`, for groups of «Varias»); a bare id is one. Absent = none.
   */
  options: z.array(z.union([id, z.object({ optionId: id, count: z.number().int().min(1).max(20) }).strict()])).max(200).optional(),
}).refine((x) => (x.kind === 'piece' ? !!x.productId : !!x.collectionId), { path: ['productId'], message: 'required' })
  .refine((x) => x.kind === 'piece' || !x.filamentOverrides?.length, { path: ['filamentOverrides'], message: 'invalid' })
  .refine((x) => x.kind === 'piece' || !x.options?.length, { path: ['options'], message: 'invalid' });
const items = z.array(lineItemInput).max(LIMITS.itemsPerDocument);

// ---------- Sales ----------
export const saleQuery = pageQuery.extend({ channelId: id.optional(), customerId: id.optional(), from: calendarDate.optional(), to: calendarDate.optional() });
export const saleInput = z.object({ on: calendarDate, channelId: id, customerId: id.nullable().optional(), note: note.optional(), items, paidNowCents: cents().optional() });
export const salePatch = z.object({ on: calendarDate.optional(), channelId: id.optional(), customerId: id.nullable().optional(), note: note.optional() });
export const paymentInput = z.object({ on: calendarDate, amountCents: cents().refine((n) => n > 0, { message: 'too_small' }), note: note.optional() });
export const returnSaleInput = z.object({ on: calendarDate, restock: z.boolean(), refundCents: cents().optional(), note: note.optional() });

// ---------- Orders ----------
export const ORDER_STATUSES = ['quoted', 'accepted', 'in_production', 'ready', 'delivered', 'cancelled'] as const;
export const orderQuery = pageQuery.extend({
  status: z.union([z.enum(ORDER_STATUSES), z.array(z.enum(ORDER_STATUSES))]).optional(),
  view: z.enum(['board', 'list', 'calendar']).optional(), month: z.string().regex(/^\d{4}-\d{2}$/).optional(), customerId: id.optional(),
});
/** Supplies spent on the order as a whole (ronda-5 §2.7). Shape only: quantity rules answer ORDER_SUPPLY_INVALID. */
export const orderSupplyInput = z.object({ supplyId: id, quantity: z.number().finite() }).strict();
const orderBase = {
  customerId: id.nullable().optional(), channelId: id, createdOn: calendarDate, dueOn: calendarDate, note: note.optional(), items, depositCents: cents().optional(),
  supplies: z.array(orderSupplyInput).max(LIMITS.itemsPerDocument).optional(),
};
export const orderInput = z.object({ ...orderBase, accepted: z.boolean() });
export const orderUpdateInput = z.object(orderBase);
export const assignmentsInput = z.object({ assignments: z.array(z.object({ lineItemId: id, printerId: id })).max(LIMITS.itemsPerDocument) });
/** startProduction: `startSpools` is the spool each item starts with, per filament (ronda-4 §4); the rest goes in the use order. */
export const startProductionInput = z.object({
  assignments: z.array(z.object({
    lineItemId: id, printerId: id,
    startSpools: z.array(z.object({ filamentId: id, spoolId: id })).max(LIMITS.filamentsPerProduct).optional(),
    /** Changes the item's filament before planning (ronda 10 §2.6); `[]` = back to the piece's own. Absent = as it is. */
    filamentOverrides: filamentOverrides.optional(),
  })).max(LIMITS.itemsPerDocument),
  deductFilament: z.boolean(),
  /** Puts, fixes or removes (`[]`) the slicer's batches of those items before planning (ronda-5 §4). */
  batches: z.array(z.object({ lineItemId: id, printBatches })).max(LIMITS.itemsPerDocument).optional(),
});
export const deliverInput = z.object({ on: calendarDate, collectCents: cents().optional(), note: note.optional() });
/** `refundCents`: what was given back of the deposit (0 = «Me lo quedé»); `lossCents`: filament already spent that counts as a loss (ronda-7 §2.6). */
export const cancelInput = z.object({ reason: note, refundCents: cents().optional(), lossCents: cents().optional() });

// ---------- Production ----------
export const printRunQuery = pageQuery.extend({ reason: z.enum(['stock', 'order', 'test']).optional() });
/** A print without a piece (ronda-7 §2.8): a test, waste or a failure with a name instead of a piece; it always counts as a loss. */
export const printRunKind = z.enum(['test', 'waste', 'fail']);
export const printRunInput = z.object({
  on: calendarDate, productId: id.nullable().optional(), text: z.string().trim().max(LIMITS.name).optional(), qty: qty.optional(), printerId: id.nullable().optional(),
  result: z.enum(['ok', 'fail']).optional(), hours: z.number().min(0).max(LIMITS.hours), reason: z.enum(['stock', 'order', 'test']).optional(),
  filaments: z.array(z.object({
    filamentId: id, grams: grams(LIMITS.movementGrams),
    /** Chosen spools (ronda-4 §2.5): grams with purge from each; without grams, all it has up to what is still needed. */
    spools: z.array(z.object({ spoolId: id, grams: grams(LIMITS.movementGrams).refine((g) => g > 0, { message: 'too_small' }).optional() })).max(LIMITS.spoolsPerFilament).optional(),
  })).max(LIMITS.filamentsPerProduct), photoFileId: id.nullable().optional(),
  /** Only a failed print for an order can be charged to one; null = "todavía no hay pedido" (ronda-6 §2.2). */
  orderId: id.nullable().optional(),
  /** Present = a print without a piece: `text` is its name (1–80), no `productId`, `qty`, `result` or `reason`. */
  kind: printRunKind.optional(),
  /** The piece printed in another filament (ronda 10 §2.2): its pieces go to that filament's shelf. */
  filamentOverrides: filamentOverrides.optional(),
  /** «Guardar también como variante» (ronda 10 §2.7): creates the variant with those filaments and what is printed goes to it. */
  saveAsVariant: z.object({ label: variantLabel }).strict().optional(),
}).superRefine((x, ctx) => {
  const bad = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
  if (x.kind) {
    if (x.filamentOverrides?.length) bad('filamentOverrides', 'invalid');
    if (x.saveAsVariant) bad('saveAsVariant', 'invalid');
    if (x.productId) bad('productId', 'invalid');
    if (x.qty !== undefined) bad('qty', 'invalid');
    if (x.result !== undefined && x.result !== 'fail') bad('result', 'invalid');
    if (x.reason !== undefined && x.reason !== 'test' && x.reason !== 'order') bad('reason', 'invalid');
    if (x.text && x.text.length > 80) bad('text', 'too_long');
    if (x.hours > 0 && !x.printerId) bad('printerId', 'required');
    return;
  }
  if (x.qty === undefined) bad('qty', 'required');
  if (x.result === undefined) bad('result', 'required');
  if (x.reason === undefined) bad('reason', 'required');
  else if (x.reason !== 'test' && !x.productId) bad('productId', 'required');
  if (x.orderId && !(x.result === 'fail' && x.reason === 'order')) bad('orderId', 'invalid');
  if (x.filamentOverrides?.length && !x.productId) bad('filamentOverrides', 'invalid');
  if (x.saveAsVariant && !x.filamentOverrides?.length) bad('saveAsVariant', 'invalid');
});
/**
 * Registrar placa (ronda 10 §2.3, §6): everything printed together in one printer. Each row is a piece or one of its parts, with its quantity,
 * what it was for and the pieces that failed; `real` is the slicer's total when it was written. The server splits time and grams with core.
 */
export const plateRowInput = z.object({
  productId: id,
  /** A part of the piece (its filament slot); absent = the complete piece. */
  partSlot: z.number().int().min(0).max(LIMITS.filamentsPerProduct).optional(),
  qty, reason: z.enum(['stock', 'order', 'test']),
  /** The order item it is printed for (reason «order»). */
  orderItemId: id.optional(),
  failedQty: z.number().int().min(0).max(LIMITS.qtyPerItem).optional(),
  filamentOverrides: filamentOverrides.optional(),
  saveAsVariant: z.object({ label: variantLabel }).strict().optional(),
}).strict();
export const plateInput = z.object({
  on: calendarDate, printerId: id,
  rows: z.array(plateRowInput).min(1).max(LIMITS.itemsPerDocument),
  real: z.object({
    minutes: z.number().int().min(1).max(100_000).optional(),
    grams: z.array(z.object({ filamentId: id, grams: grams(LIMITS.movementGrams) })).max(LIMITS.filamentsPerProduct * 4).optional(),
  }).strict().optional(),
  /** The spool each filament starts with (ronda 4 «Cambiar rollo»). */
  spools: z.array(z.object({ filamentId: id, spoolId: id })).max(LIMITS.filamentsPerProduct * 4).optional(),
  photoFileId: id.nullable().optional(),
}).strict().superRefine((x, ctx) => {
  x.rows.forEach((r, i) => {
    const bad = (path: string) => ctx.addIssue({ code: 'custom', path: ['rows', i, path], message: 'invalid' });
    if (r.failedQty !== undefined && r.failedQty > r.qty) bad('failedQty');
    if (r.orderItemId && r.reason !== 'order') bad('orderItemId');
    if (r.saveAsVariant && (!r.filamentOverrides?.length || r.reason !== 'stock' || r.partSlot !== undefined)) bad('saveAsVariant');
  });
});
/** Discards parts that wait (a loss): of a piece, for Existencias or an order item, one slot. */
export const discardPartsInput = z.object({
  productId: id, slot: z.number().int().min(0).max(LIMITS.filamentsPerProduct), orderItemId: id.nullable().optional(), qty, on: calendarDate,
}).strict();

/** Links a failed print to an order, or lets it go (`null`) (ronda-6 §4). */
export const linkPrintRunInput = z.object({ orderId: id.nullable() }).strict();

// ---------- Expenses and reports ----------
export const expenseQuery = pageQuery.extend({ from: calendarDate.optional(), to: calendarDate.optional(), category: short.optional() });
export const expenseInput = z.object({ on: calendarDate, concept: name, category: short.min(1), amountCents: cents(), recurring: z.boolean(), endsOn: calendarDate.nullable().optional() })
  .refine((x) => !x.endsOn || x.endsOn >= x.on, { path: ['endsOn'], message: 'invalid_date' });
export const reportQuery = z.object({ period: z.enum(['7', '30', '90', 'all']).optional(), from: calendarDate.optional(), to: calendarDate.optional() });
export const searchQuery = z.object({ q: z.string().trim().min(2).max(LIMITS.name) });

export type EnableStockInput = z.infer<typeof enableStockInput>;
export type AdjustStockInput = z.infer<typeof adjustStockInput>;
export type StockDetailQuery = z.infer<typeof stockDetailQuery>;
export type CustomerInput = z.infer<typeof customerInput>;
export type CustomerPatch = z.infer<typeof customerPatch>;
export type PrintBatchInput = z.infer<typeof printBatchInput>;
export type OrderSupplyInput = z.infer<typeof orderSupplyInput>;
export type LineItemInput = z.infer<typeof lineItemInput>;
export type SaleInput = z.infer<typeof saleInput>;
export type SalePatch = z.infer<typeof salePatch>;
export type PaymentInput = z.infer<typeof paymentInput>;
export type ReturnSaleInput = z.infer<typeof returnSaleInput>;
export type OrderInput = z.infer<typeof orderInput>;
export type OrderUpdateInput = z.infer<typeof orderUpdateInput>;
export type AssignmentsInput = z.infer<typeof assignmentsInput>;
export type StartProductionInput = z.infer<typeof startProductionInput>;
export type DeliverInput = z.infer<typeof deliverInput>;
export type CancelInput = z.infer<typeof cancelInput>;
export type PrintRunInput = z.infer<typeof printRunInput>;
export type LinkPrintRunInput = z.infer<typeof linkPrintRunInput>;
export type PlateInput = z.infer<typeof plateInput>;
export type PlateRowInput = z.infer<typeof plateRowInput>;
export type DiscardPartsInput = z.infer<typeof discardPartsInput>;
export type ExpenseInput = z.infer<typeof expenseInput>;
export type OrderStatusValue = (typeof ORDER_STATUSES)[number];
