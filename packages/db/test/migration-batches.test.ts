// Migration 0009 on old data (mejoras/ronda-5.md §3): apply 0000–0008, load supplies, orders and sales of the mockup backup, apply 0009.
// It adds a nullable column, a table and a column with 0: no row changes, every supply stays "Piezas", no sale has supplies cost,
// and the new table accepts only positive quantities, one row per order and supply.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectPglite, DEFAULT_MIGRATIONS, type Connection } from '../src/connect';

interface Backup {
  insumos: { id: string; nombre: string; unidad: string; costo: number; minimo: number; nota: string }[];
  imovs: { id: string; ins: string; fecha: string; tipo: string; n: number; nota: string }[];
  pedidos: { id: string; folio: number; creado: string; entrega: string; estado: string; items: { prod: string; nombre: string; cant: number; precio: number; lista: number; costo: number }[] }[];
}
const BACKUP = JSON.parse(readFileSync(join(import.meta.dirname, '../../../reference/mockup-backup-v7.json'), 'utf8')) as Backup;
const tmp: string[] = [];
afterAll(() => { for (const d of tmp) rmSync(d, { recursive: true, force: true }); });

function migrationsUpTo8() {
  const out = mkdtempSync(join(tmpdir(), 'mig08b-'));
  tmp.push(out);
  cpSync(DEFAULT_MIGRATIONS, out, { recursive: true });
  const path = join(out, 'meta', '_journal.json');
  const journal = JSON.parse(readFileSync(path, 'utf8')) as { entries: { tag: string }[] };
  journal.entries = journal.entries.filter((e) => e.tag < '0009');
  rmSync(join(out, '0009_print_batches_order_supplies.sql'));
  writeFileSync(path, JSON.stringify(journal));
  return out;
}
const rows = async <T>(c: Connection, q: ReturnType<typeof sql>) => ((await c.db.execute(q)) as unknown as { rows: T[] }).rows;
const WS = '0190cccc-0000-7000-8000-00000000000c';
let n = 0;
const id = () => `0190cccc-0000-7000-8000-${(++n).toString(16).padStart(12, '0')}`;

