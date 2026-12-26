// Registrar placa (ronda 10 §2.3–2.5): everything printed together in one printer, split with core; parts that wait and their joining.
import { BusinessError, type DiscardPartsInput, type PlateInput, type Warning } from '@app/contract';
import {
  assembledPieceCost, assembleParts, costProduct, failureCost, filKeyOf, partMinutes, perPieceFromColours, printRunEffects, remainingLots, splitFailed, splitPlate,
  type FilamentOverride, type PartLot, type PlateRowInput,
} from '@app/core';
import {
  addPrinterHours, getFile, getLineItem, getOrder, getPrinter, getProduct, insertPartMovements, insertPrintPlate, insertPrintRun, insertPrintRunFilaments,
  listOrders, listPartMovements, listProducts, transaction, updateProduct,
  type Ctx, type Executor, type PartMovementRow, type ProductFull,
} from '@app/db';
import type { Deps } from '../../deps';
import { notFound } from '../../http';
import { asPrinted, type CostingContext, displayNames, loadCostingContext, supplyIdsOf } from '../../views/costing';
import { writeStock } from '../../views/stock-cost';
import { saveVariantIn, variantInputOf } from '../products';
import { ACTIVE, overridesOf } from './common';
import { deductFilament, shortfall, useSupplies } from './material';

const r2 = (n: number) => Math.round(n * 100) / 100;
const bad = (path: string): never => { throw new BusinessError('VALIDATION_ERROR', { fields: [{ path, rule: 'invalid' }] }); };

interface Row {
  p: ProductFull; printed: ProductFull; overrides: FilamentOverride[] | null; slot: number | null; qty: number; failed: number;
  reason: 'stock' | 'order' | 'test'; orderId: string | null; orderItemId: string | null; split: PlateRowInput;
}

/** The order item a row is printed for: it must be of an open order and print that piece (alone or in its set). */
async function orderItemOf(tx: Executor, ctx: Ctx, itemId: string, productId: string) {
  const it = await getLineItem(tx, ctx, itemId);
  if (!it || it.parentKind !== 'order') throw notFound('lineItem');
  const o = await getOrder(tx, ctx, it.parentId, { forUpdate: true });
  if (!o) throw notFound('order');
  if (!ACTIVE.includes(o.status as never)) throw new BusinessError('ORDER_NOT_ACTIVE', { status: o.status });
  const pieces = it.kind === 'piece' ? [it.productId] : (it.parts ?? []).map((x) => x.productId);
  if (!pieces.includes(productId)) throw notFound('lineItem');
  return { item: it, order: o };
}

/** Each row as core splits it: its piece (or its variant), its filaments as printed, time and grams of one piece or of its part. */
async function resolveRows(deps: Deps, tx: Executor, ctx: Ctx, input: PlateInput, c: CostingContext): Promise<Row[]> {
  const out: Row[] = [];
  for (const [i, r] of input.rows.entries()) {
    let p = await getProduct(tx, ctx, r.productId);
    if (!p) throw notFound('product');
    if (r.partSlot !== undefined && (p.filaments.length < 2 || r.partSlot >= p.filaments.length)) bad(`rows[${i}].partSlot`);
    const link = r.orderItemId ? await orderItemOf(tx, ctx, r.orderItemId, p.id) : null;
    // A row for an order takes the item's filament unless it is changed right there (ronda 10 §4.5).
    const asked = r.filamentOverrides ?? (link?.item.kind === 'piece' && link.item.filamentOverrides?.length ? link.item.filamentOverrides : undefined);
    let overrides = overridesOf(p, asked, c, `rows[${i}].filamentOverrides`);
    if (r.saveAsVariant) {
      if (!overrides) bad(`rows[${i}].saveAsVariant`);
      const { id } = await saveVariantIn(deps, tx, ctx, p.id, variantInputOf(p, asPrinted(p, overrides).filaments, r.saveAsVariant.label));
      p = (await getProduct(tx, ctx, id))!;
      overrides = null;
    }
    const printed = asPrinted(p, overrides);
    // With every colour timed, the exact sum (the stored hours keep two decimals); otherwise the time per piece.
    const perPiece = perPieceFromColours(p.filaments, p.hours * 60);
    const slot = r.partSlot ?? null;
    const grams: Record<string, number> = {};
    const fils = slot === null ? printed.filaments : [printed.filaments[slot]!];
    for (const f of fils) grams[f.filamentId] = (grams[f.filamentId] ?? 0) + f.grams;
    const minutes = slot === null ? perPiece : partMinutes(p.filaments, perPiece)[slot]!;
    out.push({
      p, printed, overrides, slot, qty: r.qty, failed: r.failedQty ?? 0, reason: r.reason, orderId: link?.order.id ?? null, orderItemId: link?.item.id ?? null,
      split: { qty: r.qty, minutes, prepMinutes: p.prepMinutes, grams },
    });
  }
  return out;
}

