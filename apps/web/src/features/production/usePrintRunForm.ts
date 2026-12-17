// State and rules of «Registrar impresión» (ronda 9 · D): the two questions, what each answer shows, what is typed and the body that is sent.
// The blocks of the dialog only draw this (PrintRunPiece, PrintRunOther, LossBlock, RunPhoto).
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { runMinutes } from '@app/core';
import { hoursOf } from '../../components/HoursMinutes';
import { toast } from '../../components/Toast';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { api } from '../../lib/api';
import { errorText } from '../../lib/errors';
import { grams as fmtGrams } from '../../lib/format';
import { parseGrams, parseNumber, todayLocal } from '../../lib/input';
import { keys, useSettings, type usePrinters, type useProducts } from '../../lib/queries';
import type { useFilaments } from '../filament/api';
import { spoolPicks, type SpoolChoice } from '../filament/SpoolUse';
import { swapGrams, swapNote, useDensityOf } from '../filament/swap';
import { useSameVariant, variantLabelOf } from '../filament/sameVariant';
import { useOrderList } from '../orders/api';
import { productionApi, type PrintRunInput, type PrintRunKind } from './api';
import { OPEN_FOR_FAILURES } from './FailureParts';
import { buildNoPiece, previewFailure } from './failures';
import { buildRun, type RunError, type Why } from './printRunBody';
import { useWriteWithWarnings, warningTexts } from './write';

const L = es.screens.production;
const fmt = (n: number) => String(Math.round(n * 100) / 100);

export type Filaments = NonNullable<ReturnType<typeof useFilaments>['data']>['items'];
export type Printers = NonNullable<ReturnType<typeof usePrinters>['data']>['items'];
export type Products = NonNullable<ReturnType<typeof useProducts>['data']>['items'];
export interface FormInput { productId?: string | undefined; onClose: () => void; onDone?: (() => void) | undefined; filaments: Filaments; products: Products; printers: Printers }
export interface FilamentRow { filamentId: string; grams: string }
/** One filament slot of the piece as this print uses it (ronda 10): its own filament, the one chosen, and the grams of one piece in it. */
export interface PrintSlot { slot: number; own: string; filamentId: string; changed: boolean; pieceGrams: number; perPiece: number; note: string | null }
export type PrintRunForm = ReturnType<typeof usePrintRunForm>;

const errorMessage = (e: RunError) => (e === 'name' ? es.fields['printRun.text.required'] : e === 'grams' ? es.fields['spoolMovement.grams.required'] : L.printerNeeded);

