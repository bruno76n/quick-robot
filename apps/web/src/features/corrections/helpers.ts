// Pure helpers of the correction dialogs (ronda 7): no I/O, so they are tested on their own.
import type { CorrectionView, RecalcPreview, SplitPreview } from '@app/contract';
import { splitCheck } from '@app/core';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { date, listOf, number1 } from '../../lib/format';
import { parseNumber } from '../../lib/input';

/** What the person types for one part of a split: pesos for the unit cost (up to three decimals: $0.885). */
export interface PartDraft { name: string; unit: string; qty: string; cost: string }

/** Cents with up to two decimals of a cent, as the API takes them ($0.885 → 88.5). */
export const unitCents = (pesos: number) => Math.round(pesos * 10_000) / 100;
export const qty2 = (v: number) => Math.round(v * 100) / 100;

export const partQuantity = (p: PartDraft) => qty2(Math.max(0, parseNumber(p.qty)));
export const partUnitCents = (p: PartDraft) => unitCents(Math.max(0, parseNumber(p.cost)));
/** Total of one part, in pesos (what the row shows next to its cost). */
export const partTotal = (p: PartDraft) => Math.round(partQuantity(p) * partUnitCents(p)) / 100;

export interface SumState { totalCents: number; paidCents: number; diffCents: number; matches: boolean; kind: 'ok' | 'less' | 'more' }

/** §2.4: the parts must add up to what was paid, to one cent. `diffCents` > 0 means something is missing. */
export function sumState(paidCents: number, parts: readonly PartDraft[]): SumState {
  const check = splitCheck(paidCents / 100, parts.map((p) => ({ quantity: partQuantity(p), unitCost: partUnitCents(p) / 100 })));
  return { totalCents: Math.round(check.total * 100), paidCents, diffCents: check.diffCents, matches: check.matches, kind: check.matches ? 'ok' : check.diffCents > 0 ? 'less' : 'more' };
}

/** The text key of the live message and the amounts (in cents) it needs. */
export function sumMessage(s: SumState): { key: 'sumOk' | 'sumLess' | 'sumMore'; aCents: number; bCents: number; xCents: number } {
  return { key: s.kind === 'ok' ? 'sumOk' : s.kind === 'less' ? 'sumLess' : 'sumMore', aCents: s.totalCents, bCents: s.paidCents, xCents: Math.abs(s.diffCents) };
}

const key = (s: string) => s.trim().toLocaleLowerCase('es');

/** The parts can be sent: 2 to 10, each with a name (not repeated), a quantity above zero and a cost. */
export function partsValid(parts: readonly PartDraft[]): boolean {
  if (parts.length < 2 || parts.length > 10) return false;
  const names = new Set(parts.map((p) => key(p.name)));
  return names.size === parts.length && parts.every((p) => p.name.trim() !== '' && partQuantity(p) > 0 && parseNumber(p.cost) >= 0);
}

export type SpentItem = SplitPreview['items'][number];

/** Step 2 starts filled: the first part takes what the system took, the others zero (the person says what each really used). */
export function defaultFill(items: readonly SpentItem[], partCount: number): Record<string, string[]> {
  return Object.fromEntries(items.map((i) => [i.lineItemId, Array.from({ length: partCount }, (_, n) => (n === 0 ? String(i.taken) : '0'))]));
}

/** Keeps what was typed when the number of parts changes. */
export function resizeFill(fill: Record<string, string[]>, items: readonly SpentItem[], partCount: number): Record<string, string[]> {
  return Object.fromEntries(items.map((i) => {
    const row = fill[i.lineItemId] ?? [String(i.taken)];
    return [i.lineItemId, Array.from({ length: partCount }, (_, n) => row[n] ?? '0')];
  }));
}

export function buildConsumption(items: readonly SpentItem[], fill: Record<string, string[]>) {
  return items.map((i) => ({ lineItemId: i.lineItemId, parts: (fill[i.lineItemId] ?? []).map((q, part) => ({ part, quantity: qty2(Math.max(0, parseNumber(q))) })) }));
}

/** A quantity of a supply the API accepts: 0 to 100,000 with two decimals. */
export const quantityOk = (v: string) => { const n = parseNumber(v, Number.NaN); return Number.isFinite(n) && n >= 0 && n <= 100_000; };

