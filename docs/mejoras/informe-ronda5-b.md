# Informe de la ronda 5 · Fase B · Migración y operaciones

## Resumen
La migración `0009`, los repositorios, el contrato y los casos de uso de `ronda-5.md §3–§4` están hechos y probados con los números de `docs/04`. No hay pantallas (fase C). `pnpm test`, `test:tz`, `lint` (0 errores), `typecheck` y `security` en verde.

## Pasos
| # | Paso | Estado | Notas |
|---|---|---|---|
| B1 | Esquema y migración `0009` + prueba con el respaldo v7 | hecho | `db/test/migration-batches.test.ts`; índice extra en `order_supply (workspace_id, supply_id)` |
| B2 | Repositorios (`listOrderSupplies`, `replaceOrderSupplies`, `ordersUsingSupply`; hechos de ventas y pedidos suman insumos) y `tenancy` | hecho | |
| B3 | Contrato: `printBatches`, `supplies`, `batches`, `usedIn`, `reason`; códigos `BATCH_INVALID`, `ORDER_SUPPLY_INVALID`, `SUPPLY_NOT_FOR_PIECES`, `SUPPLY_NOT_FOR_ORDERS`, `SUPPLY_REASON_REQUIRED`, aviso `BATCH_DISCARDED` | hecho | textos en `13` y `messages.ts` |
| B4 | Pedido: costo con lote (`core`), `createOrder`, `updateOrder`, `acceptOrder`/`restoreOrder` (descarte), `startProduction(batches)` | hecho | `usecases/sell/common.ts`, `order-extras.ts`, `orders.ts` |
| B5 | `markOrderReady` (insumos, horas y gramos del lote), `deliverOrder` (costo en la venta), reportes | hecho | `core › SaleData.suppliesCost` |
| B6 | Insumos: `usedIn`, `SUPPLY_IN_USE`, `SUPPLY_NOT_FOR_PIECES`, ajuste con razón | hecho | |
| B7 | Exportar e importar | hecho | validaciones en `workspace-data.ts › normalizeRonda5` |
| B8 | Documentos (`04`, `05`, `12`, `13`), decisiones, progreso | hecho | |

## Pruebas
- `pnpm test`: 67 archivos, 826 pruebas (7 omitidas, las de siempre); `pnpm test:tz` 220 en `core`; `pnpm security` en verde (173 pruebas).
- Nuevas: `server/test/usecases/ronda5.test.ts` (19: caso 2.3c costo $147.20 y ganancia $927.80; 2.4a cola 435 min y filamento 217.35/44.1 g; 2.4b registros con 6.35 h y horas de la impresora una sola vez; 2.5 descarte con aviso al cambiar cantidad, al aceptar con `STOCK_SHORT`, conservar o quitar al editar; 7.3a/b con $185.20/$242.20 y existencia 2 / 0.5; diferencia al editar con el pedido listo; cada `field` de `BATCH_INVALID` y `ORDER_SUPPLY_INVALID`; 2.8a y 2.9a; venta sin lote; otro negocio → 404), `ronda5-import.test.ts` (4), `db/test/migration-batches.test.ts` (5), `tenancy-sell` (insumos del pedido), `failure-midway` (9 casos nuevos de «falla a la mitad»), y `core` (minutos enteros).
- Las pruebas existentes no cambiaron de números; solo se agregó `reason` a dos pruebas de ajuste de insumos (ahora es obligatoria).
- `pnpm lint`: 0 errores, 41 avisos (39 de antes + el largo de la prueba de migración y de `orders.ts`).

## Rutas, códigos y campos para la fase C
**Lectura**
- `GET /orders/:id`: `items[].printBatches[] { productId, n, minutes, grams[{ filamentId, grams }] }`, `supplies[] { supplyId, name, unit, quantity, unitCostCents }`, `suppliesCostCents`, `totals.costCents/profitCents` (ya incluyen insumos), `material.needs[]` y `queue[].minutes` con el lote. `GET /orders` (lista y tablero): `profitCents` con insumos.
- `GET /supplies`, `GET /supplies/:id`: `usedIn`; `movements[].reason`. `GET /sales/:id`: `totals.costCents` con insumos.
**Escritura**
- `POST /orders`, `PUT /orders/:id`: `items[].printBatches?: [{ productId, minutes, grams: [{ filamentId, grams }] }]` (ausente = conserva si el artículo es el mismo y `n` no cambió; `[]` = quita), `supplies?: [{ supplyId, quantity }]`. En producción o listo, `PUT` aplica solo `supplies` y `note`.
- `POST /orders/:id/start-production`: `batches?: [{ lineItemId, printBatches }]`.
- `POST /supplies`, `PATCH /supplies/:id`: `usedIn?`. `POST /supplies/:id/movements`: `reason` obligatoria en `adjustment`.
**Errores y avisos:** `BATCH_INVALID {productId, field: minutes|grams|filament|piece}`, `ORDER_SUPPLY_INVALID {supplyId, field: quantity|duplicate}` (variante `duplicate` en `errorParts`), `SUPPLY_NOT_FOR_PIECES`, `SUPPLY_NOT_FOR_ORDERS`, `SUPPLY_REASON_REQUIRED`, `SUPPLY_IN_USE {products, orders}` (variante `usedIn` en `errorParts`), aviso `BATCH_DISCARDED {productId, name, from, to}`. Los textos de pantalla de §5 (`screens.*`) los agrega la fase C en `es.ts` y `13 §9.5`.

## Decisiones
`docs/decisiones.md › 2026-11-19 · Ronda 5 · Fase B` (`n` lo pone el servidor, lotes por posición al editar, `updateOrder` en producción/listo, `COUNT_UNCHANGED` se conserva, costo de venta con insumos, faltantes sin bloqueo).

## Bloqueado o dudoso
Nada bloqueado. Para revisión: `updateOrder` en producción/listo solo cambia insumos y nota; el ajuste con diferencia 0 responde `COUNT_UNCHANGED`; faltantes de insumos no bloquean.
