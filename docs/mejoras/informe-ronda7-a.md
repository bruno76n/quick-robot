# Informe de la ronda 7 · Fase A · Reglas de correcciones, cancelación y cotizaciones

## Resumen
Reglas de `ronda-7.md §2` en `packages/core` con los números exactos de los casos; `docs/04` y `decisiones.md` al día. Sin migración ni pantallas (B a D).

## Pasos
| # | Paso | Estado | Notas |
|---|---|---|---|
| A1 | `correctedItemCost`, `consumptionMovement`, `suppliesCost` | hecho | Caso 2.2a (3.5579 → 3.7895, −$11.58); #5 sin cambio |
| A2 | `splitCheck`, `recipeNeed` | hecho | Casos 2.4a ($159.00 cuadra; $154.60 faltan $4.40) y 2.5a (+$5.79) |
| A3 | `cancelOutcome`, `netMarginPct` | hecho | Casos 2.6a ($102.93, −$17.07, $182.93) y 2.6b ($2,434.83; 38.1 %) |
| A4 | `quoteTotals`, `colorOptions` | hecho | Casos 2.7a ($11.4758 · $12.7168 · $11.8895; mínimos 17 · 19 · 17) y 2.7b |
| A5 | Pérdida sin pieza | hecho | Reutiliza `failureCost`/`failureReserve`/`failureExcess`: casos 2.8a ($10.242, $30.477) y 2.9a ($3.1374) |
| A6 | `docs/04`, `decisiones.md`, `progreso.md` | hecho | |

## Pruebas
Sin correcciones, cancelaciones con anticipo, cotizaciones ni impresiones sin pieza, ningún caso ni golden anterior cambió.

## Bloqueado o dudoso
Nada bloqueado. Para revisión: los nueve puntos de `ronda-7.md §10` (ver `decisiones.md`).
