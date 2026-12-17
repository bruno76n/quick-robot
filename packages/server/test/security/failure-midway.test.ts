// A failure halfway through any write use case leaves nothing written (docs/11 A10, docs/12 §11).
// WRITE_ROUTES must list every write route; a new one without a case makes the test fail. Each case is
// run with a failure injected at write #1, #2, … until it succeeds; every failed run must leave A unchanged.
import { schema, type Ctx } from '@app/db';
import { eq, getTableColumns, getTableName, isTable } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Deps } from '../../src/deps';
import { addSpool } from '../../src/usecases/add-spool';
import { completeMaintenance, createMaintenanceTask, createPrinter, deleteMaintenanceTask, deletePrinter, restorePrinter, updateMaintenanceTask, updatePrinter } from '../../src/usecases/printers';
import { deleteCollection, deleteProduct, restoreCollection, restoreProduct, saveCollection, saveProduct, saveProductAsVariant } from '../../src/usecases/products';
import { addChannel, removeChannel, setMaterialDensity, updateChannel, updateSettings } from '../../src/usecases/settings';
import { deleteSpool, finishSpool, recordSpoolMovement, restoreSpool, updateSpool, weighSpool } from '../../src/usecases/spools';
import { createSupplier, deleteSupplier, restoreSupplier, updateSupplier } from '../../src/usecases/suppliers';
import { createSupply, deleteSupply, recordSupplyMovement, recordSupplyPurchase, restoreSupply, updateSupply } from '../../src/usecases/supplies';
import { uploadFile } from '../../src/usecases/files';
import { correctOrderConsumption } from '../../src/usecases/corrections/consumption';
import { undoCorrection } from '../../src/usecases/corrections/history';
import { applyRecipeChange } from '../../src/usecases/corrections/recipe';
import { recalcConsumption } from '../../src/usecases/corrections/recalc';
import { splitSupply } from '../../src/usecases/corrections/split';
import { acceptQuote, createQuote, deleteQuote, restoreQuote, setQuoteStatus, updateQuote } from '../../src/usecases/quotes';
import { createCustomer, deleteCustomer, removeCustomerLogo, restoreCustomer, updateCustomerUc } from '../../src/usecases/sell/customers';
import {
  acceptOrder, cancelOrder, createOrder, deleteOrder, deleteOrderPayment, deliverOrder, markOrderReady, reassignPrinters, recordOrderPayment, restoreOrder,
  startProduction, updateOrderUc,
} from '../../src/usecases/sell/orders';
import { deletePrintRun, finishQueueEntry, linkPrintRun, logPrintRun } from '../../src/usecases/sell/production';
import { discardParts, logPlate } from '../../src/usecases/sell/plates';
import { createExpense, deleteExpense, restoreExpense, updateExpenseUc } from '../../src/usecases/sell/reports';
import { createSale, deleteSale, deleteSalePayment, recordSalePayment, restoreSale, returnSale, updateSaleUc } from '../../src/usecases/sell/sales';
import { adjustStock, enableStockTracking } from '../../src/usecases/sell/stock';
import { clearWorkspace, createBackup, exportData, importWorkspace, restoreBackup } from '../../src/usecases/workspace-data';
import { readFileSync } from 'node:fs';
import { failOnWrite, validSpool } from '../harness';
import { first, seededHarness, type Seeded } from '../seeded';

let s: Seeded;
beforeAll(async () => { s = await seededHarness(); }, 120_000);
afterAll(() => s.h.close());

type Run = (d: Deps, c: Ctx, target: string) => Promise<unknown>;
interface Case { setup?: (c: Ctx) => Promise<string>; run: Run; readOnly?: boolean; maxN?: number }
const product = (name: string) => ({ name, tags: [], mode: 'value' as const, priceCents: 100, hours: 1, batchSize: 1, extrasCents: 0, tracksStock: false, filaments: [{ filamentId: first(s.a.filament), grams: 10 }], supplies: [{ supplyId: first(s.a.supply), qty: 1 }], note: '' });
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const d0 = () => s.h.deps;
let k = 0;
const uniq = (p: string) => `${p} ${++k}`;

