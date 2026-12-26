// Export, import (own format or the mockup's v7 backup), automatic backups, restore and "Vaciar negocio" (docs/12 §10,
// docs/05 › Importar el mockup). An import always saves a backup first and is applied in one transaction.
import { BusinessError, filKey as filKeySchema, LIMITS } from '@app/contract';
import { COST_AVG_PURCHASES, defaultDensity, MATERIAL_EXPENSE_CATEGORIES, normalizeName, numberSpools } from '@app/core';
import {
  columnsOf, dumpWorkspace, getFile, getSettings, loadWorkspace, schemaVersion, tableByName, transaction, updateSettings, wipeWorkspace,
  type Ctx, type Db,
} from '@app/db';
import type { MockupBackup } from '@app/db/seed';
import { z } from 'zod';
import type { Deps } from '../deps';
import { normalizeRonda10pv } from './workspace-data-r10pv';
import { normalizeRonda11 } from './workspace-data-r11';
import { applyMockupBackup } from '../dev-seed';
import { uploadFile } from './files';
import { ensureWorkspaceDefaults } from './settings';
import { compareMockupSums } from './import-mockup';
import { normalizeVariants } from './variants';

export const EXPORT_FORMAT = 'workspace-export';
const ISO_TS = /^\d{4}-\d{2}-\d{2}T/;

// ---------- Export ----------
export async function exportData(deps: Deps, ctx: Ctx) {
  const tables = await dumpWorkspace(deps.db, ctx);
  const files: Record<string, string> = {};
  for (const f of (tables.file ?? []) as { id: string; storageKey: string }[]) {
    try { files[f.id] = Buffer.from(await deps.files.read(ctx, { key: f.storageKey })).toString('base64'); } catch { /* a missing file is exported without its bytes */ }
  }
  return { format: EXPORT_FORMAT, schemaVersion: schemaVersion(), appVersion: deps.version, exportedAt: deps.clock.now().toISOString(), tables, files };
}

/** "Descargar copia": the file, and lastBackupOn moves to today (Inicio stops asking for a backup). */
export async function exportWorkspace(deps: Deps, ctx: Ctx) {
  const data = await exportData(deps, ctx);
  await transaction(deps.db, (tx) => updateSettings(tx, ctx, { lastBackupOn: deps.clock.today() }));
  return data;
}

// ---------- Automatic backups ----------
export async function createBackup(deps: Deps, ctx: Ctx) {
  return deps.backups.create(ctx, new TextEncoder().encode(JSON.stringify(await exportData(deps, ctx))));
}
/** One per day: made when the app opens if today's does not exist yet (docs/12 §10, the store keeps the last 7). */
export async function ensureDailyBackup(deps: Deps, ctx: Ctx) {
  const today = deps.clock.today();
  if ((await deps.backups.list(ctx)).some((b) => b.on === today)) return null;
  if (!(await getSettings(deps.db, ctx))) return null;
  return createBackup(deps, ctx);
}

// ---------- Import ----------
const own = z.object({
  format: z.literal(EXPORT_FORMAT), schemaVersion: z.number().int().min(1), exportedAt: z.string().optional(), appVersion: z.string().optional(),
  tables: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))), files: z.record(z.string(), z.string()).optional(),
});
const invalid = (reason: string) => new BusinessError('IMPORT_INVALID_FILE', { reason });

/** Every row of every table is checked against the columns of the schema before anything is written (docs/11 A08). */
function validateTables(tables: Record<string, Record<string, unknown>[]>) {
  const out: Record<string, Record<string, unknown>[]> = {};
  for (const [name, rows] of Object.entries(tables)) {
    const t = tableByName.get(name);
    if (!t) throw invalid(`table:${name}`);
    const cols = columnsOf(t);
    out[name] = rows.map((row, i) => {
      const r: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(row)) {
        const c = cols.get(k);
        if (!c) throw invalid(`column:${name}.${k}`);
        if (v === null || v === undefined) { if (c.notNull && !c.hasDefault) throw invalid(`null:${name}.${k}#${i}`); if (v === null) r[k] = null; continue; }
        const ok = c.dataType === 'string' ? typeof v === 'string' && v.length <= 1_000_000
          : c.dataType === 'number' ? typeof v === 'number' && Number.isFinite(v)
            : c.dataType === 'boolean' ? typeof v === 'boolean'
              : c.dataType === 'date' ? typeof v === 'string' && ISO_TS.test(v)
                : c.dataType === 'array' ? Array.isArray(v) && v.every((x) => typeof x === 'string')
                  : c.dataType === 'json' ? typeof v === 'object'
                    : typeof v === 'number' || typeof v === 'string';
        if (!ok) throw invalid(`type:${name}.${k}#${i}`);
        r[k] = c.dataType === 'date' ? new Date(v as string) : v;
      }
      if (cols.has('id') && (typeof r.id !== 'string' || !z.uuid().safeParse(r.id).success)) throw invalid(`id:${name}#${i}`);
      return r;
    });
  }
  return out;
}

