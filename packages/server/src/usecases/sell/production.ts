// Producción: print runs (docs/04 §8, docs/06 §9, docs/12 §8 › Producción y existencias).
import { BusinessError, type LinkPrintRunInput, type PrintRunInput, type Warning } from '@app/contract';
import { failureCost, filKeyOf, printRunEffects, printRunLock, remainingLots, stockKey } from '@app/core';
import {
  addPrinterHours, deleteLedgerRowsOfPrintRun, getOrder, listQueue, deletePrintRun as deleteRun, getFile, getPrinter, getProduct, getPrintRun, insertPrintRun, insertPrintRunFilaments,
  listAllFilaments, updatePrintRun, listOrders, listPrinters, listSpoolMovements, listPartMovements, listPrintRunFilaments, listPrintRuns, printRunTotals, listProducts, listSpools, stockMovementsByRef, transaction, updateProduct,
  type Ctx, type Executor,
} from '@app/db';
import type { Deps } from '../../deps';
import { notFound } from '../../http';
import { ACTIVE, loadStock, overridesOf } from './common';
import { asPrinted, loadCostingContext, supplyIdsOf } from '../../views/costing';
import { writeStock } from '../../views/stock-cost';
import { realUnitCost } from './plates';
import { saveVariantIn, variantInputOf } from '../products';
import { filamentLabels, slotsView } from './fil-view';
import { markReadyIn } from './orders';
import { dequeue } from './queue';
import { assertSpoolPicks, deductFilament, shortfall, useSupplies, type SpoolPicks } from './material';

/** One page of print runs; totals over the whole filter come from SQL (docs/15 §3). */
export async function printRunList(_deps: Deps, ex: Executor, ctx: Ctx, f: { reason?: string | undefined; page: number; pageSize: number; ids?: readonly string[] }) {
  const runs = await listPrintRuns(ex, ctx, { reason: f.reason, ids: f.ids, limit: f.pageSize, offset: (f.page - 1) * f.pageSize });
  const filRows = await listPrintRunFilaments(ex, ctx, runs.map((r) => r.id));
  const byRun = new Map<string, typeof filRows>();
  for (const x of filRows) byRun.set(x.printRunId, [...(byRun.get(x.printRunId) ?? []), x]);
  const products = new Map((await listProducts(ex, ctx, { withDeleted: true })).map((p) => [p.id, p.name]));
  const printers = new Map((await listPrinters(ex, ctx)).map((p) => [p.id, p.name]));
  const fils = new Map((await listAllFilaments(ex, ctx)).map((x) => [x.id, x]));
  // Prints in another filament show it per slot (ronda 10); without one, nothing is added.
  const changed = runs.some((r) => r.filamentOverrides?.length);
  const labels = changed ? await filamentLabels(ex, ctx) : new Map();
  const pieces = new Map(changed ? (await listProducts(ex, ctx, { withDeleted: true })).map((p) => [p.id, p]) : []);
  const orderIds = [...new Set(runs.map((r) => r.orderId).filter((x): x is string => !!x))];
  const orders = new Map((orderIds.length ? await listOrders(ex, ctx, { ids: orderIds }) : []).map((o) => [o.id, o.number]));
  const items = runs.map((r) => {
    const fs = byRun.get(r.id) ?? [];
    return {
      id: r.id, on: r.on, productId: r.productId, name: r.productId ? products.get(r.productId) ?? '' : r.text, text: r.text, qty: r.qty, printerId: r.printerId,
      printerName: r.printerId ? printers.get(r.printerId) ?? null : null, result: r.result, hours: r.hours, reason: r.reason, kind: r.kind, orderId: r.orderId, orderNumber: r.orderId ? orders.get(r.orderId) ?? null : null, lossCents: r.lossCents,
      photoUrl: r.photoFileId ? `/api/v1/files/${r.photoFileId}` : null, grams: Math.round(fs.reduce((a, x) => a + x.grams, 0) * 10) / 10,
      filaments: fs.map((x) => ({ filamentId: x.filamentId, name: fils.get(x.filamentId) ? `${fils.get(x.filamentId)!.material} ${fils.get(x.filamentId)!.color}` : '', hex: fils.get(x.filamentId)?.hex ?? '#c9c9d1', grams: x.grams })),
      ...(r.filamentOverrides?.length ? { filamentOverrides: r.filamentOverrides, slots: slotsView(pieces.get(r.productId ?? '')?.filaments ?? [], r.filamentOverrides, labels) } : {}),
      // Ronda 10 §2.3: a row of a plate, maybe one part of its piece (present only then).
      ...(r.plateId ? { plateId: r.plateId } : {}), ...(r.partSlot !== null && r.partSlot !== undefined ? { partSlot: r.partSlot } : {}),
    };
  });
  const t = await printRunTotals(ex, ctx, { reason: f.reason, ids: f.ids });
  const totals = { pieces: t.pieces, hours: Math.round(t.hours * 100) / 100, grams: Math.round(t.grams * 10) / 10, failed: t.failed };
  return { items, page: f.page, pageSize: f.pageSize, total: t.count, totals };
}

