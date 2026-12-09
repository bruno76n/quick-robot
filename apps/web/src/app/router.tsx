// One screen = one route (docs/07). Spanish paths are what the person sees in the address bar.
import { createRootRoute, createRoute, createRouter, parseSearchWith, redirect, stringifySearchWith, type AnyRoute } from '@tanstack/react-router';
import { NAV } from '../components/AppShell';
import { PrintersPage } from '../features/printers/PrintersPage';
import { CollectionEditor } from '../features/products/CollectionEditor';
import { ProductEditor } from '../features/products/ProductEditor';
import { ProductsPage } from '../features/products/ProductsPage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { MaterialsPage } from '../features/materials/MaterialsPage';
import { HomePage } from '../features/home/HomePage';
import { SalesPage } from '../features/sales/SalesPage';
import { BuilderPage } from '../features/builder/BuilderPage';
import { OrdersPage } from '../features/orders/OrdersPage';
import { OrderPage } from '../features/orders/OrderPage';
import { QuotePage } from '../features/quotes/QuotePage';
import { DeletedOrdersPage } from '../features/orders/DeletedOrdersPage';
import { QuotesPage } from '../features/quotes/QuotesPage';
import { ProductionPage } from '../features/production/ProductionPage';
import { StockPage } from '../features/stock/StockPage';
import { CustomersPage } from '../features/customers/CustomersPage';
import { CustomerPage } from '../features/customers/CustomerPage';
import { ExpensesPage } from '../features/expenses/ExpensesPage';
import { ReportsPage } from '../features/reports/ReportsPage';
import { LEGACY, materialsHref, materialsSearch, validateMaterialsSearch } from '../lib/materials';
import { setNavigator } from '../lib/nav';
import { filSearch, flag, idSearch } from '../lib/search';
import { NotYet } from './NotYet';
import { Root } from './Root';

const rootRoute = createRootRoute({ component: Root });
const route = <P extends string>(path: P, component: () => React.ReactNode, validateSearch?: (s: Record<string, unknown>) => Record<string, string>) =>
  createRoute({ getParentRoute: () => rootRoute, path, component, ...(validateSearch ? { validateSearch } : {}) });

/** Ajustes lost its «Correcciones» panel (ronda-9 §2.3): the old `/ajustes#set-corrections` lands on the history in Materiales › Insumos. */
const settings = createRoute({ getParentRoute: () => rootRoute, path: '/ajustes', component: SettingsPage,
  beforeLoad: ({ location }) => { if (location.hash.replace(/^#/, '') === 'set-corrections') throw redirect({ href: materialsHref('insumos', { cuadrar: 'historial' }) }); } });

const BUILT: Record<string, AnyRoute> = {
  '/materiales': route('/materiales', MaterialsPage, validateMaterialsSearch),
  '/impresoras': route('/impresoras', PrintersPage),
  '/ajustes': settings,
  '/inicio': route('/inicio', HomePage),
  '/ventas': route('/ventas', SalesPage, (s) => ({ ...idSearch('v')(s), ...(typeof s.q === 'string' ? { q: s.q.slice(0, 120) } : {}), ...flag('abono')(s) })),
  '/pedidos': route('/pedidos', OrdersPage, (s) => ({ ...(['tablero', 'lista', 'calendario'].includes(String(s.vista)) ? { vista: String(s.vista) } : {}), ...(typeof s.mes === 'string' && /^\d{4}-\d{2}$/.test(s.mes) ? { mes: s.mes } : {}) })),
  '/produccion': route('/produccion', ProductionPage, (s) => ({ ...(['stock', 'order', 'test'].includes(String(s.motivo)) ? { motivo: String(s.motivo) } : {}), ...(s.resultado === 'fallidas' ? { resultado: 'fallidas' } : {}) })),
  '/existencias': route('/existencias', StockPage, (s) => ({ ...idSearch('p')(s), ...filSearch('fil')(s), ...(['fichas', 'lista'].includes(String(s.vista)) ? { vista: String(s.vista) } : {}) })),
  '/clientes': route('/clientes', CustomersPage),
  '/gastos': route('/gastos', ExpensesPage),
  '/reportes': route('/reportes', ReportsPage, (s) => (['7', '30', '90', 'todo'].includes(String(s.periodo)) ? { periodo: String(s.periodo) } : {})),
  '/productos': route('/productos', ProductsPage, (s) => ({ ...(s.tab === 'colecciones' ? { tab: 'colecciones' } : {}), ...(s.vista === 'lista' ? { vista: 'lista' } : {}), ...(['tecnico', 'con-variantes'].includes(String(s.filtro)) ? { filtro: String(s.filtro) } : {}), ...idSearch('abierta')(s) })),
};
const extra = [
  route('/productos/pieza', ProductEditor, (s) => ({ ...idSearch('id')(s), ...idSearch('variante')(s) })),
  route('/productos/coleccion', CollectionEditor, idSearch('id')),
  route('/pedidos/pedido', OrderPage, (s) => ({ ...idSearch('id')(s), ...(['articulos', 'pagos', 'produccion', 'datos'].includes(String(s.tab)) ? { tab: String(s.tab) } : {}) })),
  route('/pedidos/cotizaciones', QuotesPage),
  route('/pedidos/eliminados', DeletedOrdersPage),
  route('/pedidos/cotizacion', QuotePage, idSearch('id')),
  route('/clientes/cliente', CustomerPage, idSearch('id')),
  route('/armar', BuilderPage, (s) => ({ ...(s.modo === 'pedido' ? { modo: 'pedido' } : { modo: 'venta' }), ...idSearch('id')(s), ...idSearch('cliente')(s), ...idSearch('pieza')(s), ...filSearch('fil')(s), ...idSearch('coleccion')(s) })),
];
/** The addresses of before (ronda-9 §2.2): `/insumos?i=…&compra=1` lands in Materiales › Insumos with the same parameters. The router keeps the
 *  raw parameters next to the validated ones, so the valid ones are picked again here: an invalid value is dropped, as before. */
const legacy = Object.entries(LEGACY).map(([path, tab]) => createRoute({ getParentRoute: () => rootRoute, path,
  beforeLoad: ({ search }) => { throw redirect({ href: materialsHref(tab, materialsSearch(tab, search)) }); } }));
const index = createRoute({ getParentRoute: () => rootRoute, path: '/', beforeLoad: () => { throw redirect({ href: '/inicio' }); } });
const later = NAV.flatMap(([, items]) => items).filter((i) => !BUILT[i.to]).map((i) => route(i.to, () => <NotYet title={i.label} />));

export const router = createRouter({ routeTree: rootRoute.addChildren([index, ...Object.values(BUILT), ...extra, ...legacy, ...later]), defaultPreload: false,
  // Every search value is a plain string (?periodo=30, ?id=…): no JSON quoting in the address bar.
  parseSearch: parseSearchWith((v) => v), stringifySearch: stringifySearchWith((v) => String(v)) });

setNavigator((href, replace) => router.navigate({ href, replace }));
