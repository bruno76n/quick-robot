// What the builder sends and reads (docs/12 §6–7). Types mirror packages/server/src/usecases/sell/orders.ts.
import type { OrderInput, OrderUpdateInput, SaleInput } from '@app/contract';
import { request } from '../../lib/api';
import type { ItemOption, SaleDetail } from '../sales/api';

export interface OrderForEdit {
  id: string; number: number; status: string; customerId: string; channelId: string; note: string; createdOn: string; dueOn: string;
  items: { id: string; kind: 'piece' | 'set'; productId: string | null; collectionId: string | null; qty: number; priceCents: number; fromStock: Record<string, number>; freeNow: Record<string, number>; printBatches?: { productId: string; n: number; minutes: number; grams: { filamentId: string; grams: number }[] }[];
    /** Ronda 10: the item in another filament (only when it changed). */ filamentOverrides?: { slot: number; filamentId: string; grams: number }[];
    /** Ronda 10 §3.2: the options chosen, frozen with the item. */ options?: ItemOption[];
    /** Ronda 11 §2: the pieces of the options of products of another item (the server makes them again on saving). */ optionOf?: string }[];
  supplies?: { supplyId: string; name: string; unit: string; quantity: number; unitCostCents: number }[];
  totals: { totalCents: number };
}

export const builderApi = {
  order: (id: string) => request<OrderForEdit>('GET', `/orders/${id}`),
  createSale: (input: SaleInput) => request<SaleDetail>('POST', '/sales', input),
  createOrder: (input: OrderInput) => request<OrderForEdit>('POST', '/orders', input),
  updateOrder: (id: string, input: OrderUpdateInput) => request<OrderForEdit>('PUT', `/orders/${id}`, input),
};
