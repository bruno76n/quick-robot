# Informe de la ronda 6 · Fase A · Reglas de fallos

## Resumen
Reglas de `ronda-6.md §2` en `packages/core/src/failures.ts` con los números exactos de los casos; `docs/04` y `decisiones.md` al día. Sin migración ni pantallas (B y C).

## Pasos
| # | Paso | Estado | Notas |
|---|---|---|---|
| A1 | `failureCost`, `failureReserve`, `failureExcess` | hecho | Casos 2.1a ($17.07), 2.1b ($5.6316) |
| A2 | `orderCost` con exceso (`failureLosses`, `failurePct`); `SaleData.failureCost` | hecho | Casos 7.4a (115.86, mínimo $49) y 7.4b (927.80 / 923.89) |
| A3 | `failureBucket`, `failuresReport`, `netProfitAfterFailures` | hecho | Caso 13.1 (faltó $7.80, neta $2,331.90) |
| A4 | `docs/04`, `decisiones.md`, `progreso.md` | hecho | Los tres puntos de §10 decididos «para revisión» |

## Pruebas
`core` 15 archivos, 228 pruebas en verde. Sin fallos ligados, ningún caso ni golden anterior cambió.

## Bloqueado o dudoso
Nada bloqueado. Para revisión: los tres puntos de `ronda-6.md §10` (ver `decisiones.md`).