/** Backups made before variant_label (or with chains and orphans) are normalized like migration 0007. */
function normalizeImportedProducts(rows: Record<string, unknown>[]) {
  const str = (v: unknown) => (typeof v === 'string' ? v : null);
  const fixed = normalizeVariants(rows.map((r) => ({ id: r.id as string, name: str(r.name) ?? '', parentId: str(r.parentId), deleted: r.deletedAt != null, label: str(r.variantLabel) })));
  for (const r of rows) Object.assign(r, fixed.get(r.id as string));
}

const isInt = (v: unknown) => typeof v === 'number' && Number.isInteger(v);

/**
 * Ronda 4 columns (docs/05, migration 0008). Backups made before them get spool numbers in purchase order and no-cost spools
 * where cost + shipping = 0, like the migration; values that are there must be valid (numbers ≥ 1 and not repeated, N 1–10,
 * reference > 0, tare ≥ 0), or the file is refused before anything is written.
 */
function normalizeRonda4(tables: Record<string, Record<string, unknown>[]>) {
  const spools = tables.spool ?? [];
  const seen = new Set<unknown>();
  for (const [i, r] of spools.entries()) {
    if (r.number === undefined || r.number === null) continue;
    if (!isInt(r.number) || (r.number as number) < 1 || seen.has(r.number)) throw invalid(`spool-number#${i}`);
    seen.add(r.number);
  }
  const numbers = numberSpools(spools.map((r) => ({ id: r.id as string, purchasedOn: String(r.purchasedOn ?? ''), number: r.number as number | null | undefined })));
  for (const r of spools) {
    r.number = numbers.get(r.id as string);
    if (r.noCost === undefined || r.noCost === null) r.noCost = Number(r.costCents ?? 0) + Number(r.shippingCents ?? 0) === 0;
  }
  const check = (table: string, column: string, ok: (v: number) => boolean) => {
    for (const [i, r] of (tables[table] ?? []).entries()) {
      const v = r[column];
      if (v !== undefined && v !== null && !(isInt(v) && ok(v as number))) throw invalid(`value:${table}.${column}#${i}`);
    }
  };
  check('workspace_settings', 'costAvgPurchases', (v) => v >= COST_AVG_PURCHASES.min && v <= COST_AVG_PURCHASES.max);
  check('filament', 'referenceCentsPerKg', (v) => v > 0);
  check('catalog_item', 'spoolTareGrams', (v) => v >= 0);
}

/**
 * Ronda 5 columns and table (docs/05, migration 0009). Backups made before them import as they are: no batches, supplies "Piezas",
 * no supplies in orders. What is there must be valid, or the file is refused before anything is written: minutes 1–100,000, grams 0–100,000,
 * a piece or filament that is not in the file, a supply of the order that is not in the file or repeated, a quantity ≤ 0.
 */
