// Migration 0016 on old data (mejoras/ronda-11.md §5): apply 0000–0015, load the pieces of the mockup backup and ronda 10's options (a group
// with a supply option and one with a typed cost, a sale whose items chose them), then apply 0016. Every group asks for one without repeats,
// every option uses its supply (or nothing, with its typed cost) one unit, the options chosen get count 1, no item is an option of another,
// and nothing that was there changes.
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

function migrationsUpTo15() {
  const out = mkdtempSync(join(tmpdir(), 'mig15o-'));
  tmp.push(out);
  cpSync(DEFAULT_MIGRATIONS, out, { recursive: true });
  const path = join(out, 'meta', '_journal.json');
  const journal = JSON.parse(readFileSync(path, 'utf8')) as { entries: { tag: string }[] };
  journal.entries = journal.entries.filter((e) => e.tag < '0016');
  rmSync(join(out, '0016_option_products.sql'));
  writeFileSync(path, JSON.stringify(journal));
  return out;
}
const rows = async <T>(c: Connection, q: ReturnType<typeof sql>) => ((await c.db.execute(q)) as unknown as { rows: T[] }).rows;
const WS = '0190eeee-0000-7000-8000-00000000000c';
let n = 0;
const id = () => `0190eeee-0000-7000-8000-${(++n).toString(16).padStart(12, '0')}`;

const opt = { strap: id(), engraving: id() };

/** The pieces of the backup and ronda 10's options: a group with a supply option, one with a typed cost, a sale whose items chose them. */
async function seedRonda10(old: Connection) {
  const supply = id();
  await old.db.execute(sql`insert into supply (id, workspace_id, name, name_key, unit, cost_cents, minimum) values (${supply}, ${WS}, 'Correa negra', 'correa negra', 'pza', 400, 0)`);
  const channel = id();
  await old.db.execute(sql`insert into sales_channel (id, workspace_id, name, name_key, commission_pct, position) values (${channel}, ${WS}, 'Mostrador', 'mostrador', 0, 0)`);
  const sale = id();
  await old.db.execute(sql`insert into sale (id, workspace_id, "on", channel_id) values (${sale}, ${WS}, '2026-11-01', ${channel})`);
  for (const [i, p] of BACKUP.productos.entries()) {
    const pid = id();
    await old.db.execute(sql`insert into product (id, workspace_id, name, hours, mode, tracks_stock, price_cents) values (${pid}, ${WS}, ${p.nombre}, ${p.horas ?? 1}, 'value', true, 12000)`);
    await old.db.execute(sql`insert into stock_movement (id, workspace_id, product_id, "on", kind, qty) values (${id()}, ${WS}, ${pid}, '2026-11-01', 'print', 5)`);
    if (i > 0) continue;
    const g1 = id(), g2 = id();
    await old.db.execute(sql`insert into product_option_group (id, workspace_id, product_id, name, required, position) values (${g1}, ${WS}, ${pid}, 'Correa', true, 0), (${g2}, ${WS}, ${pid}, 'Grabado', false, 1)`);
    await old.db.execute(sql`insert into product_option (id, workspace_id, group_id, name, supply_id, price_delta_cents) values (${opt.strap}, ${WS}, ${g1}, 'Negra', ${supply}, 0)`);
    await old.db.execute(sql`insert into product_option (id, workspace_id, group_id, name, cost_cents, price_delta_cents) values (${opt.engraving}, ${WS}, ${g2}, 'Nombre', 150, 3000)`);
    const frozen = [
      { groupId: g1, group: 'Correa', optionId: opt.strap, name: 'Negra', hex: null, supplyId: supply, costCents: 400, priceDeltaCents: 0 },
      { groupId: g2, group: 'Grabado', optionId: opt.engraving, name: 'Nombre', hex: null, supplyId: null, costCents: 150, priceDeltaCents: 3000 },
    ];
    await old.db.execute(sql`insert into line_item (id, workspace_id, parent_kind, parent_id, kind, product_id, name, qty, price_cents, list_cents, cost_cents, options)
      values (${id()}, ${WS}, 'sale', ${sale}, 'piece', ${pid}, ${p.nombre}, 2, 15000, 15000, 1950.5, ${JSON.stringify(frozen)}::jsonb),
             (${id()}, ${WS}, 'sale', ${sale}, 'piece', ${pid}, ${p.nombre}, 1, 12000, 12000, 1400.5, null)`);
  }
}

