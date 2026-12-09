// «Cambiar filamento» (ronda 10 §2.2–§2.3): the filament of one slot of a piece in a line, the list to choose another (the piece's own
// first, then the same material, then the rest by name: core › orderFilamentChoices) and the note of what its grams are in the new
// material (core › gramsInMaterial). The piece never changes; the server recalculates grams and cost when saving.
import type { FilamentListItem } from '@app/contract';
import { defaultDensity, densityChange, gramsInMaterial, normalizeName, orderFilamentChoices } from '@app/core';
import { Picker, type PickerOption } from '../../components/Picker';
import { Swatch } from '../../components/Pill';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { toast } from '../../components/Toast';
import { UnitInput } from '../../components/UnitInput';
import { api } from '../../lib/api';
import { parseNumber } from '../../lib/input';
import { useWrite } from '../../lib/mutate';
import { useSettings } from '../../lib/queries';
import { filamentName } from './spools';

const L = es.screens.filSwap;
export type DensityOf = (material: string) => number | null;
type Fil = Pick<FilamentListItem, 'id' | 'material' | 'color' | 'hex'>;

/** Density of a material: the one in Ajustes; a material that is not in the list takes its density by default (like the server). */
export function useDensityOf(): DensityOf {
  const materials = useSettings().data?.catalogs?.materials ?? [];
  const map = new Map(materials.map((m) => [normalizeName(m.name), m.density]));
  return (material) => { const d = map.get(normalizeName(material)); return d === undefined ? defaultDensity(material) : d; };
}

const side = (f: Fil, densityOf: DensityOf) => ({ material: f.material, density: densityOf(f.material) });

/** «Densidad del PETG: 1.27 g/cm³ · Cambiar» (ronda 10 §2.3), in the drawer of a filament: where its material is seen. */
export function DensityLine({ material }: { material: string }) {
  const densityOf = useDensityOf();
  const [open, setOpen] = useState(false);
  const d = densityOf(material);
  return (
    <p className="meta" data-testid="density-line">
      {d === null ? t('screens.filSwap.noDensity2', { material }) : t('screens.filSwap.density', { material, density: number2(d) })}{' · '}
      <button type="button" className="link" onClick={() => setOpen(true)}>{es.screens.filSwap.densityChange}</button>
      {open ? <DensityDialog material={material} density={d} onClose={() => setOpen(false)} /> : null}
    </p>
  );
}

function DensityDialog({ material, density, onClose }: { material: string; density: number | null; onClose: () => void }) {
  const [v, setV] = useState(density === null ? '' : number2(density));
  const n = v.trim() === '' ? null : Math.round(parseNumber(v) * 100) / 100;
  const bad = n !== null && !(n >= 0.5 && n <= 3);
  const save = useWrite(() => api.settings.materialDensity({ material, density: n }), { touches: ['settings', 'filaments', 'products'], ok: () => t('screens.filSwap.densitySaved', { material }), onDone: onClose });
  return (
    <Dialog open title={t('screens.filSwap.densityTitle', { material })} busy={save.isPending} onClose={onClose} onSubmit={() => { if (bad) { toast(es.screens.filSwap.densityInvalid); return; } save.mutate(undefined); }}>
      <label className="fld"><span>{es.screens.filSwap.densityField}</span><UnitInput unit="g/cm³" inputMode="decimal" data-testid="density-input" value={v} onChange={(e) => setV(e.target.value)} /><small>{es.screens.filSwap.densityHint}</small></label>
    </Dialog>
  );
}
const number2 = (x: number) => String(Math.round(x * 100) / 100);

/** Grams of one piece of a slot printed in `to` (case R10.1): the same in the same material or without density. */
export function swapGrams(own: Fil | undefined, to: Fil | undefined, grams: number, densityOf: DensityOf): number {
  return own && to && own.id !== to.id ? gramsInMaterial(grams, side(own, densityOf), side(to, densityOf)) : grams;
}

/** «El PETG pesa un poco más que el PLA: 50 g de la pieza son 51.2 g…»; null while the slot keeps the piece's filament. */
export function swapNote(own: Fil | undefined, to: Fil | undefined, pieceGrams: number, densityOf: DensityOf): string | null {
  if (!own || !to || own.id === to.id) return null;
  const grams = swapGrams(own, to, pieceGrams, densityOf);
  if (normalizeName(own.material) === normalizeName(to.material)) return t('screens.filSwap.sameMaterial', { grams });
  const from = densityOf(own.material);
  const into = densityOf(to.material);
  if (from === null || into === null) return t('screens.filSwap.noDensity', { material: from === null ? own.material : to.material, grams });
  const change = densityChange(from, into);
  return change === 'same' ? null : t(change === 'more' ? 'screens.filSwap.heavier' : 'screens.filSwap.lighter', { to: to.material, from: own.material, pieceGrams, grams });
}

/** The list to choose from, the piece's own first and marked «El de la pieza». */
export function swapOptions(filaments: readonly Fil[], ownId: string): PickerOption[] {
  return orderFilamentChoices(filaments, ownId).map((f) => ({ value: f.id, label: filamentName(f), hex: f.hex, ...(f.id === ownId ? { hint: L.own } : {}) }));
}

/** «en lugar de PLA Verde» (when it changed) and «Cambiar filamento», which opens the list. */
export function SwapControl({ own, current, filaments, autoOpen = false, onChange }: { own: Fil; current: string; filaments: readonly Fil[]; autoOpen?: boolean; onChange: (filamentId: string) => void }) {
  return (
    <>
      {current !== own.id ? <span className="meta">{t('screens.filSwap.insteadOf', { name: filamentName(own) })}</span> : null}{' '}
      <Picker trigger={L.change} label={t('screens.filSwap.pickerLabel', { name: filamentName(own) })} value={current} options={swapOptions(filaments, own.id)}
        placeholder={filamentName(own)} searchPlaceholder={L.search} autoOpen={autoOpen} onChange={onChange} />
    </>
  );
}

/** One slot in a line (Poner en producción): its swatch and name, «en lugar de …», «Cambiar filamento» and the note of its grams. */
export function SlotLine({ own, current, filaments, note, autoOpen, onChange }: { own: Fil; current: Fil; filaments: readonly Fil[]; note?: string | null; autoOpen?: boolean; onChange: (filamentId: string) => void }) {
  return (
    <div className="fswap" data-testid="fil-slot">
      <p className="fswap"><Swatch hex={current.hex} /><b>{filamentName(current)}</b> <SwapControl own={own} current={current.id} filaments={filaments} autoOpen={autoOpen ?? false} onChange={onChange} /></p>
      {note ? <p className="note" data-testid="fil-note">{note}</p> : null}
    </div>
  );
}
