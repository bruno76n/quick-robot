// Quotes (docs/12 §7 › Cotizaciones, docs/04 §7, ronda 7 §2.7): a price for a customer that is not an order. A quote reserves no stock,
// enters no queue, spends no filament and does not count in Reports; accepting it creates the order.
import {
  BusinessError, type AcceptQuoteInput, type QuoteInput, type QuoteItemInput, type QuoteOverridesInput, type QuoteStatusInput, type QuoteView, type SaveProductInput,
} from '@app/contract';
import { addDays, colorOptions, costProduct, floorPrice, quoteTotals, type ProductCostInput } from '@app/core';
import {
  getCustomer, getOrder, getSettings, getSuppliesByIds, getQuote, insertQuote, listChannels, listCustomers, listProducts, listQuoteItems, listQuotes, nextQuoteNumber, replaceQuoteItems,
  transaction, updateQuote as updateRow, type Ctx, type Executor, type ProductFull, type QuoteItemRow, type QuoteRow,
} from '@app/db';
import type { Deps } from '../deps';
import { notFound } from '../http';
import { displayNames, loadCostingContext, type CostingContext } from '../views/costing';
import { createProductIn, saveVariantIn } from './products';
import { cents } from './sell/common';
import { createOrderIn, orderDetail } from './sell/orders';

const invalid = (index: number, field: string) => new BusinessError('QUOTE_ITEM_INVALID', { index, field });
const folioOf = (n: number) => `C-${n}`;

// ---------- What changes for this quote only ----------
const sameSet = <T>(a: readonly T[], b: readonly T[], key: (x: T) => string) => a.length === b.length && a.every((x) => b.some((y) => key(y) === key(x)));
const filamentKey = (f: { filamentId: string; grams: number }) => `${f.filamentId}|${f.grams}`;
const supplyKey = (s: { supplyId: string; quantity: number }) => `${s.supplyId}|${s.quantity}`;

/** Only what really differs from the product stays: an override equal to the product's own value is dropped. */
function realChanges(o: QuoteOverridesInput, p: ProductFull | undefined): QuoteOverridesInput {
  const out: QuoteOverridesInput = {};
  if (o.filaments && !(p && sameSet(o.filaments, p.filaments, filamentKey))) out.filaments = o.filaments;
  if (o.hours !== undefined && o.hours !== p?.hours) out.hours = o.hours;
  if (o.printerId !== undefined && o.printerId !== (p?.printerId ?? null)) out.printerId = o.printerId;
  if (o.extrasCents !== undefined && o.extrasCents !== (p?.extrasCents ?? 0)) out.extrasCents = o.extrasCents;
  const supplies = o.supplies?.filter((s) => s.quantity > 0);
  if (supplies && !(p && sameSet(supplies, p.supplies.map((s) => ({ supplyId: s.supplyId, quantity: s.qty })), supplyKey))) out.supplies = supplies;
  return out;
}

/** Cost of one piece as quoted: the product with this quote's changes, or the estimated piece, with today's prices (docs/04 §2). */
function costInputOf(o: QuoteOverridesInput, p: ProductFull | undefined, c: CostingContext): ProductCostInput {
  const printerId = o.printerId !== undefined ? o.printerId : p?.printerId ?? null;
  return {
    hours: o.hours ?? p?.hours ?? 0, extras: (o.extrasCents ?? p?.extrasCents ?? 0) / 100, printer: printerId ? c.printers.get(printerId) ?? null : null,
    filaments: (o.filaments ?? p?.filaments ?? []).map((f) => ({ grams: f.grams, costPerGram: c.filamentCost.get(f.filamentId) ?? 0 })),
    supplies: (o.supplies ?? p?.supplies.map((s) => ({ supplyId: s.supplyId, quantity: s.qty })) ?? []).map((s) => ({ qty: s.quantity, unitCost: c.supplyCost.get(s.supplyId) ?? 0 })),
  };
}

// ---------- Views ----------
async function context(ex: Executor, ctx: Ctx, rows: readonly QuoteItemRow[]) {
  const products = await listProducts(ex, ctx);
  const byId = new Map(products.map((p) => [p.id, p]));
  const extra = rows.flatMap((r) => r.overrides.supplies?.map((s) => s.supplyId) ?? []);
  const supplyIds = [...new Set([...products.flatMap((p) => p.supplies.map((s) => s.supplyId)), ...extra])];
  return { byId, names: displayNames(products), c: await loadCostingContext(ex, ctx, supplyIds) };
}

type Context = Awaited<ReturnType<typeof context>>;

