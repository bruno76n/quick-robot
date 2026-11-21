// Migration 0011 on old data (mejoras/ronda-7.md §3): apply 0000–0010, load orders, sales, a supply with a purchase and a print run, apply 0011.
// It only adds tables and nullable columns and replaces the supply_levels view: no row changes and stock reads the same.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectPglite, DEFAULT_MIGRATIONS, type Connection } from '../src/connect';

interface Backup {
  pedidos: { id: string; folio: number; creado: string; entrega: string; estado: string; items: { prod: string; nombre: string; cant: number; precio: number; lista: number; costo: number }[] }[];
}
const BACKUP = JSON.parse(readFileSync(join(import.meta.dirname, '../../../reference/mockup-backup-v7.json'), 'utf8')) as Backup;
const tmp: string[] = [];
afterAll(() => { for (const d of tmp) rmSync(d, { recursive: true, force: true }); });

function migrationsUpTo10() {
  const out = mkdtempSync(join(tmpdir(), 'mig10c-'));
  tmp.push(out);
  cpSync(DEFAULT_MIGRATIONS, out, { recursive: true });
  const path = join(out, 'meta', '_journal.json');
  const journal = JSON.parse(readFileSync(path, 'utf8')) as { entries: { tag: string }[] };
  journal.entries = journal.entries.filter((e) => e.tag < '0011');
  rmSync(join(out, '0011_corrections_quotes.sql'));
  writeFileSync(path, JSON.stringify(journal));
  return out;
}
const rows = async <T>(c: Connection, q: ReturnType<typeof sql>) => ((await c.db.execute(q)) as unknown as { rows: T[] }).rows;
const WS = '0190cccc-0000-7000-8000-00000000000c';
let n = 0;
const id = () => `0190cccc-0000-7000-8000-${(++n).toString(16).padStart(12, '0')}`;