/**
 * Why a run cannot be undone (docs/04 §8): a good run for an order is history; a failed one only when the order it is charged to
 * was delivered (its excess is already in the sale), otherwise it can be undone like any failure.
 */
async function lockOf(ex: Executor, ctx: Ctx, r: { id: string; result: string; reason: string; orderId: string | null; productId: string | null; partSlot: number | null; qty: number }, piecesAdded: number, free: number) {
  // A part (ronda 10 §2.5) can be undone while all it printed still waits: once joined or thrown away, it is history.
  if (r.result === 'ok' && r.partSlot !== null && r.productId) {
    const moves = (await listPartMovements(ex, ctx, { productId: r.productId })).filter((m) => m.slot === r.partSlot);
    const mine = moves.find((m) => m.refId === r.id && m.kind === 'print');
    if (mine) {
      const left = remainingLots(moves.map((m, seq) => ({ slot: m.slot, filamentId: m.filamentId, qty: m.qty, unitCost: 0, on: m.on, ref: `${m.orderItemId ?? ''}|${m.refId ?? ''}`, seq })))
        .filter((l) => l.ref === `${mine.orderItemId ?? ''}|${r.id}`).reduce((a, l) => a + l.qty, 0);
      if (left < mine.qty) return { reason: 'pieces_unavailable' as const, pieces: mine.qty };
    }
    return null;
  }
  if (r.result === 'fail') {
    const o = r.orderId ? await getOrder(ex, ctx, r.orderId) : undefined;
    return o?.status === 'delivered' ? { reason: 'order_delivered' as const, pieces: 0 } : null;
  }
  return printRunLock({ reason: r.reason as 'stock' | 'order' | 'test', piecesAdded }, free);
}

/** An order a failed print can be charged to or released from: it must exist (404) and still be open (ORDER_NOT_ACTIVE). */
async function assertOpenOrder(ex: Executor, ctx: Ctx, orderId: string) {
  const o = await getOrder(ex, ctx, orderId, { forUpdate: true });
  if (!o) throw notFound('order');
  if (!ACTIVE.includes(o.status as never)) throw new BusinessError('ORDER_NOT_ACTIVE', { status: o.status });
}

export async function printRunDetail(deps: Deps, ex: Executor, ctx: Ctx, id: string) {
  const r = await getPrintRun(ex, ctx, id);
  if (!r) throw notFound('print_run');
  const view = (await printRunList(deps, ex, ctx, { page: 1, pageSize: 1, ids: [id] })).items[0]!;
  // What undoing it would do (mockup prodDlg): pieces it added, filament it gives back, or why it is locked.
  const piecesAdded = (await stockMovementsByRef(ex, ctx, id)).filter((m) => m.kind === 'print').reduce((a, m) => a + m.qty, 0);
  const free = r.productId ? (await loadStock(ex, ctx)).free(stockKey(r.productId, filKeyOf(r.filamentOverrides))) : 0;
  const lock = await lockOf(ex, ctx, r, piecesAdded, free);
  let returnGrams = 0;
  for (const f of view.filaments) returnGrams += (await listSpoolMovements(ex, ctx, f.filamentId)).filter((m) => m.refId === id).reduce((a, m) => a + Math.abs(m.grams), 0);
  return { ...view, piecesAdded, returnGrams: Math.round(returnGrams * 10) / 10, lock };
}

/** The piece a run is of, and its filaments if they are not its own; with «Guardar también como variante», the new variant (§2.7). */
async function printedPiece(deps: Deps, tx: Executor, ctx: Ctx, input: PrintRunInput) {
  const piece = input.productId ? await getProduct(tx, ctx, input.productId) : undefined;
  if (input.productId && !piece) throw notFound('product');
  if (!piece || !input.filamentOverrides?.length) return { p: piece, overrides: null };
  const overrides = overridesOf(piece, input.filamentOverrides, await loadCostingContext(tx, ctx));
  if (!input.saveAsVariant) return { p: piece, overrides };
  if (!overrides) throw new BusinessError('VALIDATION_ERROR', { fields: [{ path: 'saveAsVariant', rule: 'invalid' }] });
  const { id } = await saveVariantIn(deps, tx, ctx, piece.id, variantInputOf(piece, asPrinted(piece, overrides).filaments, input.saveAsVariant.label));
  return { p: await getProduct(tx, ctx, id), overrides: null };
}

