# Informe · Ronda 11 · Fase A · Reglas

**Qué se construyó:** las reglas en `core`, con las pruebas primero (`packages/core/test/ronda11.test.ts`, 22 pruebas):

| Regla | Dónde | Casos |
|---|---|---|
| Qué usa una opción (`optionKind`: insumo, producto o nada), cuántas veces se elige (`picksOf`, `chosenOptions` con `count`) | `core/src/options.ts` | M1, L1 |
| Lo que sale de Existencias por las opciones (`optionProductUse`, por repisa y × unidades × veces × piezas) y lo que se usó en opciones (`usedInOptions`) | `core/src/options.ts` | M1, M2, L1 |
| Grupos de «Varias»: exactamente N si es obligatorio, de 0 a N si es opcional, sin repetir si no se puede (`OPTION_PICK_COUNT`, `OPTION_NO_REPEAT`); hasta 20 (`MAX_PICK_COUNT`) | `core/src/options.ts › optionsProblem` | L2 |
| Agotada: lo que piden las líneas contra lo libre del insumo o de la repisa del producto | `core/src/options.ts › optionsProblem` | M2, L2 |
| Rango de la pieza con grupos de varias (`groupRange`, `optionRange`) | `core/src/options.ts` | M1, L1 |
| Un producto no es opción de sí mismo ni de quien lo tiene como opción (`optionCycle`) | `core/src/options.ts` | — |
| Pedido: aparta lo libre de la pieza y de la opción y lo que falta se imprime (con `reserveForOrder` de siempre) | prueba de M2 | M2 |
| «Varios colores» = varios renglones (`colourRows`, `rowGrams`) | `core/src/plates.ts` | C1 |

`docs/04 §6` lleva las reglas y los casos M1, M2, L1, L2; `§8` lleva «Varios colores» y C1. Lo de la ronda 10 (O1, O2, P1–P5, F1–F5) y el golden no cambian: las pruebas de antes pasan sin tocarlas y una prueba nueva comprueba que un grupo de antes (sin `pickCount`, opciones sin `kind`) da lo mismo.

## Medidas (`0-despues` = `0-antes` → `a-despues`)

| Medida | Antes | Después | Diferencia pedida |
|---|---|---|---|
| Pruebas | 1377 unidades · 354 e2e | **1399 unidades** (7 omitidas); e2e sin correr: la fase no toca la app ni el servidor (nadie usa lo nuevo todavía) | + 22 de las reglas nuevas |
| Casos de `04` y golden | en verde | en verde, sin cambiar ninguno | — |
| Números (r9, r10, r10pv, r11; seed, v7 y la copia con opciones) | líneas base | **iguales** | — |
| Cuerpos (15 formularios) | líneas base | **iguales** | — |
| Capturas | 114, 18 identidades en 0 | 114, **18 en 0** | — |
| Clics y accesibilidad | 48, 0 fallas | 48, 0 fallas | — |
| JS inicial | 283.2 KB | 283.9 KB | + 0.7 KB: la web importa `core` y `options.ts` creció (aún no usa lo nuevo) |
| Lint · tipos | 0 errores | 0 errores | — |

## Decisiones

Las cuatro de `ronda-11.md §11` y cómo quedan los grupos de una: `docs/decisiones.md` (2026-12-22 · Fase A).
