# Informe · Ronda 10 (producir y vender) · Fase A · Reglas

**Qué se construyó:** las reglas en `core`, con las pruebas primero (`packages/core/test/plates-options.test.ts`, 25 pruebas):

| Regla | Dónde | Casos |
|---|---|---|
| Preparación una vez, tiempo por pieza (`pieceMinutes`, `runMinutes`, `costHours`, `hoursPerPieceOf`) | `core/src/plates.ts` | P1 |
| Tiempo de cada color y partes (`perPieceFromColours`, `partMinutes`, `canPrintInParts`) | `core/src/plates.ts` | P5 |
| Reparto de una placa con el total calculado o el del laminador, exacto a 0.01 min y 0.1 g (`splitPlate`, `splitExact`, `plateAdjustment`, `splitFailed`) | `core/src/plates.ts` | P2, P3 |
| Partes que se juntan en piezas completas, las más viejas primero (`assembleParts`, `remainingLots`) | `core/src/plates.ts` | P4 |
| Opciones al vender: precio, lista y costo de la línea, insumos, rango, problemas (`withOptions`, `optionSupplyUse`, `optionRange`, `optionsProblem`) | `core/src/options.ts` | O1, O2 |
| Otro filamento | ya en `core/src/fil-swap.ts` (ronda 10 de filamento) | F1–F5 = R10.1–R10.5 |

`docs/04` lleva las reglas y los casos (§2 preparación y partes, §6 opciones, §8 placas y partes que esperan) y dice que F1–F5 son R10.1–R10.5.

## Medidas (`0-antes` → `a-despues`)

| Medida | Antes | Después | Diferencia pedida |
|---|---|---|---|
| Pruebas | 1300 unidades · 315 e2e | **1325 unidades** (7 omitidas); e2e sin correr: la fase no toca la app ni el servidor (nadie importa lo nuevo todavía) | + 25 de las reglas nuevas |
| Casos de `04` y golden | en verde | en verde, sin cambiar ninguno | — |
| Números (r9, r10, nuevos; seed y v7) | líneas base | **iguales** | — |
| Cuerpos (10 formularios) | líneas base | **iguales** | — |
| Capturas | 90, 18 identidades en 0 | 90, **18 en 0** | — |
| Clics y accesibilidad | 48, 0 fallas | 48, 0 fallas | — |
| JS inicial | 270.3 KB | 270.3 KB | — |
| Lint · tipos | 0 errores, 75 avisos | 0 errores, 75 avisos | — |

La medida «antes» de esta fase es `0-antes` (la fase 0 no cambió código del producto).

## Decisiones

Lo marcado para revisión (§11) y lo demás de la fase, en `decisiones.md` («Fase A · Reglas»): registros viejos con `plate_id` nulo; redondeo con el resto al renglón más grande (se muestra el valor exacto por pieza); una impresora por placa; un renglón con fallas se guarda como dos registros; costo de una parte = `M + L + Q`; una opción con insumo usa una unidad por pieza; un insumo de opción que se acaba antes de «listo» no bloquea.
