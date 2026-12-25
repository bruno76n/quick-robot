# Informe · Ronda 12 (costo real de existencias) · Fase D · La pieza, Productos e Inicio

**Qué se hizo:** la pieza dice cuánto costó de verdad lo que ya se imprimió, y la ganancia, Productos y la atención de Inicio usan ese costo. Con los componentes de siempre (el `dl` del resultado, `small`, la misma tabla de Productos).

| Parte | Dónde |
|---|---|
| Costo real de una pieza: piezas y promedio en Existencias (de su filamento), la **última placa** o impresión buena con costo real (de su filamento; si no hay, de cualquiera), una sola y el **costo de referencia** (core `referenceCost`) | `server/views/real-cost.ts › realCostsOf, lastPlatesOf`; `db › costedPrintRuns` |
| `GET /products/:id` trae `realCost` y `refCostCents`/`refSource`; `GET /products` (familias y variantes) `refCostCents`/`refSource` | `views/costing.ts`, `real-cost-view.ts`, `usecases/products.ts` |
| La pieza: bloque **«Costo real · de lo que ya imprimiste»** bajo el desglose (En existencias · Última placa · Una sola + explicación); ganancia «con el costo real ($6.38)», margen, veces el costo, ganancia por canal, rango con opciones y el aviso «… sobre el costo real» con el de referencia | `PieceResult.tsx › RealCost`, `costing.ts › pieceReference` |
| Productos: la columna Costo con el de referencia y «con el costo real» debajo (ficha: «Costo real»); ganancia, barra y veces el costo con él | `FamilyTable.tsx`, `FamilyTiles.tsx › refCost, CostCell` |
| Inicio: «precio por debajo del piso» de una pieza con el piso de su costo de referencia | `sell/reports.ts › home` |
| Textos | `es.ts › screens.calculator.real*`, `withReal`, `aboveFloorReal`; `screens.products.withReal`, `realCostLabel` (`docs/13 §9.24`) |

**Pruebas nuevas:** `apps/web/.../reference-r12.test.ts` (caso R6 con sus números: ganancia **$23.62**, margen **78.7 %**, mínimo **$9.11**; sin existencias y última placa a $5.00: **$25.00**; nunca impresa: igual que hoy; lo de antes sin «costo real»), `server/test/usecases/ronda12-d.test.ts` (la pieza con existencias, sin ellas, nunca impresa y con piezas de antes; Productos; Inicio), `e2e/ronda12-piece.spec.ts` (R6 en la pantalla: el bloque, la ganancia con el costo real, el margen y el aviso; una pieza nunca impresa sin bloque; Productos con «con el costo real» solo donde lo usa).

## Antes → después

«Antes» es la medida `c-despues` (nada cambió entre C y D).

| Medida | C · después | D · después | Por qué |
|---|---|---|---|
| Unidades | 1474 | **1483** (7 omitidas) | +4 (web) +5 (servidor) de esta fase |
| e2e | 379 | **381** (5 omitidas) | +2 de esta fase. El caso del rango de opciones de la ronda 10 (`ronda10pv-options.spec.ts`, «según la correa») compara ahora la ganancia de la pieza con el rango del servidor movido por la diferencia entre una sola y el costo de referencia: sus llaveros entraron por impresiones con su costo real |
| Números r9–r12 | iguales | **iguales** (0 diferencias) | solo se agregan campos; la comparación de la copia restaurada de la ronda 11 admite los nuevos de las piezas cuyo llavero entró por una impresión con costo real (`refCostCents`, `realCost`), como ya admitía los de Existencias |
| Cuerpos | 15 | **iguales** | |
| Capturas | 126 (18 de identidad) | **126, las 18 de identidad iguales**; cambian, como pide la fase: `r12-pieza` ×3 (el bloque y la ganancia con el costo real) y `r11-pieza-opciones` ×3 y `r11-grupo-1440` (su llavero ya tiene placa con costo real: «Costo real», ganancia y mínimo con él). La «pieza» de la ronda 9 (piezas de antes, sin placas nuevas) queda **idéntica**. `cajon-existencias`, `r12-pedido-lote-1440` son solo otro desplazamiento del mismo contenido; `nuevo-gasto-1440`, `vender-820`, ruido de píxeles | |
| Clics y accesibilidad | 48, 0 fallas | **48, 0 fallas** | |
| JS inicial (gzip) | 290.5 KB | **291.3 KB** | el bloque y los textos |
| Lint | 0 errores | **0 errores** (mismos avisos) | |
| `pnpm security` | rojo solo en audit | **igual** (rojo solo en `pnpm audit`, 47 avisos de herramientas de desarrollo; 243 pruebas de seguridad verdes) | ninguna dependencia nueva |

Detalle en `medidas-ronda12/d-despues.json`.

## Decisiones

En `docs/decisiones.md › Ronda 12 · Fase D`: qué impresión es la «última placa» (§11.2, §11.1); el costo de referencia al centavo salvo lo de antes; el bloque solo cuando dice algo nuevo (con lo de antes la pieza se ve idéntica, la primera medida lo mostró y se corrigió); qué usa la referencia en la pieza (no los atajos de precio ni la fórmula: sugerir con el costo real queda fuera); Productos con el de referencia (§11.3); Inicio; la línea de Impresión de la maqueta no se puso.

Documentos: `06` (§2 Inicio, §3 Productos, §3.1 la pieza), `12` (`GET /products`, `GET /products/:id`), `13` (§9.24). `04` ya traía el costo de referencia desde la fase A.

## Para la siguiente fase

Fase E: «Usar lo de la última placa» en el armado del pedido y al poner en producción (`batchFromLastPlate`, caso R7), con menos clics que escribir el lote. `lastPlatesOf` (esta fase) ya da la última placa de una pieza y de cada parte.
