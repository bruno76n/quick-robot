// Pedidos (docs/04 §7, docs/06 §5–6, docs/12 §7): states, reservations, queues, ready and delivery.
import {
  BusinessError, type AssignmentsInput, type CancelInput, type DeliverInput, type OrderInput, type OrderUpdateInput, type PaymentInput,
  type StartProductionInput, type Warning,
} from '@app/contract';
import {
  activeBatch, allowedFrom, isActive, itemFilKey, itemMaterial, itemToPrint, itemToPrintCount, nextStep, orderCommission, orderCost, orderFailureExcess, orderFailureReserve, orderOwed, orderPaid, orderProfit, orderTotal,
  planDelivery, planReady, printRunEffects, reserveForOrder, stockKey, type OrderStatus, type OrderStep,
} from '@app/core';
import {
  addPrinterHours, deleteLineItems, deletePayment, getChannel, getCustomer, getOrder, getPrinter, getSuppliesByIds, insertLineItems, insertOrder, insertPayments,
  insertPrintRun, insertPrintRunFilaments, insertSale, listChannels, listCustomers, countOrders, listDeletedOrders, listOrders, listPrinters, listProducts,
  listQueue, nextOrderNumber, setOrderDeleted, transaction, updateLineItem, updateOrder, type Ctx, type Executor, type LineItemRow, type OrderRow, type OrderSupplyRow,
} from '@app/db';
import type { Deps } from '../../deps';
import { asPrinted, displayNames, loadCostingContext, supplyIdsOf } from '../../views/costing';
import { withAverages, writeStock } from '../../views/stock-cost';
import { deliveryCostDeltas, stockCostsOf } from './stock-at-delivery';
import { notFound } from '../../http';
import { originalCosts, spentByItem } from '../corrections/views';
import { spentWithoutRuns, suggestedCancelLoss } from './cancellation';
import { buildItems, cents, optionsCostCents, childrenOf, commissionOf, costItem, itemsText, lineItemData, loadStock, orderData, overridesOf, partsOfRow, pruneRow } from './common';
import { filamentLabels, slotsView } from './fil-view';
import { applyOrderSupplies, applyStartBatches, useOrderSupplies } from './order-extras';
import { assertSpoolPicks, deductFilament, shortfall, useSupplies } from './material';
import { dequeue, enqueue, queueViews } from './queue';

type Result<T> = { data: T; warnings: Warning[] };

function assertState(o: OrderRow, step: OrderStep | 'cancel' | 'reassign', items: readonly LineItemRow[]) {
  const expected = allowedFrom(step, { status: o.status as OrderStatus, items: items.map(lineItemData) });
  if (!expected.includes(o.status as OrderStatus)) throw new BusinessError('ORDER_INVALID_STATE', { status: o.status, expected });
}

async function load(tx: Executor, ctx: Ctx, id: string, opts: { deleted?: boolean } = {}) {
  const o = await getOrder(tx, ctx, id, { ...opts, forUpdate: true });
  if (!o) throw notFound('order');
  const ch = await childrenOf(tx, ctx, 'order', [id]);
  return { o, items: ch.items(id), payments: ch.payments(id), supplies: ch.supplies(id), failures: ch.failures(id) };
}

const materialOf = (items: readonly LineItemRow[], products: Awaited<ReturnType<typeof listProducts>>) => {
  const byId = new Map(products.map((p) => [p.id, p]));
  const out: Record<string, number> = {};
  for (const it of items) for (const [f, g] of Object.entries(itemMaterial(lineItemData(it), (id) => byId.get(id)?.filaments ?? []))) out[f] = (out[f] ?? 0) + g;
  return out;
};