function itemView(r: QuoteItemRow, k: Context) {
  const p = r.productId ? k.byId.get(r.productId) : undefined;
  const base = costInputOf(r.overrides, p, k.c);
  const cost = costProduct(base, k.c.allPrinters, k.c.settings).total;
  const minPrice = Math.ceil(floorPrice(cost, k.c.settings.minMarginPct));
  // «Comparar colores»: the filament in effect swapped for each filament of the same material (the first one of the piece).
  const current = base.filaments[0] ? (r.overrides.filaments ?? p?.filaments ?? [])[0] : undefined;
  const material = current ? k.c.filaments.get(current.filamentId)?.material : undefined;
  const options = p && current && material
    ? colorOptions({ extras: base.extras, printer: base.printer, supplies: base.supplies, grams: current.grams, others: base.filaments.slice(1) },
      [...k.c.filaments.values()].filter((f) => f.material === material).map((f) => ({ id: f.id, costPerGram: k.c.filamentCost.get(f.id) ?? 0, hours: r.colorHours[f.id] ?? base.hours })),
      k.c.allPrinters, k.c.settings, k.c.settings.minMarginPct)
    : [];
  return {
    cost,
    view: {
      id: r.id, position: r.position, productId: r.productId, name: r.name, quantity: r.quantity, priceCents: r.priceCents, totalCents: r.quantity * r.priceCents, overrides: r.overrides,
      colorHours: r.colorHours, hours: base.hours, costCents: cents(cost), minPriceCents: minPrice * 100,
      needsProduct: !p ? ('product' as const) : Object.keys(r.overrides).length ? ('variant' as const) : null,
      colorOptions: options.map((o) => ({
        filamentId: o.id, name: `${k.c.filaments.get(o.id)!.material} ${k.c.filaments.get(o.id)!.color}`, hex: k.c.filaments.get(o.id)!.hex, hours: o.hours,
        costCents: cents(o.cost), minPriceCents: o.minPrice * 100, current: o.id === current!.filamentId,
      })),
    },
  };
}

async function views(deps: Deps, ex: Executor, ctx: Ctx, rows: readonly QuoteRow[]): Promise<QuoteView[]> {
  const items = await listQuoteItems(ex, ctx, rows.map((r) => r.id));
  const k = await context(ex, ctx, items);
  const customers = new Map((await listCustomers(ex, ctx, { withDeleted: true })).map((c) => [c.id, c.name]));
  const orders = new Map<string, number>();
  for (const r of rows) if (r.orderId) { const o = await getOrder(ex, ctx, r.orderId, { deleted: false }); if (o) orders.set(r.orderId, o.number); }
  const today = deps.clock.today();
  return rows.map((q) => {
    const built = items.filter((i) => i.quoteId === q.id).map((i) => ({ i, ...itemView(i, k) }));
    const t = quoteTotals(built.map((b) => ({ qty: b.i.quantity, price: b.i.priceCents / 100, cost: b.cost })));
    return {
      id: q.id, number: q.number, folio: folioOf(q.number), customerId: q.customerId, customerName: q.customerId ? customers.get(q.customerId) ?? null : q.customerName, status: q.status as QuoteView['status'],
      expired: q.status === 'sent' && q.validUntil < today, validUntil: q.validUntil, note: q.note, orderId: q.orderId, orderNumber: q.orderId ? orders.get(q.orderId) ?? null : null, createdOn: q.createdOn, sentOn: q.sentOn,
      items: built.map((b) => b.view), totalCents: cents(t.total), costCents: cents(t.cost), profitCents: cents(t.profit), marginPct: Math.round(t.marginPct * 10) / 10,
    };
  });
}

export async function quoteList(deps: Deps, ex: Executor, ctx: Ctx, f: { status?: string | undefined; q?: string | undefined }) {
  const rows = await listQuotes(ex, ctx, { status: f.status });
  const all = await views(deps, ex, ctx, rows);
  const needle = f.q?.trim().toLocaleLowerCase('es');
  const items = needle ? all.filter((v) => [v.folio, v.customerName ?? '', ...v.items.map((i) => i.name)].some((t) => t.toLocaleLowerCase('es').includes(needle))) : all;
  return { items, page: 1, pageSize: items.length, total: items.length };
}

export async function quoteDetail(deps: Deps, ex: Executor, ctx: Ctx, id: string, opts: { deleted?: boolean } = {}): Promise<QuoteView> {
  const q = await getQuote(ex, ctx, id, opts);
  if (!q) throw notFound('quote');
  return (await views(deps, ex, ctx, [q]))[0]!;
}

