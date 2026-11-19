// Migration 0010 on old data (mejoras/ronda-6.md §3): apply 0000–0009, load orders and sales of the mockup backup and a print run, apply 0010.
// It adds a nullable column and two columns with 0: no row changes, no print has a loss, no sale has failure numbers.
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

function migrationsUpTo9() {
  const out = mkdtempSync(join(tmpdir(), 'mig09c-'));
  tmp.push(out);
  cpSync(DEFAULT_MIGRATIONS, out, { recursive: true });
  const path = join(out, 'meta', '_journal.json');
  const journal = JSON.parse(readFileSync(path, 'utf8')) as { entries: { tag: string }[] };
  journal.entries = journal.entries.filter((e) => e.tag < '0010');
  rmSync(join(out, '0010_print_run_failures.sql'));
  writeFileSync(path, JSON.stringify(journal));
  return out;
}
const rows = async <T>(c: Connection, q: ReturnType<typeof sql>) => ((await c.db.execute(q)) as unknown as { rows: T[] }).rows;
const WS = '0190cccc-0000-7000-8000-00000000000c';
let n = 0;
const id = () => `0190cccc-0000-7000-8000-${(++n).toString(16).padStart(12, '0')}`;

describe('migration 0010 · print failures', () => {
  let c: Connection;
  let before: string;
  let runId = '';
  let orderId = '';
  const snapshot = async (conn: Connection) => JSON.stringify({
    orders: await rows(conn, sql`select id, number, status, customer_id from "order" order by id`),
    items: await rows(conn, sql`select id, parent_id, qty, price_cents, cost_cents::text from line_item order by id`),
    sales: await rows(conn, sql`select id, "on"::text, channel_id, order_supplies_cost_cents from sale order by id`),
    runs: await rows(conn, sql`select id, "on"::text, qty, result, hours::text, reason, order_id from print_run order by id`),
  });

  beforeAll(async () => {
    const data = mkdtempSync(join(tmpdir(), 'mig10-'));
    tmp.push(data);
    const old = await connectPglite({ dataDir: data, migrationsFolder: migrationsUpTo9() });
    await old.db.execute(sql`insert into workspace (id, name) values (${WS}, 'Negocio mockup')`);
    await old.db.execute(sql`insert into workspace_settings (workspace_id, kwh_price_cents, failure_pct, purge_pct, min_margin_pct, formula_margin_pct, business)
      values (${WS}, 300, 5, 5, 30, 50, '{}'::jsonb)`);
    const channel = id();
    await old.db.execute(sql`insert into sales_channel (id, workspace_id, name, name_key, commission_pct, position) values (${channel}, ${WS}, 'WhatsApp', 'whatsapp', 0, 0)`);
    const customer = id();
    await old.db.execute(sql`insert into customer (id, workspace_id, name, name_key, type, created_on) values (${customer}, ${WS}, 'Cliente', 'cliente', 'Persona', '2026-10-01')`);
    for (const p of BACKUP.pedidos) {
      const oid = id();
      orderId ||= oid;
      await old.db.execute(sql`insert into "order" (id, workspace_id, number, customer_id, status, channel_id, created_on, due_on) values (${oid}, ${WS}, ${p.folio}, ${customer}, ${p.estado === 'entregado' ? 'delivered' : 'quoted'}, ${channel}, ${p.creado}, ${p.entrega})`);
      for (const [k, it] of p.items.entries()) {
        await old.db.execute(sql`insert into line_item (id, workspace_id, parent_kind, parent_id, position, kind, name, qty, price_cents, list_cents, cost_cents)
          values (${id()}, ${WS}, 'order', ${oid}, ${k}, 'piece', ${it.nombre}, ${it.cant}, ${Math.round(it.precio * 100)}, ${Math.round(it.lista * 100)}, ${it.costo * 100})`);
      }
    }
    await old.db.execute(sql`insert into sale (id, workspace_id, "on", channel_id) values (${id()}, ${WS}, '2026-10-10', ${channel})`);
    runId = id();
    await old.db.execute(sql`insert into print_run (id, workspace_id, "on", qty, result, hours, reason) values (${runId}, ${WS}, '2026-10-11', 1, 'fail', 2.5, 'order')`);
    before = await snapshot(old);
    await old.close();
    c = await connectPglite({ dataDir: data });
  }, 120_000);
  afterAll(() => c?.close());

  it('no row changes: orders, items, sales and prints read the same as before', async () => {
    expect(BACKUP.pedidos.length).toBeGreaterThan(0);
    expect(await snapshot(c)).toBe(before);
  });

  it('new columns take their values: no print has a loss, no sale has failure numbers', async () => {
    expect(await rows(c, sql`select count(*)::int as n from print_run where loss_cents is not null`)).toEqual([{ n: 0 }]);
    expect(await rows(c, sql`select distinct failure_reserve_cents, failure_cost_cents from sale`)).toEqual([{ failure_reserve_cents: 0, failure_cost_cents: 0 }]);
  });

  it('a print can be charged to an order of its own business, with a loss ≥ 0 only', async () => {
    await c.db.execute(sql`update print_run set order_id = ${orderId}, loss_cents = 1707 where id = ${runId}`);
    expect(await rows(c, sql`select order_id, loss_cents from print_run where id = ${runId}`)).toEqual([{ order_id: orderId, loss_cents: 1707 }]);
    await expect(c.db.execute(sql`update print_run set loss_cents = -1 where id = ${runId}`)).rejects.toThrow();
    await expect(c.db.execute(sql`update print_run set order_id = ${id()} where id = ${runId}`)).rejects.toThrow();
  });
});
