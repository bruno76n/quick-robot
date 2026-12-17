// «+ Variante» in one step (ronda 10 §2.7, maqueta variante): «¿Qué cambia?» Solo el filamento (by default) · Más cosas (the calculator of
// always, unchanged). Only the filament: each slot with «Cambiar filamento», the variant's name filled with the filament chosen (typed by
// hand, it is no longer touched), price, cost and profit, and «Guardar variante» (`saveProductAsVariant`, everything else copied).
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { api } from '../../lib/api';
import { useWrite } from '../../lib/mutate';
import { go } from '../../lib/nav';
import { keys, usePrinters, useSettings, useSupplies } from '../../lib/queries';
import { useFilaments } from '../filament/api';
import { HasVariant, useSameVariant, variantLabelOf } from '../filament/sameVariant';
import { SlotLine, swapGrams, swapNote, useDensityOf } from '../filament/swap';
import { previewCost, priceOf, type Catalog, type Draft } from './costing';
import { fromDetail, toInput } from './draft';
import { Figures } from './FamilyTiles';
import { useQuickVariant } from './variantStore';

const F = es.screens.filSwap;

/** Rendered once by Productos and by the piece's page. */
export function QuickVariantHost() {
  const { pieceId, more, close } = useQuickVariant();
  if (!pieceId) return null;
  return <QuickVariantDialog key={pieceId} pieceId={pieceId} onMore={() => { close(); more?.(); }} onClose={close} />;
}

function QuickVariantDialog({ pieceId, onMore, onClose }: { pieceId: string; onMore: () => void; onClose: () => void }) {
  const settings = useSettings().data;
  const printers = usePrinters().data?.items;
  const filaments = useFilaments().data?.items;
  const supplies = useSupplies().data?.items;
  const detail = useQuery({ queryKey: [...keys.products, 'detail', pieceId], queryFn: async () => (await api.products.get(pieceId)).data }).data;
  const c: Catalog | null = settings && printers && filaments && supplies ? { settings: settings.settings, printers, filaments, supplies } : null;
  const densityOf = useDensityOf();
  const [swap, setSwap] = useState<Record<number, string>>({});
  const [typed, setTyped] = useState<string | null>(null);
  const fil = (id: string) => filaments?.find((x) => x.id === id);
  const own = detail?.filaments ?? [];
  const changed = own.flatMap((f, slot) => { const to = swap[slot]; return to && to !== f.filamentId ? [{ slot, filamentId: to }] : []; });
  const same = useSameVariant(pieceId, changed);
  const label = typed ?? variantLabelOf(changed, fil);
  // The piece as it is, with the filaments chosen: their grams of one piece pass to the new material by density (case R10.1).
  const d: Draft | null = detail ? {
    ...fromDetail(detail), variantLabel: label,
    filaments: own.map((f, slot) => {
      const to = swap[slot];
      // The colour's time goes with its slot (ronda 10 §2.2).
      const time = f.minutes !== null && f.minutes !== undefined ? { minutes: String(f.minutes) } : {};
      return to && to !== f.filamentId ? { filamentId: to, grams: String(swapGrams(fil(f.filamentId), fil(to), f.grams, densityOf)), ...time } : { filamentId: f.filamentId, grams: String(f.grams), ...time };
    }),
  } : null;
  const cost = d && c ? previewCost(d, c).total : 0;
  const price = d && c ? priceOf(d, c, cost) : 0;
  const save = useWrite(() => api.products.variant(pieceId, { ...toInput(d!, c!), variantLabel: label.trim() }), {
    touches: ['products', 'collections', 'stock', 'home', 'search'], ok: () => es.toast['product.variantSaved'],
    onDone: (out) => { onClose(); go(`/productos?abierta=${out.parentId ?? pieceId}`); },
  });
  const pick = (slot: number, id: string) => { const next = { ...swap }; if (id === own[slot]?.filamentId) delete next[slot]; else next[slot] = id; setSwap(next); };
  const ready = Boolean(d && c);
  return (
    <Dialog open title={t('screens.filSwap.variantTitle', { name: detail?.name ?? '' })} submitLabel={F.saveVariant} busy={save.isPending}
      submitDisabled={!ready || !changed.length || !label.trim() || Boolean(same.variant) || same.checking} onClose={onClose} onSubmit={() => save.mutate(undefined)}>
      <div className="fld">
        <span id="qv-what">{F.whatChanges}</span>
        <div className="seg wide" role="group" aria-labelledby="qv-what">
          <button type="button" className="on" aria-pressed="true">{F.onlyFilament}</button>
          <button type="button" aria-pressed="false" data-testid="variant-more" onClick={onMore}>{F.moreThings}</button>
        </div>
      </div>
      {ready ? (
        <>
          <div className="mt" data-testid="variant-filaments">
            {own.map((f, slot) => {
              const o = fil(f.filamentId);
              const cur = fil(swap[slot] ?? f.filamentId);
              // A piece of one filament: its list is born open (one tap less, like the pickers of ronda 2 · D1).
              return o && cur ? <SlotLine key={slot} own={o} current={cur} filaments={filaments ?? []} autoOpen={own.length === 1} note={cur.id !== o.id ? swapNote(o, cur, f.grams, densityOf) : null} onChange={(id) => pick(slot, id)} /> : null;
            })}
          </div>
          {same.variant ? <HasVariant label={same.variant.label} onUse={() => { onClose(); go(`/productos/pieza?id=${same.variant!.id}`); }} /> : null}
          <Field label={F.variantName} hint={F.variantNameHint}><input data-testid="variant-name" value={label} maxLength={60} onChange={(e) => setTyped(e.target.value)} /></Field>
          <div className="mt"><Figures price={Math.round(price * 100)} cost={Math.round(cost * 100)} /></div>
          <p className="hint">{changed.length ? F.variantCopies : F.variantNeedsChange}</p>
        </>
      ) : <div className="skel" />}
    </Dialog>
  );
}
