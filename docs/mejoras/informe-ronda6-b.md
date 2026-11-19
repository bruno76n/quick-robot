# Informe de la ronda 6 · Fase B · Migración y operaciones

## Resumen
Migración `0010`, costo real de cada fallo guardado al registrar, fallos ligados a pedidos con su efecto en el costo, la venta copia la reserva y el exceso, y `GET /reports` con los fallos. Sin pantallas (fase C).

## Pasos
| # | Paso | Estado | Notas |
|---|---|---|---|
| B1 | Migración `0010_print_run_failures` (aditiva) + esquema, diario y snapshot | hecho | `print_run.order_id` ya existía (lo usaban los registros de pedido); solo entran `print_run.loss_cents` (nulo, ≥ 0) y `sale.failure_reserve_cents` / `failure_cost_cents` (0). Probada con `mockup-backup-v7.json`: ninguna fila cambia |
| B2 | `logPrintRun` con `orderId`; `loss_cents` con `core.failureCost` | hecho | Un `lossCents` del cliente se ignora (convención del contrato: claves de más se descartan) |
| B3 | `linkPrintRun` · `POST /print-runs/:id/order` | hecho | Ligar, cambiar y desligar; ambos pedidos deben seguir abiertos |
| B4 | Pedidos: `failures[]`, `failureReserveCents`, `failureExcessCents`; `orderCost` con exceso en detalle, lista, Reportes y clientes | hecho | `childrenOf` carga fallos y el porcentaje de Ajustes |
| B5 | `deliverOrder` y venta directa copian reserva y exceso; el costo de la venta suma el exceso (SQL de totales y listas) | hecho | |
| B6 | `GET /reports` › `failures`; `netProfitCents` resta los fallos sin pedido | hecho | Cancelado = sin pedido; abierto = no cuenta |
| B7 | Respaldo: exportar/importar y validar | hecho | Pérdida ≥ 0 entera, `order_id` que no está en el archivo y columnas de la venta → `IMPORT_INVALID_FILE`; un respaldo anterior se importa igual |
| B8 | Docs `04`, `05`, `12`, `13` y `es.ts`; pruebas | hecho | |

## Pruebas
`pnpm test` 75 archivos (1 omitido), **875 pruebas** en verde (7 omitidas, las de siempre); `pnpm test:tz` 228; `pnpm typecheck` ok; `pnpm lint` 0 errores y 47 avisos (46 antes); `pnpm security` en verde (184 pruebas de seguridad). Nuevas: `core/test/failures.test.ts`, `db/test/migration-failures.test.ts`, `server/test/usecases/ronda6.test.ts` (casos 2.1a, 7.4a y 13.1 con números, cada error, desligar y cambiar de pedido, entrega, Reportes), `ronda6-import.test.ts`, la matriz de acceso (ruta nueva y dos referencias cruzadas en el cuerpo) y cinco casos de «fallo a la mitad».

## Para la fase C
- **Rutas:** `POST /print-runs` (+ `orderId?`), `POST /print-runs/:id/order` `{ orderId | null }`, `GET /print-runs` (cada registro: `orderId`, `orderNumber`, `lossCents`), `GET /orders/:id` (`failures[]`, `failureReserveCents`, `failureExcessCents`; `totals.costCents` ya incluye el exceso), `GET /reports` (`failures { realCents, reserveChargedCents, withoutOrderCents, inOrdersCents, openOrdersCents }`; `netProfitCents` ya resta los fallos sin pedido).
- **Códigos:** `PRINT_RUN_NOT_FAILED` (422, `runId`), `ORDER_NOT_ACTIVE` (409), `PRINT_RUN_LOCKED` con `reason = order_delivered` (fallo de un pedido ya entregado; texto nuevo en `errorParts`).
- **Para la vista previa de «Costo del fallo»** la pantalla usa `core › failureCost` (filamento con purga, luz y máquina) y para el aviso `failureReserve` / `failureExcess` con el costo de los artículos del pedido (`items[].costCents × qty`) y `failurePct` de Ajustes; el servidor recalcula y guarda su número.
- Ligar un fallo a un pedido **listo** se permite (sigue abierto); la lista de la pantalla puede mostrar cotizados, aceptados, en producción y listos.

## Decisiones
Ver `decisiones.md › 2026-11-20 · Ronda 6 · Fase B`.

## Bloqueado o dudoso
Nada bloqueado.
