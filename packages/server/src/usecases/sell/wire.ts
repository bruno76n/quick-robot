// Phase 3 fills the hooks that phase 2 left for stock, sales, queues, profit and channel usage.
import { soldTotals, usageOf } from '@app/db';
import { printerHooks } from '../printers';
import { productHooks } from '../products';
import { setChannelUsage } from '../settings';
import { queueViews } from './queue';
import { grossProfitAndExpensesFast as grossProfitAndExpenses } from './fast';
import { activeOrderFolios, shelvesOf, stockOf } from './stock';
import { loadStock } from './common';

productHooks.stock = stockOf;
productHooks.activeOrderFolios = activeOrderFolios;
productHooks.sold = soldTotals;
productHooks.shelves = shelvesOf;
productHooks.shelfFree = async (tx, ctx, keys) => { const st = await loadStock(tx, ctx); return new Map(keys.map((k) => [k, st.free(k)])); };
printerHooks.queue = async (tx, ctx, printerIds, now) => {
  const q = await queueViews(tx, ctx, { printerIds }, now, { hexes: true });
  return new Map([...q].map(([id, list]) => [id, list.map((e) => ({ id: e.id, orderId: e.orderId, orderNumber: e.orderNumber, text: e.text, minutes: e.minutes, startedAt: e.startedAt, remainingMinutes: e.remainingMinutes, progress: e.progress, hexes: e.hexes ?? [] }))]));
};
printerHooks.grossProfitAndExpenses = grossProfitAndExpenses;
setChannelUsage((tx, ctx, channelId) => usageOf(tx, ctx, { channelId }));
