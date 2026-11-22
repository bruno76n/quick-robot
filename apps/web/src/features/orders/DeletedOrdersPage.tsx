// Pedidos › Eliminados: the orders that were deleted, with «Restaurar» (docs/06 §5, docs/12 §7).
import { useQuery } from '@tanstack/react-query';
import { Button } from '../../components/Button';
import { Mascot } from '../../components/Mascot';
import { PageHead } from '../../components/PageHead';
import { Panel } from '../../components/Panel';
import { Table, Td, Th } from '../../components/Table';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { centsTotal, date } from '../../lib/format';
import { keys } from '../../lib/queries';
import { useWrite } from '../../lib/mutate';
import { PedidosTabs } from '../quotes/Tabs';
import { ordersApi, ORDER_TOUCHES } from './api';
import { StatusChip } from './parts';
import './orders.css';

const L = es.screens.orders.deleted;

export function DeletedOrdersPage() {
  const list = useQuery({ queryKey: [...keys.orders, 'deleted'], queryFn: async () => (await ordersApi.deleted()).data.items });
  const restore = useWrite((id: string) => ordersApi.restore(id), { touches: [...ORDER_TOUCHES], ok: (out) => t('toast.order.restored', { folio: out.number }) });
  const rows = list.data ?? [];
  return (
    <>
      <PageHead title={L.title} sub={L.sub} actions={<PedidosTabs active="deleted" />} />
      {list.data ? (
        rows.length === 0 ? (
          <div className="empty-box"><Mascot size={56} /><p>{L.empty}</p></div>
        ) : (
          <Panel flush>
            <Table fit head={<><Th>{L.colOrder}</Th><Th>{L.colCustomer}</Th><Th hideSm>{L.colState}</Th><Th r>{L.colTotal}</Th><Th hideSm>{L.colDeleted}</Th><Th r><span className="sr-only">{L.restore}</span></Th></>}>
              {rows.map((o) => (
                <tr key={o.id} data-testid="deleted-order-row">
                  <Td className="num nw">#{o.number}</Td>
                  <Td><b>{o.customer || L.noCustomer}</b><small className="blk meta">{o.itemsText}</small></Td>
                  <Td hideSm><StatusChip status={o.status} /></Td>
                  <Td r className="num">{centsTotal(o.totalCents)}</Td>
                  <Td hideSm className="nw">{t('screens.orders.deleted.deletedOn', { date: date(o.deletedAt.slice(0, 10)) })}</Td>
                  <Td r><Button icon="back" aria-label={t('screens.orders.deleted.restoreAria', { folio: o.number })} disabled={restore.isPending} onClick={() => restore.mutate(o.id)}>{L.restore}</Button></Td>
                </tr>
              ))}
            </Table>
          </Panel>
        )
      ) : null}
    </>
  );
}