describe('migration 0016 · options that are products', () => {
  let c: Connection;
  const snapshot = async (conn: Connection) => JSON.stringify([
    await rows(conn, sql`select id, name, hours::text, price_cents from product order by id`),
    await rows(conn, sql`select id, name, required, position from product_option_group order by id`),
    await rows(conn, sql`select id, name, supply_id, cost_cents, price_delta_cents from product_option order by id`),
    await rows(conn, sql`select id, qty, price_cents, list_cents, cost_cents::text from line_item order by id`),
    await rows(conn, sql`select id, product_id, kind, qty from stock_movement order by id`),
  ]);
  let before: string;

  beforeAll(async () => {
    const data = mkdtempSync(join(tmpdir(), 'mig16-'));
    tmp.push(data);
    const old = await connectPglite({ dataDir: data, migrationsFolder: migrationsUpTo15() });
    await old.db.execute(sql`insert into workspace (id, name) values (${WS}, 'Taller')`);
    await seedRonda10(old);
    before = await snapshot(old);
    await old.close();
    c = await connectPglite({ dataDir: data });
  }, 120_000);
  afterAll(() => c?.close());

  it('pieces, groups, options, items and movements are the same rows', async () => {
    expect(BACKUP.productos.length).toBeGreaterThan(0);
    expect(await snapshot(c)).toBe(before);
  });

  it('a group asks for one, without repeats; an option uses its supply, or nothing with its typed cost; one unit, its own filament', async () => {
    expect(await rows(c, sql`select distinct pick_count, allow_repeat from product_option_group`)).toEqual([{ pick_count: 1, allow_repeat: false }]);
    expect(await rows(c, sql`select name, kind, product_id, fil_key, units from product_option order by name`)).toEqual([
      { name: 'Negra', kind: 'supply', product_id: null, fil_key: '', units: 1 },
      { name: 'Nombre', kind: 'none', product_id: null, fil_key: '', units: 1 },
    ]);
  });

  it('the options chosen get count 1 and keep everything they had; no item is an option of another', async () => {
    const [it] = await rows<{ options: Record<string, unknown>[] }>(c, sql`select options from line_item where options is not null`);
    expect(it!.options.map((o) => [o.name, o.count, o.costCents, o.priceDeltaCents])).toEqual([['Negra', 1, 400, 0], ['Nombre', 1, 150, 3000]]);
    expect(await rows(c, sql`select count(*)::int as n from line_item where options is null`)).toEqual([{ n: 1 }]);
    expect(await rows(c, sql`select count(*)::int as n from line_item where option_of is not null`)).toEqual([{ n: 0 }]);
  });

  it('refuses a product option without its product, a count of 0 or 21, and an unknown kind', async () => {
    await expect(c.db.execute(sql`update product_option set kind = 'product' where id = ${opt.strap}`)).rejects.toThrow();
    await expect(c.db.execute(sql`update product_option set kind = 'otro' where id = ${opt.strap}`)).rejects.toThrow();
    await expect(c.db.execute(sql`update product_option set units = 0 where id = ${opt.strap}`)).rejects.toThrow();
    await expect(c.db.execute(sql`update product_option_group set pick_count = 21`)).rejects.toThrow();
    await expect(c.db.execute(sql`update product_option_group set pick_count = 0`)).rejects.toThrow();
    await c.db.execute(sql`update product_option_group set pick_count = 20`);
  });
});
