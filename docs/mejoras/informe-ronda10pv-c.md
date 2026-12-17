# Informe · Ronda 10 (producir y vender) · Fase C · Placas

**Qué se construyó** (`mejoras/ronda-10.md §2.1–2.5`, maquetas `pieza-partes`, `placa`, `impresion`, `produccion-partes`):

| Parte | Dónde |
|---|---|
| La pieza: **Tiempo por pieza** · **Preparación** · Piezas por placa en una fila; tiempo de cada color (con dos o más filamentos) y la suma cuando todos lo tienen; «Se puede imprimir en N partes, una por color.»; costo de una pieza sola = preparación + tiempo; el cuerpo de siempre si no se usa nada nuevo | `features/products/PieceTime.tsx`, `costing.ts`, `draft.ts`, `ProductEditor.tsx`, `PieceResult.tsx` |
| «Registrar impresión» → **«Registrar placa»** (Producción y Existencias) y **«Agregar otra pieza a la placa»** en el diálogo de una pieza | `i18n/es.ts`, `PrintRunDialog.tsx`, `PrintRunPiece.tsx` |
| **Registrar placa**: renglones (pieza, parte, cantidad, ¿para qué?, lo calculado, fallaron), Tiempo y material de la placa con `core › splitPlate`, Del laminador, rollos, ¿Cómo salió?, Lo que va a pasar; `POST /print-plates` | `features/production/plate.ts`, `usePlateForm.ts`, `PlateDialog.tsx`, `PlateRows.tsx`, `PlateOutcome.tsx`, `plate.css` |
| **Producción › En partes** con Registrar placa (la parte que falta ya puesta) y Descartar | `PartsPanel.tsx`, `ProductionPage.tsx` |
| La lista de pedidos trae el `id` de cada artículo (para «Pedido #N» de un renglón) | `server/usecases/sell/orders.ts`, `docs/12` |
| El servidor de las pruebas e2e arranca tsx con node (el pnpm global ya no pasaba SIGTERM y `stop()` esperaba para siempre) | `e2e/support/server.ts` |

Pruebas nuevas: `apps/web/src/features/products/draft.test.ts` (5: cuerpo sin lo nuevo igual, P5, color sin tiempo, quitar la preparación, P1), `apps/web/src/features/production/plate.test.ts` (5: **P2** 323 · 8 · 331 min · 106 g y 12.30 · 25.62 · 153.72 min por pieza, **P3** 11.52 min y 3.77 g, el cuerpo de `logPlate`, errores, nombres de partes y P4), `e2e/ronda10pv-plates.spec.ts` (3: P2 y P3 en pantalla y guardados, En partes y **P4** con 4 monos completos a Existencias, la pieza en tres anchos).

## Medidas (`b-despues` → `c-despues`)

| Medida | Antes | Después | Diferencia pedida |
|---|---|---|---|
| Pruebas | 1351 unidades · 315 e2e | **1362 unidades** (7 omitidas) · **318 e2e** (5 omitidas) | + 10 de web y + 3 e2e de placas |
| Casos de `04` y golden | en verde | en verde, sin cambiar ninguno | — |
| Números (r9, r10, nuevos; seed y v7) | líneas base | **iguales** | — |
| Cuerpos (10 formularios, incluida la impresión de una pieza) | líneas base | **iguales** | Una placa de un renglón guarda lo mismo que la impresión de hoy |
| Capturas | 90, 18 identidades en 0 | 90, 18 en 0 | Líneas base de **la pieza** (Preparación, «Tiempo por pieza») y **Existencias** («Registrar placa») regeneradas tras ver que la diferencia era solo esa; Productos, Ventas, Pedidos y Clientes **idénticas** |
| Clics y accesibilidad | 48, 0 fallas | 48, 0 fallas | — |
| JS inicial | 270.4 KB | 277.6 KB (límite 350) | El diálogo de la placa y En partes |
| Lint · tipos | 0 errores, 75 avisos | 0 errores, 75 avisos | — |

## Decisiones

En `decisiones.md` («Fase C · Placas»): campos de la pieza en una fila y tiempo por color solo con dos o más filamentos; «Por cantidad» suma la preparación en horas pero no en costo; cuándo aparece «Agregar otra pieza a la placa»; nombre de una parte («Parte blanca»); ¿Para qué? por renglón como lista; un rollo por filamento; fecha sí, foto no en la placa; Lo que va a pasar calculado con En partes; Descartar; el ayudante del servidor e2e; las capturas que cambian a propósito.

## Para revisar

- El nombre de una parte se hace con el color del filamento en femenino («Parte blanca»); con colores de varias palabras queda como está («Parte azul cielo»).
- «Por cantidad» de la pieza sigue mostrando costo de lista × piezas; con preparación, un pedido de N sale un poco más barato por pieza.
- La placa no lleva foto (la maqueta no la trae); el diálogo de una pieza sí.
- El «Cambiar» del filamento de cada renglón llega en la fase E.
