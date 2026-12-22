// State of «Registrar placa» (ronda 10 §2.3): printer and date, the rows, the slicer's numbers, the spools and «¿Cómo salió?».
// The split is core's splitPlate (plate.ts); the server recalculates it when saving.
import { useQueries } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import type { PlateInput } from '@app/contract';
import { toast } from '../../components/Toast';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { api } from '../../lib/api';
import { todayLocal } from '../../lib/input';
import { keys, usePrinters, useProducts, useSettings } from '../../lib/queries';
import { useFilaments } from '../filament/api';
import { swapGrams, useDensityOf } from '../filament/swap';
import type { FilamentOverride } from '@app/core';
import { spoolPicks, type SpoolChoice } from '../filament/SpoolUse';
import { useOrderList } from '../orders/api';
import { productionApi, usePartStock } from './api';
import { OPEN_FOR_FAILURES } from './FailureParts';
import { buildPlate, expandRows, previewPlate, qtyOf, realOf, type PieceInfo, type PlateError, type RowDraft } from './plate';
import { useWriteWithWarnings, warningTexts } from './write';

const L = es.screens.plate;
let seq = 0;
export const newRow = (over: Partial<RowDraft> = {}): RowDraft => ({ key: `r${++seq}`, productId: '', part: null, qty: '1', dest: 'stock', failed: '', ...over });
const errorText: Record<PlateError, string> = { printer: L.needPrinter, rows: L.needRows, qty: L.needQty };

export interface PlateSeed { rows: Partial<RowDraft>[]; printerId?: string | undefined }
export type PlateForm = ReturnType<typeof usePlateForm>;

export function usePlateForm({ seed, onClose, onDone }: { seed?: PlateSeed | undefined; onClose: () => void; onDone?: (() => void) | undefined }) {
  const printers = usePrinters().data?.items ?? [];
  const products = useProducts().data?.items ?? [];
  const filaments = useFilaments().data?.items ?? [];
  const purge = useSettings().data?.settings.purgePct ?? 0;
  const parts = usePartStock().data?.items ?? [];
  const openOrders = (useOrderList('list').data?.items ?? []).filter((o) => (OPEN_FOR_FAILURES as readonly string[]).includes(o.status)).sort((a, b) => b.number - a.number);
  const [on, setOn] = useState(todayLocal());
  const [printerTyped, setPrinter] = useState(seed?.printerId ?? '');
  const [rows, setRows] = useState<RowDraft[]>(() => (seed?.rows.length ? seed.rows.map((r) => newRow(r)) : [newRow()]));
  const [real, setReal] = useState({ h: '', m: '', g: {} as Record<string, string> });
  const [failed, setFailed] = useState(false);
  const [choices, setChoices] = useState<Record<string, SpoolChoice>>({});
  const sent = useRef<PlateInput['rows']>([]);

  const ids = [...new Set(rows.map((r) => r.productId).filter(Boolean))];
  const details = useQueries({ queries: ids.map((id) => ({ queryKey: [...keys.products, 'detail', id], queryFn: async () => (await api.products.get(id)).data })) });
  const pieces = new Map<string, PieceInfo>(details.flatMap((q) => (q.data ? [[q.data.id, q.data] as const] : [])));
  const printerId = printerTyped && printers.some((p) => p.id === printerTyped) ? printerTyped : printers[0]?.id ?? '';
  const realNow = realOf({ realH: real.h, realM: real.m, realG: real.g });
  const fil = (id: string) => filaments.find((x) => x.id === id);
  const densityOf = useDensityOf();
  // Ronda 10 §4.5: a row for an order item prints in the item's filament unless the row says otherwise.
  const itemOver = new Map(openOrders.flatMap((o) => o.items.flatMap((it) => (it.filamentOverrides?.length ? [[it.id, it.filamentOverrides] as const] : []))));
  const overOf = (r: RowDraft): FilamentOverride[] => r.over ?? (r.dest.startsWith('order:') ? itemOver.get(r.dest.slice(6)) ?? [] : []);
  // Ronda 11 §4: a row of «Varios colores» counts as one row per colour (case C1).
  const gramsOf = (own: { filamentId: string; grams: number }, to: string) => swapGrams(fil(own.filamentId), fil(to), own.grams, densityOf), flat = expandRows(rows, pieces, gramsOf, overOf);
  const split = previewPlate(flat, pieces, realNow, overOf);
  const plateFilaments = Object.keys(split.gramsComputed).filter((id) => (split.gramsComputed[id] ?? 0) > 0);

  const setRow = (key: string, patch: Partial<RowDraft>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  /** «Cambiar» of a slot of a row: the grams of one piece by density (core › gramsInMaterial; the server recalculates). */
  const setSwap = (r: RowDraft, slot: number, filamentId: string) => {
    const own = pieces.get(r.productId)?.filaments[slot];
    if (!own) return;
    const rest = overOf(r).filter((o) => o.slot !== slot);
    const next = filamentId === own.filamentId ? rest : [...rest, { slot, filamentId, grams: swapGrams(fil(own.filamentId), fil(filamentId), own.grams, densityOf) }].sort((a, b) => a.slot - b.slot);
    // Back to the piece's own on a row that is not for an order item in another filament: as it came (nothing is sent).
    const item = r.dest.startsWith('order:') ? itemOver.get(r.dest.slice(6)) : undefined;
    setRow(r.key, { over: next.length || item ? next : undefined });
  };
  const save = useWriteWithWarnings(productionApi.plate, {
    touches: ['printRuns', 'filaments', 'stock', 'supplies', 'printers', 'purchases', 'home', 'products', 'orders'],
    ok: (out, ws) => {
      const pieces = out.joined.reduce((a, j) => a + j.pieces, 0);
      // The rows also saved as a variant (§4.6): what was sent says it.
      const variants = sent.current.flatMap((r) => (r.saveAsVariant ? [t('screens.filSwap.variantCreated', { label: r.saveAsVariant.label })] : []));
      return [L.saved, pieces ? t('screens.plate.joined', { count: pieces }) : '', ...variants, ...warningTexts(ws)].filter(Boolean).join(' ');
    },
    onDone: () => { onDone?.(); onClose(); },
    form: 'plate',
  });
  const submit = () => {
    const spools = Object.fromEntries(plateFilaments.flatMap((id) => { const sp = spoolPicks(fil(id), choices[id])?.[0]; return sp ? [[id, sp.spoolId]] : []; }));
    if (rows.some((r) => r.colours && r.productId && !r.colours.list.some((c) => c.filamentId && qtyOf(c) > 0))) { toast(errorText.qty); return; }
    const out = buildPlate({ on, printerId, rows: flat, realH: real.h, realM: real.m, realG: real.g, failed, spools, photoFileId: null });
    if ('error' in out) { toast(errorText[out.error]); return; }
    sent.current = out.input.rows;
    save.mutate(out.input);
  };

  return {
    printers, products, filaments, fil, purge, overOf, setSwap, densityOf, gramsOf, flat,
    swapChoices: filaments.filter((x) => x.spoolCount > 0 || rows.some((r) => pieces.get(r.productId)?.filaments.some((f) => f.filamentId === x.id))), parts, openOrders, on, setOn, printerId, setPrinter, rows, setRow, pieces, split, plateFilaments,
    addRow: () => setRows((rs) => [...rs, newRow()]), removeRow: (key: string) => setRows((rs) => (rs.length > 1 ? rs.filter((r) => r.key !== key) : rs)),
    real, setReal, realNow, failed, setFailed, choices, choose: (id: string) => (c: SpoolChoice) => setChoices((x) => ({ ...x, [id]: c })), save, submit,
  };
}