// ---------- Reads ----------
export async function orderList(deps: Deps, ex: Executor, ctx: Ctx, f: { statuses?: readonly string[] | undefined; view?: string | undefined; month?: string | undefined; customerId?: string | undefined; q?: string | undefined; page: number; pageSize: number }) {
  const channels = await listChannels(ex, ctx);
  const customers = new Map((await listCustomers(ex, ctx, { withDeleted: true })).map((c) => [c.id, c.name]));
  // A plain list pages in SQL; the board, a month or a text search filter the (small) matching set.
  const paged = !f.q && f.view !== 'board' && !f.month;
  const filter = { statuses: f.statuses, customerId: f.customerId, ...(f.month ? { dueFrom: `${f.month}-01`, dueTo: `${f.month}-31` } : {}) };
  let rows = await listOrders(ex, ctx, paged ? { ...filter, limit: f.pageSize, offset: (f.page - 1) * f.pageSize } : f.view === 'board' && !f.statuses ? { ...filter, statuses: ['quoted', 'accepted', 'in_production', 'ready', 'delivered'] } : filter);
  const total = paged ? await countOrders(ex, ctx, filter) : 0;
  if (f.view === 'board') {
    const delivered = rows.filter((o) => o.status === 'delivered').sort((a, b) => (b.deliveredOn ?? '').localeCompare(a.deliveredOn ?? '') || b.number - a.number).slice(0, 3);
    rows = [...rows.filter((o) => isActive(o.status as OrderStatus)), ...delivered];
  }
  const ch = await childrenOf(ex, ctx, 'order', rows.map((o) => o.id));
  const needle = f.q?.trim().toLocaleLowerCase('es');
  if (needle) rows = rows.filter((o) => [`#${o.number}`, String(o.number), o.note, customers.get(o.customerId) ?? '', itemsText(ch.items(o.id))].some((t) => t.toLocaleLowerCase('es').includes(needle)));
  const queues = await queueViews(ex, ctx, {}, deps.clock.now());
  const printerNames = new Map((await listPrinters(ex, ctx)).map((p) => [p.id, p.name]));
  const all = rows.map((o) => {
    const d = orderData(o, ch.items(o.id), ch.payments(o.id), commissionOf(channels, o.channelId), ch.supplies(o.id), ch.failures(o.id));
    const jobs = [...queues].flatMap(([printerId, list]) => list.filter((q) => q.orderId === o.id).map((q) => ({ ...q, printerId, printerName: printerNames.get(printerId) ?? '' })));
    const toPrint = d.items.reduce((a, it) => a + itemToPrintCount(it), 0);
    const pieces = d.items.reduce((a, it) => a + (it.kind === 'set' ? (it.parts ?? []).reduce((x, p) => x + p.qty, 0) * it.qty : it.qty), 0);
    return {
      id: o.id, number: o.number, customerId: o.customerId, customer: customers.get(o.customerId) ?? '', status: o.status, createdOn: o.createdOn, dueOn: o.dueOn,
      readyOn: o.readyOn, deliveredOn: o.deliveredOn, channel: channels.find((c) => c.id === o.channelId)?.name ?? '', itemsText: itemsText(ch.items(o.id)),
      totalCents: cents(orderTotal(d)), paidCents: cents(orderPaid(d)), owedCents: cents(orderOwed(d)), profitCents: cents(orderProfit(d)),
      origins: { fromStock: pieces - toPrint, toPrint }, queueProgress: jobs.length ? Math.round(jobs.reduce((a, j) => a + j.progress, 0) / jobs.length) : null,
      queueRemainingMinutes: jobs.length ? Math.max(...jobs.map((j) => j.waitMinutes + j.remainingMinutes)) : null, nextStep: nextStep(d),
      // Board cards show each item and where its pieces are (docs/06 §5).
      items: ch.items(o.id).map((r) => ({ id: r.id, kind: r.kind, productId: r.productId, name: r.name, qty: r.qty, totalCents: r.qty * r.priceCents, parts: (r.parts ?? []).map((p) => ({ productId: p.productId, name: p.name, qty: p.qty })), fromStock: r.fromStock ?? {}, printerId: r.printerId, ...(r.filamentOverrides?.length ? { filamentOverrides: r.filamentOverrides } : {}), ...(r.optionOf ? { optionOf: r.optionOf } : {}) })),
      jobs: jobs.map((j) => ({ printerId: j.printerId, printerName: j.printerName, progress: j.progress, remainingMinutes: j.remainingMinutes, waitMinutes: j.waitMinutes, position: j.position })),
    };
  });
  return paged ? { items: all, page: f.page, pageSize: f.pageSize, total } : { items: all.slice((f.page - 1) * f.pageSize, f.page * f.pageSize), page: f.page, pageSize: f.pageSize, total: all.length };
}

/** Deleted orders, most recently deleted first: what «Eliminados» lists so one can be restored (docs/12 §7). */
export async function deletedOrderList(deps: Deps, ex: Executor, ctx: Ctx) {
  const rows = await listDeletedOrders(ex, ctx);
  const channels = await listChannels(ex, ctx);
  const customers = new Map((await listCustomers(ex, ctx, { withDeleted: true })).map((c) => [c.id, c.name]));
  const ch = await childrenOf(ex, ctx, 'order', rows.map((o) => o.id));
  return {
    items: rows.map((o) => ({
      id: o.id, number: o.number, customer: customers.get(o.customerId) ?? '', status: o.status, itemsText: itemsText(ch.items(o.id)), deletedAt: o.deletedAt!.toISOString(),
      totalCents: cents(orderTotal(orderData(o, ch.items(o.id), ch.payments(o.id), commissionOf(channels, o.channelId), ch.supplies(o.id), ch.failures(o.id)))),
    })),
  };
}

/** Supplies of the order with their name and unit (the cost is the one copied when they were added). */
async function orderSuppliesView(ex: Executor, ctx: Ctx, rows: readonly OrderSupplyRow[]) {
  const found = new Map((await getSuppliesByIds(ex, ctx, rows.map((r) => r.supplyId))).map((x) => [x.id, x]));
  return rows.map((r) => ({ supplyId: r.supplyId, name: found.get(r.supplyId)?.name ?? '', unit: found.get(r.supplyId)?.unit ?? '', quantity: r.quantity, unitCostCents: r.unitCostCents }));
}

