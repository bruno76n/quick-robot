// «Pedidos · Cotizaciones» (ronda 7 §5): the two lists live in the same section of the menu.
import { es } from '../../i18n/es';
import { go } from '../../lib/nav';

const L = es.screens.quotes;
export function PedidosTabs({ active }: { active: 'orders' | 'quotes' | 'deleted' }) {
  return (
    <div className="seg" role="group" aria-label={L.tabsAria}>
      <button type="button" className={active === 'orders' ? 'on' : ''} aria-pressed={active === 'orders'} onClick={() => go('/pedidos')}>{L.tabOrders}</button>
      <button type="button" className={active === 'quotes' ? 'on' : ''} aria-pressed={active === 'quotes'} onClick={() => go('/pedidos/cotizaciones')}>{L.tabQuotes}</button>
      <button type="button" className={active === 'deleted' ? 'on' : ''} aria-pressed={active === 'deleted'} onClick={() => go('/pedidos/eliminados')}>{L.tabDeleted}</button>
    </div>
  );
}
