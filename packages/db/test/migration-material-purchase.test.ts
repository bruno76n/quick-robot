// Migration 0013 on old data (mejoras/ronda-9.md §3): apply 0000–0012, load the expenses of the mockup backup, then apply 0013.
// It adds the flag `is_material_purchase` and creates (or marks) the three categories of material once per workspace with a list of
// categories; no expense changes and nothing is deleted.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectPglite, DEFAULT_MIGRATIONS, type Connection } from '../src/connect';

interface Backup { gastos: { fecha: string; concepto: string; cat: string; monto: number; rec: boolean; fin: string }[] }
const BACKUP = JSON.parse(readFileSync(join(import.meta.dirname, '../../../reference/mockup-backup-v7.json'), 'utf8')) as Backup;
const tmp: string[] = [];
afterAll(() => { for (const d of tmp) rmSync(d, { recursive: true, force: true }); });

function migrationsUpTo12() {
  const out = mkdtempSync(join(tmpdir(), 'mig12e-'));
  tmp.push(out);
  cpSync(DEFAULT_MIGRATIONS, out, { recursive: true });
  const path = join(out, 'meta', '_journal.json');
  const journal = JSON.parse(readFileSync(path, 'utf8')) as { entries: { tag: string }[] };
  journal.entries = journal.entries.filter((e) => e.tag < '0013');
  rmSync(join(out, '0013_expense_material_purchase.sql'));
  writeFileSync(path, JSON.stringify(journal));
  return out;
}
const rows = async <T>(c: Connection, q: ReturnType<typeof sql>) => ((await c.db.execute(q)) as unknown as { rows: T[] }).rows;
const A = '0190dddd-0000-7000-8000-00000000000a';
const B = '0190dddd-0000-7000-8000-00000000000b';
const C = '0190dddd-0000-7000-8000-00000000000c';
let n = 0;
const id = () => `0190dddd-0000-7000-8000-${(++n).toString(16).padStart(12, '0')}`;
const CATEGORIES = ['Renta o espacio', 'Servicios', 'Mantenimiento y refacciones', 'Herramientas', 'Publicidad', 'Envíos', 'Sueldo propio', 'Otros'];

describe('migration 0013 · categories of material', () => {
  let c: Connection;
  let expensesBefore: string;
  const expenses = (conn: Connection) => rows(conn, sql`select id, workspace_id, "on"::text, concept, category, amount_cents, recurring, ends_on::text from expense order by id`);

  beforeAll(async () => {
    const data = mkdtempSync(join(tmpdir(), 'mig13-'));
    tmp.push(data);
    const old = await connectPglite({ dataDir: data, migrationsFolder: migrationsUpTo12() });
    for (const [ws, name] of [[A, 'Taller con lista'], [B, 'Taller que ya tenía la categoría'], [C, 'Taller sin lista']] as const) {
      await old.db.execute(sql`insert into workspace (id, name) values (${ws}, ${name})`);
    }
    const list = (ws: string, names: readonly string[]) => names.map((name, i) => old.db.execute(sql`insert into catalog_item (id, workspace_id, kind, name, name_key, created_at) values (${id()}, ${ws}, 'expense_category', ${name}, ${name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()}, now() - interval '1 hour' + ${i} * interval '1 second')`));
    await Promise.all(list(A, CATEGORIES));
    await Promise.all(list(B, [...CATEGORIES.slice(0, 7), 'Compra de filamento', 'Otros']));
    for (const [ws, rec] of [[A, 0], [B, 0]] as const) {
      for (const g of BACKUP.gastos) {
        await old.db.execute(sql`insert into expense (id, workspace_id, "on", concept, category, amount_cents, recurring, ends_on) values (${id()}, ${ws}, ${g.fecha}, ${g.concepto}, ${g.cat}, ${Math.round(g.monto * 100) + rec}, ${g.rec}, ${g.fin || null})`);
      }
    }
    // A loose expense already written with the name of a material category: it keeps its text and its amount.
    await old.db.execute(sql`insert into expense (id, workspace_id, "on", concept, category, amount_cents) values (${id()}, ${B}, '2026-11-01', 'Rollo PLA', 'Compra de filamento', 30000)`);
    expensesBefore = JSON.stringify(await expenses(old));
    await old.close();
    c = await connectPglite({ dataDir: data });
  }, 120_000);
  afterAll(() => c?.close());

  it('the mockup backup has expenses to protect and no expense changes (same rows, same categories)', async () => {
    expect(BACKUP.gastos.length).toBeGreaterThan(0);
    expect(JSON.stringify(await expenses(c))).toBe(expensesBefore);
  });

  it('a workspace with a list of categories gets the three of material, once, marked and dated just before «Otros»', async () => {
    const list = await rows<{ name: string; is_material_purchase: boolean }>(c, sql`select name, is_material_purchase from catalog_item where workspace_id = ${A} and kind = 'expense_category' order by created_at, id`);
    expect(list.map((x) => x.name)).toEqual([...CATEGORIES.slice(0, 7), 'Compra de filamento', 'Compra de insumos', 'Compra de equipo', 'Otros']);
    expect(list.filter((x) => x.is_material_purchase).map((x) => x.name)).toEqual(['Compra de filamento', 'Compra de insumos', 'Compra de equipo']);
  });

  it('a category that already had the name is only marked: one row, its spelling kept, the others created', async () => {
    const list = await rows<{ name: string; is_material_purchase: boolean }>(c, sql`select name, is_material_purchase from catalog_item where workspace_id = ${B} and kind = 'expense_category' and name_key like 'compra de %' order by name_key`);
    expect(list).toEqual([{ name: 'Compra de equipo', is_material_purchase: true }, { name: 'Compra de filamento', is_material_purchase: true }, { name: 'Compra de insumos', is_material_purchase: true }]);
    expect(await rows(c, sql`select count(*)::int as n from catalog_item where workspace_id = ${B} and kind = 'expense_category'`)).toEqual([{ n: 11 }]);
  });

  it('the other categories stay unmarked and a workspace without a list gets nothing', async () => {
    expect(await rows(c, sql`select count(*)::int as n from catalog_item where kind = 'expense_category' and is_material_purchase and name_key not like 'compra de %'`)).toEqual([{ n: 0 }]);
    expect(await rows(c, sql`select count(*)::int as n from catalog_item where workspace_id = ${C}`)).toEqual([{ n: 0 }]);
  });

  it('the flag is not null and starts false for every other kind of catalog entry', async () => {
    await c.db.execute(sql`insert into catalog_item (id, workspace_id, kind, name, name_key) values (${id()}, ${A}, 'material', 'ABS', 'abs')`);
    expect(await rows(c, sql`select is_material_purchase from catalog_item where name_key = 'abs'`)).toEqual([{ is_material_purchase: false }]);
  });
});
