// «Pérdida» of «Registrar impresión» (ronda 9 · D, reference/ronda-9/impresion.html): the cost of the failure, «Se carga a» (Todavía sin pedido or an
// open order: charging it is «Ligar a un pedido») and what it does. It appears only when the print is a loss.
import { es } from '../../i18n/es';
import type { OrderListItem } from '../orders/api';
import { FailureCostBlock, FailureNotice, OrderPick } from './FailureParts';

const L = es.screens.production;

export function LossBlock({ cost, orders, orderId, onPick }: { cost: { M: number; L: number; Q: number; total: number }; orders: readonly OrderListItem[]; orderId: string | null; onPick: (id: string | null) => void }) {
  return (
    <FailureCostBlock cost={cost}>
      <div className="fsec-o">
        <div className="fsec-oh"><b>{L.chargedTo}</b><span className="meta">{L.chargedToHint}</span></div>
        <OrderPick orders={orders} value={orderId} onChange={onPick} none />
      </div>
      <FailureNotice orderId={orderId} loss={cost.total} />
    </FailureCostBlock>
  );
}
