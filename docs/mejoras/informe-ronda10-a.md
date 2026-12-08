# Informe · Ronda 10 · Fase A · Reglas

**Qué se hizo:** las reglas de imprimir con otro filamento en `packages/core`, primero las pruebas. Ningún caso ni número del golden cambia.

## Reglas nuevas (`packages/core/src/fil-swap.ts`)

| Regla | Función | Caso |
|---|---|---|
| Densidad por omisión (PLA 1.24 · PETG 1.27 · ABS 1.04 · ASA 1.07 · TPU 1.21 · PC 1.20 · Nylon 1.14; «PLA+», «PLA Silk», «TPU 95A» toman la de su base; «PCTG» no) | `defaultDensity` | R10.1 |
| Gramos en otro material: `gramos × densidad nueva ÷ densidad de la pieza`, a 0.1 g; mismo material o sin densidad, los mismos | `gramsInMaterial`, `densityChange` | R10.1 |
| La pieza como se imprimió: sus filamentos con las ranuras cambiadas en su lugar | `effectiveFilaments`, `normalizeOverrides`, `overrideProblem` | R10.2 |
| La repisa de Existencias de una combinación: `''` = la de la pieza; «ranura:filamento,…»; la llave de una repisa es el id de la pieza sin cambio | `filKeyOf`, `slotsOfKey`, `stockKey`, `splitStockKey` | R10.3 |
| Una repisa de otro filamento en cero se ve 30 días tras su último movimiento | `filamentRowVisible` | R10.3 |
| Apartar, quedar listo y entregar por repisa; un artículo sin cambio solo toma de la del filamento de la pieza | `orderFromStock`, `reserved`, `reserveForOrder`, `planReady`, `planDelivery`, `itemFilKey`, `itemStockNeed` | R10.4, R10.5 |
| Material por imprimir de un artículo en otro filamento | `itemMaterial` (vía `itemFilaments`) | R10.5 |
| Lista para elegir: el de la pieza, el mismo material, el resto por nombre | `orderFilamentChoices` | §10-3 |
| Variante con los mismos filamentos, ranura por ranura | `sameFilaments` | §2.7 |

## Pruebas

`packages/core/test/fil-swap.test.ts`: **17 pruebas** con los casos R10.1–R10.5 (los del documento). `core` completo: 286 en verde, también con `TZ=UTC`; typecheck y lint de `core` sin errores. Los casos que ya existían y `golden/mockup-values.json` no se tocaron.

## Medidas

Solo `core` cambió y nadie lo llama todavía con otro filamento: sin una llave de repisa nueva, `reserved`, `reserveForOrder` y `planReady` dan exactamente lo de antes (la llave de la repisa de la pieza es su id). La medida completa se toma al cerrar la fase B, que es la primera que conecta estas reglas al servidor.

## Decisiones

- Los casos se llaman **R10.1–R10.5** porque `docs/04 §10` ya usa 10.1–10.5 (Gastos).
- La llave de la repisa lleva solo los cambios (no la combinación completa) para calcularla desde el artículo sin leer la pieza; los gramos no son parte de ella.
- Un set usa siempre los filamentos de sus piezas (*para revisión*).
- Lo marcado en `ronda-10.md §10` se decidió con lo más simple (detalle en `decisiones.md`).