// Fresh targets made with the normal deps, so cases do not depend on each other.
const newSpool = async (c: Ctx) => (await addSpool(d0(), c, validSpool({ filament: { material: 'PLA', color: uniq('Tono') } }))).spool.id;
const newSupply = async (c: Ctx) => (await createSupply(d0(), c, { name: uniq('Insumo'), unit: 'pza', costCents: 100, minimum: 1, note: '', initialStock: 10 })).id;
const newSupplier = async (c: Ctx) => (await createSupplier(d0(), c, { name: uniq('Proveedor'), phone: '', brands: '', note: '' })).id;
const newPrinter = async (c: Ctx) => (await createPrinter(d0(), c, { name: uniq('Impresora'), costCents: 100, lifeHours: 10, maintenanceCentsPerHour: 0, kw: 0 })).id;
const newTask = async (c: Ctx) => { const p = await newPrinter(c); const t = await createMaintenanceTask(d0(), c, p, { task: 'T', everyHours: 10 }); return `${p}|${t.id}`; };
const newProduct = async (c: Ctx) => (await saveProduct(d0(), c, product(uniq('Pieza')))).id;
const newCollection = async (c: Ctx) => (await saveCollection(d0(), c, { name: uniq('Set'), tags: [], parts: [{ productId: first(s.a.product), qty: 1 }], extrasCents: 0, note: '' })).id;
const newChannel = async (c: Ctx) => (await addChannel(d0(), c, { name: uniq('Canal'), commissionPct: 0 })).id;
const deleted = (make: (c: Ctx) => Promise<string>, del: (d: Deps, c: Ctx, id: string) => Promise<unknown>) => async (c: Ctx) => { const id = await make(c); await del(d0(), c, id); return id; };
const split = (t: string) => t.split('|') as [string, string];
const ch = () => first(s.a.channel);
const pr = () => first(s.a.printer);
const stockPiece = async (c: Ctx) => { const id = await newProduct(c); await enableStockTracking(d0(), c, id, { initialCount: 10 }); return id; };
const newCustomer = async (c: Ctx) => (await createCustomer(d0(), c, { name: uniq('Cliente'), type: 'Persona' })).id;
const saleOf = async (c: Ctx, paidNowCents?: number) => {
  const p = await stockPiece(c);
  return (await createSale(d0(), c, { on: '2026-11-01', channelId: ch(), items: [{ kind: 'piece', productId: p, qty: 2, priceCents: 5000 }], ...(paidNowCents === undefined ? {} : { paidNowCents }) })).id;
};
const orderOf = async (c: Ctx, to: 'quoted' | 'accepted' | 'in_production' | 'ready', fromStock = false) => {
  const p = fromStock ? await stockPiece(c) : await newProduct(c);
  const o = (await createOrder(d0(), c, { customerId: first(s.a.customer), channelId: ch(), createdOn: '2026-11-01', dueOn: '2026-11-05', accepted: to !== 'quoted', depositCents: 1000, items: [{ kind: 'piece', productId: p, qty: 2, priceCents: 5000, ...(fromStock ? { fromStock: { [p]: 2 } } : {}) }] })).data;
  if (to === 'in_production' || (to === 'ready' && !fromStock)) await startProduction(d0(), c, o.id, { assignments: o.items.map((it) => ({ lineItemId: it.id, printerId: pr() })), deductFilament: true });
  if (to === 'ready') await markOrderReady(d0(), c, o.id);
  return o.id;
};
const assignmentsOf = async (c: Ctx, id: string) => (await import('../../src/usecases/sell/orders')).orderDetail(d0(), d0().db, c, id).then((o) => o.items.map((it) => ({ lineItemId: it.id, printerId: pr() })));
const payOf = async (c: Ctx, kind: 'sale' | 'order') => {
  if (kind === 'sale') { const id = await saleOf(c, 1000); const { saleDetail } = await import('../../src/usecases/sell/sales'); return `${id}|${(await saleDetail(d0(), d0().db, c, id)).payments[0]!.id}`; }
  const id = await orderOf(c, 'accepted'); const { orderDetail } = await import('../../src/usecases/sell/orders'); return `${id}|${(await orderDetail(d0(), d0().db, c, id)).payments[0]!.id}`;
};
const queueEntry = async (c: Ctx) => { const id = await orderOf(c, 'in_production'); const { orderDetail } = await import('../../src/usecases/sell/orders'); const q = (await orderDetail(d0(), d0().db, c, id)).queue[0]!; return `${q.printerId}|${q.id}`; };
const newRun = async (c: Ctx) => (await logPrintRun(d0(), c, { on: '2026-11-01', productId: await stockPiece(c), qty: 1, printerId: pr(), result: 'ok', hours: 1, reason: 'stock', filaments: [{ filamentId: first(s.a.filament), grams: 5 }] })).data.id;
// Ronda 10 §2.5: a piece of two colours whose first part already waits in Existencias.
const twoColours = async (c: Ctx) => (await saveProduct(d0(), c, { ...product(uniq('Bicolor')), prepMinutes: 8, filaments: [{ filamentId: Object.values(s.a.filament)[0]!, grams: 10 }, { filamentId: Object.values(s.a.filament)[1]!, grams: 4 }] })).id;
const waitingPart = async (c: Ctx) => {
  const id = await twoColours(c);
  await logPlate(d0(), c, { on: '2026-11-01', printerId: pr(), rows: [{ productId: id, partSlot: 0, qty: 3, reason: 'stock' }] });
  return id;
};
const expense = { on: '2026-11-01', concept: 'Gasto', category: 'Otros', amountCents: 1000, recurring: false };
const newExpense = async (c: Ctx) => (await createExpense(d0(), c, expense)).id;