/**
 * Real cost of one piece (or one part: material, power and machine only) with the time and grams that fell to it. It is the cost a piece
 * enters Existencias with (ronda 12 §2); a print of one row uses it too (`logPrintRun`). A null printer is the average one.
 */
export function realUnitCost(p: Pick<ProductFull, 'extrasCents' | 'supplies'>, slot: number | null, c: CostingContext, printerId: string | null, share: { minutes: number; grams: Record<string, number> }, qty: number) {
  const printer = printerId ? c.printers.get(printerId) ?? null : null;
  const filaments = Object.entries(share.grams).map(([fid, g]) => ({ grams: g / qty, costPerGram: c.filamentCost.get(fid) ?? 0 }));
  const hours = share.minutes / qty / 60;
  if (slot !== null) {
    const b = costProduct({ hours, extras: 0, printer, filaments, supplies: [] }, c.allPrinters, c.settings);
    return b.M + b.L + b.Q;
  }
  return costProduct({
    hours, extras: p.extrasCents / 100, printer, filaments, supplies: p.supplies.map((s) => ({ qty: s.qty, unitCost: c.supplyCost.get(s.supplyId) ?? 0 })),
  }, c.allPrinters, c.settings).total;
}
const unitCost = (row: Row, c: CostingContext, printerId: string, share: { minutes: number; grams: Record<string, number> }, qty: number) => realUnitCost(row.p, row.slot, c, printerId, share, qty);

const lotsOf = (moves: readonly PartMovementRow[], orderItemId: string | null): PartLot[] => remainingLots(
  moves.filter((m) => (m.orderItemId ?? null) === orderItemId).map((m, seq) => ({ slot: m.slot, filamentId: m.filamentId, qty: m.qty, unitCost: m.unitCostCents / 100, on: m.on, ref: m.refId ?? '', seq })),
);

/**
 * When every part of a piece waits for the same place, the complete pieces (the minimum) join: oldest parts first, cost = their sum
 * plus what the piece adds once (extras, supplies). In Existencias they go to the shelf of their filaments; for an order they count as printed.
 */
async function joinParts(deps: Deps, tx: Executor, ctx: Ctx, c: CostingContext, p: ProductFull, dest: { orderId: string | null; orderItemId: string | null; tracks: boolean }, on: string) {
  const asm = assembleParts(p.filaments.length, lotsOf(await listPartMovements(tx, ctx, { productId: p.id }), dest.orderItemId));
  if (!asm.complete) return 0;
  const ref = deps.ids.next();
  await insertPartMovements(tx, ctx, asm.taken.map((t) => ({
    id: deps.ids.next(), productId: p.id, slot: t.slot, filamentId: t.filamentId, orderId: dest.orderId, orderItemId: dest.orderItemId, on, kind: 'assemble', qty: -t.qty,
    unitCostCents: Math.round((t.cost / t.qty) * 10000) / 100, refId: ref,
  })));
  const note = `${asm.complete} × ${p.name}`;
  if (!dest.orderItemId && dest.tracks) {
    // Each complete piece enters with the sum of its parts plus what the piece adds once, with the failures reserve (ronda 12 §2).
    const once = p.extrasCents / 100 + p.supplies.reduce((a, x) => a + x.qty * (c.supplyCost.get(x.supplyId) ?? 0), 0);
    const byKey = new Map<string, { n: number; cost: number }>();
    for (const piece of asm.pieces) {
      const key = filKeyOf(piece.filaments.filter((f) => f.filamentId !== p.filaments[f.slot]?.filamentId));
      const k = byKey.get(key) ?? { n: 0, cost: 0 };
      byKey.set(key, { n: k.n + 1, cost: k.cost + assembledPieceCost([piece.cost], once, c.settings.failurePct) });
    }
    await writeStock(tx, ctx, [...byKey].map(([filKey, k]) => ({ id: deps.ids.next(), productId: p.id, filKey, on, kind: 'print', qty: k.n, note: 'Piezas completas de partes', refId: ref, unitCost: k.cost / k.n })), () => deps.ids.next());
  }
  const fx = printRunEffects({ result: 'ok', reason: dest.orderItemId ? 'order' : 'stock', qty: asm.complete, tracksStock: dest.tracks }, p.supplies.map((s) => ({ supplyId: s.supplyId, qty: s.qty })));
  await useSupplies(tx, ctx, fx.supplyUse, { on, note, refId: ref, nextId: () => deps.ids.next() });
  return asm.complete;
}

