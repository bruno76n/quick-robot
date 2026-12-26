// Migration 0017 on old data (mejoras/ronda-12.md §5): apply 0000–0016, load the pieces of the mockup backup with their Existencias (prints,
// a sale, an adjustment, a return) and ronda 10's plates, then apply 0017. It only adds: every movement keeps what it had with no cost
// (it reads at the piece's cost, as before), no shelf gets a fixed cost, and a costed movement or a fixed cost is accepted afterwards.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectPglite, DEFAULT_MIGRATIONS, type Connection } from '../src/connect';

interface Backup { productos: { id: string; nombre: string; horas?: number }[] }
const BACKUP = JSON.parse(readFileSync(join(import.meta.dirname, '../../../reference/mockup-backup-v7.json'), 'utf8')) as Backup;
const tmp: string[] = [];
afterAll(() => { for (const d of tmp) rmSync(d, { recursive: true, force: true }); });

function migrationsUpTo16() {
  const out = mkdtempSync(join(tmpdir(), 'mig16s-'));
  tmp.push(out);
  cpSync(DEFAULT_MIGRATIONS, out, { recursive: true });
  const path = join(out, 'meta', '_journal.json');
  const journal = JSON.parse(readFileSync(path, 'utf8')) as { entries: { tag: string }[] };
  journal.entries = journal.entries.filter((e) => e.tag < '0017');
  rmSync(join(out, '0017_stock_cost.sql'));
  writeFileSync(path, JSON.stringify(journal));
  return out;
}
const rows = async <T>(c: Connection, q: ReturnType<typeof sql>) => ((await c.db.execute(q)) as unknown as { rows: T[] }).rows;
const WS = '0190eeee-0000-7000-8000-00000000001c';
let n = 0;
const id = () => `0190eeee-0000-7000-8000-${(0x100 + ++n).toString(16).padStart(12, '0')}`;
let firstProduct = '';

/** The backup's pieces with Existencias: a print of 5, ronda 10's plate of 3 in another filament, a sale of 2, an adjustment and a return. */
async function seedOld(old: Connection) {
  const channel = id();
  await old.db.execute(sql`insert into sales_channel (id, workspace_id, name, name_key, commission_pct, position) values (${channel}, ${WS}, 'Mostrador', 'mostrador', 0, 0)`);
  const sale = id();
  await old.db.execute(sql`insert into sale (id, workspace_id, "on", channel_id) values (${sale}, ${WS}, '2026-11-01', ${channel})`);
  for (const [i, p] of BACKUP.productos.entries()) {
    const pid = id();
    if (i === 0) firstProduct = pid;
    await old.db.execute(sql`insert into product (id, workspace_id, name, hours, mode, tracks_stock, price_cents) values (${pid}, ${WS}, ${p.nombre}, ${p.horas ?? 1}, 'value', true, 12000)`);
    await old.db.execute(sql`insert into stock_movement (id, workspace_id, product_id, "on", kind, qty) values (${id()}, ${WS}, ${pid}, '2026-11-01', 'print', 5)`);
    if (i > 1) continue;
    // A ronda 10 plate row that kept its unit cost (without supplies): migration 0018 leaves its real cost empty.
    await old.db.execute(sql`insert into print_run (id, workspace_id, "on", product_id, qty, result, hours, reason, unit_cost_cents) values (${id()}, ${WS}, '2026-11-02', ${pid}, 3, 'ok', 1.5, 'stock', 512.5)`);
    await old.db.execute(sql`insert into stock_movement (id, workspace_id, product_id, "on", kind, qty, fil_key) values (${id()}, ${WS}, ${pid}, '2026-11-02', 'print', 3, ${`0:${id()}`})`);
    await old.db.execute(sql`insert into stock_movement (id, workspace_id, product_id, "on", kind, qty, ref_id) values (${id()}, ${WS}, ${pid}, '2026-11-03', 'sale', -2, ${sale})`);
    await old.db.execute(sql`insert into stock_movement (id, workspace_id, product_id, "on", kind, qty, note) values (${id()}, ${WS}, ${pid}, '2026-11-04', 'adjustment', -1, 'Conteo')`);
    await old.db.execute(sql`insert into stock_movement (id, workspace_id, product_id, "on", kind, qty, ref_id) values (${id()}, ${WS}, ${pid}, '2026-11-05', 'return', 1, ${sale})`);
  }
}

