# Informe · Ronda 12 (costo real de existencias) · Fase C · Existencias y ventas

**Qué se hizo:** la pantalla de Existencias y el armador con el costo promedio. Con los componentes de siempre (`Table`, `Pill`, `small`).

| Parte | Dónde |
|---|---|
| Lista: «Costo promedio $6.38 c/u · valor $134.00» bajo una pieza o variante cuyo promedio no es su costo (fila y ficha) | `StockPage.tsx › AvgLine` |
| Cajón: esa línea bajo «Precio de lista · Costo»; «costo» del valor de lista = valor de la repisa; movimientos con **Costo c/u · Hay · Promedio**, la nota bajo el movimiento y la explicación de la maqueta | `StockDrawer.tsx › Moves` |
| Armador: lo que sale de Existencias cuesta el promedio (venta, partes de un set, lo que un pedido toma de la repisa); «promedio de las {n} en existencias» bajo Costo | `builder/calc.ts`, `shelves.ts › shelfCosts`, `Parts.tsx › Summary`; el servidor manda `avgCostCents` en `GET /products/options` (pieza y repisas) |
| Una opción que es producto cuesta el promedio de su repisa en la pieza y en el armador (como la registra la venta) | `product-options.ts › costingFor` |
| Textos | `es.ts › screens.stock.avgLine`, `colUnitCost`, `colAfter`, `colAvg`, `costHint`; `screens.builder.costFromStock` (`docs/13 §9.23`) |

**Pruebas nuevas:** `e2e/ronda12-stock.spec.ts` (R1: la placa entra con su costo real, la fila y el cajón dicen promedio y valor, el movimiento su costo; R2: una impresa sola mueve el promedio al ponderado, vender 1 en el armador cuesta el promedio y lo dice, la venta lo guarda; R5: la venta eliminada regresa con el costo con que salió y el promedio no se mueve), `apps/web/.../calc-stock-r12.test.ts` (R1, R2, set, pedido R4, datos de antes, `shelfCosts`), `server/test/usecases/ronda12-c.test.ts` (`/products/options` y la opción que es producto).

## Antes → después

«Antes» es la medida `b-despues` (la fase B no tocó la interfaz).

| Medida | B · después | C · después | Por qué |
|---|---|---|---|
| Unidades | 1466 | **1474** | +8 de esta fase |
| e2e | 376 | **379** (5 omitidas) | +3 de esta fase. El caso O1 de la ronda 10 (`ronda10pv-options.spec.ts`) espera ahora la ganancia de la barra con el promedio de la repisa ($1,147 y no $1,144): sus llaveros entraron por impresiones con su costo real |
| Números r9–r12 | iguales salvo lo pedido en B | **iguales** | la fase solo agrega campos a la API |
| Cuerpos | 15 | **iguales** | |
| Capturas | 126 | **126**; cambian, como pide la fase: el cajón de Existencias (r9: `cajon-existencias`, `ajustar-existencias-pieza` que lo tiene detrás; r12: `r12-existencias`) con su línea y columnas; la lista de la ronda 11 (`r11-existencias`: su llavero entró por una impresión con costo real y dice su promedio); vender con el promedio (`r12-vender`, `r11-vender-opciones`, `r11-pedido-nuevo-opciones`). `nuevo-gasto-1440`, `vender-820` y `r12-pedido-lote-1440` son ruido de píxeles (iguales a la vista; ya variaban entre 0 y A) | |
| Clics y accesibilidad | 48, 0 fallas | **48, 0 fallas** | |
| JS inicial (gzip) | 289.9 KB | **290.5 KB** | los textos y la tabla nueva |
| `pnpm security` | rojo solo en audit | **igual** | ninguna dependencia nueva |

Detalle en `medidas-ronda12/c-despues.json`.

## Decisiones

En `docs/decisiones.md › Ronda 12 · Fase C`: la línea del promedio solo donde difiere del costo de la pieza (como la maqueta) y siempre en el cajón; «Hay» por el orden de fechas que se ve (en la semilla, por orden de registro salía negativo); dos decimales; el armador recibe el promedio solo cuando difiere; sin el diálogo «Vender de existencias» de la maqueta (la app vende desde el armador) ni su aviso de «antes»; la opción que es producto al promedio; pérdidas = ajuste hacia abajo.

Documentos: `06` (§10 Existencias, §4.2 Armar venta), `12` (`GET /products/options`), `13` (§9.23).

## Para la siguiente fase

Fase D: el bloque «Costo real · de lo que ya imprimiste» en la pieza (en existencias, última placa, una sola), el costo de referencia en la ganancia, margen y precio mínimo de la pieza, la ganancia de Productos y las atenciones de Inicio; caso R6.