/**
 * One run of a row (its good pieces, or its failed ones): filament out of the chosen spool first, and its effects. A complete piece does what a
 * print of today does; a good part waits for the others with its cost (ronda 10 §2.5).
 */
async function writeRun(
  deps: Deps, tx: Executor, ctx: Ctx, c: CostingContext, input: PlateInput, plateId: string, row: Row, result: 'ok' | 'fail', part: { minutes: number; grams: Record<string, number>; qty: number },
) {
  const id = deps.ids.next();
  const hours = r2(part.minutes / 60);
  const lossCents = result === 'fail'
    ? Math.round(failureCost({ hours, printer: c.printers.get(input.printerId) ?? null, filaments: Object.entries(part.grams).map(([fid, g]) => ({ grams: g, costPerGram: c.filamentCost.get(fid) ?? 0 })) }, c.allPrinters, c.settings).total * 100)
    : null;
  const unitCostCents = Math.round(unitCost(row, c, input.printerId, part, part.qty) * 1000000) / 10000;
  await insertPrintRun(tx, ctx, {
    id, on: input.on, productId: row.p.id, qty: part.qty, printerId: input.printerId, result, hours, reason: row.reason, text: '',
    orderId: result === 'fail' ? row.orderId : null, photoFileId: input.photoFileId ?? null, lossCents, kind: null, plateId,
    partSlot: row.slot, unitCostCents, realCostCents: result === 'ok' && row.reason !== 'test' ? unitCostCents : null, ...(row.overrides ? { filamentOverrides: row.overrides } : {}),
  });
  const grams = Object.entries(part.grams).filter(([, g]) => g > 0);
  await insertPrintRunFilaments(tx, ctx, grams.map(([filamentId, g]) => ({ id: deps.ids.next(), printRunId: id, filamentId, grams: Math.round(g * 10) / 10 })));
  const note = `${part.qty} × ${row.p.name}`;
  const starts = Object.fromEntries(grams.flatMap(([fid, g]) => {
    const s = input.spools?.find((x) => x.filamentId === fid);
    return s ? [[fid, [{ spoolId: s.spoolId, grams: g }]]] : [];
  }));
  await deductFilament(tx, ctx, Object.fromEntries(grams), { on: input.on, note, refId: id, nextId: () => deps.ids.next(), starts });
  if (result !== 'ok') return { id, hours };
  if (row.slot === null) {
    const startsTracking = !row.p.tracksStock && row.reason === 'stock';
    if (startsTracking) await updateProduct(tx, ctx, row.p.id, { tracksStock: true });
    const fx = printRunEffects({ result: 'ok', reason: row.reason, qty: part.qty, tracksStock: row.p.tracksStock || startsTracking }, row.p.supplies.map((s) => ({ supplyId: s.supplyId, qty: s.qty })));
    if (fx.stockQty) await writeStock(tx, ctx, [{ id: deps.ids.next(), productId: row.p.id, filKey: filKeyOf(row.overrides), on: input.on, kind: 'print', qty: fx.stockQty, note: 'Impresión para existencias', refId: id, unitCost: unitCostCents / 100 }], () => deps.ids.next());
    await useSupplies(tx, ctx, fx.supplyUse, { on: input.on, note, refId: id, nextId: () => deps.ids.next() });
  } else if (row.reason !== 'test') {
    await insertPartMovements(tx, ctx, [{
      id: deps.ids.next(), productId: row.p.id, slot: row.slot, filamentId: row.printed.filaments[row.slot]!.filamentId, orderId: row.orderId, orderItemId: row.orderItemId,
      on: input.on, kind: 'print', qty: part.qty, unitCostCents, refId: id,
    }]);
  }
  return { id, hours };
}

