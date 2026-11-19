# Informe de la ronda 5 · Fase C · Pantallas

## Resumen
Las pantallas de `ronda-5.md §5` están en la web, con los números calculados por `core` (`costWithBatch`, `blendedPieceCost`, `itemHours`, `itemMaterial`, `orderCost`): nunca por `lote.js`. El servidor recalcula al guardar.

## Pasos
| # | Paso | Estado | Notas |
|---|---|---|---|
| C1 | Insumos: «Se usa en» (columna, filtro, nota al pie), Nuevo/Editar insumo, selector de la pieza solo con insumos de Piezas | hecho | `SuppliesPage`, `SupplyDialogs`, `ProductEditor` |
| C2 | Ajustar existencias con razón (cajón del insumo) | hecho | `AdjustDialog`; «Usar o ajustar» queda solo para uso y merma |
| C3 | Gastos: ejemplo por categoría y aviso «¿Es un insumo?» | hecho | `expenses/similar.ts` con prueba |
| C4 | Armador de pedido: recuadro «Impresión de N piezas», «Insumos del pedido», avisos `BATCH_DISCARDED` | hecho | `builder/BatchBox.tsx`, `OrderSupplies.tsx`, `batch.ts`, `calc.ts` |
| C5 | Detalle del pedido: marcas de lote, fila de insumos, tiempo del lote, **Editar insumos** en producción/listo | hecho | `OrderPage`, `SuppliesDialog` |
| C6 | Poner en producción: insumos que se descuentan, lote por artículo (Cambiar / Poner), recálculo de cola, plan, material y rollos | hecho | `ProductionForm` manda `batches` |
| C7 | Textos (`es.ts`, `13 §9.5`), `06`, progreso | hecho | |

## Pruebas
- `pnpm typecheck`, `pnpm test` y `pnpm test:tz` en verde; `pnpm lint` 0 errores; `pnpm security` en verde (173 pruebas); `pnpm size` 232.0 KB de 350; `pnpm e2e` 133 pasan, 5 omitidas (las de escritorio, como siempre); `pnpm lint` 46 avisos (39 de antes + 7 de largo de funciones nuevas).
- Nuevas: `builder/calc.test.ts` (casos 2.3c, 2.4a y 7.3a en la vista previa del armador), `builder/batch.test.ts`, `expenses/similar.test.ts`, `e2e/ronda5-builder.spec.ts` (armar un pedido con lote e insumos y guardarlo; detalle y Poner en producción corrigiendo el tiempo y editando insumos; Insumos «Se usa en», ajuste con razón y aviso en Gastos).

## Comparación con las maquetas (1440, 820, 390)
Capturas de la app con datos de la semilla y de `reference/ronda-5/` lado a lado.

| Pantalla | Resultado |
|---|---|
| Nuevo pedido (con lote abierto y cerrado, insumos) | igual en estructura, textos y números; la tabla del lote se apila en celular como la maqueta |
| Pedido (detalle) y Producción | igual (fila de insumos, marca «… del laminador», «Con el tiempo de la pieza serían …») |
| Poner en producción | igual; el lote por artículo aparece bajo «Empezar con el rollo» |
| Insumos, Nuevo insumo, Ajustar existencias, Nuevo gasto | igual en estructura y textos |

Diferencias aceptadas: el diálogo compartido no tiene la × (se cierra con Cancelar o Esc); los avisos usan el estilo neutro de `.note` (sin ámbar, ronda 3); el filtro de Insumos conserva además los estados (Normal, Stock bajo, Agotado); el botón del detalle en producción o listo se llama «Editar insumos» (la maqueta dice «Editar»: ahí el pedido no se puede reabrir entero).

## Decisiones tomadas
- El lote vive en el armador como borrador (`Line.batches`) y se descarta en el mismo gesto que cambia la cantidad o las piezas de Existencias (no en un efecto), con el aviso `BATCH_DISCARDED`.
- Un tiempo en cero no cuenta: se calcula con el de la pieza hasta corregirlo (el servidor lo rechazaría con `BATCH_INVALID`, por eso la pantalla no lo manda).
- Con «Poner los del laminador» los campos nacen con lo calculado con la pieza (× N), así el costo no cambia hasta que la persona escribe.
- El selector de insumos del pedido solo ofrece insumos de Pedidos que aún no están en el pedido.

## Bloqueado o dudoso
Nada bloqueado. Para revisión: «Editar insumos» (nombre del botón) y que el aviso de faltantes de insumos del pedido no bloquea.