// ---------- Writes ----------
/** Checks every item and returns the rows to store: only real changes stay in `overrides`; nothing is trusted from the client. */
async function itemRows(tx: Executor, ctx: Ctx, input: QuoteInput, nextId: () => string) {
  if (!input.items.length) throw new BusinessError('LINE_ITEMS_REQUIRED');
  const products = new Map((await listProducts(tx, ctx)).map((p) => [p.id, p]));
  const names = displayNames([...products.values()]);
  const c = await loadCostingContext(tx, ctx);
  const supplyIds = [...new Set(input.items.flatMap((i) => i.overrides?.supplies?.map((s) => s.supplyId) ?? []))];
  const supplies = new Map((await getSuppliesByIds(tx, ctx, supplyIds)).map((s) => [s.id, s]));
  return input.items.map((it: QuoteItemInput, index) => {
    const p = it.productId ? products.get(it.productId) : undefined;
    if (it.productId && !p) throw notFound('product');
    const name = p ? names.get(p.id) ?? p.name : it.name?.trim() ?? '';
    if (!name) throw invalid(index, 'name');
    const o = it.overrides ?? {};
    if (o.filaments) {
      const seen = new Set<string>();
      for (const f of o.filaments) {
        if (!c.filaments.has(f.filamentId)) throw notFound('filament');
        if (seen.has(f.filamentId)) throw invalid(index, 'filaments');
        seen.add(f.filamentId);
      }
    }
    if (o.printerId && !c.printers.has(o.printerId)) throw notFound('printer');
    for (const s of o.supplies ?? []) {
      const sup = supplies.get(s.supplyId);
      if (!sup || sup.deletedAt) throw notFound('supply');
      if (sup.archivedAt) throw new BusinessError('SUPPLY_ARCHIVED', { supplyId: s.supplyId });
      if (sup.usedIn !== 'piece') throw invalid(index, 'supplies');
    }
    for (const f of Object.keys(it.colorHours ?? {})) if (!c.filaments.has(f)) throw notFound('filament');
    return { id: nextId(), position: index, productId: p?.id ?? null, name, quantity: it.quantity, priceCents: it.priceCents, overrides: p ? realChanges(o, p) : o, colorHours: it.colorHours ?? {} };
  });
}

async function checkParty(tx: Executor, ctx: Ctx, input: QuoteInput) {
  if (input.customerId && !(await getCustomer(tx, ctx, input.customerId))) throw notFound('customer');
}

export async function createQuote(deps: Deps, ctx: Ctx, input: QuoteInput): Promise<QuoteView> {
  const id = await transaction(deps.db, async (tx) => {
    await checkParty(tx, ctx, input);
    const rows = await itemRows(tx, ctx, input, () => deps.ids.next());
    const today = deps.clock.today();
    const days = (await getSettings(tx, ctx))?.business.quoteValidDays ?? 15;
    const q = await insertQuote(tx, ctx, {
      id: deps.ids.next(), number: await nextQuoteNumber(tx, ctx), customerId: input.customerId ?? null, customerName: input.customerId ? null : input.customerName?.trim() || null,
      status: 'draft', validUntil: input.validUntil ?? addDays(today, days), note: input.note?.trim() || null, orderId: null, createdOn: today, sentOn: null,
    });
    await replaceQuoteItems(tx, ctx, q.id, rows);
    return q.id;
  });
  return quoteDetail(deps, deps.db, ctx, id);
}

/** An accepted quote is already an order and is not edited (QUOTE_NOT_EDITABLE). */
async function editable(tx: Executor, ctx: Ctx, id: string) {
  const q = await getQuote(tx, ctx, id, { forUpdate: true });
  if (!q) throw notFound('quote');
  if (q.status === 'accepted') throw new BusinessError('QUOTE_NOT_EDITABLE', { folio: folioOf(q.number) });
  return q;
}

export async function updateQuote(deps: Deps, ctx: Ctx, id: string, input: QuoteInput): Promise<QuoteView> {
  await transaction(deps.db, async (tx) => {
    const q = await editable(tx, ctx, id);
    await checkParty(tx, ctx, input);
    const rows = await itemRows(tx, ctx, input, () => deps.ids.next());
    await updateRow(tx, ctx, id, {
      customerId: input.customerId ?? null, customerName: input.customerId ? null : input.customerName?.trim() || null, validUntil: input.validUntil ?? q.validUntil, note: input.note?.trim() || null,
    });
    await replaceQuoteItems(tx, ctx, id, rows);
  });
  return quoteDetail(deps, deps.db, ctx, id);
}

export async function setQuoteStatus(deps: Deps, ctx: Ctx, id: string, input: QuoteStatusInput): Promise<QuoteView> {
  await transaction(deps.db, async (tx) => {
    await editable(tx, ctx, id);
    await updateRow(tx, ctx, id, input.status === 'sent' ? { status: 'sent', sentOn: deps.clock.today() } : { status: 'lost' });
  });
  return quoteDetail(deps, deps.db, ctx, id);
}

