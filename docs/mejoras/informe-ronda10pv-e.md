# Informe · Ronda 10 (producir y vender) · Fase E · Filamento

**Qué se construyó** (`mejoras/ronda-10.md §4`, §4.5; maqueta `placa`):

Lo de «otro filamento» en el diálogo de una pieza, el pedido, la venta («¿Cuál?») y Existencias ya estaba hecho con `ronda-10-filamento.md`, con sus casos **F3–F5** (= R10.3–R10.5) probados en pantalla (`e2e/ronda10-orders-stock.spec.ts`, en verde en esta fase). Faltaba la placa:

| Parte | Dónde |
|---|---|
| Cada renglón de **Registrar placa** muestra el filamento de cada ranura que imprime (todas, o la de su parte) con **Cambiar filamento**, «PETG Negro en lugar de PLA Blanco» y la nota de los gramos por densidad; lo calculado, el material de la placa y los rollos siguen al filamento elegido | `features/production/plate.ts` (`unitOf` y `previewPlate` con el filamento del renglón, `filamentOverrides` en el cuerpo solo si se tocó), `usePlateForm.ts` (`overOf`, `setSwap`), `PlateRows.tsx`, `plate.css` |
| Un renglón «Pedido #N» de un artículo en otro filamento ya viene en ese filamento (el servidor lo toma del artículo) y se puede cambiar ahí | `usePlateForm.ts`; la lista de pedidos trae `filamentOverrides` del artículo que lo tiene (`server/usecases/sell/orders.ts`, `orders/api.ts`, `docs/12`) |

Pruebas nuevas: `apps/web/src/features/production/plate.test.ts` (+4: un renglón en PETG con sus gramos y el mismo tiempo, una parte en otro filamento, el renglón de pedido con el filamento de su artículo y `[]`, el cuerpo solo con lo que se tocó), `packages/server/test/usecases/ronda10-b.test.ts` (+1 comprobación: la lista de pedidos trae el filamento del artículo), `e2e/ronda10pv-filament.spec.ts` (2: un renglón en PETG Negro → 41 g por pieza, el rollo de PETG, su repisa con 2 y el otro renglón como siempre; un renglón para un artículo en PETG imprime en PETG sin tocar nada).

## Medidas (`d-despues` → `e-despues`)

| Medida | Antes | Después | Diferencia pedida |
|---|---|---|---|
| Pruebas | 1368 unidades · 322 e2e | **1372 unidades** (7 omitidas) · **324 e2e** (5 omitidas) | + 4 de web y + 2 e2e de la placa en otro filamento |
| Casos de `04` y golden | en verde | en verde, sin cambiar ninguno | — |
| F3–F5 en pantalla | en verde | en verde (`ronda10-orders-stock.spec.ts`) | — |
| Números (r9, r10, nuevos; seed y v7) | líneas base | **iguales** | — |
| Cuerpos (10 formularios) | líneas base | **iguales** | Una placa sin cambiar filamento manda el cuerpo de siempre |
| Capturas | 90, 18 identidades en 0 | 90, 18 en 0 | Ninguna línea base cambió |
| Clics y accesibilidad | 48, 0 fallas | 48, 0 fallas | — |
| JS inicial | 282.1 KB | 282.5 KB (límite 350) | — |
| Lint · tipos | 0 errores, 75 avisos | lint: 0 errores, 75 avisos; **tipos: 1 error** en `packages/server/test/usecases/ronda10-b.test.ts` (la comprobación nueva se agregó después de correr el typecheck; las pruebas pasaban). Se corrigió en la fase F | — |
| `pnpm security` | rojo solo en `pnpm audit` (herramientas, ya conocido) | igual | — |

## Decisiones

En `decisiones.md` («Fase E · Filamento en la placa»): qué ya estaba y qué agrega esta fase; el control de siempre en cada renglón («Cambiar filamento», no solo «Cambiar»); el renglón de pedido toma el filamento del artículo; cambiar de pieza borra el cambio de filamento; una impresión correcta para un pedido no queda ligada al pedido en la lista.

## Para revisar

- En el teléfono, «PETG Negro en lugar de PLA Blanco · Cambiar filamento» ocupa dos o tres líneas bajo la pieza.
- La casilla «Guardar también como variante» y «Ya tienes la variante» en cada renglón llegan en la fase F.