describe('migration 0009 · print batches, order supplies, "Se usa en" and the adjustment reason', () => {
  let c: Connection;
  let before: string;
  const orderIds: string[] = [];
  const supplyIds: string[] = [];
  const snapshot = async (conn: Connection) => JSON.stringify({
    supply: await rows(conn, sql`select id, name, round(cost_cents)::int as cost_cents, minimum::text, deleted_at::text from supply order by id`),
    movement: await rows(conn, sql`select id, supply_id, kind, qty::text, note from supply_movement order by id`),
    items: await rows(conn, sql`select id, parent_id, qty, price_cents, cost_cents::text from line_item order by id`),
    sales: await rows(conn, sql`select id, "on"::text, channel_id from sale order by id`),
  });

  beforeAll(async () => {
    const data = mkdtempSync(join(tmpdir(), 'mig09-'));
    tmp.push(data);
    const old = await connectPglite({ dataDir: data, migrationsFolder: migrationsUpTo8() });
    await old.db.execute(sql`insert into workspace (id, name) values (${WS}, 'Negocio mockup')`);
    await old.db.execute(sql`insert into workspace_settings (workspace_id, kwh_price_cents, failure_pct, purge_pct, min_margin_pct, formula_margin_pct, business)
      values (${WS}, 300, 5, 5, 30, 50, '{}'::jsonb)`);
    const channel = id();
    await old.db.execute(sql`insert into sales_channel (id, workspace_id, name, name_key, commission_pct, position) values (${channel}, ${WS}, 'WhatsApp', 'whatsapp', 0, 0)`);
    const customer = id();
    await old.db.execute(sql`insert into customer (id, workspace_id, name, name_key, type, created_on) values (${customer}, ${WS}, 'Cliente', 'cliente', 'Persona', '2026-10-01')`);
    const bySupply = new Map<string, string>();
    for (const i of BACKUP.insumos) {
      const sid = id();
      bySupply.set(i.id, sid);
      supplyIds.push(sid);
      await old.db.execute(sql`insert into supply (id, workspace_id, name, name_key, unit, cost_cents, minimum, note) values (${sid}, ${WS}, ${i.nombre}, ${i.nombre.toLowerCase()}, ${i.unidad}, ${Math.round(i.costo * 100)}, ${i.minimo}, ${i.nota})`);
    }
    for (const m of BACKUP.imovs.filter((x) => bySupply.has(x.ins))) {
      await old.db.execute(sql`insert into supply_movement (id, workspace_id, supply_id, "on", kind, qty, note) values (${id()}, ${WS}, ${bySupply.get(m.ins)!}, ${m.fecha}, ${m.tipo === 'compra' ? 'purchase' : 'use'}, ${m.n}, ${m.nota})`);
    }
    for (const p of BACKUP.pedidos) {
      const oid = id();
      orderIds.push(oid);
      await old.db.execute(sql`insert into "order" (id, workspace_id, number, customer_id, status, channel_id, created_on, due_on) values (${oid}, ${WS}, ${p.folio}, ${customer}, ${p.estado === 'entregado' ? 'delivered' : 'quoted'}, ${channel}, ${p.creado}, ${p.entrega})`);
      for (const [k, it] of p.items.entries()) {
        await old.db.execute(sql`insert into line_item (id, workspace_id, parent_kind, parent_id, position, kind, name, qty, price_cents, list_cents, cost_cents)
          values (${id()}, ${WS}, 'order', ${oid}, ${k}, 'piece', ${it.nombre}, ${it.cant}, ${Math.round(it.precio * 100)}, ${Math.round(it.lista * 100)}, ${it.costo * 100})`);
      }
    }
    await old.db.execute(sql`insert into sale (id, workspace_id, "on", channel_id) values (${id()}, ${WS}, '2026-10-10', ${channel})`);
    before = await snapshot(old);
    await old.close();
    c = await connectPglite({ dataDir: data });
  }, 120_000);
  afterAll(() => c?.close());

  it('the mockup backup has supplies, orders and items to migrate', () => {
    expect(supplyIds.length).toBeGreaterThan(0);
    expect(orderIds.length).toBe(BACKUP.pedidos.length);
  });

  it('no row changes: supplies, movements, items and sales read the same as before', async () => {
    expect(await snapshot(c)).toBe(before);
  });

  it('new columns take their values: every supply is "Piezas", no movement has a reason, no item a batch, no sale supplies cost', async () => {
    expect(await rows(c, sql`select distinct used_in from supply`)).toEqual([{ used_in: 'piece' }]);
    expect(await rows(c, sql`select count(*)::int as n from supply_movement where reason is not null`)).toEqual([{ n: 0 }]);
    expect(await rows(c, sql`select count(*)::int as n from line_item where print_batches is not null`)).toEqual([{ n: 0 }]);
    expect(await rows(c, sql`select distinct order_supplies_cost_cents from sale`)).toEqual([{ order_supplies_cost_cents: 0 }]);
    expect(await rows(c, sql`select count(*)::int as n from order_supply`)).toEqual([{ n: 0 }]);
  });

  it('order_supply: positive quantities, one row per order and supply, supply and order of the same workspace', async () => {
    const insert = (order: string, supply: string, qty: number) => c.db.execute(sql`insert into order_supply (id, workspace_id, order_id, supply_id, quantity, unit_cost_cents) values (${id()}, ${WS}, ${order}, ${supply}, ${qty}, 3800)`);
    await insert(orderIds[0]!, supplyIds[0]!, 2.5);
    await expect(insert(orderIds[0]!, supplyIds[0]!, 1)).rejects.toThrow();
    await expect(insert(orderIds[0]!, supplyIds[1]!, 0)).rejects.toThrow();
    await expect(insert(orderIds[0]!, id(), 1)).rejects.toThrow();
    expect(await rows(c, sql`select quantity::text from order_supply`)).toEqual([{ quantity: '2.50' }]);
  });

  it('used_in only accepts piece or order', async () => {
    await expect(c.db.execute(sql`update supply set used_in = 'otro' where id = ${supplyIds[0]!}`)).rejects.toThrow();
    await c.db.execute(sql`update supply set used_in = 'order' where id = ${supplyIds[0]!}`);
    expect(await rows(c, sql`select used_in from supply where id = ${supplyIds[0]!}`)).toEqual([{ used_in: 'order' }]);
  });
});
