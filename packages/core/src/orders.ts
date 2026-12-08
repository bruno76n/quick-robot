// Orders (docs/04 §7): totals, payment, states, next step, and what marking ready and delivering write.
import { failureExcess, failureReserve } from './failures';
import { round2 } from './money';
import { splitStockKey, stockKey } from './fil-swap';
import { itemCost, itemFilKey, itemPieces, itemStockNeed, itemToPrintCount, itemTotal, type LineItemData } from './line-items';
import type { OrderStatus } from './stock';

export const ORDER_FLOW: readonly OrderStatus[] = ['quoted', 'accepted', 'in_production', 'ready', 'delivered'];

export interface OrderSupplyData { quantity: number; unitCost: number }
export interface OrderData { status: OrderStatus; items: readonly LineItemData[]; commissionPct: number; payments: readonly number[]; supplies?: readonly OrderSupplyData[];
  /** Losses of the print failures linked to the order, pesos, and the failures % of the workshop (ronda 6 §2.3). */
  failureLosses?: readonly number[]; failurePct?: number }

export const orderTotal = (o: Pick<OrderData, 'items'>) => o.items.reduce((a, it) => a + itemTotal(it), 0);
/** Supplies spent on the order as a whole, copied at their cost of the day (docs/04 §7, case 7.3). */
export const orderSuppliesCost = (o: Pick<OrderData, 'supplies'>) => (o.supplies ?? []).reduce((a, s) => a + s.quantity * s.unitCost, 0);
export const orderItemsCost = (o: Pick<OrderData, 'items'>) => o.items.reduce((a, it) => a + itemCost(it), 0);
/** Reserve already inside the cost of the articles, and what the order's failures add above it (ronda 6 §2.3). */
export const orderFailureReserve = (o: Pick<OrderData, 'items' | 'failurePct'>) => failureReserve(orderItemsCost(o), o.failurePct ?? 0);
export const orderFailureExcess = (o: Pick<OrderData, 'items' | 'failurePct' | 'failureLosses'>) => failureExcess(o.failureLosses ?? [], orderFailureReserve(o));
export const orderCost = (o: Pick<OrderData, 'items' | 'supplies' | 'failurePct' | 'failureLosses'>) => orderItemsCost(o) + orderSuppliesCost(o) + orderFailureExcess(o);
export const orderCommission = (o: OrderData) => (orderTotal(o) * o.commissionPct) / 100;
export const orderProfit = (o: OrderData) => orderTotal(o) - orderCommission(o) - orderCost(o);
export const orderPaid = (o: Pick<OrderData, 'payments'>) => o.payments.reduce((a, x) => a + x, 0);
/** Owed: 0 if cancelled; otherwise max(0, total − paid) (case 7.1). */
export const orderOwed = (o: OrderData) => (o.status === 'cancelled' ? 0 : Math.max(0, round2(orderTotal(o) - orderPaid(o))));
export const orderPieces = (o: Pick<OrderData, 'items'>) => o.items.reduce((a, it) => a + itemPieces(it), 0);
export const orderToPrint = (o: Pick<OrderData, 'items'>) => o.items.reduce((a, it) => a + itemToPrintCount(it), 0);
export const isActive = (s: OrderStatus) => s !== 'delivered' && s !== 'cancelled';

export type OrderStep = 'accept' | 'start_production' | 'ready' | 'deliver';
/** The next step of the order; "accepted" with nothing to print goes straight to ready (shortcut of §7). */
export function nextStep(o: Pick<OrderData, 'status' | 'items'>): OrderStep | null {
  switch (o.status) {
    case 'quoted': return 'accept';
    case 'accepted': return o.items.length && orderToPrint(o) === 0 ? 'ready' : 'start_production';
    case 'in_production': return 'ready';
    case 'ready': return 'deliver';
    default: return null;
  }
}

/** States from which a transition is valid (ORDER_INVALID_STATE otherwise). */
export function allowedFrom(step: OrderStep | 'cancel' | 'reassign', o: Pick<OrderData, 'status' | 'items'>): OrderStatus[] {
  switch (step) {
    case 'accept': return ['quoted'];
    case 'start_production': return ['accepted'];
    case 'reassign': return ['in_production'];
    case 'ready': return orderToPrint(o) === 0 ? ['accepted', 'in_production'] : ['in_production'];
    case 'deliver': return ['ready'];
    case 'cancel': return ['quoted', 'accepted', 'in_production', 'ready'];
  }
}

/** A movement of Existencias on one shelf; `filKey` only when the pieces are in another filament (ronda 10 §2.5). */
export interface ShelfMovement { productId: string; filKey?: string; qty: number }
const onShelf = (key: string, qty: number): ShelfMovement => { const { productId, filKey } = splitStockKey(key); return filKey ? { productId, filKey, qty } : { productId, qty }; };

/**
 * Marking ready: every needed piece that tracks stock stays reserved (stk), and the printed ones enter stock as
 * "order_print" (case 7.2: 10 needed, 4 from the shelf → reserved 10, +6). Each on the shelf of its filament (case R10.5): `reserved` is
 * keyed like `stockKey` (the piece's id without a change).
 */
export function planReady(items: readonly LineItemData[], tracksStock: (productId: string) => boolean) {
  const need: Record<string, number> = {};
  const fromShelf: Record<string, number> = {};
  for (const it of items) {
    for (const [key, n] of Object.entries(itemStockNeed(it))) need[key] = (need[key] ?? 0) + n;
    const fk = itemFilKey(it);
    for (const [id, n] of Object.entries(it.fromStock ?? {})) { const key = stockKey(id, fk); fromShelf[key] = (fromShelf[key] ?? 0) + n; }
  }
  const reserved: Record<string, number> = {};
  const movements: ShelfMovement[] = [];
  for (const [key, n] of Object.entries(need)) {
    if (!tracksStock(splitStockKey(key).productId)) continue;
    reserved[key] = n;
    const printed = n - Math.min(n, fromShelf[key] ?? 0);
    if (printed) movements.push(onShelf(key, printed));
  }
  return { reserved, movements };
}

/** Delivering takes the reserved pieces out of stock (case 7.2: −10), each from the shelf of its filament. */
export const planDelivery = (reserved: Readonly<Record<string, number>>): ShelfMovement[] => Object.entries(reserved).filter(([, n]) => n > 0).map(([key, n]) => onShelf(key, -n));