function normalizeRonda5(tables: Record<string, Record<string, unknown>[]>) {
  const idsOf = (name: string) => new Set((tables[name] ?? []).map((r) => r.id));
  const products = idsOf('product');
  const filaments = idsOf('filament');
  const supplies = idsOf('supply');
  const orders = idsOf('order');
  for (const [i, r] of (tables.supply ?? []).entries()) if (r.usedIn !== undefined && r.usedIn !== 'piece' && r.usedIn !== 'order') throw invalid(`value:supply.usedIn#${i}`);
  for (const [i, r] of (tables.supply_movement ?? []).entries()) {
    if (r.reason !== undefined && r.reason !== null && !['unregistered_use', 'count', 'lost', 'other'].includes(r.reason as string)) throw invalid(`value:supply_movement.reason#${i}`);
  }
  for (const [i, r] of (tables.sale ?? []).entries()) {
    const v = r.orderSuppliesCostCents;
    if (v !== undefined && v !== null && !(isInt(v) && (v as number) >= 0)) throw invalid(`value:sale.orderSuppliesCostCents#${i}`);
  }
  for (const [i, r] of (tables.line_item ?? []).entries()) {
    const b = r.printBatches;
    if (b === undefined || b === null) continue;
    if (!Array.isArray(b)) throw invalid(`batch#${i}`);
    for (const x of b as Record<string, unknown>[]) {
      const grams = x?.grams as Record<string, unknown> | undefined;
      const ok = x && typeof x === 'object' && products.has(x.productId) && isInt(x.n) && (x.n as number) >= 1 && isInt(x.minutes) && (x.minutes as number) >= 1 && (x.minutes as number) <= 100_000
        && grams && typeof grams === 'object' && !Array.isArray(grams)
        && Object.entries(grams).every(([f, g]) => filaments.has(f) && typeof g === 'number' && Number.isFinite(g) && g >= 0 && g <= 100_000);
      if (!ok) throw invalid(`batch#${i}`);
    }
  }
  const seen = new Set<string>();
  for (const [i, r] of (tables.order_supply ?? []).entries()) {
    const key = `${String(r.orderId)}|${String(r.supplyId)}`;
    const q = Number(r.quantity);
    if (!orders.has(r.orderId) || !supplies.has(r.supplyId) || seen.has(key) || !(q > 0) || !isInt(r.unitCostCents) || (r.unitCostCents as number) < 0) throw invalid(`order-supply#${i}`);
    seen.add(key);
  }
}

/**
 * Ronda 6 columns (docs/05, migration 0010). Older backups import as they are (no loss on any print, no failure columns in sales).
 * What is there must be valid, or the file is refused before anything is written: loss ≥ 0, failure columns of a sale ≥ 0 and
 * an order of a print that is not in the file.
 */
function normalizeRonda6(tables: Record<string, Record<string, unknown>[]>) {
  const orders = new Set((tables.order ?? []).map((r) => r.id));
  for (const [i, r] of (tables.print_run ?? []).entries()) {
    if (r.lossCents != null && !(isInt(r.lossCents) && (r.lossCents as number) >= 0)) throw invalid(`value:print_run.lossCents#${i}`);
    // Ronda 12: the real cost of a piece of the print (numeric, ≥ 0); a backup from before has none.
    for (const k of ['unitCostCents', 'realCostCents'] as const) { const x = r[k]; if (x !== undefined && x !== null && !(typeof x === 'number' && Number.isFinite(x) && x >= 0)) throw invalid(`value:print_run.${k}#${i}`); }
    if (r.orderId !== undefined && r.orderId !== null && !orders.has(r.orderId)) throw invalid(`print-run-order#${i}`);
  }
  for (const column of ['failureReserveCents', 'failureCostCents']) {
    for (const [i, r] of (tables.sale ?? []).entries()) {
      const v = r[column];
      if (v !== undefined && v !== null && !(isInt(v) && (v as number) >= 0)) throw invalid(`value:sale.${column}#${i}`);
    }
  }
}

/**
 * Ronda 7 columns and tables (docs/05, migration 0011). Older backups import as they are (no corrections, no quotes, nothing replaced).
 * What is there must be valid, or the file is refused before anything is written: a correction, supply, quote or order that an entry
 * refers to and is not in the file, an unknown kind or status, a cost that is not a number, a quote number repeated.
 */
