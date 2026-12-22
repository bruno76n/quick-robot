// Typed client of Pedidos (docs/12 §7), written by hand from packages/server/src/usecases/sell/orders.ts.
import type { OrderUpdateInput, Page } from '@app/contract';
import { useQuery } from '@tanstack/react-query';
import { qs, request } from '../../lib/api';
import { keys } from '../../lib/queries';

export type OrderStatus = 'quoted' | 'accepted' | 'in_production' | 'ready' | 'delivered' | 'cancelled';
export type OrderStep = 'accept' | 'start_production' | 'ready' | 'deliver';

export interface PartRef { productId: string; name: string; qty: number }
export interface ListJob { printerId: string; printerName: string; progress: number; remainingMinutes: number; waitMinutes: number; position: number }
export interface OrderListItem {
  id: string; number: number; customerId: string; customer: string; status: OrderStatus; createdOn: string; dueOn: string; readyOn: string | null; deliveredOn: string | null;
  channel: string; itemsText: string; totalCents: number; paidCents: number; owedCents: number; profitCents: number;
  origins: { fromStock: number; toPrint: number }; queueProgress: number | null; queueRemainingMinutes: number | null; nextStep: OrderStep | null;
  items: { id: string; kind: 'piece' | 'set'; productId: string | null; name: string; qty: number; totalCents: number; parts: PartRef[]; fromStock: Record<string, number>; printerId: string | null;
    /** Ronda 10: the item in another filament (only when it changed); a plate row for it prints in that one. */ filamentOverrides?: FilamentOverride[] }[];
  jobs: ListJob[];
}

import type { ItemOption } from '../sales/api';

export interface OrderPart { productId: string; name: string; qty: number; listCents: number; costCents: number }
export interface OrderItem {
  id: string; kind: 'piece' | 'set'; productId: string | null; collectionId: string | null; name: string; qty: number; priceCents: number; listCents: number; costCents: number;
  extrasCents: number; totalCents: number; parts: OrderPart[]; fromStock: Record<string, number>; toPrint: number; printerId: string | null; printerName: string | null;
  /** The slicer's time and grams of what is printed (ronda 5); empty = the pieces' own. */
  printBatches: { productId: string; n: number; minutes: number; grams: { filamentId: string; grams: number }[] }[];
  /** Ronda 7: the cost was corrected (costBeforeCents is the original unit cost) and what the item spent, or its recipe asks for. */
  costRevised: boolean; costBeforeCents: number | null; spentSupplies: { supplyId: string; name: string; unit: string; quantity: number }[];
  /** Ronda 10: the piece in another filament (only when it changed): what changed per slot, and every slot as it is printed. */
  filamentOverrides?: FilamentOverride[]; filaments?: SlotView[];
  /** Ronda 10 §3.2: the options chosen, as they were when ordered. */
  options?: ItemOption[];
  /** Ronda 11 §2: the pieces of the options of products of the item `optionOf` (price and cost 0; reserved and printed as any). */
  optionOf?: string;
}
export interface FilamentOverride { slot: number; filamentId: string; grams: number }
export interface SlotView { slot: number; filamentId: string; name: string; hex: string; grams: number; changed: boolean }
export interface OrderSupplyView { supplyId: string; name: string; unit: string; quantity: number; unitCostCents: number }
export interface OrderQueueEntry {
  id: string; orderId: string; orderNumber: number; text: string; minutes: number; startedAt: string | null; remainingMinutes: number; progress: number; waitMinutes: number;
  position: number; printerId: string; printerName: string;
}
export interface OrderDetail {
  id: string; number: number; status: OrderStatus; customerId: string; customer: { id: string; name: string; phone: string; type: string; hasLogo: boolean; logoUrl: string | null } | null;
  channelId: string; channel: string; commissionPct: number; note: string; createdOn: string; dueOn: string; productionOn: string | null; readyOn: string | null; deliveredOn: string | null;
  filamentDeducted: boolean; runsLogged: boolean; stockReserved: Record<string, number> | null; cancellation: { on: string; reason: string; refundCents: number; retainedCents?: number; lossCents?: number } | null;
  /** Ronda 7 §2.6: what the cancel dialog proposes as a loss (filament spent without logging prints); 0 when nothing applies. */
  suggestedLossCents: number;
  items: OrderItem[]; payments: { id: string; on: string; amountCents: number; note: string }[];
  totals: { totalCents: number; commissionCents: number; costCents: number; profitCents: number; paidCents: number; owedCents: number };
  supplies: OrderSupplyView[]; suppliesCostCents: number;
  /** Failed prints charged to the order (ronda 6): the reserve covers them first; what passes it is already in totals.costCents. */
  failures: { runId: string; on: string; lossCents: number }[]; failureReserveCents: number; failureExcessCents: number;
  queue: OrderQueueEntry[]; material: { needs: { filamentId: string; grams: number }[]; shortfall: unknown[] }; nextStep: OrderStep | null;
}

