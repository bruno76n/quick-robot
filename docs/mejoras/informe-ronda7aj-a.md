# Informe del ajuste de la ronda 7 · Fase A · Revisión, auditoría y reglas

## Qué hay de la ronda 7 en el repositorio
| Pieza | Estado |
|---|---|
| Correcciones (`correction`, `cost_revision`, movimientos reemplazables, deshacer) | construido (fases A–B de la ronda 7) |
| Dividir un insumo | construido: partes con costo por unidad (admite medio centavo), compras repartidas en proporción, usos y otros movimientos reemplazados, insumo archivado, `dryRun`. **No existe `purchaseMode`**: el total pagado se confirma con `purchases[{ purchaseId, paidCents }]`. **Falta `correctCost`** (el ajuste lo pide: fase B) |
| Corregir lo gastado de un artículo | construido, también en entregados, con costo por unidad actual de cada insumo; desde la pantalla del pedido |
| Aviso de cambio de receta | construido (`recipeImpact`, «Solo hacia adelante» / «También corregir lo ya hecho») |
| Cancelar con anticipo, cotizaciones, filamento sin pieza | construido (fases C–D) |
| Ajustar existencias con razón | construido (ronda 5) |
| Recalcular lo gastado | **falta** (fases B y C del ajuste) |

## Auditoría de costos: qué cambia hoy y qué no
| Qué cambia | Cotizado | Aceptado | En producción | Listo | Entregado y su venta | Cancelado |
|---|---|---|---|---|---|---|
| Precio de un insumo, de un filamento, de la máquina o de la luz | no | no | no | no | **no** | no |
| Editar el pedido (artículos) | recalcula con precios de hoy | recalcula con precios de hoy | no se edita | no se edita | no se edita | no |
| Empezar la producción con lote del laminador | — | — | recalcula esos artículos | — | — | — |
| Cambiar una pieza (horas, extras, gramos) | no | no | no | no | **no** | no |
| Cambiar los insumos de una pieza | recalcula (solo la parte de insumos) | recalcula | recalcula | no | **no** (solo con «También corregir lo ya hecho») | no |
| Dividir un insumo | no | no | no | solo con costo corregido explícito | solo con costo corregido explícito | no |
| Corregir lo gastado / cambio de receta con «corregir» | explícito | explícito | explícito | explícito | explícito (guarda el original) | no se puede |
| Importar un respaldo | reemplaza todo con lo que dice el archivo | | | | | |

Un pedido entregado o su venta **no** cambia de costo sin una corrección explícita: probado en `frozen-costs.test.ts` (caso 2.2a). Lo de los pedidos no entregados se deja como está (§10-1 del ajuste).

## Reglas
`core/src/recalc.ts` con los casos 2.1a–2.1f en `core/test/recalc.test.ts`; `docs/04` y `decisiones.md`.

## Bloqueado o dudoso
Nada bloqueado. Para revisión: ver `decisiones.md`.