function normalizeRonda7(tables: Record<string, Record<string, unknown>[]>) {
  const idsOf = (name: string) => new Set((tables[name] ?? []).map((r) => r.id));
  const corrections = idsOf('correction');
  const supplies = idsOf('supply');
  const quotes = idsOf('quote');
  const known = (set: Set<unknown>, v: unknown) => v === undefined || v === null || set.has(v);
  for (const [i, r] of (tables.correction ?? []).entries()) if (!['split_supply', 'order_consumption', 'recipe_change', 'recalc_consumption'].includes(r.kind as string)) throw invalid(`value:correction.kind#${i}`);
  for (const [i, r] of (tables.supply_movement ?? []).entries()) {
    if (!known(corrections, r.correctionId) || !known(corrections, r.supersededBy)) throw invalid(`correction-ref:supply_movement#${i}`);
  }
  for (const [i, r] of (tables.supply ?? []).entries()) if (!known(supplies, r.splitFrom)) throw invalid(`supply-ref:supply#${i}`);
  for (const [i, r] of (tables.cost_revision ?? []).entries()) if (!corrections.has(r.correctionId)) throw invalid(`correction-ref:cost_revision#${i}`);
  for (const [i, r] of (tables.print_run ?? []).entries()) if (r.kind !== undefined && r.kind !== null && !['test', 'waste', 'fail'].includes(r.kind as string)) throw invalid(`value:print_run.kind#${i}`);
  const numbers = new Set<unknown>();
  for (const [i, r] of (tables.quote ?? []).entries()) {
    if (!['draft', 'sent', 'accepted', 'lost'].includes(r.status as string) || numbers.has(r.number)) throw invalid(`quote#${i}`);
    numbers.add(r.number);
    if (!known(idsOf('customer'), r.customerId) || !known(idsOf('order'), r.orderId)) throw invalid(`quote-ref#${i}`);
  }
  const products = idsOf('product');
  for (const [i, r] of (tables.quote_item ?? []).entries()) if (!quotes.has(r.quoteId) || !known(products, r.productId)) throw invalid(`quote-item#${i}`);
}

/**
 * Ronda 9 (§3): a backup made before it has no flag on the expense categories and none of the three of material. When the file has a list of
 * categories they are added (right before «Otros», marked) or, if one already has that name, only marked; no expense changes.
 */
function normalizeRonda9(tables: Record<string, Record<string, unknown>[]>, nextId: () => string, now: Date) {
  const list = (tables.catalog_item ??= []).filter((r) => r.kind === 'expense_category');
  if (!list.length) return;
  const others = list.find((r) => r.nameKey === 'otros');
  const base = (others?.createdAt instanceof Date ? others.createdAt : now).getTime();
  for (const [i, name] of MATERIAL_EXPENSE_CATEGORIES.entries()) {
    const nameKey = normalizeName(name);
    const found = list.find((r) => r.nameKey === nameKey);
    if (found) { found.isMaterialPurchase = true; continue; }
    const at = new Date(base - (MATERIAL_EXPENSE_CATEGORIES.length - i));
    tables.catalog_item!.push({ id: nextId(), kind: 'expense_category', name, nameKey, hex: null, isMaterialPurchase: true, createdAt: at, updatedAt: at });
  }
}

const overridesRows = z.array(z.object({
  slot: z.number().int().min(0).max(LIMITS.filamentsPerProduct - 1), filamentId: z.uuid(), grams: z.number().finite().positive().max(LIMITS.movementGrams),
}).strict()).max(LIMITS.filamentsPerProduct).nullable();

/**
 * Ronda 10 columns (docs/05, migration 0014). Backups made before them have every print, item and movement in the piece's own filament,
 * and their materials get the density by default, like the migration; values that are there must be valid or the file is refused.
 */
function normalizeRonda10(tables: Record<string, Record<string, unknown>[]>) {
  for (const [i, r] of (tables.catalog_item ?? []).entries()) {
    if (r.kind !== 'material') { if (r.density !== undefined && r.density !== null) throw invalid(`value:catalog_item.density#${i}`); continue; }
    if (r.density === undefined) r.density = defaultDensity(String(r.name ?? ''));
    else if (r.density !== null && !(typeof r.density === 'number' && r.density >= 0.5 && r.density <= 3)) throw invalid(`value:catalog_item.density#${i}`);
  }
  for (const table of ['print_run', 'line_item']) {
    for (const [i, r] of (tables[table] ?? []).entries()) {
      if (r.filamentOverrides === undefined) continue;
      if (!overridesRows.safeParse(r.filamentOverrides).success) throw invalid(`value:${table}.filamentOverrides#${i}`);
    }
  }
  // Ronda 12 adjustment: the cost of a piece of each shelf an order item takes from Existencias (shelf → cents ≥ 0); none before.
  for (const [i, r] of (tables.line_item ?? []).entries()) if (r.stockCosts != null && !stockCostsRow.safeParse(r.stockCosts).success) throw invalid(`value:line_item.stockCosts#${i}`);
  for (const [i, r] of (tables.stock_movement ?? []).entries()) {
    if (r.filKey === undefined) r.filKey = '';
    else if (!filKeySchema.safeParse(r.filKey).success) throw invalid(`value:stock_movement.filKey#${i}`);
  }
}

