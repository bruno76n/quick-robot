// «Cambiar filamento / precio» of an order item sends the whole order with updateOrder: each item keeps its options (ronda 10 §3.2,
// ronda 11 with the count of a repeated pick) and the pieces of the options are not sent (the server makes them again).
import { describe, expect, it } from 'vitest';
import type { OrderItem } from './api';
import { orderItemsInput } from './ItemFilament';

const opt = (optionId: string, count?: number) => ({ groupId: 'g', group: 'Teclas', optionId, name: optionId, hex: null, supplyId: null, costCents: 0, priceDeltaCents: 0, ...(count ? { count } : {}) });
const item = (over: Partial<OrderItem>) => ({ id: 'i', kind: 'piece', productId: 'p', qty: 1, priceCents: 7900, fromStock: {}, ...over }) as OrderItem;

describe('orderItemsInput', () => {
  it('keeps the options of each item, with the count of a repeated pick, and leaves out the pieces of the options', () => {
    const items = [
      item({ id: 'llav', productId: 'llavero', options: [opt('color'), opt('negra', 2), opt('amarilla')] }),
      item({ id: 'tec', productId: 'tecla', qty: 2, priceCents: 0, optionOf: 'llav', fromStock: { tecla: 2 } }),
      item({ id: 'vaso', productId: 'vaso', priceCents: 12000 }),
    ];
    expect(orderItemsInput(items)).toEqual([
      { id: 'llav', input: { kind: 'piece', productId: 'llavero', qty: 1, priceCents: 7900, options: ['color', { optionId: 'negra', count: 2 }, 'amarilla'] } },
      { id: 'vaso', input: { kind: 'piece', productId: 'vaso', qty: 1, priceCents: 12000 } },
    ]);
  });
});
