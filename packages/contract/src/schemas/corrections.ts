// Corrections (docs/12 §8 › Correcciones, ronda 7): split a supply, correct what an order spent, change a recipe, undo.
import { z } from 'zod';
import { calendarDate, id, LIMITS, name, note, short } from './common';

/** A quantity of a supply: 0 to 100,000 with at most two decimals. */
const quantity = z.number().min(0).max(LIMITS.qtyPerItem).refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, { message: 'two decimals' });
/** Cents with up to two decimals of a cent ($0.885 = 88.5). */
const unitCents = z.number().min(0).max(LIMITS.unitPriceCents).refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, { message: 'two decimals' });

export const correctionReason = z.enum(['recipe', 'count', 'lost', 'other']);
export const correctionKind = z.enum(['split_supply', 'order_consumption', 'recipe_change', 'recalc_consumption']);

const dryRun = z.boolean().default(false);

export const splitSupplyInput = z.object({
  parts: z.array(z.object({ name, unit: short.default(''), quantity: quantity.refine((v) => v > 0, { message: 'too_small' }), unitCostCents: unitCents })).min(2).max(10),
  /** What was really paid per purchase of the supply; without it, quantity × cost. */
  purchases: z.array(z.object({ purchaseId: id, paidCents: z.number().int().min(0).max(LIMITS.amountCents) })).max(200).optional(),
  /** Per item of an order that spent the supply: what each part (by position in `parts`) was really used. */
  consumption: z.array(z.object({ lineItemId: id, parts: z.array(z.object({ part: z.number().int().min(0).max(9), quantity })).max(10) })).max(LIMITS.itemsPerDocument * 10).default([]),
  /** The part that takes each of the other entries (adjustments, waste, uses without an order); the first by default. */
  other: z.array(z.object({ movementId: id, part: z.number().int().min(0).max(9) })).max(1000).default([]),
  note: note.optional(),
  /** Fix the cost of the orders it corrects too (ajuste §2.2); off by default: only the stock moves. */
  correctCost: z.boolean().default(false),
  dryRun,
});

/** Quantities and the reason are checked by the operation (CORRECTION_INVALID with the field), not here. */
export const correctConsumptionInput = z.object({
  lineItemId: id,
  supplies: z.array(z.object({ supplyId: id, quantity: z.number().finite() })).max(LIMITS.suppliesPerProduct),
  reason: correctionReason.optional(),
  note: note.optional(),
  dryRun,
});

export const applyRecipeChangeInput = z.object({
  includeDone: z.boolean(),
  /** Only the orders ready or delivered from this day on. */
  since: calendarDate.optional(),
  note: note.optional(),
  dryRun,
});

/** Recalcular lo gastado (ajuste §2.1): only supplies and orders, never costs. */
export const recalcInput = z.object({ since: calendarDate.optional(), supplyIds: z.array(id).max(200).optional(), note: note.optional(), dryRun });
export const recalcQuery = z.object({
  since: calendarDate.optional(),
  /** Comma-separated supply ids. */
  supplyIds: z.string().max(200 * 37).optional().transform((v) => (v ? v.split(',').filter(Boolean) : undefined)).pipe(z.array(id).max(200).optional()),
});
export const recalcRow = z.object({
  orderId: id, orderNumber: z.number().int(), lineItemId: id, product: z.string(), pieces: z.number().int(), should: z.number(), deducted: z.number(), diff: z.number(), spentOn: calendarDate,
  /** Today's recipe spends less than what was taken. */
  lessThanTaken: z.boolean(),
});
export const recalcPreview = z.object({
  since: calendarDate.nullable(),
  supplies: z.array(z.object({ supplyId: id, name: z.string(), unit: z.string(), stockBefore: z.number(), stockAfter: z.number(), deltaQty: z.number(), negative: z.boolean(), rows: z.array(recalcRow) })),
  /** Supplies that already match what the orders took. */
  matching: z.array(z.object({ supplyId: id, name: z.string(), unit: z.string(), stock: z.number() })),
  ordersTouched: z.number().int(),
  costChangedCents: z.literal(0),
});

export const costEffect = z.object({
  orderId: id, number: z.number().int(), saleId: id.nullable(),
  costBeforeCents: z.number().int(), costAfterCents: z.number().int(), profitBeforeCents: z.number().int(), profitAfterCents: z.number().int(),
});
/** What changing a recipe does to the orders that have the piece: the open ones are already recosted, the done ones can be corrected. */
export const recipeImpact = z.object({ openOrders: z.array(costEffect), doneOrders: z.array(costEffect) });
export const stockEffect = z.object({ supplyId: id, name: z.string(), before: z.number(), after: z.number() });
export const correctionEffect = z.object({ stock: z.array(stockEffect), orders: z.array(costEffect), profitDeltaCents: z.number().int() });

export const correctionView = z.object({
  id, kind: correctionKind, reason: correctionReason.nullable(), note: z.string().nullable(), createdAt: z.string(), createdBy: id,
  undoneAt: z.string().nullable(), canUndo: z.boolean(), profitDeltaCents: z.number().int(), summary: z.record(z.string(), z.unknown()),
});
export const correctionResult = z.object({ applied: z.boolean(), correction: correctionView.nullable(), effect: correctionEffect });

export type RecalcInput = z.infer<typeof recalcInput>;
export type RecalcQuery = z.infer<typeof recalcQuery>;
export type RecalcPreview = z.infer<typeof recalcPreview>;
export type SplitSupplyInput = z.infer<typeof splitSupplyInput>;
export type CorrectConsumptionInput = z.infer<typeof correctConsumptionInput>;
export type ApplyRecipeChangeInput = z.infer<typeof applyRecipeChangeInput>;
export type CorrectionEffect = z.infer<typeof correctionEffect>;
export type CorrectionView = z.infer<typeof correctionView>;
export type CorrectionResult = z.infer<typeof correctionResult>;

/** GET /supplies/:id/split-preview: what the split dialog asks about (docs/12 › Correcciones). */
export interface SplitPreview {
  supplyId: string; name: string; unit: string; stock: number; costCents: number;
  purchases: { purchaseId: string; on: string; qty: number }[];
  items: { orderId: string; number: number; status: string; on: string | null; lineItemId: string; name: string; qty: number; taken: number }[];
  others: { movementId: string; on: string; kind: string; qty: number; note: string }[];
}