/** A shelf key («piece/slot:filament,…») or a combination of filaments («slot:filament,…»): its ids are remapped like any other. */
const COMPOUND = /^(?:[0-9a-f-]{36}\/)?\d{1,2}:[0-9a-f-]{36}(?:,\d{1,2}:[0-9a-f-]{36})*$/i;
const stockCostsRow = z.record(z.string().refine((k) => /^[0-9a-f-]{36}$/i.test(k) || COMPOUND.test(k)), z.number().finite().min(0));
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

export interface ImportResult { format: 'workspace' | 'mockup-v7'; counts: Record<string, number>; differences: string[]; notes: string[]; backupId: string | null }

function parse(bytes: Uint8Array): unknown {
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); } catch { throw invalid('json'); }
}

export async function importWorkspace(deps: Deps, ctx: Ctx, bytes: Uint8Array, opts: { confirm: boolean; backupFirst?: boolean }): Promise<ImportResult> {
  if (!opts.confirm) throw new BusinessError('CONFIRMATION_REQUIRED');
  const raw = parse(bytes) as Record<string, unknown> | null;
  if (!raw || typeof raw !== 'object') throw invalid('shape');
  if (raw.format === EXPORT_FORMAT) {
    const r = own.safeParse(raw);
    if (!r.success) throw invalid('shape');
    if (r.data.schemaVersion > schemaVersion()) throw new BusinessError('IMPORT_UNSUPPORTED_VERSION', { found: String(r.data.schemaVersion), supported: String(schemaVersion()) });
    const valid = validateTables(r.data.tables);
    if (valid.product) normalizeImportedProducts(valid.product);
    normalizeRonda4(valid);
    normalizeRonda5(valid);
    normalizeRonda6(valid);
    normalizeRonda7(valid);
    normalizeRonda9(valid, () => deps.ids.next(), deps.clock.now());
    normalizeRonda10(valid);
    normalizeRonda10pv(valid);
    normalizeRonda11(valid);
    // New ids for every row, with every reference remapped (columns and ids inside JSON: parts, fromStock, stockReserved, filament
    // overrides, and inside the keys of shelves: fil_key and the keys of stockReserved): the file can be restored in place or loaded into
    // another business of the same database.
    const ids = new Map<string, string>();
    for (const rows of Object.values(valid)) for (const row of rows) if (typeof row.id === 'string') ids.set(row.id, deps.ids.next());
    const swap = (t: string) => ids.get(t) ?? (COMPOUND.test(t) ? t.replace(UUID, (m) => ids.get(m) ?? m) : t);
    const remap = (v: unknown): unknown => (typeof v === 'string' ? swap(v) : Array.isArray(v) ? v.map(remap)
      : v && typeof v === 'object' && !(v instanceof Date) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [swap(k), remap(x)])) : v);
    const tables = remap(valid) as typeof valid;
    const files = Object.fromEntries(Object.entries(r.data.files ?? {}).map(([k, v]) => [ids.get(k) ?? k, v]));
    const backup = opts.backupFirst === false ? null : await createBackup(deps, ctx);
    const counts = await transaction(deps.db, async (tx) => {
      await wipeWorkspace(tx, ctx);
      for (const f of (tables.file ?? []) as { id: string; kind: string; mime: string; storageKey: string }[]) {
        const b64 = files[f.id];
        if (b64 !== undefined) f.storageKey = (await deps.files.put(ctx, { kind: f.kind as never, mime: f.mime, bytes: new Uint8Array(Buffer.from(b64, 'base64')) })).key;
      }
      return loadWorkspace(tx, ctx, tables);
    });
    return { format: 'workspace', counts, differences: [], notes: [], backupId: backup?.id ?? null };
  }
  if (typeof raw.v === 'number') {
    if (raw.v !== 7) throw new BusinessError('IMPORT_UNSUPPORTED_VERSION', { found: `v${raw.v}`, supported: 'v7' });
    return importMockup(deps, ctx, raw, opts);
  }
  throw invalid('format');
}