/** logPlate · POST /print-plates: one plate, one transaction (ronda 10 §6). */
export async function logPlate(deps: Deps, ctx: Ctx, input: PlateInput) {
  return transaction(deps.db, async (tx) => {
    if (!(await getPrinter(tx, ctx, input.printerId))) throw notFound('printer');
    if (input.photoFileId && !(await getFile(tx, ctx, input.photoFileId))) throw notFound('file');
    const c0 = await loadCostingContext(tx, ctx);
    for (const g of input.real?.grams ?? []) if (!c0.filaments.has(g.filamentId)) throw notFound('filament');
    for (const s of input.spools ?? []) if (!c0.filaments.has(s.filamentId)) throw notFound('filament');
    const rows = await resolveRows(deps, tx, ctx, input, c0);
    // The supplies of the pieces too: a complete piece (or one joined from parts) enters Existencias with them (ronda 12 §2).
    const c = await loadCostingContext(tx, ctx, supplyIdsOf(rows.map((r) => r.p)));
    const realGrams = input.real?.grams?.length ? Object.fromEntries(input.real.grams.map((g) => [g.filamentId, g.grams])) : null;
    const split = splitPlate(rows.map((r) => r.split), { minutes: input.real?.minutes ?? null, grams: realGrams });
    const all: Record<string, number> = {};
    for (const r of split.rows) for (const [fid, g] of Object.entries(r.grams)) all[fid] = (all[fid] ?? 0) + g;
    const warn = await shortfall(tx, ctx, all);
    const anyFailed = rows.some((r) => r.failed > 0);
    const plate = await insertPrintPlate(tx, ctx, {
      id: deps.ids.next(), printerId: input.printerId, on: input.on, realMinutes: input.real?.minutes ?? null, realGrams, result: anyFailed ? 'fail' : 'ok',
    });
    const runs: string[] = [];
    let hours = 0;
    const joins = new Map<string, { p: ProductFull; orderId: string | null; orderItemId: string | null }>();
    for (const [i, row] of rows.entries()) {
      const share = split.rows[i]!;
      const parts = row.failed > 0 ? splitFailed(share, row.qty, row.failed) : { ok: { ...share, qty: row.qty }, fail: { minutes: 0, grams: {}, qty: 0 } };
      for (const [result, part] of [['ok', parts.ok], ['fail', parts.fail]] as const) {
        if (part.qty <= 0) continue;
        const run = await writeRun(deps, tx, ctx, c, input, plate.id, row, result, part);
        hours += run.hours;
        runs.push(run.id);
        if (result === 'ok' && row.slot !== null && row.reason !== 'test') joins.set(`${row.p.id}|${row.orderItemId ?? ''}`, { p: row.p, orderId: row.orderId, orderItemId: row.orderItemId });
      }
    }
    const joined: { productId: string; orderItemId: string | null; pieces: number }[] = [];
    for (const j of joins.values()) {
      const tracks = j.orderItemId ? j.p.tracksStock : true;
      if (!j.orderItemId && !j.p.tracksStock) await updateProduct(tx, ctx, j.p.id, { tracksStock: true });
      const n = await joinParts(deps, tx, ctx, c, j.p, { orderId: j.orderId, orderItemId: j.orderItemId, tracks }, input.on);
      if (n) joined.push({ productId: j.p.id, orderItemId: j.orderItemId, pieces: n });
    }
    if (hours > 0) await addPrinterHours(tx, ctx, input.printerId, r2(hours));
    const warnings: Warning[] = warn ? [warn] : [];
    return {
      data: {
        id: plate.id, runIds: runs, joined, prepMinutes: split.prep, computedMinutes: split.computed, totalMinutes: split.total,
        rows: split.rows.map((r, i) => {
          const q = Math.max(1, rows[i]!.qty);
          return { minutes: r.minutes, grams: r.grams, perPieceMinutes: r2(split.exact[i]!.minutes / q), perPieceGrams: Object.fromEntries(Object.entries(split.exact[i]!.grams).map(([f, g]) => [f, r2(g / q)])) };
        }),
      },
      warnings,
    };
  });
}

