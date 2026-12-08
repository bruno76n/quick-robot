// Migration 0014 on old data (mejoras/ronda-10.md §3): apply 0000–0013, load the materials and the stock movements of the mockup backup,
// then apply 0014. Materials get their density by default, every movement stays in the piece's own filament ('') and Existencias gives
// the same pieces per piece as before; nothing else changes.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectPglite, DEFAULT_MIGRATIONS, type Connection } from '../src/connect';

interface Backup {
  cat: { materiales: string[] };
  productos: { id: string; nombre: string }[];
  pmovs: { id: string; prod: string; fecha: string; tipo: string; n: number; nota: string }[];
}
const BACKUP = JSON.parse(readFileSync(join(import.meta.dirname, '../../../reference/mockup-backup-v7.json'), 'utf8')) as Backup;
const tmp: string[] = [];
afterAll(() => { for (const d of tmp) rmSync(d, { recursive: true, force: true }); });

function migrationsUpTo13() {
  const out = mkdtempSync(join(tmpdir(), 'mig13f-'));
  tmp.push(out);
  cpSync(DEFAULT_MIGRATIONS, out, { recursive: true });
  const path = join(out, 'meta', '_journal.json');
  const journal = JSON.parse(readFileSync(path, 'utf8')) as { entries: { tag: string }[] };
  journal.entries = journal.entries.filter((e) => e.tag < '0014');
  rmSync(join(out, '0014_filament_overrides.sql'));
  writeFileSync(path, JSON.stringify(journal));
  return out;
}
const rows = async <T>(c: Connection, q: ReturnType<typeof sql>) => ((await c.db.execute(q)) as unknown as { rows: T[] }).rows;
const WS = '0190eeee-0000-7000-8000-00000000000a';
let n = 0;
const id = () => `0190eeee-0000-7000-8000-${(++n).toString(16).padStart(12, '0')}`;
const KIND: Record<string, string> = { impresion: 'print', inicial: 'initial', venta: 'sale', devolucion: 'return', entrega: 'delivery', ajuste: 'adjustment', pedido: 'order_print' };
const EXTRA = ['PCTG', 'Resina', 'PLAtino', 'PETG-CF', 'pc'];

describe('migration 0014 · filament of a print, an item and Existencias', () => {
  let c: Connection;
  let before: string;
  const levels = (conn: Connection) => rows<{ product_id: string; physical: string }>(conn, sql`select product_id, physical::text from stock_levels where workspace_id = ${WS} order by product_id`);
  const ledger = (conn: Connection) => rows(conn, sql`select id, product_id, "on"::text, kind, qty, note from stock_movement order by id`);
  let ledgerBefore: string;

  beforeAll(async () => {
    const data = mkdtempSync(join(tmpdir(), 'mig14-'));
    tmp.push(data);
    const old = await connectPglite({ dataDir: data, migrationsFolder: migrationsUpTo13() });
    await old.db.execute(sql`insert into workspace (id, name) values (${WS}, 'Taller')`);
    for (const name of [...BACKUP.cat.materiales, ...EXTRA]) {
      await old.db.execute(sql`insert into catalog_item (id, workspace_id, kind, name, name_key) values (${id()}, ${WS}, 'material', ${name}, ${name.toLowerCase()})`);
    }
    const ids = new Map<string, string>();
    for (const p of BACKUP.productos) {
      ids.set(p.id, id());
      await old.db.execute(sql`insert into product (id, workspace_id, name, hours, mode, tracks_stock) values (${ids.get(p.id)!}, ${WS}, ${p.nombre}, 1, 'value', true)`);
    }
    for (const m of BACKUP.pmovs) {
      if (!ids.has(m.prod)) continue;
      await old.db.execute(sql`insert into stock_movement (id, workspace_id, product_id, "on", kind, qty, note) values (${id()}, ${WS}, ${ids.get(m.prod)!}, ${m.fecha}, ${KIND[m.tipo] ?? 'adjustment'}, ${m.n}, ${m.nota})`);
    }
    before = JSON.stringify(await levels(old));
    ledgerBefore = JSON.stringify(await ledger(old));
    await old.close();
    c = await connectPglite({ dataDir: data });
  }, 120_000);
  afterAll(() => c?.close());

  it('the backup has movements to protect; the ledger is the same rows and every one is in the piece\'s own filament', async () => {
    expect(BACKUP.pmovs.length).toBeGreaterThan(0);
    expect(JSON.stringify(await ledger(c))).toBe(ledgerBefore);
    expect(await rows(c, sql`select distinct fil_key from stock_movement`)).toEqual([{ fil_key: '' }]);
  });

  it('Existencias gives the same pieces per piece, all in the piece\'s own filament', async () => {
    expect(JSON.stringify(await levels(c))).toBe(before);
    expect(await rows(c, sql`select distinct fil_key from stock_levels`)).toEqual([{ fil_key: '' }]);
  });

  it('materials get their density by default by name; others have none', async () => {
    const list = await rows<{ name: string; density: string | null }>(c, sql`select name, density::text from catalog_item where kind = 'material' order by name`);
    expect(Object.fromEntries(list.map((x) => [x.name, x.density]))).toEqual({
      ABS: '1.04', ASA: '1.07', Nylon: '1.14', PETG: '1.27', 'PETG-CF': '1.27', PLA: '1.24', 'PLA Silk': '1.24', 'PLA+': '1.24', 'TPU 95A': '1.21',
      PCTG: null, PLAtino: null, Resina: null, pc: '1.20',
    });
  });

  it('prints and items have no filament changed; a density out of range is refused', async () => {
    expect(await rows(c, sql`select count(*)::int as n from print_run where filament_overrides is not null`)).toEqual([{ n: 0 }]);
    expect(await rows(c, sql`select count(*)::int as n from line_item where filament_overrides is not null`)).toEqual([{ n: 0 }]);
    await expect(c.db.execute(sql`update catalog_item set density = 0.2 where kind = 'material'`)).rejects.toThrow();
  });
});
