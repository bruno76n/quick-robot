// The piece form's draft (Calculadora): from a saved piece, blank, and what is sent to save it (moved here from ProductEditor so the
// quick variant of ronda 10 saves a piece exactly like the calculator does).
import type { ProductDetail, SaveProductInput } from '@app/contract';
import { draftHours, draftPrep, num, optionUnits, previewCost, priceOf, type Catalog, type Draft } from './costing';

export function fromDetail(p: ProductDetail): Draft {
  const h = Math.floor(p.hours + 1e-9);
  return {
    name: p.name, tags: p.tags, mode: p.mode, price: p.priceCents ? String(p.priceCents / 100) : '', margin: p.marginPct === null ? '' : String(p.marginPct),
    printerId: p.printerId ?? '', hours: h ? String(h) : '', minutes: Math.round((p.hours - h) * 60) ? String(Math.round((p.hours - h) * 60)) : '',
    batch: String(p.batchSize), extras: p.extrasCents ? String(p.extrasCents / 100) : '', filaments: p.filaments.length ? p.filaments.map((f) => ({ filamentId: f.filamentId, grams: String(f.grams), ...(f.minutes !== null && f.minutes !== undefined ? { minutes: String(f.minutes) } : {}) })) : [{ filamentId: '', grams: '' }],
    supplies: p.supplies.map((s) => ({ supplyId: s.supplyId, qty: String(s.qty) })), spec: Object.fromEntries(Object.entries(p.spec ?? {}).map(([k, v]) => [k, String(v ?? '')])),
    note: p.note, tracksStock: p.tracksStock, photoFileId: p.photoFileId, photoUrl: p.photoUrl, parentId: p.parentId, variantLabel: p.variantLabel ?? '',
    ...(p.prepMinutes ? { prep: String(p.prepMinutes), hadPrep: true } : {}),
    ...(p.optionGroups?.length ? {
      hadGroups: true,
      groups: p.optionGroups.map((g) => ({
        id: g.id, name: g.name, required: g.required, ...(g.pickCount ? { pickCount: g.pickCount, allowRepeat: !!g.allowRepeat } : {}),
        options: g.options.map((o) => ({
          id: o.id, name: o.name, hex: o.hex, supplyId: o.supplyId ?? '', cost: o.typedCostCents !== null ? String(o.typedCostCents / 100) : '', delta: o.priceDeltaCents ? String(o.priceDeltaCents / 100) : '',
          // Ronda 11: an option of a product, with the cost of one piece of its shelf as the server gave it.
          ...(o.kind === 'product' ? { kind: 'product' as const, productId: o.productId, filKey: o.filKey ?? '', units: String(o.units ?? 1), known: { key: `${o.productId}/${o.filKey ?? ''}`, cost: o.costCents / 100 / (o.units ?? 1), ...(o.available !== null ? { available: o.available } : {}) } } : {}),
        })),
      })),
    } : {}),
  };
}
export const blank = (printerId: string): Draft => ({ name: '', tags: [], mode: 'value', price: '', margin: '', printerId, hours: '', minutes: '', batch: '1', extras: '', filaments: [{ filamentId: '', grams: '' }], supplies: [], spec: {}, note: '', tracksStock: false, photoFileId: null, photoUrl: null, parentId: null, variantLabel: '' });

export function toInput(d: Draft, c: Catalog): SaveProductInput {
  const spec = Object.fromEntries(Object.entries(d.spec).filter(([, v]) => v.trim()));
  const total = previewCost(d, c).total;
  return {
    name: d.name, tags: d.tags, mode: d.mode, priceCents: Math.round((d.mode === 'value' ? num(d.price) : priceOf(d, c, total)) * 100), marginPct: d.margin === '' ? null : num(d.margin),
    printerId: d.printerId || null, hours: Math.round(draftHours(d) * 100) / 100, batchSize: Math.max(1, Math.round(num(d.batch, 1)) || 1),
    extrasCents: Math.round(num(d.extras) * 100), tracksStock: d.tracksStock,
    // Ronda 10: a colour's time only when it was typed; preparation when there is some or the piece had it (so 0 clears it).
    filaments: d.filaments.filter((f) => f.filamentId && num(f.grams) > 0).map((f) => ({ filamentId: f.filamentId, grams: Math.round(num(f.grams) * 10) / 10, ...(f.minutes?.trim() ? { minutes: Math.max(0, Math.round(num(f.minutes))) } : {}) })),
    supplies: d.supplies.filter((s) => s.supplyId && num(s.qty) > 0).map((s) => ({ supplyId: s.supplyId, qty: num(s.qty) })),
    spec: Object.keys(spec).length ? spec : null, note: d.note, photoFileId: d.photoFileId,
    ...(d.variantLabel.trim() ? { variantLabel: d.variantLabel.trim() } : {}),
    ...(draftPrep(d) > 0 || d.hadPrep ? { prepMinutes: draftPrep(d) } : {}),
    ...(d.groups?.length || d.hadGroups ? { optionGroups: groupsInput(d) } : {}),
  };
}

/** «Opciones al vender» as saveProduct takes them: groups with a name and at least one named option (ronda 10 §3.1). */
function groupsInput(d: Draft): NonNullable<SaveProductInput['optionGroups']> {
  // Ronda 11: «Varias» and options of products only add their fields; a group of «Una» with supplies or typed costs is sent as before.
  return (d.groups ?? []).map((g) => ({
    ...(g.id ? { id: g.id } : {}), name: g.name.trim(), required: g.required,
    ...((g.pickCount ?? 1) > 1 ? { pickCount: Math.min(20, Math.round(g.pickCount!)), ...(g.allowRepeat ? { allowRepeat: true } : {}) } : {}),
    options: g.options.filter((o) => o.name.trim()).map((o) => (o.kind === 'product' && o.productId ? {
      ...(o.id ? { id: o.id } : {}), name: o.name.trim(), ...(o.hex ? { hex: o.hex } : {}), kind: 'product' as const, productId: o.productId,
      ...(o.filKey ? { filKey: o.filKey } : {}), ...(optionUnits(o) > 1 ? { units: optionUnits(o) } : {}), priceDeltaCents: Math.max(0, Math.round(num(o.delta) * 100)),
    } : {
      ...(o.id ? { id: o.id } : {}), name: o.name.trim(), ...(o.hex ? { hex: o.hex } : {}), supplyId: o.supplyId || null,
      costCents: o.supplyId ? null : Math.max(0, Math.round(num(o.cost) * 100)), priceDeltaCents: Math.max(0, Math.round(num(o.delta) * 100)),
    })),
  })).filter((g) => g.name && g.options.length);
}