const WRITE_ROUTES: Record<string, Case> = {
  'POST /api/v1/spools': { run: (d, c) => addSpool(d, c, validSpool({ filament: { material: 'ASA', color: uniq('Midway') }, brand: uniq('Marca') })) },
  'PATCH /api/v1/spools/:id': { setup: newSpool, run: (d, c, t) => updateSpool(d, c, t, { grams: 1500, filament: { material: 'PLA', color: uniq('Otro tono') } }) },
  'DELETE /api/v1/spools/:id': { setup: newSpool, run: (d, c, t) => deleteSpool(d, c, t) },
  'POST /api/v1/spools/:id/restore': { setup: deleted(newSpool, deleteSpool), run: (d, c, t) => restoreSpool(d, c, t) },
  'POST /api/v1/spools/:id/movements': { setup: newSpool, run: (d, c, t) => recordSpoolMovement(d, c, t, { kind: 'consumption', grams: -1, on: '2026-11-01' }) },
  'POST /api/v1/spools/:id/finish': { setup: newSpool, run: (d, c, t) => finishSpool(d, c, t, { on: '2026-11-01' }) },
  'POST /api/v1/spools/:id/weigh': { setup: newSpool, run: (d, c, t) => weighSpool(d, c, t, { scaleGrams: 1100, tareGrams: 250, on: '2026-11-01' }) },
  'PATCH /api/v1/settings': { run: (d, c) => updateSettings(d, c, { kwhPriceCents: 999, business: { name: 'Otro' } }) },
  'PUT /api/v1/settings/material-density': { run: (d, c) => setMaterialDensity(d, c, { material: 'Fibra nueva', density: 1.3 }) },
  'POST /api/v1/channels': { run: (d, c) => addChannel(d, c, { name: uniq('Canal'), commissionPct: 1 }) },
  'PATCH /api/v1/channels/:id': { setup: newChannel, run: (d, c, t) => updateChannel(d, c, t, { name: uniq('Renombrado') }) },
  'DELETE /api/v1/channels/:id': { setup: newChannel, run: (d, c, t) => removeChannel(d, c, t) },
  'POST /api/v1/supplies': { run: (d, c) => createSupply(d, c, { name: uniq('Midway'), unit: 'pza', costCents: 1, minimum: 1, note: '', initialStock: 5 }) },
  'PATCH /api/v1/supplies/:id': { setup: newSupply, run: (d, c, t) => updateSupply(d, c, t, { name: uniq('Cambiado'), unit: 'pza', costCents: 1, minimum: 1, note: '' }) },
  'DELETE /api/v1/supplies/:id': { setup: newSupply, run: (d, c, t) => deleteSupply(d, c, t) },
  'POST /api/v1/supplies/:id/restore': { setup: deleted(newSupply, deleteSupply), run: (d, c, t) => restoreSupply(d, c, t) },
  'POST /api/v1/supplies/:id/purchases': { setup: newSupply, run: (d, c, t) => recordSupplyPurchase(d, c, t, { qty: 10, on: '2026-11-01', costCents: 1000 }) },
  'POST /api/v1/supplies/:id/movements': { setup: newSupply, run: (d, c, t) => recordSupplyMovement(d, c, t, { kind: 'adjustment', mode: 'count', value: 1, on: '2026-11-01', reason: 'count' }) },
  'POST /api/v1/suppliers': { run: (d, c) => createSupplier(d, c, { name: 'Midway', phone: '', brands: '', note: '' }) },
  'PATCH /api/v1/suppliers/:id': { setup: newSupplier, run: (d, c, t) => updateSupplier(d, c, t, { name: 'Cambiado', phone: '', brands: '', note: '' }) },
  'DELETE /api/v1/suppliers/:id': { setup: newSupplier, run: (d, c, t) => deleteSupplier(d, c, t) },
  'POST /api/v1/suppliers/:id/restore': { setup: deleted(newSupplier, deleteSupplier), run: (d, c, t) => restoreSupplier(d, c, t) },
  'POST /api/v1/printers': { run: (d, c) => createPrinter(d, c, { name: 'Midway', costCents: 1, lifeHours: 1, maintenanceCentsPerHour: 0, kw: 0 }) },
  'PATCH /api/v1/printers/:id': { setup: newPrinter, run: (d, c, t) => updatePrinter(d, c, t, { name: 'Cambiada', costCents: 1, lifeHours: 1, maintenanceCentsPerHour: 0, kw: 0 }) },
  'DELETE /api/v1/printers/:id': { setup: newPrinter, run: (d, c, t) => deletePrinter(d, c, t) },
  'POST /api/v1/printers/:id/restore': { setup: deleted(newPrinter, deletePrinter), run: (d, c, t) => restorePrinter(d, c, t) },
  'POST /api/v1/printers/:id/maintenance': { setup: newPrinter, run: (d, c, t) => createMaintenanceTask(d, c, t, { task: 'Midway', everyHours: 10 }) },
  'PATCH /api/v1/printers/:id/maintenance/:taskId': { setup: newTask, run: (d, c, t) => updateMaintenanceTask(d, c, ...split(t), { task: 'Cambiada', everyHours: 10 }) },
  'DELETE /api/v1/printers/:id/maintenance/:taskId': { setup: newTask, run: (d, c, t) => deleteMaintenanceTask(d, c, ...split(t)) },
  'POST /api/v1/printers/:id/maintenance/:taskId/complete': { setup: newTask, run: (d, c, t) => completeMaintenance(d, c, ...split(t), { on: '2026-11-01', costCents: 5000 }) },
  'POST /api/v1/products': { run: (d, c) => saveProduct(d, c, product('Midway')) },
  'PUT /api/v1/products/:id': { setup: newProduct, run: (d, c, t) => saveProduct(d, c, product('Cambiada'), t) },
  'POST /api/v1/products/:id/variant': { setup: newProduct, run: (d, c, t) => saveProductAsVariant(d, c, t, { ...product('Variante'), variantLabel: 'Azul' }) },
  'DELETE /api/v1/products/:id': { setup: newProduct, run: (d, c, t) => deleteProduct(d, c, t) },
  'POST /api/v1/products/:id/restore': { setup: deleted(newProduct, deleteProduct), run: (d, c, t) => restoreProduct(d, c, t) },
  'POST /api/v1/collections': { run: (d, c) => saveCollection(d, c, { name: 'Midway', tags: [], parts: [{ productId: first(s.a.product), qty: 2 }], extrasCents: 0, note: '' }) },
  'PUT /api/v1/collections/:id': { setup: newCollection, run: (d, c, t) => saveCollection(d, c, { name: 'Cambiada', tags: [], parts: [{ productId: first(s.a.product), qty: 1 }], extrasCents: 0, note: '' }, t) },
  'DELETE /api/v1/collections/:id': { setup: newCollection, run: (d, c, t) => deleteCollection(d, c, t) },
  'POST /api/v1/collections/:id/restore': { setup: deleted(newCollection, deleteCollection), run: (d, c, t) => restoreCollection(d, c, t) },
  'POST /api/v1/files': { run: (d, c) => uploadFile(d, c, 'product_photo', PNG) },
  'POST /api/v1/stock/:productId/enable': { setup: newProduct, run: (d, c, t) => enableStockTracking(d, c, t, { initialCount: 4 }) },
  'POST /api/v1/stock/:productId/adjust': { setup: stockPiece, run: (d, c, t) => adjustStock(d, c, t, { mode: 'count', value: 3, note: 'Conteo' }) },
  'POST /api/v1/customers': { run: (d, c) => createCustomer(d, c, { name: uniq('Midway'), type: 'Persona' }) },
  'PATCH /api/v1/customers/:id': { setup: newCustomer, run: (d, c, t) => updateCustomerUc(d, c, t, { name: uniq('Cambiado') }) },
  'DELETE /api/v1/customers/:id/logo': { setup: newCustomer, run: (d, c, t) => removeCustomerLogo(d, c, t) },
  'DELETE /api/v1/customers/:id': { setup: newCustomer, run: (d, c, t) => deleteCustomer(d, c, t) },
  'POST /api/v1/customers/:id/restore': { setup: deleted(newCustomer, deleteCustomer), run: (d, c, t) => restoreCustomer(d, c, t) },
  'POST /api/v1/sales': { setup: stockPiece, run: (d, c, t) => createSale(d, c, { on: '2026-11-01', channelId: ch(), items: [{ kind: 'piece', productId: t, qty: 1, priceCents: 100 }], paidNowCents: 50 }) },
  'PATCH /api/v1/sales/:id': { setup: (c) => saleOf(c), run: (d, c, t) => updateSaleUc(d, c, t, { note: 'Cambio' }) },
  'DELETE /api/v1/sales/:id': { setup: (c) => saleOf(c), run: (d, c, t) => deleteSale(d, c, t) },
  'POST /api/v1/sales/:id/restore': { setup: deleted((c) => saleOf(c), deleteSale), run: (d, c, t) => restoreSale(d, c, t) },
  'POST /api/v1/sales/:id/payments': { setup: (c) => saleOf(c, 1000), run: (d, c, t) => recordSalePayment(d, c, t, { on: '2026-11-01', amountCents: 500 }) },
  'DELETE /api/v1/sales/:id/payments/:paymentId': { setup: (c) => payOf(c, 'sale'), run: (d, c, t) => deleteSalePayment(d, c, ...split(t)) },
  'POST /api/v1/sales/:id/return': { setup: (c) => saleOf(c), run: (d, c, t) => returnSale(d, c, t, { on: '2026-11-01', restock: true, refundCents: 100 }) },
  'POST /api/v1/orders': { setup: stockPiece, run: (d, c, t) => createOrder(d, c, { customerId: first(s.a.customer), channelId: ch(), createdOn: '2026-11-01', dueOn: '2026-11-05', accepted: true, depositCents: 100, items: [{ kind: 'piece', productId: t, qty: 3, priceCents: 100, fromStock: { [t]: 2 } }] }) },
  'PUT /api/v1/orders/:id': { setup: (c) => orderOf(c, 'accepted', true), run: (d, c, t) => updateOrderUc(d, c, t, { customerId: first(s.a.customer), channelId: ch(), createdOn: '2026-11-01', dueOn: '2026-11-09', items: [{ kind: 'piece', productId: first(s.a.product), qty: 1, priceCents: 100 }] }) },
  'DELETE /api/v1/orders/:id': { setup: (c) => orderOf(c, 'in_production'), run: (d, c, t) => deleteOrder(d, c, t) },
  'POST /api/v1/orders/:id/restore': { setup: deleted((c) => orderOf(c, 'in_production'), deleteOrder), run: (d, c, t) => restoreOrder(d, c, t) },
  'POST /api/v1/orders/:id/accept': { setup: (c) => orderOf(c, 'quoted'), run: (d, c, t) => acceptOrder(d, c, t) },
  'POST /api/v1/orders/:id/start-production': { setup: (c) => orderOf(c, 'accepted'), run: async (d, c, t) => startProduction(d, c, t, { assignments: await assignmentsOf(c, t), deductFilament: true }) },
  'POST /api/v1/orders/:id/reassign-printers': { setup: (c) => orderOf(c, 'in_production'), run: async (d, c, t) => reassignPrinters(d, c, t, { assignments: (await assignmentsOf(c, t)).map((a) => ({ ...a, printerId: Object.values(s.a.printer)[1]! })) }) },
  'POST /api/v1/orders/:id/ready': { setup: (c) => orderOf(c, 'in_production'), run: (d, c, t) => markOrderReady(d, c, t) },
  'POST /api/v1/orders/:id/deliver': { setup: (c) => orderOf(c, 'ready', true), run: (d, c, t) => deliverOrder(d, c, t, { on: '2026-11-02' }) },
  'POST /api/v1/orders/:id/cancel': { setup: (c) => orderOf(c, 'in_production'), run: (d, c, t) => cancelOrder(d, c, t, { reason: 'Ya no', refundCents: 500 }) },
  'POST /api/v1/orders/:id/payments': { setup: (c) => orderOf(c, 'accepted'), run: (d, c, t) => recordOrderPayment(d, c, t, { on: '2026-11-01', amountCents: 100 }) },
  'DELETE /api/v1/orders/:id/payments/:paymentId': { setup: (c) => payOf(c, 'order'), run: (d, c, t) => deleteOrderPayment(d, c, ...split(t)) },
  'POST /api/v1/printers/:id/queue/:entryId/finish': { setup: queueEntry, run: (d, c, t) => finishQueueEntry(d, c, ...split(t)) },
  'POST /api/v1/print-runs': { setup: stockPiece, run: (d, c, t) => logPrintRun(d, c, { on: '2026-11-01', productId: t, qty: 2, printerId: pr(), result: 'ok', hours: 2, reason: 'stock', filaments: [{ filamentId: first(s.a.filament), grams: 20 }] }) },
  'DELETE /api/v1/print-runs/:id': { setup: newRun, run: (d, c, t) => deletePrintRun(d, c, t) },
  'POST /api/v1/print-plates': {
    setup: waitingPart, maxN: 60,
    run: (d, c, t) => logPlate(d, c, { on: '2026-11-02', printerId: pr(), real: { minutes: 90 }, rows: [{ productId: t, partSlot: 1, qty: 2, reason: 'stock' }, { productId: t, qty: 2, reason: 'stock', failedQty: 1 }] }),
  },
  'POST /api/v1/parts/discard': { setup: waitingPart, run: (d, c, t) => discardParts(d, c, { productId: t, slot: 0, qty: 2, on: '2026-11-02' }) },
  'POST /api/v1/expenses': { run: (d, c) => createExpense(d, c, expense) },
  'PATCH /api/v1/expenses/:id': { setup: newExpense, run: (d, c, t) => updateExpenseUc(d, c, t, { ...expense, amountCents: 2000 }) },
  'DELETE /api/v1/expenses/:id': { setup: newExpense, run: (d, c, t) => deleteExpense(d, c, t) },
  'POST /api/v1/expenses/:id/restore': { setup: deleted(newExpense, deleteExpense), run: (d, c, t) => restoreExpense(d, c, t) },
  'POST /api/v1/workspace/import': { run: async (d, c) => importWorkspace(d, c, new TextEncoder().encode(JSON.stringify(await exportData(d0(), c))), { confirm: true, backupFirst: false }) },
  'POST /api/v1/workspace/clear': { run: (d, c) => clearWorkspace(d, c, { confirm: true }) },
  // A backup only reads the database and writes a file: nothing in the business can be left half-written.
  'POST /api/v1/backups': { run: (d, c) => createBackup(d, c), readOnly: true },
  'POST /api/v1/backups/:id/restore': { setup: async (c) => (await createBackup(d0(), c)).id, run: (d, c, t) => restoreBackup(d, c, t, { confirm: true }) },
};
const MOCKUP = readFileSync(new URL('../../../../reference/mockup-backup-v7.json', import.meta.url));
// Ronda 4 · D: the new writes with their options (several spools, no-cost with reference, chosen and split spools, the spool
// an order starts with, purchases for the average).
const twoSpools = async (c: Ctx) => {
  const out = await addSpool(d0(), c, validSpool({ filament: { material: 'PLA', color: uniq('Reparto') }, grams: 100, quantity: 2 }));
  return `${out.filament.id}|${out.spools[0]!.id}|${out.spools[1]!.id}`;
};
WRITE_ROUTES['POST /api/v1/spools (quantity 3 and shipping)'] = { run: (d, c) => addSpool(d, c, validSpool({ filament: { material: 'PETG', color: uniq('Tres') }, quantity: 3, shippingCents: 1000 })) };
WRITE_ROUTES['POST /api/v1/spools (no cost with reference price)'] = { run: (d, c) => addSpool(d, c, validSpool({ filament: { material: uniq('Nylon'), color: 'Regalo' }, costCents: 0, shippingCents: 0, noCost: true, referenceCentsPerKg: 30000 })) };
WRITE_ROUTES['POST /api/v1/print-runs (split between two chosen spools)'] = {
  setup: twoSpools,
  run: (d, c, t) => { const [f, a, b] = t.split('|') as [string, string, string]; return logPrintRun(d, c, { on: '2026-11-01', text: 'Prueba', qty: 1, result: 'ok', hours: 0, reason: 'test', filaments: [{ filamentId: f, grams: 150, spools: [{ spoolId: a }, { spoolId: b }] }] }); },
};
WRITE_ROUTES['POST /api/v1/orders/:id/start-production (start spools)'] = {
  setup: (c) => orderOf(c, 'accepted'),
  run: async (d, c, t) => {
    const spools = await (await import('@app/db')).listSpools(d0().db, c, [first(s.a.filament)]);
    const last = [...spools].sort((x, y) => y.remainingGrams - x.remainingGrams)[0]!;
    return startProduction(d, c, t, { assignments: (await assignmentsOf(c, t)).map((a) => ({ ...a, startSpools: [{ filamentId: first(s.a.filament), spoolId: last.id }] })), deductFilament: true });
  },
};
WRITE_ROUTES['PATCH /api/v1/settings (purchases for the average)'] = { run: (d, c) => updateSettings(d, c, { costAvgPurchases: 5, kwhPriceCents: 998 }) };
// Ronda 5: batches, supplies of the order, "Se usa en" and the adjustment reason.
const orderSupply = async (c: Ctx) => (await createSupply(d0(), c, { name: uniq('Cola'), unit: 'frasco', costCents: 3800, minimum: 0, note: '', usedIn: 'order', initialStock: 5 })).id;
const batchFor = (productId: string, filamentId: string) => ({ productId, minutes: 30, grams: [{ filamentId, grams: 20 }] });
/** An accepted order of 3 new pieces (target: `order|lineItem|piece`), optionally with a batch and a supply, and optionally already in production or ready. */
const batchOrder = (to: 'accepted' | 'in_production' | 'ready', withSupply = false) => async (c: Ctx) => {
  const piece = await newProduct(c);
  const supplyId = withSupply ? await orderSupply(c) : null;
  const o = await createOrder(d0(), c, {
    customerId: first(s.a.customer), channelId: ch(), createdOn: '2026-11-01', dueOn: '2026-11-05', accepted: true,
    items: [{ kind: 'piece', productId: piece, qty: 3, priceCents: 100, printBatches: [batchFor(piece, first(s.a.filament))] }], ...(supplyId ? { supplies: [{ supplyId, quantity: 2 }] } : {}),
  });
  const items = o.data.items.map((it) => ({ lineItemId: it.id, printerId: pr() }));
  if (to !== 'accepted') await startProduction(d0(), c, o.data.id, { assignments: items, deductFilament: true });
  if (to === 'ready') await markOrderReady(d0(), c, o.data.id);
  return `${o.data.id}|${o.data.items[0]!.id}|${piece}|${supplyId ?? ''}`;
};
const parts3 = (t: string) => t.split('|') as [string, string, string, string];
WRITE_ROUTES['POST /api/v1/orders (batch and supplies)'] = {
  setup: async (c) => `${await newProduct(c)}|${await orderSupply(c)}`,
  run: (d, c, t) => { const [piece, supplyId] = split(t); return createOrder(d, c, { customerId: first(s.a.customer), channelId: ch(), createdOn: '2026-11-01', dueOn: '2026-11-05', accepted: true, items: [{ kind: 'piece', productId: piece, qty: 3, priceCents: 100, printBatches: [batchFor(piece, first(s.a.filament))] }], supplies: [{ supplyId, quantity: 1.5 }] }); },
};
WRITE_ROUTES['POST /api/v1/orders/:id/start-production (batches)'] = {
  setup: async (c) => { const o = await createOrder(d0(), c, { customerId: first(s.a.customer), channelId: ch(), createdOn: '2026-11-01', dueOn: '2026-11-05', accepted: true, items: [{ kind: 'piece', productId: await newProduct(c), qty: 3, priceCents: 100 }] }); return `${o.data.id}|${o.data.items[0]!.id}|${o.data.items[0]!.productId}`; },
  run: (d, c, t) => { const [o, li, piece] = parts3(t) as unknown as [string, string, string]; return startProduction(d, c, o, { assignments: [{ lineItemId: li, printerId: pr() }], deductFilament: true, batches: [{ lineItemId: li, printBatches: [batchFor(piece, first(s.a.filament))] }] }); },
};
WRITE_ROUTES['POST /api/v1/orders/:id/ready (supplies and batch)'] = { setup: batchOrder('in_production', true), run: (d, c, t) => markOrderReady(d, c, parts3(t)[0]) };
WRITE_ROUTES['POST /api/v1/orders/:id/deliver (supplies)'] = { setup: batchOrder('ready', true), run: (d, c, t) => deliverOrder(d, c, parts3(t)[0], { on: '2026-11-02' }) };
WRITE_ROUTES['PUT /api/v1/orders/:id (supplies of a ready order)'] = {
  setup: batchOrder('ready', true),
  run: (d, c, t) => { const [o, , , sup] = parts3(t); return updateOrderUc(d, c, o, { customerId: first(s.a.customer), channelId: ch(), createdOn: '2026-11-01', dueOn: '2026-11-05', items: [], supplies: [{ supplyId: sup, quantity: 4 }] }); },
};
WRITE_ROUTES['PUT /api/v1/orders/:id (items drop a batch)'] = {
  setup: batchOrder('accepted'),
  run: (d, c, t) => { const [o, , piece] = parts3(t); return updateOrderUc(d, c, o, { customerId: first(s.a.customer), channelId: ch(), createdOn: '2026-11-01', dueOn: '2026-11-05', items: [{ kind: 'piece', productId: piece, qty: 4, priceCents: 100 }] }); },
};
WRITE_ROUTES['PATCH /api/v1/supplies/:id (used in)'] = { setup: orderSupply, run: (d, c, t) => updateSupply(d, c, t, { name: uniq('Otra'), unit: 'u', costCents: 100, minimum: 0, note: '', usedIn: 'piece' }) };
WRITE_ROUTES['POST /api/v1/supplies/:id/movements (adjustment with reason)'] = { setup: orderSupply, run: (d, c, t) => recordSupplyMovement(d, c, t, { kind: 'adjustment', mode: 'count', value: 3, on: '2026-11-01', reason: 'unregistered_use' }) };
// Ronda 6: failed prints with a real cost, charged to an order.
const failedRun = (orderId?: string) => async (c: Ctx) => (await logPrintRun(d0(), c, {
  on: '2026-11-01', productId: await stockPiece(c), qty: 1, printerId: pr(), result: 'fail', hours: 1, reason: 'order', ...(orderId ? { orderId } : {}),
  filaments: [{ filamentId: first(s.a.filament), grams: 5 }],
})).data.id;
WRITE_ROUTES['POST /api/v1/print-runs (failed, charged to an order)'] = {
  setup: (c) => orderOf(c, 'accepted'),
  run: (d, c, t) => logPrintRun(d, c, { on: '2026-11-01', productId: first(s.a.product), qty: 1, printerId: pr(), result: 'fail', hours: 1, reason: 'order', orderId: t, filaments: [{ filamentId: first(s.a.filament), grams: 5 }] }),
};
WRITE_ROUTES['POST /api/v1/print-runs/:id/order'] = {
  setup: async (c) => `${await failedRun()(c)}|${await orderOf(c, 'accepted')}`,
  run: (d, c, t) => { const [run, order] = split(t); return linkPrintRun(d, c, run, { orderId: order }); },
};
WRITE_ROUTES['POST /api/v1/print-runs/:id/order (let go)'] = {
  setup: async (c) => { const order = await orderOf(c, 'accepted'); return `${await failedRun(order)(c)}`; },
  run: (d, c, t) => linkPrintRun(d, c, t, { orderId: null }),
};
WRITE_ROUTES['DELETE /api/v1/print-runs/:id (failed, charged to an order)'] = {
  setup: async (c) => failedRun(await orderOf(c, 'accepted'))(c),
  run: (d, c, t) => deletePrintRun(d, c, t),
};
WRITE_ROUTES['POST /api/v1/orders/:id/deliver (with failures)'] = {
  setup: async (c) => { const o = await orderOf(c, 'ready', true); await failedRun(o)(c); return o; },
  run: (d, c, t) => deliverOrder(d, c, t, { on: '2026-11-02' }),
};
// Ronda 7: corrections. An order of the seed's piece spends the seed's supply, so there is something to correct.
const readyOrderItem = async (c: Ctx) => {
  const id = await orderOf(c, 'ready');
  const { orderDetail } = await import('../../src/usecases/sell/orders');
  const o = await orderDetail(d0(), d0().db, c, id);
  return { orderId: id, lineItemId: o.items[0]!.id, productId: o.items[0]!.productId! };
};
const consumption = (lineItemId: string) => ({ lineItemId, supplies: [{ supplyId: first(s.a.supply), quantity: 7 }], reason: 'count' as const, dryRun: false });
WRITE_ROUTES['POST /api/v1/supplies/:id/split'] = {
  setup: newSupply,
  run: (d, c, t) => splitSupply(d, c, t, { parts: [{ name: uniq('Parte'), unit: 'pza', quantity: 5, unitCostCents: 100 }, { name: uniq('Parte'), unit: 'pza', quantity: 5, unitCostCents: 100 }], consumption: [], other: [], correctCost: false, dryRun: false }),
};
// «Recalcular lo gastado»: the seed's piece takes its supply when an order of it is made ready, so a new recipe leaves a difference to write.
WRITE_ROUTES['POST /api/v1/supplies/recalc-consumption'] = {
  setup: async (c) => {
    const r = await readyOrderItem(c);
    await saveProduct(d0(), c, { ...product(uniq('Receta')), supplies: [{ supplyId: first(s.a.supply), qty: 3 }] }, r.productId);
    return '';
  },
  run: (d, c) => recalcConsumption(d, c, { supplyIds: [first(s.a.supply)], dryRun: false }),
};
WRITE_ROUTES['POST /api/v1/orders/:id/consumption'] = {
  setup: async (c) => { const r = await readyOrderItem(c); return `${r.orderId}|${r.lineItemId}`; },
  run: (d, c, t) => { const [orderId, itemId] = split(t); return correctOrderConsumption(d, c, orderId, consumption(itemId)); },
};
WRITE_ROUTES['POST /api/v1/products/:id/recipe-change'] = {
  setup: async (c) => {
    const r = await readyOrderItem(c);
    await saveProduct(d0(), c, { ...product(uniq('Receta')), supplies: [{ supplyId: first(s.a.supply), qty: 2 }] }, r.productId);
    return r.productId;
  },
  run: (d, c, t) => applyRecipeChange(d, c, t, { includeDone: true, dryRun: false }),
};
WRITE_ROUTES['POST /api/v1/corrections/:id/undo'] = {
  setup: async (c) => { const r = await readyOrderItem(c); return (await correctOrderConsumption(d0(), c, r.orderId, consumption(r.lineItemId))).correction!.id; },
  run: (d, c, t) => undoCorrection(d, c, t),
};
// Ronda 7: quotes and a print without a piece.
const quoteBody = (hours?: number) => ({ customerId: first(s.a.customer), items: [{ productId: first(s.a.product), quantity: 2, priceCents: 100, ...(hours === undefined ? {} : { overrides: { hours } }) }] });
const newQuote = async (c: Ctx) => (await createQuote(d0(), c, quoteBody())).id;
WRITE_ROUTES['POST /api/v1/quotes'] = { run: (d, c) => createQuote(d, c, quoteBody()) };
WRITE_ROUTES['PATCH /api/v1/quotes/:id'] = { setup: newQuote, run: (d, c, t) => updateQuote(d, c, t, { ...quoteBody(), note: 'Otra' }) };
WRITE_ROUTES['POST /api/v1/quotes/:id/status'] = { setup: newQuote, run: (d, c, t) => setQuoteStatus(d, c, t, { status: 'sent' }) };
WRITE_ROUTES['DELETE /api/v1/quotes/:id'] = { setup: newQuote, run: (d, c, t) => deleteQuote(d, c, t) };
WRITE_ROUTES['POST /api/v1/quotes/:id/restore'] = { setup: deleted(newQuote, deleteQuote), run: (d, c, t) => restoreQuote(d, c, t) };
WRITE_ROUTES['POST /api/v1/quotes/:id/accept'] = {
  setup: async (c) => { const q = await createQuote(d0(), c, quoteBody(77)); return `${q.id}|${q.items[0]!.id}`; },
  run: (d, c, t) => { const [id, itemId] = split(t); return acceptQuote(d, c, id, { depositCents: 50, variants: [{ itemId, label: uniq('Etiqueta') }] }); },
};
WRITE_ROUTES['POST /api/v1/print-runs (without a piece, charged to an order)'] = {
  setup: (c) => orderOf(c, 'accepted'),
  run: (d, c, t) => logPrintRun(d, c, { on: '2026-11-01', kind: 'test', text: uniq('Prueba'), hours: 1, printerId: pr(), orderId: t, filaments: [{ filamentId: first(s.a.filament), grams: 1 }] }),
};
// The cases that replace or clear the whole business run last (the ones above use its seeded data).
for (const key of ['POST /api/v1/workspace/import', 'POST /api/v1/workspace/clear', 'POST /api/v1/backups', 'POST /api/v1/backups/:id/restore']) {
  const kase = WRITE_ROUTES[key]!;
  delete WRITE_ROUTES[key];
  WRITE_ROUTES[key] = kase;
}
WRITE_ROUTES['POST /api/v1/workspace/import (mockup v7)'] = { run: (d, c) => importWorkspace(d, c, MOCKUP, { confirm: true, backupFirst: false }), maxN: 12 };

