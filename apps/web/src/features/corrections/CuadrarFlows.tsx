// What each entry of «Cuadrar» opens (ronda-9 §2.3): the dialogs of before, with the one question the page-level door has to ask first.
// «Contar lo que hay» asks which supply and opens «Ajustar existencias»; «Corregir un pedido» asks which order and opens «Corregir lo gastado»
// (which already asks for the item); the other two open «Recalcular lo gastado» and «Dividir un insumo» as they were.
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { api } from '../../lib/api';
import { keys, useSupplies } from '../../lib/queries';
import { useOrder, useOrderList } from '../orders/api';
import { AdjustDialog } from '../supplies/SupplyDialogs';
import { ConsumptionDialog } from './ConsumptionDialog';
import type { CuadrarFlow } from './CuadrarMenu';
import { PickDialog } from './PickDialog';
import { RecalcDialog } from './RecalcDialog';
import { isCorrectableOrder } from './rules';
import { SplitPicker } from './SplitDialog';

const L = es.screens.corrections.cuadrar;
/** The entries that open a dialog over the screen (the history is the address `?cuadrar=historial`). */
export type CuadrarDialogFlow = Exclude<CuadrarFlow, 'history'>;

/** `supplyId`: the supply open in the drawer; the two entries that ask for a supply come with it already chosen (when it is one they can use). */
export function CuadrarFlowDialog({ flow, supplyId = null, onClose, onRecalcApplied }: { flow: CuadrarDialogFlow; supplyId?: string | null; onClose: () => void; onRecalcApplied: () => void }) {
  if (flow === 'count') return <CountFlow initialId={supplyId} onClose={onClose} />;
  if (flow === 'order') return <OrderFlow onClose={onClose} />;
  if (flow === 'recalc') return <RecalcDialog onClose={onClose} onApplied={onRecalcApplied} />;
  return <SplitPicker initialId={supplyId} onClose={onClose} />;
}

/** «Contar lo que hay»: which supply, then «Ajustar existencias» (read fresh: the dialog starts from the stock it is given). */
function CountFlow({ initialId, onClose }: { initialId: string | null; onClose: () => void }) {
  const items = useSupplies().data?.items ?? [];
  const [id, setId] = useState<string | null>(null);
  const { data: supply } = useQuery({ queryKey: [...keys.supplies, 'count', id], queryFn: async () => (await api.supplies.get(id!)).data, enabled: Boolean(id), gcTime: 0 });
  if (id) return supply ? <AdjustDialog supply={supply} onClose={onClose} /> : null;
  return <PickDialog title={L.count.title} label={L.count.pickLabel} placeholder={es.screens.corrections.split.pickChoose} name="insumo" options={items.map((s) => ({ value: s.id, label: s.name }))} none={L.count.pickNone} initial={initialId} onClose={onClose} onPick={setId} />;
}

/** «Corregir un pedido»: which order (only those whose items can be corrected, the latest first), then «Corregir lo gastado» for it. */
function OrderFlow({ onClose }: { onClose: () => void }) {
  const orders = (useOrderList('list').data?.items ?? []).filter(isCorrectableOrder).sort((a, b) => b.number - a.number);
  const [id, setId] = useState<string | null>(null);
  const order = useOrder(id ?? undefined).data;
  if (id) return order ? <ConsumptionDialog o={order} onClose={onClose} /> : null;
  const options = orders.map((o) => ({ value: o.id, label: t('screens.corrections.cuadrar.order.option', { n: o.number, customer: o.customer, status: es.status.order[o.status] }) }));
  return <PickDialog title={L.order.title} label={L.order.pickLabel} placeholder={L.order.pickChoose} name="pedido" options={options} none={L.order.pickNone} help={L.order.help} onClose={onClose} onPick={setId} />;
}