const mockup = z.object({
  v: z.literal(7), config: z.object({ kwh: z.number(), fallos: z.number(), purga: z.number(), margenMin: z.number(), margenFormula: z.number(), canales: z.array(z.object({ n: z.string(), c: z.number() })), negocio: z.record(z.string(), z.unknown()) }).loose(),
  cat: z.object({ materiales: z.array(z.string()), colores: z.array(z.object({ n: z.string(), hex: z.string() }).loose()), marcas: z.array(z.string()) }).loose(),
  ...Object.fromEntries(['filamentos', 'rollos', 'movs', 'proveedores', 'insumos', 'imovs', 'impresoras', 'productos', 'colecciones', 'clientes', 'pedidos', 'ventas', 'pmovs', 'imps', 'gastos']
    .map((k) => [k, z.array(z.record(z.string(), z.unknown())).max(200_000)])),
}).loose();

async function importMockup(deps: Deps, ctx: Ctx, raw: unknown, opts: { confirm: boolean; backupFirst?: boolean }): Promise<ImportResult> {
  const r = mockup.safeParse(raw);
  if (!r.success) throw invalid('mockup-shape');
  const b = r.data as unknown as MockupBackup;
  const backup = opts.backupFirst === false ? null : await createBackup(deps, ctx);
  const notes: string[] = [];
  const result = await transaction(deps.db, async (tx) => {
    await wipeWorkspace(tx, ctx);
    const d: Deps = { ...deps, db: tx as unknown as Db };
    await ensureWorkspaceDefaults(d, ctx, tx);
    const image = async (dataUrl: string, kind: 'product_photo' | 'customer_logo') => {
      const m = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
      if (!m) { notes.push(`image:${kind}`); return null; }
      try { return (await uploadFile(d, ctx, kind, new Uint8Array(Buffer.from(m[2]!, 'base64')))).fileId; } catch { notes.push(`image:${kind}`); return null; }
    };
    await applyMockupBackup(d, ctx, b, { image, notes });
    const copia = (b.pref as { copia?: string } | undefined)?.copia;
    if (copia && /^\d{4}-\d{2}-\d{2}/.test(copia)) await updateSettings(tx, ctx, { lastBackupOn: copia.slice(0, 10) });
    const counts = Object.fromEntries(Object.entries(await dumpWorkspace(tx, ctx)).map(([k, v]) => [k, v.length]));
    return { counts, differences: await compareMockupSums(d, tx, ctx, b) };
  });
  return { format: 'mockup-v7', ...result, notes, backupId: backup?.id ?? null };
}

// ---------- Restore and clear ----------
export async function restoreBackup(deps: Deps, ctx: Ctx, id: string, opts: { confirm: boolean }) {
  if (!opts.confirm) throw new BusinessError('CONFIRMATION_REQUIRED');
  let bytes: Uint8Array;
  try { bytes = await deps.backups.read(ctx, id); } catch { throw new BusinessError('NOT_FOUND', { entity: 'backup' }); }
  return importWorkspace(deps, ctx, bytes, { confirm: true });
}

/** "Vaciar negocio": a backup first, then an empty business with the starting values (docs/12 §10). */
export async function clearWorkspace(deps: Deps, ctx: Ctx, opts: { confirm: boolean }) {
  if (!opts.confirm) throw new BusinessError('CONFIRMATION_REQUIRED');
  const backup = await createBackup(deps, ctx);
  await transaction(deps.db, async (tx) => {
    await wipeWorkspace(tx, ctx);
    await ensureWorkspaceDefaults({ ...deps, db: tx as unknown as Db }, ctx, tx);
  });
  return { backupId: backup.id };
}

export { getFile };