/** Every row of workspace A in every table (the whole state of the business). */
async function snapshot(ctx: Ctx) {
  const out: Record<string, unknown[]> = {};
  for (const t of Object.values(schema).filter((x) => isTable(x)) as PgTable[]) {
    const cols = getTableColumns(t) as Record<string, Parameters<typeof eq>[0]>;
    const ws = cols.workspaceId ?? (getTableName(t) === 'workspace' ? cols.id : undefined);
    if (!ws) continue;
    const rows = await s.h.db.select().from(t).where(eq(ws, ctx.workspaceId));
    out[getTableName(t)] = rows.map((r) => JSON.stringify(r)).sort();
  }
  return JSON.stringify(out);
}

describe('failure midway', () => {
  it('every write route has a case', () => {
    const writes = s.h.app.routes.filter((r) => r.method !== 'GET').map((r) => `${r.method} ${r.path}`);
    expect(writes.filter((w) => !WRITE_ROUTES[w])).toEqual([]);
  });

  it.each(Object.keys(WRITE_ROUTES))('%s: any injected failure → nothing written', { timeout: 120_000 }, async (name) => {
    const kase = WRITE_ROUTES[name]!;
    const target = kase.setup ? await kase.setup(s.h.A) : '';
    let failures = 0;
    for (let n = 1; n <= (kase.maxN ?? 40); n++) {
      const before = await snapshot(s.h.A);
      let failed = false;
      try { await kase.run({ ...s.h.deps, db: failOnWrite(s.h.db, n) }, s.h.A, target); } catch (e) {
        if (!/injected/.test(String((e as Error).message))) throw e;
        failed = true;
      }
      if (!failed) break;
      failures += 1;
      expect(await snapshot(s.h.A), `${name} write #${n}`).toBe(before);
    }
    if (kase.readOnly) expect(failures).toBe(0);
    else expect(failures, `${name} wrote nothing`).toBeGreaterThan(0);
  });

  it('an unexpected error over HTTP → 500 with a generic message and errorId, never the trace', async () => {
    const { createApp } = await import('../../src/app');
    const res = await createApp({ ...s.h.deps, db: failOnWrite(s.h.db, 1) }).request('http://127.0.0.1/api/v1/spools', {
      method: 'POST', headers: { authorization: 'Bearer token-a', 'content-type': 'application/json' }, body: JSON.stringify(validSpool()),
    });
    expect(res.status).toBe(500);
    const json = (await res.json()) as Record<string, unknown>;
    expect(json).toMatchObject({ code: 'INTERNAL_ERROR', message: 'Unexpected error' });
    expect(JSON.stringify(json)).not.toMatch(/injected|at |\.ts/);
  });
});
