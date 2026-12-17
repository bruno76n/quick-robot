# Informe · Ronda 10 (producir y vender) · Fase B · Datos y operaciones

**Qué se construyó** (sin pantallas nuevas; la interfaz llega en C y D):

| Parte | Dónde |
|---|---|
| Migración `0015_plates_parts_options` (solo agrega) y su prueba con `mockup-backup-v7.json` | `packages/db/migrations`, `packages/db/test/migration-plates.test.ts` |
| Tablas `product_option_group`, `product_option`, `print_plate`, `part_movement`; columnas `product.prep_minutes`, `product_filament.minutes`, `line_item.options`, `print_run.plate_id/part_slot/unit_cost_cents`; aislamiento por negocio | `packages/db/src/schema`, `repos`, `test/tenancy.test.ts` |
| `saveProduct` con preparación, tiempo por color y grupos de opciones (sin ellos se conservan); detalle con `optionGroups` y `optionRange`; Productos con la opción más barata | `server/usecases/products.ts`, `views/costing.ts` |
| Pedidos que comparten la preparación (P1): costo, cola, horas y cancelación | `sell/common.ts`, `queue.ts`, `orders.ts`, `cancellation.ts`, `core/line-items.ts` |
| `logPlate` (`POST /print-plates`), `listPartStock` (`GET /parts`), `discardParts` (`POST /parts/discard`); deshacer una parte bloqueado si ya se juntó | `sell/plates.ts`, `production.ts`, `routes/sell.ts` |
| Opciones en ventas y pedidos: validación (`OPTION_REQUIRED`, `OPTION_OUT_OF_STOCK`), foto en el artículo, insumo al vender o al marcar listo, devolución al borrar o devolver | `sell/options.ts`, `sales.ts`, `order-extras.ts` |
| Exportar e importar lo nuevo (una copia anterior entra por omisión; valores malos se niegan) | `workspace-data-r10pv.ts` |
| Errores nuevos `OPTION_REQUIRED`, `OPTION_OUT_OF_STOCK`, `PARTS_NOT_WAITING` con su texto | `contract/errors.ts`, `i18n/messages.ts`, `docs/12`, `docs/13` |

Pruebas nuevas: `server/test/usecases/ronda10pv-b.test.ts` (17: P1, P2, P3, P4, fallas en un renglón, descartar y deshacer, otros negocios, O1, O2, pedido con opción, exportar/importar, cliente que no conoce lo nuevo), dos casos de «falla a la mitad» (`POST /print-plates`, `POST /parts/discard`) y P1 en horas (`core`).

## Medidas (`a-despues` → `b-despues`)

| Medida | Antes | Después | Diferencia pedida |
|---|---|---|---|
| Pruebas | 1325 unidades · 315 e2e | **1351 unidades** (7 omitidas) · **315 e2e** (5 omitidas) | + 26 de las operaciones nuevas |
| Casos de `04` y golden | en verde | en verde, sin cambiar ninguno | — |
| Números (r9, r10, nuevos; seed y v7) | líneas base | **iguales** (0 diferencias) | — |
| Cuerpos (10 formularios) | líneas base | **iguales** | — |
| Capturas | 90, 18 identidades en 0 | 90, **18 en 0** | — |
| Clics y accesibilidad | 48, 0 fallas | 48, 0 fallas | — |
| JS inicial | 270.3 KB | 270.4 KB | los tres textos de error nuevos |
| Lint · tipos | 0 errores, 75 avisos | 0 errores, 75 avisos | — |
| `pnpm security` | rojo solo en `pnpm audit` (herramientas, ya conocido) | igual; los 243 de seguridad en verde | — |

## Decisiones

En `decisiones.md` («Fase B · Datos y operaciones»): una placa de un renglón sigue usando `POST /print-runs`; un renglón «Pedido» solo liga el artículo; partes de un pedido cuentan como impresas al juntarse; descartar es un registro `waste` que se puede deshacer; los insumos de opciones salen al vender o al marcar listo y una venta de pedido no los mueve; guardar sin `prepMinutes` u `optionGroups` los conserva.

## Para revisar

- El tiempo por pieza se sigue guardando en horas con dos decimales; con todos los colores con tiempo la placa usa los minutos exactos, pero el costo de lista usa las horas guardadas (diferencia de hasta 0.3 min).
- Una placa con un renglón «Pedido» no cambia el estado del pedido (como la impresión «Pedido» de hoy).