export async function orderDetail(deps: Deps, ex: Executor, ctx: Ctx, id: string, opts: { deleted?: boolean } = {}) {
  const o = await getOrder(ex, ctx, id, opts);
  if (!o) throw notFound('order');
  const channels = await listChannels(ex, ctx);
  const ch = await childrenOf(ex, ctx, 'order', [id]);
  const d = orderData(o, ch.items(id), ch.payments(id), commissionOf(channels, o.channelId), ch.supplies(id), ch.failures(id));
  const customer = await getCustomer(ex, ctx, o.customerId) ?? null;
  const products = await listProducts(ex, ctx);
  const printers = new Map((await listPrinters(ex, ctx)).map((p) => [p.id, p.name]));
  const queues = await queueViews(ex, ctx, { orderId: id }, deps.clock.now());
  const st = await loadStock(ex, ctx, products);
  const mat = materialOf(ch.items(id), products);
  // Items in another filament show it (ronda 10); without one, nothing is added.
  const changed = ch.items(id).some((r) => r.filamentOverrides?.length);
  const labels = changed ? await filamentLabels(ex, ctx) : new Map();
  const pieceById = new Map(products.map((p) => [p.id, p]));
  const original = await originalCosts(ex, ctx, ch.items(id).map((r) => r.id));
  const spent = await spentByItem(ex, ctx, o, ch.items(id));
  const warn = o.status === 'accepted' || o.status === 'quoted' ? await shortfall(ex, ctx, mat) : null;
  return {
    id: o.id, number: o.number, status: o.status, customerId: o.customerId, customer: customer ? { id: customer.id, name: customer.name, phone: customer.phone, type: customer.type, hasLogo: customer.hasLogo, logoUrl: customer.logoFileId ? `/api/v1/files/${customer.logoFileId}` : null } : null,
    channelId: o.channelId, channel: channels.find((c) => c.id === o.channelId)?.name ?? '', commissionPct: d.commissionPct, note: o.note,
    createdOn: o.createdOn, dueOn: o.dueOn, productionOn: o.productionOn, readyOn: o.readyOn, deliveredOn: o.deliveredOn,
    filamentDeducted: o.filamentDeducted, runsLogged: o.runsLogged, stockReserved: o.stockReserved, cancellation: o.cancellation,
    items: ch.items(id).map((r) => {
      const it = lineItemData(r);
      const toPrint = itemToPrintCount(it);
      return {
        id: r.id, kind: r.kind, productId: r.productId, collectionId: r.collectionId, name: r.name, qty: r.qty, priceCents: r.priceCents, listCents: r.listCents,
        costCents: Math.round(r.costCents), costRevised: original.has(r.id), costBeforeCents: original.has(r.id) ? Math.round(original.get(r.id)!) : null, spentSupplies: spent.get(r.id) ?? [],
        extrasCents: r.extrasCents, totalCents: r.qty * r.priceCents, parts: (r.parts ?? []).map((p) => ({ ...p, costCents: Math.round(p.costCents) })),
        fromStock: r.fromStock ?? {}, toPrint, printBatches: (r.printBatches ?? []).map((b) => ({ productId: b.productId, n: b.n, minutes: b.minutes, grams: Object.entries(b.grams).map(([filamentId, grams]) => ({ filamentId, grams })) })),
        printerId: r.printerId, printerName: r.printerId ? printers.get(r.printerId) ?? null : null,
        // Free pieces of the shelf the item takes from: its own filament's (case R10.5).
        freeNow: Object.fromEntries(Object.keys({ ...(r.productId ? { [r.productId]: 1 } : {}), ...Object.fromEntries((r.parts ?? []).map((p) => [p.productId, 1])) }).map((pid) => [pid, st.free(stockKey(pid, itemFilKey(it)), id)])),
        ...(r.filamentOverrides?.length ? { filamentOverrides: r.filamentOverrides, filaments: slotsView(pieceById.get(r.productId ?? '')?.filaments ?? [], r.filamentOverrides, labels) } : {}),
        ...(r.options?.length ? { options: r.options } : {}),
        // Ronda 11 §2: an item of the pieces an option uses names the item that chose it.
        ...(r.optionOf ? { optionOf: r.optionOf } : {}),
      };
    }),
    payments: ch.payments(id).map((p) => ({ id: p.id, on: p.on, amountCents: p.amountCents, note: p.note })),
    supplies: await orderSuppliesView(ex, ctx, ch.supplies(id)),
    suppliesCostCents: ch.supplies(id).reduce((a, r) => a + Math.round(r.quantity * r.unitCostCents), 0),
    failures: ch.failures(id).rows.map((r) => ({ runId: r.id, on: r.on, lossCents: r.lossCents })),
    failureReserveCents: cents(orderFailureReserve(d)), failureExcessCents: cents(orderFailureExcess(d)),
    totals: { totalCents: cents(orderTotal(d)), commissionCents: cents(orderCommission(d)), costCents: cents(orderCost(d)), profitCents: cents(orderProfit(d)), paidCents: cents(orderPaid(d)), owedCents: cents(orderOwed(d)) },
    queue: [...queues].flatMap(([printerId, list]) => list.map((q) => ({ ...q, printerId, printerName: printers.get(printerId) ?? '' }))),
    material: { needs: Object.entries(mat).map(([filamentId, grams]) => ({ filamentId, grams: Math.round(grams * 10) / 10 })), shortfall: (warn?.details?.items as unknown[]) ?? [] },
    nextStep: nextStep(d),
    // What the dialog proposes if the order is cancelled now: filament already spent without logging its prints (ronda 7 §2.6).
    suggestedLossCents: isActive(o.status as OrderStatus) ? cents(await suggestedCancelLoss(ex, ctx, o, ch.items(id))) : 0,
  };
}

