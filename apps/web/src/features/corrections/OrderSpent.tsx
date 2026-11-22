// On the order (ronda 7 §5, reference/ronda-7/pedido.html): «Corregido» next to the cost with what it was before, and the panel
// «Insumos gastados» with «Corregir lo gastado» (also on delivered orders, never on cancelled ones).
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
import { Pill } from '../../components/Pill';
import { Table, Td, Th } from '../../components/Table';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { cents, date, number1 } from '../../lib/format';
import type { OrderDetail } from '../orders/api';
import { useCorrections } from './api';
import { ConsumptionDialog } from './ConsumptionDialog';
import { materialsHref } from '../../lib/materials';
import { go } from '../../lib/nav';
import { reasonText, revisionOf } from './helpers';
import { isCorrectableItem, isCorrectableOrder } from './rules';

const L = es.screens.corrections.order;

/** How much the corrected items cost before, in cents (0 when nothing was corrected). */
export const costDelta = (items: readonly { qty: number; costCents: number; costRevised: boolean; costBeforeCents: number | null }[]) =>
  items.reduce((a, i) => a + (i.costRevised && i.costBeforeCents !== null ? i.qty * (i.costBeforeCents - i.costCents) : 0), 0);

/** «Corregido · antes $177.89 · 21 nov · razón» (the line under Costo y ganancia); `costCents` is the cost the screen shows now. */
type Revisable = { qty: number; costCents: number; costRevised: boolean; costBeforeCents: number | null };
export function RevisedNote({ items, orderId, costCents, saleId }: { items: readonly Revisable[]; orderId?: string | null; costCents: number; saleId?: string | null }) {
  const list = useCorrections().data;
  if (!items.some((i) => i.costRevised)) return null;
  const c = revisionOf(list, { orderId: orderId ?? null, saleId: saleId ?? null });
  const amount = cents(costCents + costDelta(items));
  return (
    <p className="meta rev-note" data-testid="revised-note">
      <Pill tone="info">{L.revised}</Pill>{' '}
      {c ? t('screens.corrections.order.beforeFull', { amount, date: date(c.createdAt.slice(0, 10)), reason: reasonText(c) }) : t('screens.corrections.order.before', { amount })}
    </p>
  );
}

export function SpentPanel({ o }: { o: OrderDetail }) {
  const [open, setOpen] = useState<string | null>(null);
  const list = useCorrections().data;
  const items = o.items.filter(isCorrectableItem);
  if (!isCorrectableOrder(o)) return null;
  const revision = items.some((i) => i.costRevised) ? revisionOf(list, { orderId: o.id }) : undefined;
  const spent = items.some((i) => i.spentSupplies.length > 0);
  return (
    <Panel title={L.spentTitle} aside={<Button size="sm" onClick={() => setOpen(items[0]!.id)} data-testid="fix-spent">{L.fix}</Button>}>
      {spent ? items.filter((i) => i.spentSupplies.length).map((i) => (
        <div key={i.id} className="sp-item">
          {items.length > 1 ? <p className="meta sp-h"><b>{i.name}</b> × {i.qty}</p> : null}
          <Table small head={<><Th>{L.colSupply}</Th><Th r>{L.colSpent}</Th></>}>
            {i.spentSupplies.map((s) => <tr key={s.supplyId}><Td>{s.name}</Td><Td r className="num">{number1(s.quantity)} {s.unit}</Td></tr>)}
          </Table>
        </div>
      )) : <p className="meta">{L.none}</p>}
      {spent && !o.runsLogged && o.status !== 'delivered' ? <p className="hint">{L.recipeNote}</p> : null}
      {revision ? (
        <p className="meta hint" data-testid="spent-revision">{t(`screens.corrections.order.revisedBy.${revision.kind}`, { date: date(revision.createdAt.slice(0, 10)) })}{' '}
          <button type="button" className="lnk" onClick={() => go(materialsHref('insumos', { cuadrar: 'historial' }))}>{L.seeCorrection}</button></p>
      ) : null}
      {open ? <ConsumptionDialog o={o} itemId={open} onClose={() => setOpen(null)} /> : null}
    </Panel>
  );
}