/** What waits in parts (Producción › En partes): per piece and destination, how many of each part. */
export async function listPartStock(_deps: Deps, ex: Executor, ctx: Ctx) {
  const moves = await listPartMovements(ex, ctx);
  if (!moves.length) return { items: [] };
  const products = await listProducts(ex, ctx, { withDeleted: true });
  const byId = new Map(products.map((p) => [p.id, p]));
  const names = displayNames(products);
  const groups = new Map<string, PartMovementRow[]>();
  for (const m of moves) { const k = `${m.productId}|${m.orderItemId ?? ''}`; groups.set(k, [...(groups.get(k) ?? []), m]); }
  const orderIds = [...new Set(moves.flatMap((m) => (m.orderId ? [m.orderId] : [])))];
  const folios = new Map((await listOrders(ex, ctx, { ids: orderIds })).map((o) => [o.id, o.number]));
  const items = [];
  for (const g of groups.values()) {
    const first = g[0]!;
    const p = byId.get(first.productId);
    if (!p) continue;
    const lots = lotsOf(g, first.orderItemId ?? null);
    if (!lots.length) continue;
    const slots = p.filaments.map((f, slot) => {
      const mine = lots.filter((l) => l.slot === slot);
      return { slot, filamentId: mine[0]?.filamentId ?? f.filamentId, waiting: mine.reduce((a, l) => a + l.qty, 0), since: mine[0]?.on ?? null };
    });
    items.push({ productId: p.id, name: names.get(p.id) ?? p.name, orderId: first.orderId, orderNumber: first.orderId ? folios.get(first.orderId) ?? null : null, orderItemId: first.orderItemId, slots });
  }
  return { items };
}

/** discardParts · POST /parts/discard: parts that wait are thrown away (a loss with their cost, ronda 10 §2.5). */
export async function discardParts(deps: Deps, ctx: Ctx, input: DiscardPartsInput) {
  return transaction(deps.db, async (tx) => {
    const p = await getProduct(tx, ctx, input.productId);
    if (!p) throw notFound('product');
    const itemId = input.orderItemId ?? null;
    const moves = (await listPartMovements(tx, ctx, { productId: p.id }));
    const lots = lotsOf(moves, itemId).filter((l) => l.slot === input.slot);
    const waiting = lots.reduce((a, l) => a + l.qty, 0);
    if (input.qty > waiting) throw new BusinessError('PARTS_NOT_WAITING', { waiting });
    const orderId = moves.find((m) => (m.orderItemId ?? null) === itemId)?.orderId ?? null;
    const ref = deps.ids.next();
    let need = input.qty;
    let lossCents = 0;
    const out = [];
    for (const l of lots) {
      if (need <= 0) break;
      const t = Math.min(l.qty, need);
      need -= t;
      lossCents += t * l.unitCost * 100;
      out.push({ id: deps.ids.next(), productId: p.id, slot: l.slot, filamentId: l.filamentId, orderId, orderItemId: itemId, on: input.on, kind: 'discard', qty: -t, unitCostCents: Math.round(l.unitCost * 10000) / 100, refId: ref });
    }
    await insertPartMovements(tx, ctx, out);
    // The loss is a print without a piece (ronda 7 §2.8): it shows where losses show and adds no filament or hours (already counted).
    await insertPrintRun(tx, ctx, {
      id: ref, on: input.on, productId: null, qty: 1, printerId: null, result: 'fail', hours: 0, reason: orderId ? 'order' : 'test', text: `${input.qty} × ${p.name}`,
      orderId, photoFileId: null, lossCents: Math.round(lossCents), kind: 'waste',
    });
    return { id: ref, discarded: input.qty, lossCents: Math.round(lossCents) };
  });
}