// ---------- Writes ----------
async function assertRefs(tx: Executor, ctx: Ctx, input: { customerId?: string | null | undefined; channelId: string }) {
  if (!input.customerId) throw new BusinessError('CUSTOMER_REQUIRED');
  if (!(await getCustomer(tx, ctx, input.customerId))) throw notFound('customer');
  if (!(await getChannel(tx, ctx, input.channelId))) throw notFound('channel');
}

/**
 * Accepting reserves what was planned; what does not reach is printed (STOCK_SHORT). A batch only holds while the pieces printed are
 * the ones it was made for: if the shelf changes that, the batch is dropped and the item recosted (BATCH_DISCARDED).
 */
async function reserve(tx: Executor, ctx: Ctx, orderId: string, items: readonly LineItemRow[]): Promise<Warning[]> {
  const st = await loadStock(tx, ctx);
  const { fromStock, missing } = reserveForOrder(items.map(lineItemData), (id) => st.free(id, orderId));
  const rows: LineItemRow[] = [];
  for (const [k, it] of items.entries()) {
    const fs = fromStock[k] ?? null;
    const changed = JSON.stringify(fs) !== JSON.stringify(it.fromStock ?? null);
    rows.push(changed ? { ...(await updateLineItem(tx, ctx, it.id, { fromStock: fs }))! } : it);
  }
  const warnings: Warning[] = missing > 0 ? [{ code: 'STOCK_SHORT', details: { missing } }] : [];
  if (rows.some((r) => r.printBatches?.length)) {
    const products = await listProducts(tx, ctx);
    const byId = new Map(products.map((p) => [p.id, p]));
    const names = displayNames(products);
    const c = await withAverages(tx, ctx, await loadCostingContext(tx, ctx, supplyIdsOf(products)), products);
    for (const row of rows) {
      const pruned = pruneRow(row, byId, c, names, row.kind === 'set' ? partsOfRow(row, byId, c) : []);
      if (!pruned) continue;
      await updateLineItem(tx, ctx, row.id, pruned.patch);
      warnings.push(...pruned.warnings);
    }
  }
  return warnings;
}

/** Creates an order inside the caller's transaction (also used when a quote is accepted). */
export async function createOrderIn(deps: Deps, tx: Executor, ctx: Ctx, input: OrderInput): Promise<{ id: string; warnings: Warning[] }> {
  await assertRefs(tx, ctx, input);
  const id = deps.ids.next();
  const notices: Warning[] = [];
  const items = await buildItems(tx, ctx, input.items, () => deps.ids.next(), { keepFromStock: true, warnings: notices });
  const number = await nextOrderNumber(tx, ctx);
  const status = input.accepted ? 'accepted' : 'quoted';
  await insertOrder(tx, ctx, { id, number, customerId: input.customerId!, status, channelId: input.channelId, note: input.note?.trim() ?? '', createdOn: input.createdOn, dueOn: input.dueOn });
  if (input.supplies?.length) await applyOrderSupplies(tx, ctx, { id, number, status }, input.supplies, () => deps.ids.next(), deps.clock.today());
  const rows = await insertLineItems(tx, ctx, items.map((it) => ({ ...it, parentKind: 'order', parentId: id })));
  const total = items.reduce((a, it) => a + it.qty * it.priceCents, 0);
  const deposit = Math.min(total, input.depositCents ?? 0);
  if (deposit > 0) await insertPayments(tx, ctx, [{ id: deps.ids.next(), parentKind: 'order', parentId: id, on: input.createdOn, amountCents: deposit, note: 'Anticipo' }]);
  return { id, warnings: [...notices, ...(input.accepted ? await reserve(tx, ctx, id, rows) : [])] };
}

export async function createOrder(deps: Deps, ctx: Ctx, input: OrderInput): Promise<Result<Awaited<ReturnType<typeof orderDetail>>>> {
  const { id, warnings } = await transaction(deps.db, (tx) => createOrderIn(deps, tx, ctx, input));
  return { data: await orderDetail(deps, deps.db, ctx, id), warnings };
}

/**
 * Editing is for orders not yet in production (quoted or accepted), as in the mockup. Their supplies can be changed until delivery
 * (ronda-5 §2.7): in production or ready only the supplies and the note are applied, and a body without supplies is ORDER_NOT_ACTIVE.
 */