const enc = encodeURIComponent;
export interface DeletedOrder { id: string; number: number; customer: string; status: OrderStatus; itemsText: string; totalCents: number; deletedAt: string }
export const ordersApi = {
  deleted: () => request<{ items: DeletedOrder[] }>('GET', '/orders/deleted'),
  list: (p: { view?: 'board' | 'list' | 'calendar'; month?: string; status?: string; pageSize?: number }) => request<Page<OrderListItem>>('GET', `/orders${qs({ ...p, pageSize: p.pageSize ?? 200 })}`),
  get: (id: string) => request<OrderDetail>('GET', `/orders/${enc(id)}`),
  accept: (id: string) => request<OrderDetail>('POST', `/orders/${enc(id)}/accept`),
  start: (id: string, input: { assignments: { lineItemId: string; printerId: string; startSpools?: { filamentId: string; spoolId: string }[]; filamentOverrides?: FilamentOverride[] }[]; deductFilament: boolean; batches?: { lineItemId: string; printBatches: { productId: string; minutes: number; grams: { filamentId: string; grams: number }[] }[] }[] }) => request<OrderDetail>('POST', `/orders/${enc(id)}/start-production`, input),
  update: (id: string, input: OrderUpdateInput) => request<OrderDetail>('PUT', `/orders/${enc(id)}`, input),
  reassign: (id: string, input: { assignments: { lineItemId: string; printerId: string }[] }) => request<OrderDetail>('POST', `/orders/${enc(id)}/reassign-printers`, input),
  ready: (id: string) => request<OrderDetail>('POST', `/orders/${enc(id)}/ready`),
  deliver: (id: string, input: { on: string; collectCents?: number }) => request<{ order: OrderDetail; saleId: string }>('POST', `/orders/${enc(id)}/deliver`, input),
  cancel: (id: string, input: { reason: string; refundCents?: number; lossCents?: number }) => request<OrderDetail>('POST', `/orders/${enc(id)}/cancel`, input),
  pay: (id: string, input: { on: string; amountCents: number; note?: string }) => request<OrderDetail>('POST', `/orders/${enc(id)}/payments`, input),
  removePayment: (id: string, paymentId: string) => request<OrderDetail>('DELETE', `/orders/${enc(id)}/payments/${enc(paymentId)}`),
  remove: (id: string) => request<void>('DELETE', `/orders/${enc(id)}`),
  restore: (id: string) => request<OrderDetail>('POST', `/orders/${enc(id)}/restore`),
  finishJob: (printerId: string, entryId: string) => request<{ orderId: string; readyTriggered: boolean }>('POST', `/printers/${enc(printerId)}/queue/${enc(entryId)}/finish`),
};

export const useOrderList = (view: 'board' | 'list' | 'calendar', month?: string) =>
  useQuery({ queryKey: [...keys.orders, 'list', view, month ?? ''], queryFn: async () => (await ordersApi.list({ view, ...(month ? { month } : {}) })).data });
export const useOrder = (id: string | undefined) =>
  useQuery({ queryKey: [...keys.orders, 'detail', id], queryFn: async () => (await ordersApi.get(id!)).data, enabled: !!id, retry: false });

/** What every order write touches (docs/12 §7 "Invalidan"). */
export const ORDER_TOUCHES = ['orders', 'stock', 'printers', 'filaments', 'printRuns', 'sales', 'customers', 'reports', 'home', 'purchases', 'products', 'collections'] as const;

/** Mockup class names of each status (e-cotizado, …) and the chip tone. */
export const STATUS_CLASS: Record<OrderStatus, string> = { quoted: 'cotizado', accepted: 'aceptado', in_production: 'produccion', ready: 'listo', delivered: 'entregado', cancelled: 'cancelado' };
export const STATUS_TONE = { quoted: '', accepted: '', in_production: 'info', ready: 'ok', delivered: '', cancelled: 'bad' } as const;
export const STEPS: OrderStatus[] = ['quoted', 'accepted', 'in_production', 'ready', 'delivered'];
export const isActive = (s: OrderStatus) => s !== 'delivered' && s !== 'cancelled';
