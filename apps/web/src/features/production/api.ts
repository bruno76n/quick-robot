// Typed client for Producción (docs/12 › Producción y existencias). Shapes mirror packages/server/src/usecases/sell/production.ts.
import { useQuery } from '@tanstack/react-query';
import { qs, request } from '../../lib/api';
import { keys } from '../../lib/queries';

export type PrintRunReason = 'stock' | 'order' | 'test';
/** Ronda 7 §2.8: a print without a piece is a test, waste or a failure. */
export type PrintRunKind = 'test' | 'waste' | 'fail';
export interface PrintRunView {
  id: string; on: string; productId: string | null; name: string; text: string; qty: number; printerId: string | null; printerName: string | null;
  result: 'ok' | 'fail'; hours: number; reason: PrintRunReason; kind: PrintRunKind | null; orderId: string | null; orderNumber: number | null; photoUrl: string | null; grams: number;
  /** Real cost of a failed print, frozen when it was registered; null in good prints and in failures from before ronda 6. */
  lossCents: number | null;
  filaments: { filamentId: string; name: string; hex: string; grams: number }[];
  /** Ronda 10: only a run in another filament; `slots` says what each slot of the piece was printed in. */
  filamentOverrides?: { slot: number; filamentId: string; grams: number }[];
  slots?: { slot: number; filamentId: string; name: string; hex: string; grams: number; changed: boolean }[];
}
export interface PrintRunDetail extends PrintRunView {
  piecesAdded: number; returnGrams: number; lock: { reason: 'order_history' | 'pieces_unavailable' | 'order_delivered'; pieces: number } | null;
}
export interface PrintRunList { items: PrintRunView[]; page: number; pageSize: number; total: number; totals: { pieces: number; hours: number; grams: number; failed: number } }
export interface PrintRunInput {
  on: string; productId?: string | null; text?: string; qty?: number; printerId?: string | null; result?: 'ok' | 'fail'; hours: number; reason?: PrintRunReason;
  /** Present = a print without a piece: `text` is its name and there is no productId, qty, result or reason. */
  kind?: PrintRunKind;
  filaments: { filamentId: string; grams: number }[]; photoFileId?: string | null;
  /** Only a failed print for an order (ronda 6); null = «todavía no hay pedido». */
  orderId?: string | null;
  /** Ronda 10: the slots printed in another filament (grams of one piece); absent = the piece's own. */
  filamentOverrides?: { slot: number; filamentId: string; grams?: number }[];
  /** Ronda 10 §2.7: «Guardar también como variante». */
  saveAsVariant?: { label: string };
}

export const productionApi = {
  list: (signal?: AbortSignal) => request<PrintRunList>('GET', `/print-runs${qs({ pageSize: 200 })}`, undefined, signal),
  get: (id: string) => request<PrintRunDetail>('GET', `/print-runs/${encodeURIComponent(id)}`),
  create: (input: PrintRunInput) => request<PrintRunDetail>('POST', '/print-runs', input),
  link: (id: string, orderId: string | null) => request<null>('POST', `/print-runs/${encodeURIComponent(id)}/order`, { orderId }),
  remove: (id: string) => request<null>('DELETE', `/print-runs/${encodeURIComponent(id)}`),
};

export const usePrintRuns = () => useQuery({ queryKey: [...keys.printRuns, 'list'], queryFn: async ({ signal }) => (await productionApi.list(signal)).data });
export const usePrintRun = (id: string | null) => useQuery({ queryKey: [...keys.printRuns, 'detail', id], queryFn: async () => (await productionApi.get(id!)).data, enabled: Boolean(id) });