export async function updateOrderUc(deps: Deps, ctx: Ctx, id: string, input: OrderUpdateInput): Promise<Result<Awaited<ReturnType<typeof orderDetail>>>> {
  const warnings = await transaction(deps.db, async (tx) => {
    const { o, items } = await load(tx, ctx, id);
    const open = o.status === 'quoted' || o.status === 'accepted';
    const suppliesOnly = (o.status === 'in_production' || o.status === 'ready') && input.supplies !== undefined;
    if (!open && !suppliesOnly) throw new BusinessError('ORDER_NOT_ACTIVE', { status: o.status });
    if (suppliesOnly) {
      await applyOrderSupplies(tx, ctx, o, input.supplies!, () => deps.ids.next(), deps.clock.today());
      await updateOrder(tx, ctx, id, { note: input.note?.trim() ?? '' });
      return [];
    }
    await assertRefs(tx, ctx, input);
    const notices: Warning[] = [];
    const rebuilt = await buildItems(tx, ctx, input.items, () => deps.ids.next(), { keepFromStock: true, previous: items, warnings: notices });
    await updateOrder(tx, ctx, id, { customerId: input.customerId!, channelId: input.channelId, createdOn: input.createdOn, dueOn: input.dueOn, note: input.note?.trim() ?? '' });
    await deleteLineItems(tx, ctx, 'order', id);
    const rows = await insertLineItems(tx, ctx, rebuilt.map((it) => ({ ...it, parentKind: 'order', parentId: id })));
    if (input.supplies) await applyOrderSupplies(tx, ctx, o, input.supplies, () => deps.ids.next(), deps.clock.today());
    return [...notices, ...(o.status === 'accepted' ? await reserve(tx, ctx, id, rows) : [])];
  });
  return { data: await orderDetail(deps, deps.db, ctx, id), warnings };
}

export async function acceptOrder(deps: Deps, ctx: Ctx, id: string): Promise<Result<Awaited<ReturnType<typeof orderDetail>>>> {
  const warnings = await transaction(deps.db, async (tx) => {
    const { o, items } = await load(tx, ctx, id);
    assertState(o, 'accept', items);
    await updateOrder(tx, ctx, id, { status: 'accepted' });
    return reserve(tx, ctx, id, items);
  });
  return { data: await orderDetail(deps, deps.db, ctx, id), warnings };
}

async function assign(tx: Executor, ctx: Ctx, items: readonly LineItemRow[], input: AssignmentsInput) {
  const printers = await listPrinters(tx, ctx);
  if (!printers.length) throw new BusinessError('NO_PRINTERS');
  const map = new Map(input.assignments.map((a) => [a.lineItemId, a.printerId]));
  for (const pid of new Set(map.values())) if (!printers.some((p) => p.id === pid)) throw notFound('printer');
  const missing = items.filter((it) => itemToPrintCount(lineItemData(it)) > 0 && !map.has(it.id)).map((it) => it.id);
  if (missing.length) throw new BusinessError('PRINTER_ASSIGNMENT_REQUIRED', { count: missing.length, lineItemIds: missing });
  const out: LineItemRow[] = [];
  for (const it of items) {
    const printerId = itemToPrintCount(lineItemData(it)) > 0 ? map.get(it.id)! : null;
    out.push(printerId === it.printerId ? it : (await updateLineItem(tx, ctx, it.id, { printerId }))!);
  }
  return out;
}

/**
 * "Empezar con el rollo" (ronda-4 §4): per filament, the spool each item starts with and the grams that item needs, in the
 * order of the items. The spools must be of this workspace (404) and of that filament (SPOOL_NOT_IN_FILAMENT).
 */
async function startSpoolsOf(tx: Executor, ctx: Ctx, items: readonly LineItemRow[], products: Awaited<ReturnType<typeof listProducts>>, input: StartProductionInput) {
  const chosen = new Map(input.assignments.map((a) => [a.lineItemId, a.startSpools ?? []]));
  const byFilament: Record<string, { spoolId: string }[]> = {};
  for (const list of chosen.values()) for (const st of list) byFilament[st.filamentId] = [...(byFilament[st.filamentId] ?? []), { spoolId: st.spoolId }];
  await assertSpoolPicks(tx, ctx, byFilament);
  const byId = new Map(products.map((p) => [p.id, p]));
  const starts: Record<string, { spoolId: string; grams: number }[]> = {};
  for (const it of items) {
    const need = itemMaterial(lineItemData(it), (pid) => byId.get(pid)?.filaments ?? []);
    for (const st of chosen.get(it.id) ?? []) {
      const g = need[st.filamentId] ?? 0;
      if (g > 0) starts[st.filamentId] = [...(starts[st.filamentId] ?? []), { spoolId: st.spoolId, grams: g }];
    }
  }
  return starts;
}

export async function startProduction(deps: Deps, ctx: Ctx, id: string, input: StartProductionInput): Promise<Result<Awaited<ReturnType<typeof orderDetail>>>> {
  const warnings = await transaction(deps.db, async (tx) => {
    const { o, items: first } = await load(tx, ctx, id);
    assertState(o, 'start_production', first);
    const swapped = await applyStartFilaments(tx, ctx, id, first, input.assignments);
    const loaded = swapped.items;
    const batched = await applyStartBatches(tx, ctx, loaded, input.batches);
    const assigned = await assign(tx, ctx, batched.items, input);
    const products = await listProducts(tx, ctx);
    await enqueue(tx, ctx, o, assigned, products, deps.clock.now(), () => deps.ids.next());
    const mat = materialOf(assigned, products);
    const starts = await startSpoolsOf(tx, ctx, assigned, products, input);
    const warn = await shortfall(tx, ctx, mat);
    if (input.deductFilament) await deductFilament(tx, ctx, mat, { on: deps.clock.today(), note: `Pedido #${o.number}`, refId: o.id, nextId: () => deps.ids.next(), starts });
    await updateOrder(tx, ctx, id, { status: 'in_production', productionOn: deps.clock.today(), filamentDeducted: input.deductFilament });
    return [...swapped.warnings, ...batched.warnings, ...(warn ? [warn] : [])];
  });
  return { data: await orderDetail(deps, deps.db, ctx, id), warnings };
}