/**
 * A run deducts its filament (with purge; from the chosen spools first), adds pieces when it is for stock, uses supplies unless it is a test.
 * In another filament (ronda 10 §2.2) its pieces go to that filament's shelf; with «Guardar también como variante» the variant is created
 * with those filaments and the run is of it, all in this transaction.
 */
export async function logPrintRun(deps: Deps, ctx: Ctx, input: PrintRunInput) {
  return transaction(deps.db, async (tx) => {
    const { p, overrides } = await printedPiece(deps, tx, ctx, input);
    if (input.printerId && !(await getPrinter(tx, ctx, input.printerId))) throw notFound('printer');
    if (input.photoFileId && !(await getFile(tx, ctx, input.photoFileId))) throw notFound('file');
    const fils = new Map((await listAllFilaments(tx, ctx)).map((x) => [x.id, x]));
    for (const f of input.filaments) if (!fils.has(f.filamentId)) throw notFound('filament');
    const grams: Record<string, number> = {};
    const picks: Record<string, { spoolId: string; grams?: number | undefined }[]> = {};
    for (const f of input.filaments) {
      grams[f.filamentId] = (grams[f.filamentId] ?? 0) + f.grams;
      if (f.spools?.length) picks[f.filamentId] = [...(picks[f.filamentId] ?? []), ...f.spools];
    }
    await assertSpoolPicks(tx, ctx, picks as SpoolPicks);
    const used = Object.keys(grams).filter((id) => grams[id]! > 0);
    const spools = await listSpools(tx, ctx, used);
    if (used.some((id) => !spools.some((s) => s.filamentId === id))) throw new BusinessError('NO_SPOOLS');
    const warn = await shortfall(tx, ctx, grams);
    const id = deps.ids.next();
    // Without a piece (ronda 7 §2.8) the print is always a loss; with an order it is charged to it, without one it stays loose.
    const withoutPiece = input.kind !== undefined;
    if (!p && !input.text?.trim()) throw new BusinessError('PRINT_RUN_NEEDS_PIECE_OR_LABEL');
    const qty = withoutPiece ? 1 : input.qty!;
    const result = withoutPiece ? 'fail' : input.result!;
    const reason = withoutPiece ? (input.orderId ? 'order' : 'test') : input.reason!;
    if (input.orderId) await assertOpenOrder(tx, ctx, input.orderId);
    // Real cost of a failure (ronda-6 §2.1): what was spent, with purge, power and machine; frozen now, always computed here.
    let lossCents: number | null = null;
    if (result === 'fail') {
      const c = await loadCostingContext(tx, ctx);
      lossCents = Math.round(failureCost({
        hours: Math.round(input.hours * 100) / 100, printer: input.printerId ? c.printers.get(input.printerId) ?? null : null,
        filaments: used.map((fid) => ({ grams: grams[fid]!, costPerGram: c.filamentCost.get(fid) ?? 0 })),
      }, c.allPrinters, c.settings).total * 100);
    }
    // Real cost of one good piece with this print's time and grams (ronda 12 §2): what it enters Existencias with, and «Última placa».
    let unitCostCents: number | null = null;
    if (p && result === 'ok' && qty > 0) {
      const c = await loadCostingContext(tx, ctx, supplyIdsOf([p])); // with its supplies: a good piece enters Existencias with them
      unitCostCents = Math.round(realUnitCost(p, null, c, input.printerId ?? null, { minutes: input.hours * 60, grams: Object.fromEntries(used.map((fid) => [fid, grams[fid]!])) }, qty) * 1_000_000) / 10_000;
    }
    await insertPrintRun(tx, ctx, {
      id, on: input.on, productId: p?.id ?? null, qty, printerId: input.printerId ?? null, result, hours: Math.round(input.hours * 100) / 100,
      reason, text: input.text?.trim() ?? '', orderId: input.orderId ?? null, photoFileId: input.photoFileId ?? null, lossCents, kind: withoutPiece ? input.kind! : null,
      unitCostCents, realCostCents: reason === 'test' ? null : unitCostCents, ...(overrides ? { filamentOverrides: overrides } : {}),
    });
    await insertPrintRunFilaments(tx, ctx, used.map((filamentId) => ({ id: deps.ids.next(), printRunId: id, filamentId, grams: Math.round(grams[filamentId]! * 10) / 10 })));
    const note = p ? `${qty} × ${p.name}` : input.text?.trim() || 'Prueba';
    await deductFilament(tx, ctx, grams, { on: input.on, note, refId: id, nextId: () => deps.ids.next(), picks });
    if (p) {
      // Mockup printDlg + docs/04 §8: good pieces printed for stock enter Existencias; a piece that did not track stock starts tracking it.
      const startsTracking = !p.tracksStock && result === 'ok' && reason === 'stock';
      if (startsTracking) await updateProduct(tx, ctx, p.id, { tracksStock: true });
      const fx = printRunEffects({ result, reason, qty, tracksStock: p.tracksStock || startsTracking }, p.supplies.map((s) => ({ supplyId: s.supplyId, qty: s.qty })));
      if (fx.stockQty) await writeStock(tx, ctx, [{ id: deps.ids.next(), productId: p.id, filKey: filKeyOf(overrides), on: input.on, kind: 'print', qty: fx.stockQty, note: 'Impresión para existencias', refId: id, unitCost: unitCostCents === null ? null : unitCostCents / 100 }], () => deps.ids.next());
      await useSupplies(tx, ctx, fx.supplyUse, { on: input.on, note, refId: id, nextId: () => deps.ids.next() });
    }
    if (input.printerId && input.hours > 0) await addPrinterHours(tx, ctx, input.printerId, Math.round(input.hours * 100) / 100);
    return { id, warnings: warn ? [warn] : [] };
  }).then(async ({ id, warnings }) => ({ data: await printRunDetail(deps, deps.db, ctx, id), warnings }));
}

