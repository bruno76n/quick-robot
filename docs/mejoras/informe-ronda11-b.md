# Informe · Ronda 11 · Fase B · Datos y operaciones

**Qué se construyó:**

| Qué | Dónde |
|---|---|
| Migración `0016_option_products`: grupos con `pick_count` y `allow_repeat`; opciones con `kind`, `product_id`, `fil_key`, `units`; `line_item.option_of`; movimiento de Existencias `option`; las opciones elegidas de antes con `count: 1` | `packages/db/migrations/0016_option_products.sql`, prueba `packages/db/test/migration-option-products.test.ts` (respaldo v7 + opciones de la ronda 10: mismas filas, `supply`/`none` según tengan insumo, `count: 1`, los `check` nuevos) |
| Contrato: grupos `pickCount`, `allowRepeat`; opciones `kind`, `productId`, `filKey`, `units`; artículos con `options` = ids o `{ optionId, count }`; vistas con lo de la opción de producto; errores `OPTION_PICK_COUNT`, `OPTION_NO_REPEAT`, `PRODUCT_USED_AS_OPTION` | `packages/contract`, `docs/12`, `docs/13`, `i18n/messages.ts` |
| Guardar la pieza: el producto existe y es del negocio, sin ciclos, `filKey` válido; su costo = una pieza de esa repisa × unidades; «Hay» = sus piezas libres | `usecases/products.ts`, `usecases/product-options.ts`, `views/costing.ts › shelfCostOf, saleOptionsOf` |
| Vender: cuenta de cada grupo, repetidas, agotada (insumo o repisa, contando las líneas del mismo producto); las piezas de las opciones salen una vez con movimiento `option`; eliminar, restaurar y devolver con reingreso las mueven | `usecases/sell/options.ts`, `common.ts`, `sales.ts` |
| Pedido: artículos de las piezas de las opciones (`optionOf`, precio y costo 0) que se apartan, se imprimen y se entregan como cualquiera; la venta de la entrega no los copia; sin lotes ni cambio de filamento; las correcciones no los tocan | `common.ts › optionItems`, `orders.ts`, `order-extras.ts`, `corrections/shared.ts` |
| Eliminar un producto que es opción: `PRODUCT_USED_AS_OPTION` | `usecases/products.ts` |
| Exportar e importar: columnas nuevas; un respaldo de antes entra como la migración | `usecases/workspace-data-r11.ts`, `workspace-data-r10pv.ts` |
| Pruebas por la API: M1, M2 (venta y pedido hasta entregar), L1, L2, ciclos, 404 de otro negocio, eliminar, exportar e importar | `packages/server/test/usecases/ronda11-b.test.ts` (13) |

## Medidas (`a-despues` → `b-despues`)

| Medida | Antes | Después | Diferencia pedida |
|---|---|---|---|
| Pruebas | 1399 unidades · 354 e2e | **1416 unidades** (7 omitidas) · **355 e2e** (5 omitidas) | + 13 del servidor y + 4 de la migración; la e2e inestable de la fase 0 pasó |
| Números (r9, r10, r10pv, r11; seed, v7 y la copia con opciones) | líneas base | **iguales**; en r11 cada opción elegida trae además `count: 1` | `ronda-11.md §5`: las opciones elegidas pasan a lista con cuenta (las de hoy, 1) |
| Cuerpos (15 formularios) | líneas base | **iguales** | — |
| Capturas | 114, 18 identidades en 0 | 114, **18 en 0** | — |
| Clics y accesibilidad | 48, 0 fallas | 48, 0 fallas | — |
| JS inicial | 283.9 KB | 284.0 KB | + 0.1 KB: el contrato (la web valida con él) |
| Lint · tipos · seguridad | 0 errores, 75 avisos | 0 errores, 75 avisos; `pnpm security` en rojo solo por `pnpm audit` (igual que antes, esperando decisión) | — |

## Decisiones

En `docs/decisiones.md` (2026-12-22 · Fase B): `kind` de las opciones que ya existían, `count: 1`, la entrada con ids o picks, las piezas de las opciones como artículos del pedido, los movimientos `option` en la venta, devolver con reingreso, el orden de las revisiones al eliminar, ciclos y `filKey`, y la carga de piezas para costear solo cuando hace falta.