/**
 * «Poner en producción» can change the filament of a piece item (ronda 10 §2.6): the item is recosted in it, its batches (made for the
 * other filament) are dropped, and it reserves again from the shelf of its new filament, up to what it took before (the rest is printed).
 */
async function applyStartFilaments(tx: Executor, ctx: Ctx, orderId: string, items: readonly LineItemRow[], assignments: StartProductionInput['assignments']) {
  const asked = assignments.filter((a) => a.filamentOverrides !== undefined);
  if (!asked.length) return { items: [...items], warnings: [] as Warning[] };
  const products = await listProducts(tx, ctx);
  const byId = new Map(products.map((p) => [p.id, p]));
  const c = await withAverages(tx, ctx, await loadCostingContext(tx, ctx, supplyIdsOf(products)), products);
  const out = [...items];
  let moved = false;
  for (const a of asked) {
    const k = out.findIndex((it) => it.id === a.lineItemId);
    if (k < 0) throw notFound('lineItem');
    const row = out[k]!;
    // The pieces of an option keep the option's filament (ronda 11 §2).
    const p = row.kind === 'piece' && row.productId && !row.optionOf ? byId.get(row.productId) : undefined;
    if (!p) {
      if (a.filamentOverrides!.length) throw new BusinessError('VALIDATION_ERROR', { fields: [{ path: `assignments[${assignments.indexOf(a)}].filamentOverrides`, rule: 'invalid' }] });
      continue;
    }
    const next = overridesOf(p, a.filamentOverrides, c, `assignments[${assignments.indexOf(a)}].filamentOverrides`);
    if (JSON.stringify(next) === JSON.stringify(row.filamentOverrides ?? null)) continue;
    const { cost } = costItem(byId, c, { kind: 'piece', productId: p.id, qty: row.qty, extrasCents: row.extrasCents, fromStock: row.fromStock, printBatches: null, filamentOverrides: next, plate: true }, []);
    out[k] = (await updateLineItem(tx, ctx, row.id, { filamentOverrides: next, printBatches: null, costCents: cost * 100 + optionsCostCents(row), stockCosts: stockCostsOf({ ...row, filamentOverrides: next }, byId, c) }))!;
    moved = true;
  }
  if (!moved) return { items: out, warnings: [] as Warning[] };
  const warnings = await reserve(tx, ctx, orderId, out);
  return { items: (await load(tx, ctx, orderId)).items, warnings };
}

export async function reassignPrinters(deps: Deps, ctx: Ctx, id: string, input: AssignmentsInput) {
  await transaction(deps.db, async (tx) => {
    const { o, items } = await load(tx, ctx, id);
    assertState(o, 'reassign', items);
    const assigned = await assign(tx, ctx, items, input);
    await dequeue(tx, ctx, { orderId: id }, deps.clock.now());
    await enqueue(tx, ctx, o, assigned, await listProducts(tx, ctx), deps.clock.now(), () => deps.ids.next());
  });
  return orderDetail(deps, deps.db, ctx, id);
}

/** Print runs of an order that deducted filament: one per piece, reason "order", with supplies and printer hours. */
async function logOrderRuns(deps: Deps, tx: Executor, ctx: Ctx, o: OrderRow, items: readonly LineItemRow[]) {
  const products = new Map((await listProducts(tx, ctx)).map((p) => [p.id, p]));
  for (const it of items) {
    const data = lineItemData(it);
    for (const [pid, n] of Object.entries(itemToPrint(data))) {
      const p = products.get(pid);
      if (!p) continue;
      const batch = activeBatch(data, pid);
      // With the slicer's batch the plate counts as given; without it, the piece's time and grams times the pieces (ronda-5 §2.4).
      const hours = Math.round((batch ? batch.minutes / 60 : p.hours * n + p.prepMinutes / 60) * 100) / 100;
      // A piece item in another filament is printed in it (ronda 10 §2.6); a set's pieces in their own.
      const overrides = it.kind === 'piece' && it.productId === pid && it.filamentOverrides?.length ? it.filamentOverrides : null;
      const run = await insertPrintRun(tx, ctx, { id: deps.ids.next(), on: deps.clock.today(), productId: pid, qty: n, printerId: it.printerId, result: 'ok', hours, reason: 'order', orderId: o.id, text: '', ...(overrides ? { filamentOverrides: overrides } : {}) });
      const grams = asPrinted(p, overrides).filaments.map((f) => ({ filamentId: f.filamentId, grams: Math.round((batch ? batch.grams[f.filamentId] ?? 0 : f.grams * n) * 10) / 10 })).filter((f) => f.grams > 0);
      await insertPrintRunFilaments(tx, ctx, grams.map((f) => ({ id: deps.ids.next(), printRunId: run.id, ...f })));
      const fx = printRunEffects({ result: 'ok', reason: 'order', qty: n, tracksStock: p.tracksStock }, p.supplies.map((s) => ({ supplyId: s.supplyId, qty: s.qty })));
      await useSupplies(tx, ctx, fx.supplyUse, { on: deps.clock.today(), note: `Pedido #${o.number}`, refId: run.id, nextId: () => deps.ids.next() });
      if (it.printerId && (await getPrinter(tx, ctx, it.printerId))) await addPrinterHours(tx, ctx, it.printerId, hours);
    }
  }
}

