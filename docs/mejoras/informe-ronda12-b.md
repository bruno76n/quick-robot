# Informe · Ronda 12 (costo real de existencias) · Fase B · Datos y operaciones

**Qué se hizo:** la migración, cada operación que mueve Existencias guardando su costo en la misma transacción, el costo de lo que sale de Existencias al promedio, y el promedio y el valor en la API. Nada de la interfaz (eso es la fase C).

| Parte | Dónde |
|---|---|
| Migración `0017_stock_cost`: `stock_movement.unit_cost_cents` (nulo) y la tabla `stock_opening` (costo fijo de lo de antes, uno por repisa). Solo agrega; no escribe renglones | `packages/db/src/schema/sell.ts`, `migrations/0017_stock_cost.sql`; repos `stockCostMoves`, `listStockOpenings`, `insertStockOpenings` |
| Doblar el libro de cada repisa con `core › stockCost` (fallback: el costo fijo de lo de antes o el costo de la pieza en su filamento) | `server/src/views/stock-cost.ts › loadStockCosts` |
| Escribir con costo: salidas al promedio; entradas con costo real (placa, impresión, piezas de partes al juntarse) con el suyo y, la primera vez, el costo fijo de lo de antes; el resto nulo (entra al promedio) | `writeStock`, usado por placa, impresión, juntar partes, venta, borrar y devolver venta, opciones, pedido (impreso y entrega), conteo inicial y ajuste |
| Devolver al costo con que salió (R5) | `returnCostsOf` con `core › returnCost` |
| Vender de Existencias al promedio: la pieza, cada parte de un set, una opción que es producto; en un pedido, la parte que toma de la repisa | `common.ts › buildItems`, `costItem`; `costing.ts › withStockAvg`, `stockUnitCost` |
| API: `avgCostCents` y `valueCents` en `GET /stock` (pieza, miembro, repisa, totales) y `GET /stock/:id` (con `unitCostCents`, `after`, `avgCents` en cada movimiento); Reportes › inventario a costo = la suma de los valores | `stock.ts`, `stock-list.ts`, `reports.ts`, contrato `stock-home.ts` |

**Pruebas nuevas:** `server/test/usecases/ronda12-b.test.ts` (R1, R2, R3, R5, ajustes y R4 por HTTP, valor = piezas × promedio en cada paso; una placa y una venta que fallan a la mitad no dejan nada; exportar e importar dan los mismos costos, promedio y valor), `db/test/migration-stock-cost.test.ts` (0017 sobre el respaldo v7 con impresiones, placa de otro filamento, venta, ajuste y devolución: mismas filas, ningún costo, ningún costo fijo; después acepta costos), `tenancy.test.ts` (`stock_opening` y el libro con costo no se ven desde otro negocio).

## Antes → después

«Antes» es la medida `a-despues` (la fase A no tocó el servidor).

| Medida | A · después | B · después | Por qué |
|---|---|---|---|
| Unidades | 1452 | **1466** | +14 de esta fase |
| e2e | no corrió | **376 en verde** (5 omitidas) | una falla esperada corregida: el caso O1 de la ronda 10 (`ronda10pv-options.spec.ts`) vende 10 llaveros que entraron por impresiones con su costo real; la venta cuesta el promedio ($60.88) y no el de la pieza ($63.18). La prueba compara contra el promedio de la repisa. La barra del armador sigue mostrando la ganancia con el costo de la pieza hasta la fase C |
| `pnpm security` | — | **243 en verde; rojo solo en `pnpm audit`** (47 avisos de herramientas de desarrollo) | igual que al cerrar la ronda 11; ninguna dependencia cambió; las excepciones esperan tu visto bueno |
| Números r9, r10, r10pv | iguales | **iguales** | |
| Números r11 | iguales | **iguales salvo lo pedido** | sus datos registran una placa de llaveros con costo real y luego venden de Existencias: esas ventas, los pedidos que toman de la repisa y sus sumas en Reportes cuestan el promedio (p. ej. un llavero $7.33 → $7.66, otra pieza $9.12 → $9.08). La copia restaurada (datos de antes) no se mueve. Se dejan pasar solo esas llaves (`R12_CHANGED`) |
| Números r12: semilla, v7, copia r10 | — | **iguales** | con los datos que existen todo vale lo mismo: cada repisa, el valor de Reportes, cada venta, pedido, pieza y atención |
| Números r12: «placa nueva» | venta de 1 a $7.33 | **$5.88** | caso R2: 7 viejas a $7.33 + 20 de la placa a su costo real → promedio $5.88; la venta cuesta el promedio (`R12_EXPECTED = ['$.newPlate.sale']`) |
| Cuerpos | 15 formularios | **iguales** | |
| Capturas | 126 | **126**; cambian `r11-pedido-opciones` y `r11-reportes` (el promedio de arriba), `ajustes` (la copia pesa 113 KB en vez de 112: la columna nueva viaja en el respaldo) y `cajon-existencias` (mismo contenido, desplazado; ya variaba entre 0 y A en otras tomas) | |
| Clics y accesibilidad | 48, 0 fallas | **48, 0 fallas** | |
| JS inicial (gzip) | 289.9 KB | **289.9 KB** | la interfaz no cambió |

Detalle en `medidas-ronda12/b-despues.json`.

## Decisiones

En `docs/decisiones.md › Ronda 12 · Fase B`: todo movimiento pasa por `writeStock`; el costo real es el del `print_run` (ahora también se guarda en `print_run.unit_cost_cents` al registrar una impresión); la devolución usa las salidas de la venta y, si es de pedido, de la entrega; **el costo de un artículo de pedido con piezas de Existencias se toma al armar o recalcular el pedido, no al entregar (marcado para revisión)**; sets y opciones de producto al promedio; Reportes suma los valores; la prueba de la ronda 11 y el caso O1.

Documentos: `04` (caso O1: las 10 valen $13.83 en promedio), `05` (columna, tabla, migración), `12` (`GET /stock`, `GET /stock/:id`, `createSale`).

## Para la siguiente fase

Fase C: en el cajón de Existencias, «Costo promedio $X c/u · valor $Y» y el costo de cada movimiento; vender de Existencias muestra el promedio; casos R1, R2 y R5 en la interfaz.