describe('migrations 0017, 0018 and 0019 · cost of Existencias', () => {
  let c: Connection;
  const snapshot = async (conn: Connection) => JSON.stringify([
    await rows(conn, sql`select id, name, hours::text, price_cents, tracks_stock from product order by id`),
    await rows(conn, sql`select id, product_id, fil_key, "on", kind, qty, note, ref_id, created_at from stock_movement order by id`),
    await rows(conn, sql`select product_id, fil_key, sum(qty)::int as physical from stock_movement group by product_id, fil_key order by product_id, fil_key`),
    await rows(conn, sql`select id, product_id, qty, unit_cost_cents::text from print_run order by id`),
  ]);
  let before: string;

  beforeAll(async () => {
    const data = mkdtempSync(join(tmpdir(), 'mig17-'));
    tmp.push(data);
    const old = await connectPglite({ dataDir: data, migrationsFolder: migrationsUpTo16() });
    await old.db.execute(sql`insert into workspace (id, name) values (${WS}, 'Taller')`);
    await seedOld(old);
    before = await snapshot(old);
    await old.close();
    c = await connectPglite({ dataDir: data });
  }, 120_000);
  afterAll(() => c?.close());

  it('pieces and every movement of Existencias are the same rows, with the same sums', async () => {
    expect(BACKUP.productos.length).toBeGreaterThan(0);
    expect(await snapshot(c)).toBe(before);
  });

  it('no movement has a cost and no shelf a fixed one: everything reads at the piece cost, as before', async () => {
    expect(await rows(c, sql`select count(*)::int as n from stock_movement where unit_cost_cents is not null`)).toEqual([{ n: 0 }]);
    expect(await rows(c, sql`select count(*)::int as n from stock_opening`)).toEqual([{ n: 0 }]);
  });

  it('0018: prints from before keep their unit cost and have no real cost, so «Última placa» ignores them; a negative one is refused', async () => {
    expect(await rows(c, sql`select count(*)::int as n, count(real_cost_cents)::int as real from print_run`)).toEqual([{ n: 2, real: 0 }]);
    await expect(c.db.execute(sql`update print_run set real_cost_cents = -1`)).rejects.toThrow();
  });

  it('0019: order items keep no cost of their pieces from Existencias (they deliver as before)', async () => {
    expect(await rows(c, sql`select count(*)::int as n from information_schema.columns where table_name = 'line_item' and column_name = 'stock_costs'`)).toEqual([{ n: 1 }]);
    expect(await rows(c, sql`select count(stock_costs)::int as n from line_item`)).toEqual([{ n: 0 }]);
  });

  it('afterwards takes a costed movement and one fixed cost per shelf, never a negative one', async () => {
    await c.db.execute(sql`insert into stock_movement (id, workspace_id, product_id, "on", kind, qty, unit_cost_cents) values (${id()}, ${WS}, ${firstProduct}, '2026-12-25', 'print', 20, 588.2505)`);
    expect(await rows(c, sql`select unit_cost_cents::text as u from stock_movement where unit_cost_cents is not null`)).toEqual([{ u: '588.2505' }]);
    await c.db.execute(sql`insert into stock_opening (id, workspace_id, product_id, cost_cents) values (${id()}, ${WS}, ${firstProduct}, 733)`);
    await expect(c.db.execute(sql`insert into stock_opening (id, workspace_id, product_id, cost_cents) values (${id()}, ${WS}, ${firstProduct}, 700)`)).rejects.toThrow();
    await expect(c.db.execute(sql`insert into stock_opening (id, workspace_id, product_id, fil_key, cost_cents) values (${id()}, ${WS}, ${firstProduct}, 'x', -1)`)).rejects.toThrow();
  });
});
