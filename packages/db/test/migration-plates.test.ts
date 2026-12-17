// Migration 0015 on old data (mejoras/ronda-10.md §5): apply 0000–0014, load the pieces, filaments and print runs of the mockup backup,
// then apply 0015. Every piece gets preparation 0 and no colour times, every print stays without a plate (a print of one row), no item
// has options, and nothing that was there changes.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectPglite, DEFAULT_MIGRATIONS, type Connection } from '../src/connect';

interface Backup {
  productos: { id: string; nombre: string; horas?: number; fils?: { g?: number }[] }[];
}
const BACKUP = JSON.parse(readFileSync(join(import.meta.dirname, '../../../reference/mockup-backup-v7.json'), 'utf8')) as Backup;
const tmp: string[] = [];
afterAll(() => { for (const d of tmp) rmSync(d, { recursive: true, force: true }); });

function migrationsUpTo14() {
  const out = mkdtempSync(join(tmpdir(), 'mig14p-'));
  tmp.push(out);
  cpSync(DEFAULT_MIGRATIONS, out, { recursive: true });
  const path = join(out, 'meta', '_journal.json');
  const journal = JSON.parse(readFileSync(path, 'utf8')) as { entries: { tag: string }[] };
  journal.entries = journal.entries.filter((e) => e.tag < '0015');
  rmSync(join(out, '0015_plates_parts_options.sql'));
  writeFileSync(path, JSON.stringify(journal));
  return out;
}
const rows = async <T>(c: Connection, q: ReturnType<typeof sql>) => ((await c.db.execute(q)) as unknown as { rows: T[] }).rows;
const WS = '0190eeee-0000-7000-8000-00000000000b';
let n = 0;
const id = () => `0190eeee-0000-7000-8000-${(++n).toString(16).padStart(12, '0')}`;

describe('migration 0015 · plates, preparation, parts and options', () => {
  let c: Connection;
  const products = (conn: Connection) => rows(conn, sql`select id, name, hours::text, batch_size, extras_cents, price_cents from product order by id`);
  const fils = (conn: Connection) => rows(conn, sql`select id, product_id, filament_id, grams::text, position from product_filament order by id`);
  const runs = (conn: Connection) => rows(conn, sql`select id, product_id, qty, hours::text, result, reason from print_run order by id`);
  let before: string;

  beforeAll(async () => {
    const data = mkdtempSync(join(tmpdir(), 'mig15-'));
    tmp.push(data);
    const old = await connectPglite({ dataDir: data, migrationsFolder: migrationsUpTo14() });
    await old.db.execute(sql`insert into workspace (id, name) values (${WS}, 'Taller')`);
    const fil = id();
    await old.db.execute(sql`insert into filament (id, workspace_id, material, color, hex, name_key) values (${fil}, ${WS}, 'PLA', 'Negro', '#111111', 'pla negro')`);
    for (const p of BACKUP.productos) {
      const pid = id();
      await old.db.execute(sql`insert into product (id, workspace_id, name, hours, mode, tracks_stock) values (${pid}, ${WS}, ${p.nombre}, ${p.horas ?? 1}, 'value', true)`);
      await old.db.execute(sql`insert into product_filament (id, workspace_id, product_id, filament_id, grams) values (${id()}, ${WS}, ${pid}, ${fil}, 12)`);
      await old.db.execute(sql`insert into print_run (id, workspace_id, "on", product_id, qty, result, hours, reason) values (${id()}, ${WS}, '2026-11-01', ${pid}, 2, 'ok', 1.5, 'stock')`);
    }
    before = JSON.stringify([await products(old), await fils(old), await runs(old)]);
    await old.close();
    c = await connectPglite({ dataDir: data });
  }, 120_000);
  afterAll(() => c?.close());

  it('pieces, their filaments and the prints are the same rows', async () => {
    expect(BACKUP.productos.length).toBeGreaterThan(0);
    expect(JSON.stringify([await products(c), await fils(c), await runs(c)])).toBe(before);
  });

  it('every piece has preparation 0 and no colour times; every print is a print of one row', async () => {
    expect(await rows(c, sql`select distinct prep_minutes from product`)).toEqual([{ prep_minutes: 0 }]);
    expect(await rows(c, sql`select count(*)::int as n from product_filament where minutes is not null`)).toEqual([{ n: 0 }]);
    expect(await rows(c, sql`select count(*)::int as n from print_run where plate_id is not null or part_slot is not null or unit_cost_cents is not null`)).toEqual([{ n: 0 }]);
    expect(await rows(c, sql`select count(*)::int as n from line_item where options is not null`)).toEqual([{ n: 0 }]);
    for (const t of ['print_plate', 'part_movement', 'product_option_group', 'product_option']) {
      expect(await rows(c, sql`select count(*)::int as n from ${sql.identifier(t)}`)).toEqual([{ n: 0 }]);
    }
  });

  it('refuses a negative preparation, a negative colour time and an unknown kind of part movement', async () => {
    await expect(c.db.execute(sql`update product set prep_minutes = -1`)).rejects.toThrow();
    await expect(c.db.execute(sql`update product_filament set minutes = -5`)).rejects.toThrow();
    await expect(c.db.execute(sql`update print_run set part_slot = -1`)).rejects.toThrow();
  });
});