/** Ready: out of the queues, runs logged if filament was deducted, needed pieces reserved, printed ones into stock (case 7.2). */
export async function markReadyIn(deps: Deps, tx: Executor, ctx: Ctx, id: string) {
  const { o, items } = await load(tx, ctx, id);
  assertState(o, 'ready', items);
  await dequeue(tx, ctx, { orderId: id }, deps.clock.now());
  if (o.filamentDeducted && !o.runsLogged) await logOrderRuns(deps, tx, ctx, o, items);
  const tracks = new Map((await listProducts(tx, ctx)).map((p) => [p.id, p.tracksStock]));
  const plan = planReady(items.map(lineItemData), (pid) => tracks.get(pid) ?? false);
  // What was printed for the order passes through its shelf at the average (ronda 12, case R4): it keeps its own cost in the order.
  await writeStock(tx, ctx, plan.movements.map((m) => ({ id: deps.ids.next(), productId: m.productId, filKey: m.filKey ?? '', on: deps.clock.today(), kind: 'order_print', qty: m.qty, note: `Pedido #${o.number}`, refId: o.id })), () => deps.ids.next());
  await useOrderSupplies(tx, ctx, o, () => deps.ids.next(), deps.clock.today(), items);
  await updateOrder(tx, ctx, id, { status: 'ready', readyOn: deps.clock.today(), stockReserved: plan.reserved, runsLogged: o.runsLogged || o.filamentDeducted });
}

export async function markOrderReady(deps: Deps, ctx: Ctx, id: string) {
  await transaction(deps.db, (tx) => markReadyIn(deps, tx, ctx, id));
  return orderDetail(deps, deps.db, ctx, id);
}

/**
 * Ronda 12 adjustment: the pieces an order takes from Existencias cost the average they leave with today, in the order and in its sale
 * (before, the one of the day the order was costed). Inside the delivery's transaction, before the pieces leave.
 */
async function costAtDelivery(tx: Executor, ctx: Ctx, items: readonly LineItemRow[]): Promise<LineItemRow[]> {
  if (!items.some((it) => it.stockCosts)) return [...items];
  const products = await listProducts(tx, ctx, { withDeleted: true });
  const deltas = deliveryCostDeltas(items, new Map(products.map((p) => [p.id, p])), await withAverages(tx, ctx, await loadCostingContext(tx, ctx, supplyIdsOf(products)), products));
  const out: LineItemRow[] = [];
  for (const it of items) {
    const d = deltas.get(it.id);
    out.push(d ? (await updateLineItem(tx, ctx, it.id, { costCents: Math.max(0, it.costCents + d) }))! : it);
  }
  return out;
}

/** Delivery: final payment, the sale is created with a copy of the items, reserved pieces leave stock. */
export async function deliverOrder(deps: Deps, ctx: Ctx, id: string, input: DeliverInput) {
  const saleId = await transaction(deps.db, async (tx) => {
    const { o, items: costed, payments, supplies, failures } = await load(tx, ctx, id);
    assertState(o, 'deliver', costed);
    const items = await costAtDelivery(tx, ctx, costed);
    const d = orderData(o, items, payments, 0, supplies, failures);
    const owed = cents(orderOwed(d));
    const collect = input.collectCents ?? owed;
    if (collect > owed) throw new BusinessError('PAYMENT_EXCEEDS_BALANCE', { balanceCents: owed });
    if (collect > 0) await insertPayments(tx, ctx, [{ id: deps.ids.next(), parentKind: 'order', parentId: id, on: input.on, amountCents: collect, note: 'Al entregar' }]);
    await updateOrder(tx, ctx, id, { status: 'delivered', deliveredOn: input.on });
    const saleId = deps.ids.next();
    await insertSale(tx, ctx, { id: saleId, on: input.on, channelId: o.channelId, customerId: o.customerId, orderId: o.id, note: input.note?.trim() || `Pedido #${o.number}`, orderSuppliesCostCents: supplies.reduce((a, r) => a + Math.round(r.quantity * r.unitCostCents), 0),
      failureReserveCents: cents(orderFailureReserve(d)), failureCostCents: cents(orderFailureExcess(d)) });
    // The items of the options' pieces are not sold on their own (ronda 11 §2): they go with the item that chose them.
    await insertLineItems(tx, ctx, items.filter((it) => !it.optionOf).map((it) => ({
      id: deps.ids.next(), parentKind: 'sale', parentId: saleId, position: it.position, kind: it.kind, productId: it.productId, collectionId: it.collectionId, name: it.name,
      qty: it.qty, priceCents: it.priceCents, listCents: it.listCents, costCents: it.costCents, extrasCents: it.extrasCents, parts: it.parts, printerId: null, fromStock: null, printBatches: null,
      filamentOverrides: it.filamentOverrides ?? null, options: it.options ?? null,
    })));
    await writeStock(tx, ctx, planDelivery(o.stockReserved ?? {}).map((m) => ({ id: deps.ids.next(), productId: m.productId, filKey: m.filKey ?? '', on: input.on, kind: 'delivery', qty: m.qty, note: `Pedido #${o.number}`, refId: o.id })), () => deps.ids.next());
    return saleId;
  });
  return { order: await orderDetail(deps, deps.db, ctx, id), saleId };
}

