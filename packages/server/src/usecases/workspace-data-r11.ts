// Import of a backup (docs/12 §10): what ronda 11 added (migration 0016), checked before anything is written.
import { BusinessError } from '@app/contract';

const invalid = (reason: string) => new BusinessError('IMPORT_INVALID_FILE', { reason });
const intIn = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const FIL_KEY = /^$|^\d{1,2}:[0-9a-f-]{36}(,\d{1,2}:[0-9a-f-]{36})*$/i;

/**
 * Ronda 11 columns (docs/05, migration 0016). Backups made before them have groups of one without repeats, options that use their supply
 * (or nothing, with their typed cost), options chosen once and no items of an option's pieces: the same as the migration gives.
 */
export function normalizeRonda11(tables: Record<string, Record<string, unknown>[]>) {
  const products = new Set((tables.product ?? []).map((r) => r.id));
  const items = new Set((tables.line_item ?? []).map((r) => r.id));
  for (const [i, r] of (tables.product_option_group ?? []).entries()) {
    r.pickCount ??= 1;
    r.allowRepeat ??= false;
    if (!intIn(r.pickCount, 1, 20) || typeof r.allowRepeat !== 'boolean') throw invalid(`value:product_option_group#${i}`);
  }
  for (const [i, r] of (tables.product_option ?? []).entries()) {
    r.kind ??= r.supplyId ? 'supply' : 'none';
    r.productId ??= null;
    r.filKey ??= '';
    r.units ??= 1;
    const product = r.kind === 'product';
    if (!['supply', 'product', 'none'].includes(r.kind as string) || (product !== (r.productId !== null)) || (product && !products.has(r.productId))
      || typeof r.filKey !== 'string' || !FIL_KEY.test(r.filKey) || !intIn(r.units, 1, 1000)) throw invalid(`value:product_option#${i}`);
  }
  for (const [i, r] of (tables.line_item ?? []).entries()) {
    r.optionOf ??= null;
    if (r.optionOf !== null && !items.has(r.optionOf)) throw invalid(`value:line_item.optionOf#${i}`);
    if (Array.isArray(r.options)) r.options = (r.options as Record<string, unknown>[]).map((o) => ({ ...o, count: o.count ?? 1 }));
  }
}
