// Supplies and suppliers (docs/12 §8 › Insumos y proveedores).
import { z } from 'zod';
import { calendarDate, cents, id, LIMITS, name, note, short } from './common';

export const supplierInput = z.object({ name, phone: short.default(''), brands: z.string().trim().max(LIMITS.name).default(''), note: note.default('') });
export const supplierView = z.object({ id, name: z.string(), phone: z.string(), brands: z.string(), note: z.string() });

const qty = z.number().min(0).max(LIMITS.qtyPerItem);
export const supplyStatus = z.enum(['out', 'low', 'ok']);
export const supplyMovementKind = z.enum(['purchase', 'use', 'adjustment', 'waste']);

export const supplyUsedIn = z.enum(['piece', 'order']);
export const supplyMovementReason = z.enum(['unregistered_use', 'count', 'lost', 'other']);

export const createSupplyInput = z.object({
  /** Where it is used; without it, "piece" (ronda-5 §2.8). */
  usedIn: supplyUsedIn.optional(),
  name, unit: short.default(''), costCents: cents(LIMITS.unitPriceCents), minimum: qty.default(0),
  supplierId: id.nullable().optional(), note: note.default(''), initialStock: qty.optional(),
});
/** Updating without `usedIn` keeps what the supply has. */
export const updateSupplyInput = createSupplyInput.omit({ initialStock: true });
export const supplyPurchaseInput = z.object({ qty: qty.refine((v) => v > 0, { message: 'too_small' }), on: calendarDate, costCents: cents(LIMITS.unitPriceCents).optional(), note: note.optional() });
export const supplyMovementInput = z.object({
  kind: z.enum(['use', 'adjustment', 'waste']), mode: z.enum(['delta', 'count']),
  value: z.number().min(-LIMITS.qtyPerItem).max(LIMITS.qtyPerItem), on: calendarDate, note: note.optional(),
  /** Required for an adjustment (SUPPLY_REASON_REQUIRED). */
  reason: supplyMovementReason.optional(),
});

export const supplyListItem = z.object({
  id, name: z.string(), unit: z.string(), costCents: z.number(), stock: z.number(), minimum: z.number(), status: supplyStatus,
  note: z.string(), usedIn: supplyUsedIn, supplier: z.object({ id, name: z.string() }).nullable(),
});
export const supplyMovementView = z.object({ id, on: calendarDate, kind: supplyMovementKind, qty: z.number(), note: z.string(), refId: z.string().nullable(), reason: supplyMovementReason.nullable(),
  /** A correction replaced this entry: it is history and no longer counts in the stock (ronda 7 §2.1). */
  replaced: z.boolean() });
export const supplyDetail = supplyListItem.extend({ movements: z.array(supplyMovementView), products: z.array(z.object({ id, name: z.string(), qty: z.number() })) });

export type SupplierInput = z.infer<typeof supplierInput>;
export type SupplierView = z.infer<typeof supplierView>;
export type CreateSupplyInput = z.infer<typeof createSupplyInput>;
export type UpdateSupplyInput = z.infer<typeof updateSupplyInput>;
export type SupplyPurchaseInput = z.infer<typeof supplyPurchaseInput>;
export type SupplyMovementInput = z.infer<typeof supplyMovementInput>;
export type SupplyListItem = z.infer<typeof supplyListItem>;
export type SupplyDetail = z.infer<typeof supplyDetail>;