/** The correction that explains the cost of an order or sale (the latest one in force that lists it). */
export function revisionOf(list: readonly CorrectionView[] | undefined, ids: { orderId?: string | null; saleId?: string | null }): CorrectionView | undefined {
  return (list ?? []).filter((c) => !c.undoneAt && affects(c, ids)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}
function affects(c: CorrectionView, ids: { orderId?: string | null; saleId?: string | null }): boolean {
  const orders = ((c.summary.effect as { orders?: { orderId: string; saleId: string | null }[] } | undefined)?.orders) ?? [];
  return orders.some((o) => (ids.orderId && o.orderId === ids.orderId) || (ids.saleId && o.saleId === ids.saleId));
}

export type Reason = 'recipe' | 'count' | 'lost' | 'other';

/** Why the cost changed, for «antes … · fecha · razón» (order and sale) and the history. */
export function reasonText(c: CorrectionView): string {
  const R = es.screens.corrections;
  if (c.kind === 'split_supply') return t('screens.corrections.reasonSplit', { name: String((c.summary.split as { oldName?: string } | undefined)?.oldName ?? '') });
  if (c.kind === 'recipe_change') return R.reasonsShort.recipe;
  if (c.kind === 'recalc_consumption') return R.kindRecalc;
  return c.reason ? R.reasons[c.reason] : '';
}

const signedQty = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${number1(Math.abs(n))}`;

/** The two lines a correction has in the history: what it was and what it touched. */
export function correctionLines(c: CorrectionView): { title: string; sub: string } {
  const s = c.summary as { recalc?: { since?: string | null; supplies?: { name: string; deltaQty?: number }[]; orders?: unknown[] }; split?: { oldName?: string }; orderNumber?: number; itemName?: string; productName?: string; effect?: { stock?: { name: string }[]; orders?: unknown[] } };
  const orders = s.effect?.orders?.length ?? 0;
  if (c.kind === 'recalc_consumption') return { title: es.screens.corrections.kindRecalc, sub: t('screens.corrections.kindRecalcSub', {
    supplies: listOf((s.recalc?.supplies ?? []).map((x) => x.name)), count: s.recalc?.orders?.length ?? 0,
    since: s.recalc?.since ? t('screens.corrections.kindRecalcSince', { date: date(s.recalc.since) }) : '',
    changes: listOf((s.recalc?.supplies ?? []).map((x) => signedQty(x.deltaQty ?? 0))),
  }) };
  if (c.kind === 'split_supply') return { title: t('screens.corrections.kindSplit', { name: s.split?.oldName ?? '' }), sub: t('screens.corrections.kindSplitSub', { parts: listOf((s.effect?.stock ?? []).slice(1).map((x) => x.name)), count: orders }) };
  if (c.kind === 'order_consumption') return { title: t('screens.corrections.kindConsumption', { n: s.orderNumber ?? '' }), sub: t('screens.corrections.kindConsumptionSub', { item: s.itemName ?? '', reason: c.reason ? es.screens.corrections.reasons[c.reason] : '' }) };
  return { title: t('screens.corrections.kindRecipe', { name: s.productName ?? '' }), sub: t('screens.corrections.kindRecipeSub', { count: orders }) };
}

type RecalcSupply = RecalcPreview['supplies'][number];

/** What the dialog shows for each supply once some are unchecked: «Quedaría» goes back to «Hoy» and the change to 0. */
export function recalcRows(supplies: readonly RecalcSupply[], off: ReadonlySet<string>) {
  return supplies.map((s) => {
    const on = !off.has(s.supplyId);
    return { ...s, on, change: on ? Math.round((s.stockAfter - s.stockBefore) * 100) / 100 : 0, after: on ? s.stockAfter : s.stockBefore };
  });
}
/** Supplies that go to the server: the checked ones (the button counts them; with none it stays off). */
export const recalcChecked = (supplies: readonly RecalcSupply[], off: ReadonlySet<string>) => supplies.filter((s) => !off.has(s.supplyId)).map((s) => s.supplyId);
/** Distinct orders in the rows of some supplies. */
export const recalcOrderCount = (supplies: readonly RecalcSupply[]) => new Set(supplies.flatMap((s) => s.rows.map((r) => r.orderId))).size;

/** A correction that moved stock but left costs and profit alone (a recalculation; a split without the cost box). */
export const noProfitEffect = (c: CorrectionView) => c.kind === 'recalc_consumption' || (c.kind === 'split_supply' && c.summary.costChanged === false);

/** «Por pedido»: the same rows grouped by order (as the mockup does), each line keeping its supply so unchecked ones can dim. */
export function recalcByOrder(supplies: readonly RecalcSupply[], off: ReadonlySet<string>) {
  const orders = new Map<string, { orderId: string; orderNumber: number; product: string; pieces: number; spentOn: string; lines: { key: string; supplyId: string; name: string; perPiece: number; should: number; deducted: number; diff: number; on: boolean; lessThanTaken: boolean }[] }>();
  for (const s of supplies) {
    for (const r of s.rows) {
      const o = orders.get(r.orderId) ?? { orderId: r.orderId, orderNumber: r.orderNumber, product: r.product, pieces: r.pieces, spentOn: r.spentOn, lines: [] };
      o.lines.push({ key: `${r.lineItemId}-${s.supplyId}`, supplyId: s.supplyId, name: s.name, perPiece: r.pieces ? Math.round((r.should / r.pieces) * 100) / 100 : 0, should: r.should, deducted: r.deducted, diff: r.diff, on: !off.has(s.supplyId), lessThanTaken: r.lessThanTaken });
      orders.set(r.orderId, o);
    }
  }
  return [...orders.values()].sort((a, b) => a.orderNumber - b.orderNumber);
}
