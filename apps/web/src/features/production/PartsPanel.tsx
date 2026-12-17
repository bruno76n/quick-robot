// Producción › En partes (ronda 10 §2.5, reference/ronda-10/produccion-partes.html): pieces with a part printed that wait for the others.
// «4 × Mono de nieve · Lista: parte blanca (15 dic) · Falta: parte negra», with «Registrar placa» (the missing part already in its row) and
// «Descartar» (the parts that wait become a loss with their cost).
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { Panel } from '../../components/Panel';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { date } from '../../lib/format';
import { todayLocal } from '../../lib/input';
import { useFilaments } from '../filament/api';
import { productionApi, usePartStock, type PartStockItem } from './api';
import { partColour } from './plate';
import type { PlateSeed } from './usePlateForm';
import { useWriteWithWarnings } from './write';
import './plate.css';

const L = es.screens.plate;

function useColours() {
  const filaments = useFilaments().data?.items ?? [];
  return (item: PartStockItem) => {
    const all = item.slots.map((s) => filaments.find((f) => f.id === s.filamentId) ?? { material: '', color: '' });
    return all.map((x) => partColour(x, all));
  };
}

export function PartsPanel({ onPlate }: { onPlate: (seed: PlateSeed) => void }) {
  const items = usePartStock().data?.items ?? [];
  const colours = useColours();
  const [discarding, setDiscarding] = useState<PartStockItem | null>(null);
  if (!items.length) return null;
  return (
    <Panel title={L.partsTitle} aside={<span className="meta">{L.partsSub}</span>} className="en-partes">
      <ul className="pt-l" aria-label={L.partsList}>
        {items.map((it) => {
          const names = colours(it);
          const n = Math.max(...it.slots.map((s) => s.waiting));
          const ready = it.slots.filter((s) => s.waiting > 0).map((s) => (s.waiting < n ? t('screens.plate.partReadyN', { qty: s.waiting, color: names[s.slot], date: s.since ? date(s.since) : '' }) : t('screens.plate.partReady', { color: names[s.slot], date: s.since ? date(s.since) : '' })));
          const missing = it.slots.filter((s) => s.waiting === 0).map((s) => t('screens.plate.partName', { color: names[s.slot] ?? '' }));
          const next = it.slots.find((s) => s.waiting < n) ?? it.slots[0]!;
          const seed: PlateSeed = { rows: [{ productId: it.productId, part: next.slot, qty: String(n - next.waiting || n), dest: it.orderItemId ? `order:${it.orderItemId}` : 'stock' }] };
          return (
            <li key={`${it.productId}|${it.orderItemId ?? ''}`} data-testid="parts-row">
              <div>
                <b>{t('screens.production.times', { qty: n, name: it.name })}{it.orderNumber ? <span className="meta"> · {t('screens.plate.order', { folio: it.orderNumber })}</span> : null}</b>
                <span className="meta blk">{[t('screens.plate.readyLine', { ready }), missing.length ? t('screens.plate.missingLine', { count: missing.length, missing }) : ''].filter(Boolean).join(' · ')}</span>
              </div>
              <div className="btnrow">
                <Button size="sm" variant="ghost" onClick={() => setDiscarding(it)}>{L.discard}</Button>
                <Button size="sm" onClick={() => onPlate(seed)}>{L.register}</Button>
              </div>
            </li>
          );
        })}
      </ul>
      {discarding ? <DiscardDialog item={discarding} names={colours(discarding)} onClose={() => setDiscarding(null)} /> : null}
    </Panel>
  );
}

function DiscardDialog({ item, names, onClose }: { item: PartStockItem; names: string[]; onClose: () => void }) {
  const waiting = item.slots.filter((s) => s.waiting > 0);
  const [slot, setSlot] = useState(waiting[0]?.slot ?? 0);
  const max = item.slots.find((s) => s.slot === slot)?.waiting ?? 0;
  const [qty, setQty] = useState(String(max));
  const save = useWriteWithWarnings(productionApi.discardParts, {
    touches: ['printRuns', 'home'], ok: (_o, _w, input) => t('screens.plate.discarded', { count: input.qty }), onDone: onClose, form: 'discardParts',
  });
  const n = Math.max(0, Math.round(Number(qty) || 0));
  return (
    <Dialog open title={t('screens.plate.discardTitle', { name: item.name })} submitLabel={L.discard} onClose={onClose} busy={save.isPending}
      onSubmit={() => { if (n >= 1) save.mutate({ productId: item.productId, slot, orderItemId: item.orderItemId, qty: Math.min(n, max), on: todayLocal() }); }}>
      <div className="grid2">
        <Field label={L.discardPart}><select value={slot} onChange={(e) => { const s = Number(e.target.value); setSlot(s); setQty(String(item.slots.find((x) => x.slot === s)?.waiting ?? 0)); }}>
          {waiting.map((s) => <option key={s.slot} value={s.slot}>{t('screens.plate.partOf', { color: names[s.slot] ?? '' })}</option>)}
        </select></Field>
        <Field label={L.discardQty}><input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
      </div>
      <p className="note warn">{L.discardNote}</p>
    </Dialog>
  );
}
