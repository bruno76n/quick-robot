// Common types and input limits (docs/12 §1 and §3, docs/15 §4).
import { z } from 'zod';
import type { FieldError } from '../errors';

export const LIMITS = {
  name: 120,
  note: 2000,
  short: 40,
  tagsPerProduct: 12,
  itemsPerDocument: 100,
  qtyPerItem: 100_000,
  partsPerCollection: 50,
  suppliesPerProduct: 30,
  filamentsPerProduct: 12,
  spoolsPerFilament: 10,
  unitPriceCents: 100_000_000,
  amountCents: 1_000_000_000,
  spoolGrams: 100_000,
  spoolTareGrams: 10_000,
  movementGrams: 100_000,
  hours: 1000,
  pctMax: 99,
  paymentsPerDocument: 200,
  maintenanceTasksPerPrinter: 30,
  queueJobsPerPrinter: 200,
  jsonBodyBytes: 1_048_576,
  logoMb: 8,
  photoMb: 12,
  importMbLocal: 100,
  importMbCloud: 50,
  pageSizeDefault: 50,
  pageSizeMax: 200,
} as const;

export const id = z.uuid();
export const calendarDate = z.iso.date();
export const name = z.string().trim().min(1).max(LIMITS.name);
export const optionalName = z.string().trim().max(LIMITS.name);
export const note = z.string().max(LIMITS.note);
export const short = z.string().trim().max(LIMITS.short);
export const cents = (max: number = LIMITS.amountCents) => z.number().int().min(0).max(max);
/** Grams with at most one decimal. */
export const grams = (max: number = LIMITS.spoolGrams) => z.number().min(0).max(max).refine((g) => Math.abs(g * 10 - Math.round(g * 10)) < 1e-6, { message: 'one decimal' });
export const pct = z.number().min(0).max(LIMITS.pctMax);

/**
 * A slot of the piece (its position in the piece's filament list) printed in another filament (ronda 10 §2.2). `grams` per piece is
 * optional: without it the server turns the piece's grams into the new material by density (docs/04 §2). Rules (a slot the piece does not
 * have, one twice) answer VALIDATION_ERROR with their path.
 */
export const filamentOverride = z.object({
  slot: z.number().int().min(0).max(LIMITS.filamentsPerProduct - 1), filamentId: id,
  grams: grams(LIMITS.movementGrams).refine((g) => g > 0, { message: 'too_small' }).optional(),
}).strict();
export const filamentOverrides = z.array(filamentOverride).max(LIMITS.filamentsPerProduct);
/** The combination of filaments of a shelf of Existencias: '' = the piece's own; otherwise «slot:filamentId» of each changed slot, by slot. */
export const filKey = z.string().max(LIMITS.filamentsPerProduct * 40)
  .regex(/^$|^\d{1,2}:[0-9a-f-]{36}(,\d{1,2}:[0-9a-f-]{36})*$/i);
/** Density of a material, g/cm³ (ronda 10 §2.3). */
export const density = z.number().min(0.5).max(3).refine((d) => Math.abs(d * 100 - Math.round(d * 100)) < 1e-6, { message: 'two decimals' });
export const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export type FilamentOverrideInput = z.infer<typeof filamentOverride>;

export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(LIMITS.pageSizeMax).default(LIMITS.pageSizeDefault),
  q: z.string().max(LIMITS.name).optional(),
});

export const page = <T extends z.ZodType>(item: T) => z.object({ items: z.array(item), page: z.number().int(), pageSize: z.number().int(), total: z.number().int() });

export type Page<T> = { items: T[]; page: number; pageSize: number; total: number };

/** Zod issues → `details.fields[]` with the rule names of docs/13 §6. */
export function toFieldErrors(error: z.ZodError): FieldError[] {
  return error.issues.map((i) => {
    const path = i.path.map((p, n) => (typeof p === 'number' ? `[${p}]` : `${n ? '.' : ''}${String(p)}`)).join('');
    const out: FieldError = { path, rule: 'invalid_format' };
    const raw = i as unknown as { expected?: string; minimum?: number; maximum?: number; origin?: string; format?: string };
    if (i.code === 'invalid_type' && raw.expected === 'int') out.rule = 'not_integer';
    else if (i.code === 'invalid_type' && /received (undefined|null)/.test(i.message)) out.rule = 'required';
    else if (i.code === 'too_small') {
      if (raw.origin === 'string' && raw.minimum === 1) out.rule = 'required';
      else { out.rule = 'too_small'; out.params = { min: Number(raw.minimum) }; }
    } else if (i.code === 'too_big') {
      out.rule = raw.origin === 'string' ? 'too_long' : 'too_big';
      out.params = { max: Number(raw.maximum) };
    } else if (i.code === 'invalid_format' && (raw.format === 'date' || raw.format === 'datetime')) out.rule = 'invalid_date';
    else if (i.code === 'invalid_format' && raw.format === 'email') out.rule = 'invalid_email';
    else if (i.code === 'custom' && i.message && /^[a-z_]+$/.test(i.message)) out.rule = i.message;
    return out;
  });
}
