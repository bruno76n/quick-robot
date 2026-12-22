// «Lo que va a pasar» of a plate (ronda 10 §2.3): one line per row — pieces to Existencias or to an order, a test, parts that wait for the
// others or that complete pieces (§2.5, with what already waits in «En partes»), and what failed.
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import type { PartStockItem } from './api';
import { filKeyOf } from '@app/core';
import { canSaveAsVariant, joinedAfter, qtyOf, type RowDraft } from './plate';
import { partNames } from './PlateRows';
import type { PlateForm } from './usePlateForm';

const L = es.screens.plate;

const itemOf = (dest: string) => (dest.startsWith('order:') ? dest.slice(6) : null);

/** The lines, in the order of the rows; a group of parts of one piece and destination says once that it completes pieces. */
export function outcomeLines(f: Pick<PlateForm, 'rows' | 'pieces' | 'products' | 'openOrders' | 'parts' | 'failed' | 'fil'>): string[] {
  const out: string[] = [];
  const said = new Set<string>();
  const folioOf = (itemId: string) => f.openOrders.find((o) => o.items.some((it) => it.id === itemId))?.number ?? 0;
  for (const r of f.rows) {
    const p = f.pieces.get(r.productId);
    const qty = qtyOf(r);
    if (!p || qty < 1) continue;
    const piece = f.products.find((x) => x.id === r.productId)?.displayName ?? p.name;
    const colour = r.colourOf ? f.fil(r.colourOf) : undefined;
    const own = colour ? t('screens.plate.inColour', { name: piece, colour: `${colour.material} ${colour.color}` }) : piece;
    // Saved also as a variant: what is printed goes to the variant (§4.6).
    const name = r.asVariant && canSaveAsVariant(r) && filKeyOf(r.over!) === r.asVariant.filKey ? t('screens.plate.asVariantName', { name: own, label: r.asVariant.label }) : own;
    const bad = f.failed ? Math.min(qty, Math.max(0, Math.round(Number(r.failed) || 0))) : 0;
    const good = qty - bad;
    const item = itemOf(r.dest);
    if (good > 0) {
      if (r.dest === 'test') out.push(t('screens.plate.outTest', { qty: good, name }));
      else if (r.part === null) out.push(item ? t('screens.plate.outOrder', { qty: good, name, folio: folioOf(item) }) : t('screens.plate.outStock', { qty: good, name }));
      else {
        const key = `${r.productId}|${item ?? ''}`;
        const line = partLine(f, r, key, name, item, folioOf);
        if (line && !said.has(line)) { said.add(line); out.push(line); }
      }
    }
    if (bad > 0) out.push(t('screens.plate.outFailed', { qty: bad, name }));
  }
  return out;
}

function partLine(f: Pick<PlateForm, 'rows' | 'pieces' | 'parts' | 'failed' | 'fil'>, r: RowDraft, key: string, name: string, item: string | null, folioOf: (id: string) => number) {
  const p = f.pieces.get(r.productId)!;
  const waitingItem: PartStockItem | undefined = f.parts.find((x) => `${x.productId}|${x.orderItemId ?? ''}` === key);
  const waiting = p.filaments.map((_, s) => waitingItem?.slots.find((x) => x.slot === s)?.waiting ?? 0);
  const adding: Record<number, number> = {};
  for (const o of f.rows) {
    if (o.productId !== r.productId || o.part === null || o.dest === 'test' || `${o.productId}|${itemOf(o.dest) ?? ''}` !== key) continue;
    const bad = f.failed ? Math.min(qtyOf(o), Math.round(Number(o.failed) || 0)) : 0;
    adding[o.part] = (adding[o.part] ?? 0) + qtyOf(o) - bad;
  }
  const joined = joinedAfter(p.filaments.length, waiting, adding);
  if (joined > 0) return item ? t('screens.plate.outJoinOrder', { qty: joined, name, folio: folioOf(item) }) : t('screens.plate.outJoin', { qty: joined, name });
  const names = partNames(f, p.filaments);
  const missing = names.filter((_, s) => waiting[s]! + (adding[s] ?? 0) === 0).map((c) => t('screens.plate.partName', { color: c }));
  return t('screens.plate.outPartWait', { qty: adding[r.part!] ?? 0, name, color: names[r.part!] ?? '', count: missing.length, missing });
}

export function PlateOutcome({ f }: { f: PlateForm }) {
  // Ronda 11 §4: a row of «Varios colores» says what goes to each colour.
  const lines = outcomeLines({ ...f, rows: f.flat });
  if (!lines.length) return null;
  return (
    <div className="fld">
      <span>{L.outcome}</span>
      <ul className="note ok pl-out">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
    </div>
  );
}
