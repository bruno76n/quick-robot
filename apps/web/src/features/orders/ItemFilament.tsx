// «Cambiar filamento» of one item of an order (ronda 10 §2.2, maqueta pedido-filamento): the same control as Poner en producción,
// with its price. It is updateOrder with the whole order as it is and only this item changed: the server recalculates the cost,
// drops the item's slicer batches (they were for the other filament) and, accepted, reserves from the new filament's shelf.
import { useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { UnitInput } from '../../components/UnitInput';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { useFilaments } from '../filament/api';
import { money } from '../../lib/format';
import { parseNumber } from '../../lib/input';
import { useWrite } from '../../lib/mutate';
import { ordersApi, ORDER_TOUCHES, type OrderDetail, type OrderItem } from './api';
import { warningText } from './parts';
import { usePieceFilaments } from './StartSpools';
import { useStartFilaments } from './StartFilaments';

const F = es.screens.filSwap;

/** An item as updateOrder takes it: what it has, nothing the server adds (no printBatches: the server keeps them when nothing changed). */
export const itemInput = (it: OrderItem) => ({
  kind: it.kind, ...(it.kind === 'set' ? { collectionId: it.collectionId! } : { productId: it.productId! }), qty: it.qty, priceCents: it.priceCents,
  ...(Object.keys(it.fromStock).length ? { fromStock: it.fromStock } : {}),
  ...(it.filamentOverrides?.length ? { filamentOverrides: it.filamentOverrides } : {}),
  // The options chosen go back as they were (ronda 10 §3.2; ronda 11: a repeated pick with its count), so the item keeps them.
  ...(it.options?.length ? { options: it.options.map((x) => ((x.count ?? 1) > 1 ? { optionId: x.optionId, count: x.count! } : x.optionId)) } : {}),
});

/** The items of updateOrder from the order as it is: the pieces of the options (ronda 11) are not sent, the server makes them again. */
export const orderItemsInput = (items: readonly OrderItem[]) => items.filter((x) => !x.optionOf).map((x) => ({ id: x.id, input: itemInput(x) }));

export function ItemFilamentDialog({ o, it, onClose }: { o: OrderDetail; it: OrderItem; onClose: () => void }) {
  const filamentsOf = usePieceFilaments([it]);
  const filaments = useFilaments().data?.items ?? [];
  const swap = useStartFilaments(filamentsOf, filaments);
  const [price, setPrice] = useState(String(it.priceCents / 100));
  const priceCents = Math.max(0, Math.round(parseNumber(price) * 100));
  const changed = swap.changed(it) || priceCents !== it.priceCents;
  const save = useWrite(async () => {
    const out = await ordersApi.update(o.id, {
    customerId: o.customerId || null, channelId: o.channelId, createdOn: o.createdOn, dueOn: o.dueOn, note: o.note,
      items: orderItemsInput(o.items).map(({ id, input }) => {
        if (id !== it.id) return input;
        const { filamentOverrides: _old, ...rest } = input;
        const ov = swap.changed(it) ? swap.assignment(it).filamentOverrides ?? [] : it.filamentOverrides ?? [];
        return { ...rest, priceCents, ...(ov.length ? { filamentOverrides: ov } : {}) };
      }),
    });
    return { data: { folio: out.data.number, warnings: out.warnings } };
  }, { touches: [...ORDER_TOUCHES], ok: (out) => [t('toast.order.updated', { folio: out.folio }), ...out.warnings.map(warningText)].join(' '), onDone: onClose });
  return (
    <Dialog open title={t('screens.filSwap.itemTitle', { name: it.qty > 1 ? `${it.qty} × ${it.name}` : it.name })} busy={save.isPending} submitDisabled={!changed || filamentsOf.loading}
      onClose={onClose} onSubmit={() => save.mutate(undefined)} className="itm-fil">
      <div data-testid="item-filament">{swap.render(it)}</div>
      <label className="fld mt"><span>{F.itemPrice}</span><UnitInput unit="$" inputMode="decimal" data-testid="item-price" value={price} onChange={(e) => setPrice(e.target.value)} /><small>{t('screens.filSwap.itemList', { amount: money(it.listCents / 100) })}</small></label>
      <p className="hint mt">{F.itemNote}</p>
    </Dialog>
  );
}
