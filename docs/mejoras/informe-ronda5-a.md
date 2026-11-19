# Informe de la ronda 5 · Fase A · Reglas con lote

## Resumen
Las reglas de `ronda-5.md §2.1–2.5` y §2.7 (costo) están en `packages/core` con sus casos numéricos; `docs/04 §2, §4 y §7` y `decisiones.md` al día. No hay migración ni pantallas todavía (fases B y C).

## Pasos
| # | Paso | Estado | Notas |
|---|---|---|---|
| A1 | `core/src/batches.ts`: `costWithBatch`, `blendedPieceCost`, `validateBatch`, `pruneBatches` | hecho | `BATCH_INVALID` por campo: `minutes`, `grams`, `filament`, `piece` |
| A2 | `LineItemData.printBatches`, `activeBatch`; `itemHours` e `itemMaterial` con lote | hecho | Un lote solo vale si su `n` = piezas por imprimir |
| A3 | `orderCost` = artículos + insumos del pedido (`orderSuppliesCost`) | hecho | Sin insumos, igual que antes |
| A4 | Pruebas `core/test/batches.test.ts` | hecho | Casos 2.1a–c, 2.3a–c, 2.4a, 7.3a–b y validaciones |
| A5 | `docs/04`, `decisiones.md`, `progreso.md` | hecho | |

## Pruebas
`core`: 14 archivos, 219 pruebas en verde (también con `TZ=UTC`); typecheck de todo el monorepo en verde; `pnpm lint` 0 errores y fronteras sin violaciones. Los casos y el golden que ya existían no cambiaron. Caso 2.4b (registros con 6.35 h y descuento por rollo) corresponde a la fase B (caso de uso).

## Decisiones
`decisiones.md › 2026-11-19 · Ronda 5 · Fase A`.

## Bloqueado o dudoso
Nada bloqueado. Para revisión: faltantes de insumos del pedido al marcar listo avisan y no bloquean.

## Plan de la fase B
Migración `0009` (`line_item.print_batches`, `order_supply`, `supply.used_in`, `supply_movement.reason`, `sale.order_supplies_cost_cents`), operaciones y errores de `ronda-5.md §4`, cola, registros, horas y filamento con lote, respaldo v7.
