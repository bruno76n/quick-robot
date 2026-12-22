// Import of a backup (docs/12 §10): what ronda 10 (produce and sell) added (migration 0015), checked before anything is written.
import { BusinessError, LIMITS } from '@app/contract';
import { z } from 'zod';

const invalid = (reason: string) => new BusinessError('IMPORT_INVALID_FILE', { reason });
const isInt = (v: unknown) => typeof v === 'number' && Number.isInteger(v);

const frozenOptions = z.array(z.object({
  groupId: z.uuid(), group: z.string().max(LIMITS.short), optionId: z.uuid(), name: z.string().max(LIMITS.short), hex: z.string().nullable(), supplyId: z.uuid().nullable(),
  costCents: z.number().finite().min(0), priceDeltaCents: z.number().int().min(0),
  // Ronda 11 §5: how many times, and what an option of a product takes.
  count: z.number().int().min(1).max(20).optional(), kind: z.enum(['supply', 'product', 'none']).optional(), productId: z.uuid().nullable().optional(),
  filKey: z.string().max(LIMITS.filamentsPerProduct * 40).optional(), units: z.number().int().min(1).max(1000).optional(),
}).strict()).max(200).nullable();
const intIn = (v: unknown, min: number, max: number) => isInt(v) && (v as number) >= min && (v as number) <= max;

/**
 * Ronda 10 (produce and sell) columns and tables (docs/05, migration 0015). Backups made before them have no preparation, no colour times,
 * no options, no plates and no parts: every piece and print as today. What is there must be valid, or the file is refused.
 */
export function normalizeRonda10pv(tables: Record<string, Record<string, unknown>[]>) {
  const idsOf = (name: string) => new Set((tables[name] ?? []).map((r) => r.id));
  const known = (set: Set<unknown>, v: unknown) => v === undefined || v === null || set.has(v);
  const [products, groups, supplies, plates, orders, items, filaments] = ['product', 'product_option_group', 'supply', 'print_plate', 'order', 'line_item', 'filament'].map(idsOf) as Set<unknown>[];
  for (const [i, r] of (tables.product ?? []).entries()) {
    if (r.prepMinutes === undefined) r.prepMinutes = 0;
    else if (!intIn(r.prepMinutes, 0, 100_000)) throw invalid(`value:product.prepMinutes#${i}`);
  }
  for (const [i, r] of (tables.product_filament ?? []).entries()) if (r.minutes !== undefined && r.minutes !== null && !intIn(r.minutes, 0, 100_000)) throw invalid(`value:product_filament.minutes#${i}`);
  for (const [i, r] of (tables.product_option_group ?? []).entries()) if (!products!.has(r.productId)) throw invalid(`option-group#${i}`);
  for (const [i, r] of (tables.product_option ?? []).entries()) {
    const cost = r.costCents;
    if (!groups!.has(r.groupId) || !known(supplies!, r.supplyId) || (cost !== undefined && cost !== null && !intIn(cost, 0, LIMITS.unitPriceCents)) || !intIn(r.priceDeltaCents ?? 0, 0, LIMITS.unitPriceCents)) throw invalid(`option#${i}`);
  }
  for (const [i, r] of (tables.line_item ?? []).entries()) if (r.options !== undefined && !frozenOptions.safeParse(r.options).success) throw invalid(`value:line_item.options#${i}`);
  for (const [i, r] of (tables.print_plate ?? []).entries()) if (!['ok', 'fail'].includes(r.result as string)) throw invalid(`value:print_plate.result#${i}`);
  for (const [i, r] of (tables.print_run ?? []).entries()) {
    if (!known(plates!, r.plateId) || (r.partSlot !== undefined && r.partSlot !== null && !intIn(r.partSlot, 0, LIMITS.filamentsPerProduct))) throw invalid(`plate-ref:print_run#${i}`);
  }
  for (const [i, r] of (tables.part_movement ?? []).entries()) {
    if (!products!.has(r.productId) || !filaments!.has(r.filamentId) || !known(orders!, r.orderId) || !known(items!, r.orderItemId)
      || !['print', 'assemble', 'discard'].includes(r.kind as string) || !isInt(r.qty) || !intIn(r.slot, 0, LIMITS.filamentsPerProduct)) throw invalid(`part_movement#${i}`);
  }
}

