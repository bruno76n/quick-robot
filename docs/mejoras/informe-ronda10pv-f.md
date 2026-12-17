# Informe · Ronda 10 (producir y vender) · Fase F · Variantes

**Qué se construyó** (`mejoras/ronda-10.md §4.6`):

La **variante rápida** («+ Variante» › «¿Qué cambia?» › Solo el filamento: el nombre se llena solo, 3 toques y nada escrito, antes 4 y el nombre — `e2e/clicks/budget.ts › newVariantFilament`), la casilla y «Ya tienes la variante» del diálogo de una pieza y «Usarla» en el pedido ya estaban hechos con `ronda-10-filamento.md` (`e2e/ronda10-variants.spec.ts`, en verde). Faltaba la placa:

| Parte | Dónde |
|---|---|
| En un renglón de pieza completa, para Existencias y en otro filamento: **«Guardar también como variante «PETG Negro»»**; marcada, el renglón manda `saveAsVariant`, «Lo que va a pasar» dice «Hulk · puño · PETG Negro (variante nueva)» y el aviso «Se guardó la variante «PETG Negro».» | `features/production/plate.ts` (`canSaveAsVariant`, `asVariant` en el renglón), `PlateRows.tsx` (`RowVariant`), `PlateOutcome.tsx`, `usePlateForm.ts`, `i18n/es.ts` |
| Si la familia ya tiene esa variante: **«Ya tienes la variante «PETG Negro».»** con **Usarla**, que pone la variante en el renglón | `PlateRows.tsx` (con `filament/sameVariant.tsx`) |

Pruebas nuevas: `apps/web/src/features/production/plate.test.ts` (+2: el renglón lleva `saveAsVariant` solo si es completo, para Existencias y en el filamento con que se marcó), `e2e/ronda10pv-variants.spec.ts` (2: la casilla guarda la variante y sus 2 piezas son suyas; la siguiente placa dice «Ya tienes la variante», no ofrece la casilla y «Usarla» imprime la variante sin duplicarla).

También se corrigió el error de tipos que dejó la fase E en `packages/server/test/usecases/ronda10-b.test.ts` (ver su informe).

## Medidas (`e-despues` → `f-despues`)

| Medida | Antes | Después | Diferencia pedida |
|---|---|---|---|
| Pruebas | 1372 unidades · 324 e2e | **1374 unidades** (7 omitidas) · **326 e2e** (5 omitidas) | + 2 de web y + 2 e2e de variantes en la placa. En la corrida completa `failure-states › «Guardando…»` (Gastos, sin cambios en esta fase) falló una vez esperando el aviso; aislada pasó 3 de 3. La máquina tenía otra corrida de Playwright de otro proyecto al mismo tiempo |
| Casos de `04` y golden | en verde | en verde, sin cambiar ninguno | — |
| Variante de solo filamento | 3 toques, nada escrito | igual (`clicks/products.spec.ts`) | Antes de la ronda: 4 toques y el nombre |
| Números (r9, r10, nuevos; seed y v7) | líneas base | **iguales** | — |
| Cuerpos (10 formularios) | líneas base | **iguales** | — |
| Capturas | 90, 18 identidades en 0 | 90, 18 en 0 | Ninguna línea base cambió |
| Clics y accesibilidad | 48, 0 fallas | 48, 0 fallas | — |
| JS inicial | 282.5 KB | 282.9 KB (límite 350) | — |
| Lint · tipos | 0 errores (lint) · 1 error de tipos de la fase E | 0 errores, 75 avisos | — |
| `pnpm security` | rojo solo en `pnpm audit` (herramientas, ya conocido) | igual | — |

## Decisiones

En `decisiones.md` («Fase F · Variantes en la placa»): qué ya estaba; cuándo aparece la casilla; la casilla queda ligada a los filamentos con que se marcó; «Usarla» quita el cambio de filamento; cómo lo dicen «Lo que va a pasar» y el aviso.

## Para revisar

- La casilla se pierde si se cambia el filamento después de marcarla (hay que volver a marcarla con el nombre nuevo).
- Una variante creada desde la placa copia la pieza con sus filamentos nuevos (lo hace el servidor, como en el diálogo de una pieza).
