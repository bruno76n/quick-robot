// What «Registrar impresión» sends for a piece or a material test (ronda 9 §2.5): the bodies of docs/12 › logPrintRun, unchanged.
// Two questions («¿Para qué?» and «¿Cómo salió?») and the order of «Se carga a» decide which one. Pure, so each row of the table is tested.
import type { SpoolPick } from '@app/core';
import type { PrintRunInput } from './api';
import { buildNoPiece } from './failures';

/** «¿Para qué?»: Existencias, Pedido (always a failure) or Prueba (a material test: text, one filament, grams, no catalog piece). */
export type Why = 'stock' | 'order' | 'test';
export type RunError = 'name' | 'grams' | 'printer';

export interface RunDraft {
  on: string; why: Why; result: 'ok' | 'fail'; printerId: string; hours: number; photoFileId: string | null;
  /** The order chosen in «Se carga a» (the suggested one for «Pedido»); only a failure carries one. */
  orderId: string | null;
  productId: string; qty: number; text: string;
  filaments: readonly { filamentId: string; grams: number; spools?: SpoolPick[] | undefined }[];
  /** Ronda 10: the slots printed in another filament; empty or absent = the piece's own (the body is the one of before). */
  filamentOverrides?: readonly { slot: number; filamentId: string; grams?: number }[] | undefined;
  /** Ronda 10 §2.7: «Guardar también como variante» (only a good print for Existencias in another filament). */
  saveAsVariant?: { label: string } | undefined;
}

/** One filament as the server takes it: the spools only when the person chose them (nothing chosen = the automatic order). */
const part = (f: RunDraft['filaments'][number]) => ({ filamentId: f.filamentId, grams: f.grams, ...(f.spools ? { spools: f.spools } : {}) });

export function buildRun(d: RunDraft): { error: RunError } | { input: PrintRunInput } {
  const base = { on: d.on, printerId: d.printerId || null, result: d.result, hours: Math.max(0, d.hours), ...(d.photoFileId ? { photoFileId: d.photoFileId } : {}) };
  if (d.why === 'test') {
    const f = d.filaments[0];
    if (!d.text.trim()) return { error: 'name' };
    if (!f || !(f.grams > 0)) return { error: 'grams' };
    // A test that failed and is charged to an order has no catalog piece: it is saved like «Otra cosa · Prueba» with that order (docs/12: orderId needs reason order and a piece).
    if (d.result === 'fail' && d.orderId !== null) {
      return buildNoPiece({ name: d.text, kind: 'test', printerId: d.printerId, hours: d.hours, orderId: d.orderId, photoFileId: d.photoFileId, rows: [f] }, d.on);
    }
    return { input: { ...base, reason: 'test', text: d.text.trim(), qty: 1, filaments: [part(f)] } };
  }
  // Choosing an order in «Se carga a» under Existencias is «Ligar a un pedido»: the server saves it with reason `order`, so that is what is sent.
  const toOrder = d.why === 'order' || (d.result === 'fail' && d.orderId !== null);
  const filaments = d.filaments.filter((f) => f.grams > 0).map(part);
  const swapped = d.filamentOverrides?.length ? { filamentOverrides: [...d.filamentOverrides] } : {};
  const asVariant = !toOrder && d.result === 'ok' && d.saveAsVariant && d.filamentOverrides?.length ? { saveAsVariant: d.saveAsVariant } : {};
  return { input: { ...base, reason: toOrder ? 'order' : 'stock', productId: d.productId, qty: d.qty, filaments, ...(toOrder ? { orderId: d.orderId } : {}), ...swapped, ...asVariant } };
}