describe('migration 0011 · corrections and quotes', () => {
  let c: Connection;
  let before: string;
  let runId = '';
  let supplyId = '';
  let useId = '';
  let customerId = '';
  const snapshot = async (conn: Connection) => JSON.stringify({
    orders: await rows(conn, sql`select id, number, status, customer_id from "order" order by id`),
    items: await rows(conn, sql`select id, parent_id, qty, price_cents, cost_cents::text from line_item order by id`),
    sales: await rows(conn, sql`select id, "on"::text, channel_id, order_supplies_cost_cents from sale order by id`),
    runs: await rows(conn, sql`select id, "on"::text, qty, result, hours::text, reason, order_id from print_run order by id`),
    ledger: await rows(conn, sql`select id, supply_id, qty::text from supply_movement order by id`),
  });

  beforeAll(async () => {
    const data = mkdtempSync(join(tmpdir(), 'mig11-'));
    tmp.push(data);
    const old = await connectPglite({ dataDir: data, migrationsFolder: migrationsUpTo10() });
    await old.db.execute(sql`insert into workspace (id, name) values (${WS}, 'Negocio mockup')`);
    await old.db.execute(sql`insert into workspace_settings (workspace_id, kwh_price_cents, failure_pct, purge_pct, min_margin_pct, formula_margin_pct, business)
      values (${WS}, 300, 5, 5, 30, 50, '{}'::jsonb)`);
    const channel = id();
    await old.db.execute(sql`insert into sales_channel (id, workspace_id, name, name_key, commission_pct, position) values (${channel}, ${WS}, 'WhatsApp', 'whatsapp', 0, 0)`);
    const customer = id();
    customerId = customer;
    await old.db.execute(sql`insert into customer (id, workspace_id, name, name_key, type, created_on) values (${customer}, ${WS}, 'Cliente', 'cliente', 'Persona', '2026-10-01')`);
    for (const p of BACKUP.pedidos) {
      const oid = id();
      await old.db.execute(sql`insert into "order" (id, workspace_id, number, customer_id, status, channel_id, created_on, due_on) values (${oid}, ${WS}, ${p.folio}, ${customer}, ${p.estado === 'entregado' ? 'delivered' : 'quoted'}, ${channel}, ${p.creado}, ${p.entrega})`);
      for (const [k, it] of p.items.entries()) {
        await old.db.execute(sql`insert into line_item (id, workspace_id, parent_kind, parent_id, position, kind, name, qty, price_cents, list_cents, cost_cents)
          values (${id()}, ${WS}, 'order', ${oid}, ${k}, 'piece', ${it.nombre}, ${it.cant}, ${Math.round(it.precio * 100)}, ${Math.round(it.lista * 100)}, ${it.costo * 100})`);
      }
    }
    await old.db.execute(sql`insert into sale (id, workspace_id, "on", channel_id) values (${id()}, ${WS}, '2026-10-10', ${channel})`);
    supplyId = id();
    useId = id();
    await old.db.execute(sql`insert into supply (id, workspace_id, name, name_key, unit, cost_cents, minimum) values (${supplyId}, ${WS}, 'Llavero (paquete)', 'llavero paquete', 'pza', 44, 30)`);
    await old.db.execute(sql`insert into supply_movement (id, workspace_id, supply_id, "on", kind, qty) values (${id()}, ${WS}, ${supplyId}, '2026-10-01', 'purchase', 360)`);
    await old.db.execute(sql`insert into supply_movement (id, workspace_id, supply_id, "on", kind, qty, ref_id) values (${useId}, ${WS}, ${supplyId}, '2026-10-05', 'use', -70, ${id()})`);
    runId = id();
    await old.db.execute(sql`insert into print_run (id, workspace_id, "on", qty, result, hours, reason) values (${runId}, ${WS}, '2026-10-11', 1, 'fail', 2.5, 'order')`);
    before = await snapshot(old);
    await old.close();
    c = await connectPglite({ dataDir: data });
  }, 120_000);
  afterAll(() => c?.close());

  it('no row changes: orders, items, sales, prints and the supply ledger read the same as before', async () => {
    expect(BACKUP.pedidos.length).toBeGreaterThan(0);
    expect(await snapshot(c)).toBe(before);
  });

  it('stock reads the same through the new view, and a replaced entry stops counting', async () => {
    expect(await rows(c, sql`select stock::text from supply_levels where supply_id = ${supplyId}`)).toEqual([{ stock: '290.00' }]);
    const correction = id();
    await c.db.execute(sql`insert into correction (id, workspace_id, kind, created_by) values (${correction}, ${WS}, 'order_consumption', ${id()})`);
    await c.db.execute(sql`update supply_movement set superseded_by = ${correction} where id = ${useId}`);
    expect(await rows(c, sql`select stock::text from supply_levels where supply_id = ${supplyId}`)).toEqual([{ stock: '360.00' }]);
    await expect(c.db.execute(sql`update supply_movement set superseded_by = ${id()} where id = ${useId}`)).rejects.toThrow();
  });

  it('new columns start empty: nothing archived, no print kind', async () => {
    expect(await rows(c, sql`select count(*)::int as n from supply where archived_at is not null or split_from is not null`)).toEqual([{ n: 0 }]);
    expect(await rows(c, sql`select count(*)::int as n from print_run where kind is not null`)).toEqual([{ n: 0 }]);
    await expect(c.db.execute(sql`update print_run set kind = 'other' where id = ${runId}`)).rejects.toThrow();
    await c.db.execute(sql`update print_run set kind = 'test' where id = ${runId}`);
  });

  it('migration 0012 admits the correction kind recalc_consumption and still refuses unknown ones', async () => {
    await c.db.execute(sql`insert into correction (id, workspace_id, kind, created_by) values (${id()}, ${WS}, 'recalc_consumption', ${id()})`);
    await expect(c.db.execute(sql`insert into correction (id, workspace_id, kind, created_by) values (${id()}, ${WS}, 'magic', ${id()})`)).rejects.toThrow();
  });

  it('a quote belongs to its business: own customer and order only, numbers are unique per business', async () => {
    const q = id();
    await c.db.execute(sql`insert into quote (id, workspace_id, number, customer_id, status, valid_until, created_on) values (${q}, ${WS}, 1, ${customerId}, 'draft', '2026-12-01', '2026-11-21')`);
    await c.db.execute(sql`insert into quote_item (id, workspace_id, quote_id, name, quantity, price_cents) values (${id()}, ${WS}, ${q}, 'Pieza estimada', 2, 1500)`);
    await expect(c.db.execute(sql`insert into quote (id, workspace_id, number, status, valid_until, created_on) values (${id()}, ${WS}, 1, 'draft', '2026-12-01', '2026-11-21')`)).rejects.toThrow();
    await expect(c.db.execute(sql`insert into quote (id, workspace_id, number, customer_id, status, valid_until, created_on) values (${id()}, ${WS}, 2, ${id()}, 'draft', '2026-12-01', '2026-11-21')`)).rejects.toThrow();
    await expect(c.db.execute(sql`insert into quote (id, workspace_id, number, status, valid_until, created_on) values (${id()}, ${WS}, 3, 'won', '2026-12-01', '2026-11-21')`)).rejects.toThrow();
  });
});