/** A quote that was not accepted goes away; «Deshacer» restores it. An accepted one is an order now. */
export async function deleteQuote(deps: Deps, ctx: Ctx, id: string): Promise<void> {
  await transaction(deps.db, async (tx) => {
    const q = await getQuote(tx, ctx, id, { forUpdate: true });
    if (!q) throw notFound('quote');
    if (q.status === 'accepted') throw new BusinessError('QUOTE_ALREADY_ACCEPTED', { folio: q.orderId ? (await getOrder(tx, ctx, q.orderId))?.number ?? null : null });
    await updateRow(tx, ctx, id, { deletedAt: deps.clock.now() });
  });
}

export async function restoreQuote(deps: Deps, ctx: Ctx, id: string): Promise<QuoteView> {
  await transaction(deps.db, async (tx) => {
    if (!(await getQuote(tx, ctx, id, { deleted: true, forUpdate: true }))) throw notFound('quote');
    await updateRow(tx, ctx, id, { deletedAt: null });
  });
  return quoteDetail(deps, deps.db, ctx, id);
}

/**
 * "Cliente aceptó": in one transaction the variants and new pieces that are needed are created and the order is created as Aceptado with the quote's
 * items and prices; the quote stays `accepted`, linked to it. Without the label an item needs, nothing is created (QUOTE_ITEM_NOT_PRODUCT).
 */
export async function acceptQuote(deps: Deps, ctx: Ctx, id: string, input: AcceptQuoteInput) {
  const out = await transaction(deps.db, async (tx) => {
    const q = await getQuote(tx, ctx, id, { forUpdate: true });
    if (!q) throw notFound('quote');
    if (q.status === 'accepted') throw new BusinessError('QUOTE_ALREADY_ACCEPTED', { folio: q.orderId ? (await getOrder(tx, ctx, q.orderId))?.number ?? null : null });
    const customerId = input.customerId ?? q.customerId;
    if (!customerId) throw new BusinessError('QUOTE_NEEDS_CUSTOMER');
    const items = await listQuoteItems(tx, ctx, [id]);
    const products = new Map((await listProducts(tx, ctx)).map((p) => [p.id, p]));
    const asked = new Map(input.variants.map((v) => [v.itemId, v]));
    const lines: { kind: 'piece'; productId: string; qty: number; priceCents: number }[] = [];
    for (const it of items) {
      const p = it.productId ? products.get(it.productId) : undefined;
      const changes = Object.keys(it.overrides).length > 0;
      if (p && !changes) { lines.push({ kind: 'piece', productId: p.id, qty: it.quantity, priceCents: it.priceCents }); continue; }
      const want = asked.get(it.id);
      if (!want || (p && !want.label)) throw new BusinessError('QUOTE_ITEM_NOT_PRODUCT', { itemId: it.id });
      const o = it.overrides;
      const parts: SaveProductInput = {
        name: p?.name ?? it.name, tags: p?.tags ?? [], mode: p?.mode as 'value' | 'formula' ?? 'value', priceCents: p ? p.priceCents : it.priceCents, marginPct: p?.marginPct ?? null,
        printerId: o.printerId !== undefined ? o.printerId : p?.printerId ?? null, hours: o.hours ?? p?.hours ?? 0, batchSize: p?.batchSize ?? 1, extrasCents: o.extrasCents ?? p?.extrasCents ?? 0,
        tracksStock: false, filaments: o.filaments ?? p?.filaments.map((f) => ({ filamentId: f.filamentId, grams: f.grams })) ?? [],
        supplies: o.supplies?.map((s) => ({ supplyId: s.supplyId, qty: s.quantity })) ?? p?.supplies.map((s) => ({ supplyId: s.supplyId, qty: s.qty })) ?? [],
        spec: p?.spec ?? null, note: p?.note ?? '', photoFileId: p?.photoFileId ?? null,
      };
      const made = p ? await saveVariantIn(deps, tx, ctx, p.id, { ...parts, variantLabel: want.label! }) : await createProductIn(deps, tx, ctx, parts);
      lines.push({ kind: 'piece', productId: made.id, qty: it.quantity, priceCents: it.priceCents });
    }
    const today = deps.clock.today();
    const channelId = input.channelId ?? (await listChannels(tx, ctx))[0]?.id;
    if (!channelId) throw notFound('channel');
    const order = await createOrderIn(deps, tx, ctx, {
      customerId, channelId, createdOn: today, dueOn: input.dueOn ?? addDays(today, 7), accepted: true, note: `Cotización ${folioOf(q.number)}`, items: lines,
      ...(input.depositCents ? { depositCents: input.depositCents } : {}),
    });
    await updateRow(tx, ctx, id, { status: 'accepted', orderId: order.id, customerId });
    return order;
  });
  return { quote: await quoteDetail(deps, deps.db, ctx, id), order: await orderDetail(deps, deps.db, ctx, out.id), warnings: out.warnings };
}