export function usePrintRunForm({ productId, onClose, onDone, filaments, products, printers }: FormInput) {
  const withSpools = filaments.filter((f) => f.spoolCount > 0).sort((a, b) => a.material.localeCompare(b.material, 'es') || a.color.localeCompare(b.color, 'es'));
  const noPieces = !products.length;
  // «¿Qué imprimiste?»: a piece (then «¿Para qué?» and «¿Cómo salió?») or «Otra cosa» (ronda 7 §2.8: a print without a piece, always a loss).
  const [other, setOther] = useState(false);
  const [why, setWhy] = useState<Why>(noPieces ? 'test' : 'stock');
  const [result, setResult] = useState<'ok' | 'fail'>('ok');
  const test = why === 'test';
  const forOrder = why === 'order';
  const [pickedOrder, setPickedOrder] = useState<string | null | undefined>(undefined);
  const [pieceId, setPieceId] = useState(productId && products.some((p) => p.id === productId) ? productId : products[0]?.id ?? '');
  const [qty, setQty] = useState('1');
  const [text, setText] = useState('');
  const [testFil, setTestFil] = useState(withSpools[0]?.id ?? '');
  const [testGrams, setTestGrams] = useState('');
  const [npName, setNpName] = useState('');
  const [npKind, setNpKind] = useState<PrintRunKind>('test');
  const [npHours, setNpHours] = useState('0');
  const [npPrinter, setNpPrinter] = useState<string | null>(null);
  const [npRows, setNpRows] = useState<FilamentRow[]>([{ filamentId: withSpools[0]?.id ?? '', grams: '' }]);
  const [photo, setPhoto] = useState<{ id: string; url: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  // What the person typed wins only for the piece and quantity it was typed for; otherwise the proposal of the
  // mockup applies: grams = piece × qty, time = hours × qty, the piece's printer.
  const fil = (id: string) => filaments.find((x) => x.id === id);
  const [typed, setTyped] = useState<{ key: string; grams: Record<string, string>; hours?: string }>({ key: '', grams: {} });
  // Ronda 10: the filament chosen for each slot of the piece («Cambiar filamento»); another piece starts again with its own.
  const [swaps, setSwaps] = useState<{ pieceId: string; slots: Record<number, string> }>({ pieceId: '', slots: {} });
  const densityOf = useDensityOf();
  const [printerTyped, setPrinterTyped] = useState<{ pieceId: string; value: string } | null>(null);
  const [testHours, setTestHours] = useState('0');
  // Ronda 4: the spool of each filament (nothing chosen = the automatic order, the suggested spool first).
  const [choices, setChoices] = useState<Record<string, SpoolChoice>>({});
  const purge = useSettings().data?.settings.purgePct ?? 0;
  const choose = (fid: string) => (c: SpoolChoice) => setChoices({ ...choices, [fid]: c });
  const picks = (fid: string) => { const sp = spoolPicks(fil(fid), choices[fid]); return sp ? { spools: sp } : {}; };

  const piece = useQuery({ queryKey: [...keys.products, 'detail', pieceId], queryFn: async () => (await api.products.get(pieceId)).data, enabled: Boolean(pieceId) }).data;
  const ready = piece && piece.id === pieceId ? piece : undefined;
  const n = Math.max(1, Math.round(parseNumber(qty, 1)));
  const key = `${pieceId}|${n}`;
  const own = typed.key === key ? typed : { key, grams: {} as Record<string, string> };
  const slotSwaps = swaps.pieceId === pieceId ? swaps.slots : {};
  const slots: PrintSlot[] = (ready?.filaments ?? []).map((f, slot) => {
    const filamentId = slotSwaps[slot] ?? f.filamentId;
    const changed = filamentId !== f.filamentId;
    return { slot, own: f.filamentId, filamentId, changed, pieceGrams: f.grams, perPiece: changed ? swapGrams(fil(f.filamentId), fil(filamentId), f.grams, densityOf) : f.grams, note: swapNote(fil(f.filamentId), fil(filamentId), f.grams, densityOf) };
  });
  // Ronda 10 §2.7: the family already has a variant with these filaments («Usarla»), or this print can save one («Guardar también como variante»).
  const changedSlots = slots.filter((s) => s.changed);
  const same = useSameVariant(pieceId, changedSlots, !test && !other && why === 'stock');
  const variantLabel = variantLabelOf(changedSlots, fil);
  const [asVariantFor, setAsVariantFor] = useState('');
  const canSaveVariant = !test && !other && why === 'stock' && result === 'ok' && changedSlots.length > 0 && !same.variant && !same.checking && variantLabel !== '';
  const asVariant = canSaveVariant && asVariantFor === `${pieceId}|${same.filKey}`;
  const setSwap = (slot: number, filamentId: string) => {
    const next = { ...slotSwaps };
    if (filamentId === slots[slot]?.own) delete next[slot]; else next[slot] = filamentId;
    setSwaps({ pieceId, slots: next });
  };
  // What is typed is kept per slot and filament: choosing another filament proposes its grams again.
  const typedKey = (s: PrintSlot) => `${s.slot}:${s.filamentId}`;
  const gramsOf = (s: PrintSlot) => own.grams[typedKey(s)] ?? fmt(s.perPiece * n);
  const setGramsOf = (s: PrintSlot, v: string) => setTyped({ ...own, grams: { ...own.grams, [typedKey(s)]: v } });
  // Ronda 10 §1: N pieces take the preparation once + N × the time of one piece (core › runMinutes, as the plate and the queue).
  const hours = test ? testHours : own.hours ?? (ready ? hoursOf('0', String(runMinutes(ready.prepMinutes ?? 0, ready.hours * 60, n))) : '0');
  const setHours = (v: string) => (test ? setTestHours(v) : setTyped({ ...own, hours: v }));
  const piecePrinter = ready?.printerId && printers.some((p) => p.id === ready.printerId) ? ready.printerId : '';
  const printerId = (printerTyped && (test || printerTyped.pieceId === pieceId) ? printerTyped.value : '') || piecePrinter || printers[0]?.id || '';

  const switchWhy = (m: Why) => {
    if (m === why) return;
    if ((m === 'test') !== test) { setTestHours('0'); setTyped({ key: '', grams: {} }); }
    setWhy(m);
    if (m === 'order') setResult('fail');
  };

  // Ronda 6: «Pérdida» (the cost of the failure, previewed with core) and «Se carga a» appear only when the print is a loss: a piece that
  // failed, or «Otra cosa». A loss can be charged to any open order, whatever «¿Para qué?» says (it is «Ligar a un pedido»).
  const settings = useSettings().data?.settings;
  const openOrders = (useOrderList('list').data?.items ?? []).filter((o) => (OPEN_FOR_FAILURES as readonly string[]).includes(o.status)).sort((a, b) => b.number - a.number);
  const withPiece = openOrders.find((o) => o.items.some((it) => it.productId === pieceId || it.parts.some((x) => x.productId === pieceId)));
  const isLoss = other || result === 'fail';
  const suggested = !other && forOrder ? withPiece?.id ?? null : null;
  const chosen = pickedOrder !== undefined && (pickedOrder === null || openOrders.some((o) => o.id === pickedOrder)) ? pickedOrder : suggested;
  const orderId = isLoss ? chosen : null;
  const costOf = (hrs: number, printer: string, rows: readonly { filamentId: string; grams: number }[]) =>
    (settings ? previewFailure({ hours: hrs, printerId: printer, filaments: rows }, printers, (id) => fil(id)?.costPerGram ?? 0, settings) : null);
  const npPrinterId = npPrinter ?? printers[0]?.id ?? '';
  const loss = !isLoss ? null : other
    ? costOf(parseNumber(npHours), npPrinterId, npRows.map((r) => ({ filamentId: r.filamentId, grams: parseGrams(r.grams) })))
    : costOf(parseNumber(hours), printerId, test ? [{ filamentId: testFil, grams: parseGrams(testGrams) }] : slots.map((s) => ({ filamentId: s.filamentId, grams: parseGrams(gramsOf(s)) })));

  const save = useWriteWithWarnings((input: PrintRunInput) => productionApi.create(input), {
    touches: ['printRuns', 'filaments', 'stock', 'supplies', 'printers', 'purchases', 'home', 'products'],
    ok: (out, ws, input) => {
      // «Se descontaron» = what the spools actually lost: with purge, without what was missing (ronda 4 · D).
      const head = t(input.reason === 'test' ? 'toast.printRun.testRecorded' : 'toast.printRun.recorded', { grams: fmtGrams(out.returnGrams) });
      const after = input.reason === 'test' || input.kind ? '' : input.result === 'ok'
        ? `${t('screens.production.piecesAdded', { count: input.qty ?? 1 })}${ready && !ready.tracksStock ? ` ${L.nowTracks}` : ''}`
        : L.failedNoAddShort;
      const variant = input.saveAsVariant ? t('screens.filSwap.variantCreated', { label: input.saveAsVariant.label }) : '';
      return [head, after, variant, ...warningTexts(ws)].filter(Boolean).join(' ');
    },
    onDone: () => { onDone?.(); onClose(); },
    form: 'printRun',
  });

  const submit = () => {
    const built = other
      ? buildNoPiece({ name: npName, kind: npKind, printerId: npPrinterId, hours: parseNumber(npHours), orderId, photoFileId: photo?.id ?? null, rows: npRows.map((r) => ({ filamentId: r.filamentId, grams: parseGrams(r.grams), ...picks(r.filamentId) })) }, todayLocal())
      : !test && !ready ? undefined
        : buildRun({
          on: todayLocal(), why, result, printerId, hours: parseNumber(hours), photoFileId: photo?.id ?? null, orderId, productId: ready?.id ?? '', qty: n, text,
          filaments: test ? [{ filamentId: testFil, grams: parseGrams(testGrams), ...picks(testFil) }] : slots.map((s) => ({ filamentId: s.filamentId, grams: parseGrams(gramsOf(s)), ...picks(s.filamentId) })),
          // Ronda 10: grams of one piece in each changed slot (what the person typed, divided by the pieces).
          filamentOverrides: test ? [] : slots.filter((s) => s.changed).map((s) => { const g = Math.round((parseGrams(gramsOf(s)) / n) * 10) / 10; return { slot: s.slot, filamentId: s.filamentId, ...(g > 0 ? { grams: g } : {}) }; }),
          ...(asVariant ? { saveAsVariant: { label: variantLabel } } : {}),
        });
    if (!built) return;
    if ('error' in built) { toast(errorMessage(built.error)); return; }
    save.mutate(built.input);
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try { const out = (await api.files.upload('print_photo', file)).data; setPhoto({ id: out.fileId, url: out.url }); } catch (e) { toast(errorText(e).text); } finally { setUploading(false); }
  };

  return {
    save, submit, upload, uploading, photo, setPhoto, products, printers, withSpools, noPieces, fil, purge, choices, choose,
    other, setOther, why, switchWhy, result, setResult, test, forOrder, pieceId, setPieceId, ready, qty, setQty, n, text, setText, testFil, setTestFil, testGrams, setTestGrams,
    hours, setHours, printerId, setPrinter: (value: string) => setPrinterTyped({ pieceId, value }), gramsOf, setGramsOf, productId, slots, setSwap,
    sameVariant: same.variant, pickVariant: () => { if (same.variant) setPieceId(same.variant.id); }, variantLabel, canSaveVariant, asVariant,
    setAsVariant: (on: boolean) => setAsVariantFor(on ? `${pieceId}|${same.filKey}` : ''),
    // What can be chosen: the filaments with spools (a print takes grams from a spool) and the piece's own ones, whatever they have.
    swapChoices: filaments.filter((x) => x.spoolCount > 0 || slots.some((s) => s.own === x.id)),
    npName, setNpName, npKind, setNpKind, npHours, setNpHours, npPrinterId, setNpPrinter, npRows, setNpRows,
    openOrders, orderId, setPickedOrder, loss,
  };
}