/** Charges a failed print to an order, moves it to another or lets it go (`null`); only while the orders involved are still open (ronda-6 §2.2). */
export async function linkPrintRun(deps: Deps, ctx: Ctx, id: string, input: LinkPrintRunInput) {
  await transaction(deps.db, async (tx) => {
    const r = await getPrintRun(tx, ctx, id, { forUpdate: true });
    if (!r) throw notFound('print_run');
    if (r.result !== 'fail') throw new BusinessError('PRINT_RUN_NOT_FAILED', { runId: id });
    if (input.orderId) await assertOpenOrder(tx, ctx, input.orderId);
    if (r.orderId && r.orderId !== input.orderId) {
      const before = await getOrder(tx, ctx, r.orderId, { forUpdate: true });
      if (before && !ACTIVE.includes(before.status as never)) throw new BusinessError('ORDER_NOT_ACTIVE', { status: before.status });
    }
    await updatePrintRun(tx, ctx, id, { orderId: input.orderId, reason: 'order' });
  });
  return printRunDetail(deps, deps.db, ctx, id);
}

/** Undo: gives back filament and supplies, removes the pieces it added and its hours; locked for orders or used pieces. */
export async function deletePrintRun(deps: Deps, ctx: Ctx, id: string): Promise<Warning[]> {
  return transaction(deps.db, async (tx) => {
    const r = await getPrintRun(tx, ctx, id, { forUpdate: true });
    if (!r) throw notFound('print_run');
    const added = (await stockMovementsByRef(tx, ctx, id)).filter((m) => m.kind === 'print').reduce((a, m) => a + m.qty, 0);
    const free = r.productId ? (await loadStock(tx, ctx)).free(stockKey(r.productId, filKeyOf(r.filamentOverrides))) : 0;
    const lock = await lockOf(tx, ctx, r, added, free);
    if (lock) throw new BusinessError('PRINT_RUN_LOCKED', lock);
    const hadFilament = (await listPrintRunFilaments(tx, ctx, [id])).length > 0;
    const spool = await deleteLedgerRowsOfPrintRun(tx, ctx, id);
    if (r.printerId && r.hours > 0) await addPrinterHours(tx, ctx, r.printerId, -r.hours);
    await deleteRun(tx, ctx, id);
    return hadFilament && !spool.length ? [{ code: 'FILAMENT_NOT_RETURNED' } as Warning] : [];
  });
}

/** "Terminar" a job: out of the queue, the next one starts; with nothing left anywhere the order becomes ready. */
export async function finishQueueEntry(deps: Deps, ctx: Ctx, printerId: string, entryId: string) {
  return transaction(deps.db, async (tx) => {
    if (!(await getPrinter(tx, ctx, printerId))) throw notFound('printer');
    const entry = (await listQueue(tx, ctx, { printerIds: [printerId], forUpdate: true })).find((q) => q.id === entryId);
    if (!entry) throw notFound('queue_entry');
    await dequeue(tx, ctx, { id: entryId }, deps.clock.now());
    const left = await listQueue(tx, ctx, { orderId: entry.orderId });
    const o = await getOrder(tx, ctx, entry.orderId);
    const warnings: Warning[] = [];
    let readyTriggered = false;
    if (o && !left.length && o.status === 'in_production') { await markReadyIn(deps, tx, ctx, o.id); readyTriggered = true; }
    else if (o && left.length) {
      const names = new Map((await listPrinters(tx, ctx)).map((p) => [p.id, p.name]));
      warnings.push({ code: 'ORDER_WAITING_OTHER_PRINTERS', details: { orderNumber: o.number, printerNames: [...new Set(left.map((q) => names.get(q.printerId) ?? ''))] } });
    }
    return { data: { orderId: entry.orderId, readyTriggered }, warnings };
  });
}