/**
 * Cancel from any active state (ronda 7 §2.6). What was paid and not given back is kept by the business (`retainedCents`, income with no
 * cost); filament already spent without logging its prints may count as a loss (`lossCents`, proposed in `suggestedLossCents`).
 */
export async function cancelOrder(deps: Deps, ctx: Ctx, id: string, input: CancelInput) {
  const out = await transaction(deps.db, async (tx) => {
    const { o, items, payments } = await load(tx, ctx, id);
    assertState(o, 'cancel', items);
    const paid = cents(orderPaid(orderData(o, items, payments, 0)));
    const refund = input.refundCents ?? 0;
    if (refund > paid) throw new BusinessError('REFUND_EXCEEDS_PAID', { paidCents: paid });
    if (input.lossCents !== undefined && !spentWithoutRuns(o)) throw new BusinessError('CANCEL_LOSS_NOT_APPLICABLE');
    const suggestedLossCents = cents(await suggestedCancelLoss(tx, ctx, o, items));
    const lossCents = input.lossCents ?? 0;
    const retainedCents = paid - refund;
    await dequeue(tx, ctx, { orderId: id }, deps.clock.now());
    if (refund > 0) await insertPayments(tx, ctx, [{ id: deps.ids.next(), parentKind: 'order', parentId: id, on: deps.clock.today(), amountCents: -refund, note: 'Reembolso' }]);
    await updateOrder(tx, ctx, id, { status: 'cancelled', cancellation: { on: deps.clock.today(), reason: input.reason.trim(), refundCents: refund, retainedCents, lossCents } });
    return { retainedCents, suggestedLossCents };
  });
  return { ...(await orderDetail(deps, deps.db, ctx, id)), ...out };
}

export async function recordOrderPayment(deps: Deps, ctx: Ctx, id: string, input: PaymentInput) {
  await transaction(deps.db, async (tx) => {
    const { o, items, payments } = await load(tx, ctx, id);
    if (!isActive(o.status as OrderStatus)) throw new BusinessError('ORDER_NOT_ACTIVE', { status: o.status });
    const owed = cents(orderOwed(orderData(o, items, payments, 0)));
    if (input.amountCents > owed) throw new BusinessError('PAYMENT_EXCEEDS_BALANCE', { balanceCents: owed });
    await insertPayments(tx, ctx, [{ id: deps.ids.next(), parentKind: 'order', parentId: id, on: input.on, amountCents: input.amountCents, note: input.note?.trim() || 'Abono' }]);
  });
  return orderDetail(deps, deps.db, ctx, id);
}

export async function deleteOrderPayment(deps: Deps, ctx: Ctx, id: string, paymentId: string) {
  await transaction(deps.db, async (tx) => {
    const { o } = await load(tx, ctx, id);
    if (!isActive(o.status as OrderStatus)) throw new BusinessError('ORDER_NOT_ACTIVE', { status: o.status });
    if (!(await deletePayment(tx, ctx, 'order', id, paymentId))) throw notFound('payment');
  });
  return orderDetail(deps, deps.db, ctx, id);
}

export async function deleteOrder(deps: Deps, ctx: Ctx, id: string) {
  await transaction(deps.db, async (tx) => {
    await load(tx, ctx, id);
    await dequeue(tx, ctx, { orderId: id }, deps.clock.now());
    await setOrderDeleted(tx, ctx, id, deps.clock.now());
  });
}

/** Restoring puts an order in production back in the queues of the printers it had. */
export async function restoreOrder(deps: Deps, ctx: Ctx, id: string) {
  await transaction(deps.db, async (tx) => {
    const { o, items } = await load(tx, ctx, id, { deleted: true });
    await setOrderDeleted(tx, ctx, id, null);
    if (o.status === 'accepted' || o.status === 'in_production') await reserve(tx, ctx, id, items);
    if (o.status === 'in_production' && !(await listQueue(tx, ctx, { orderId: id })).length) await enqueue(tx, ctx, o, items, await listProducts(tx, ctx), deps.clock.now(), () => deps.ids.next());
  });
  return orderDetail(deps, deps.db, ctx, id);
}
