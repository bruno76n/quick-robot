# 05 · Modelo de datos

Punto de partida: el estado del mockup (esquema v7). Aquí se traduce a tablas. Nombres en inglés (glosario en `03`).

## Reglas generales

- **Todas** las tablas de negocio llevan `workspace_id` (FK a `workspace`), **también las hijas** (`product_filament`, `product_supply`, `collection_part`, `print_run_filament`…). Los índices empiezan por `workspace_id`. Las únicas tablas sin él son `workspace` (es el negocio) y `user` (una persona puede entrar a varios negocios, por `membership`).
- En una tabla hija el `workspace_id` es el de su padre y la clave foránea es compuesta, `(workspace_id, padre_id)`, para que una fila no pueda apuntar a un registro de otro negocio.
- `id`: UUID v7 (ordenable por tiempo) generado por el servidor.
- `created_at`, `updated_at` en todas; `deleted_at` en las que se pueden borrar desde la interfaz (borrado suave, para "Deshacer").
- **Dinero**: enteros en **centavos** (`*_cents`). **Gramos**: `numeric(10,1)`. **Horas**: `numeric(8,2)`. **Porcentajes**: `numeric(5,2)`.
- **Fechas de calendario** (venta, entrega, gasto): tipo `date`. **Momentos** (inicio de impresión): `timestamptz`.
- **Libros de movimientos**: solo se insertan filas; nunca se actualiza ni se borra una (salvo al deshacer un registro de producción, que borra los suyos en la misma transacción).
- **Fotos del momento**: los artículos de venta/pedido guardan precio, lista y costo en sus propias columnas.
- Los campos que en el mockup eran listas anidadas se convierten en tablas hijas cuando se consultan por separado (pagos, mantenimiento, cola) y en `jsonb` cuando solo se leen junto con su padre (ficha técnica, partes de un set congeladas en un artículo).

## Negocio y cuentas

| Tabla | Columnas principales |
|---|---|
| `workspace` | `id`, `name`, `created_at` |
| `user` | `id`, `email` (único), `name`, `password_hash` (solo nube) |
| `membership` | `workspace_id`, `user_id`, `role` (`owner` \| `admin` \| `operator`) |
| `subscription` *(solo nube)* | `workspace_id`, `plan`, `status`, `current_period_end`, `provider_customer_id` |
| `workspace_settings` | `workspace_id` (PK), `kwh_price_cents`, `failure_pct`, `purge_pct`, `min_margin_pct`, `formula_margin_pct`, `business` (jsonb: `name`, `trade`, `phone`, `email`, `city`, `quote_valid_days`, `footer`), `last_backup_on` (date, nulo si nunca), `cost_avg_purchases` (int, 3; de 1 a 10: compras con costo que forman el costo por gramo de un filamento, `04 §1`) |
| `sales_channel` | `id`, `workspace_id`, `name` (único por negocio, sin importar mayúsculas), `commission_pct`, `position` |
| `catalog_item` | `workspace_id`, `kind` (`material` \| `color` \| `brand` \| `customer_type` \| `expense_category`), `name`, `name_key` (único por tipo, sin mayúsculas ni acentos), `hex` (solo colores), `spool_tare_grams` (int, nulo; solo marcas: peso del carrete vacío, lo guarda `weighSpool`); `is_material_purchase` (bool, falso; solo en `expense_category`: la categoría es una compra de material o equipo, ronda 9 §2.6); `density` (numeric(4,2), nulo; solo materiales: g/cm³ entre 0.5 y 3 para pasar los gramos de una pieza a otro material, ronda 10 §2.3; nulo = sin densidad, los mismos gramos) |

*En modo local* hay exactamente una fila de `workspace`, `user`, `membership`, con ids fijos.

## Taller

| Tabla | Columnas principales | Notas |
|---|---|---|
| `filament` | `workspace_id`, `material`, `color`, `hex`, `reference_cents_per_kg?` | Único por (`workspace_id`, material, color) sin importar mayúsculas. `reference_cents_per_kg`: precio de referencia por kilo, para costear cuando solo hay rollos sin costo (`04 §1`) |
| `spool` | `workspace_id`, `number`, `filament_id`, `brand`, `cost_cents`, `shipping_cents`, `grams`, `purchased_on`, `supplier_id?`, `no_cost` | Un rollo = una compra. `number` (#1, #2…): correlativo por negocio, único con `workspace_id`, nunca se reutiliza (un rollo borrado lo conserva). `no_cost` (falso por omisión): regalo o incluido con la impresora; cuenta en gramos, no en el costo (`04 §1`) |
| `spool_movement` | `workspace_id`, `spool_id`, `on`, `kind` (`purchase` \| `consumption` \| `failure` \| `waste` \| `adjustment`), `grams` (± ), `note`, `ref_id?` | `ref_id` apunta al `print_run` o pedido que lo causó |
| `supplier` | `workspace_id`, `name`, `phone`, `brands` (texto), `note` | |
| `supply` | `workspace_id`, `name`, `unit`, `cost_cents`, `minimum`, `note`, `supplier_id?`, `used_in` (`piece` \| `order`, por defecto `piece`) | Insumo. `used_in` (ronda 5): `piece` = por pieza (argollas, imanes); `order` = una vez por pedido (cola loca) |
| `supply_movement` | `workspace_id`, `supply_id`, `on`, `kind` (`purchase` \| `use` \| `adjustment` \| `waste`), `qty` (±), `note`, `ref_id?`, `reason?` (solo en ajustes: `unregistered_use` \| `count` \| `lost` \| `other`) | |
| `printer` | `workspace_id`, `name`, `cost_cents`, `life_hours`, `maintenance_cents_per_hour`, `kw`, `hours` (acumuladas), `purchased_on` | |
| `maintenance_task` | `workspace_id`, `printer_id`, `task`, `every_hours`, `last_hours`, `last_on` | Tareas base: boquilla 300 h, ejes 200 h, cama 100 h |
| `print_queue_entry` | `workspace_id`, `printer_id`, `order_id`, `position`, `text`, `minutes`, `started_at?` | Una por (impresora, pedido); el primero de cada impresora tiene `started_at` |

## Catálogo de ventas

| Tabla | Columnas principales | Notas |
|---|---|---|
| `product` | `workspace_id`, `name`, `parent_id?` (variante; siempre apunta a la **original raíz**, un solo nivel), `variant_label?` (texto 1–60; obligatoria si hay `parent_id`; las listas agrupadas muestran solo la etiqueta y fuera de ellas se muestra `displayName` = “original · etiqueta”), `mode` (`value` \| `formula`), `price_cents`, `margin_pct?`, `printer_id?` (nulo = promedio), `hours`, `batch_size`, `extras_cents`, `tracks_stock` (bool), `tags` (text[]), `note`, `photo_file_id?`, `spec` (jsonb: capa, relleno, paredes, soportes, boquilla, cama, archivo, nota) | `batch_size` (piezas por placa) es informativo: sirve para planear y no cambia el costo. Los campos `prep` y `acab` del mockup no se usan en ninguna pantalla y no se migran |
| `product_filament` | `workspace_id`, `product_id`, `filament_id`, `grams` | Qué filamentos y cuántos gramos lleva |
| `product_supply` | `workspace_id`, `product_id`, `supply_id`, `qty` | |
| `collection` | `workspace_id`, `name`, `price_cents?`, `extras_cents`, `tags`, `note` | Precio vacío = suma de sueltas |
| `collection_part` | `workspace_id`, `collection_id`, `product_id`, `qty` | |

## Existencias

| Tabla | Columnas principales |
|---|---|
| `stock_movement` | `workspace_id`, `product_id`, `on`, `kind` (`initial` \| `print` \| `order_print` \| `sale` \| `return` \| `delivery` \| `adjustment` \| `option`: ronda 11, salió como opción de otra pieza vendida), `qty` (±), `note`, `ref_id?`, `fil_key` (texto, `''` por omisión = el filamento de la pieza; ronda 10: «ranura:filamento» de cada ranura cambiada, por ranura) |

*Físicas*, *apartadas* y *libres* **no se guardan**: se calculan (suma de movimientos, y pedidos en cierto estado) **por pieza y `fil_key`** (cada combinación de filamentos es una repisa, ronda 10 §2.5). Para listas grandes se usa una vista que agrupa por pieza y `fil_key`. En `order.stock_reserved` y en `core` una repisa se nombra `pieza` (la del filamento de la pieza) o `pieza/fil_key`.

## Clientes, ventas y pedidos

| Tabla | Columnas principales | Notas |
|---|---|---|
| `customer` | `workspace_id`, `name`, `type` (`Restaurante` \| `Empresa` \| `Persona` \| `Otro`), `phone`, `has_logo`, `logo_file_id?`, `note`, `created_on` | El tipo es un catálogo por negocio |
| `order` | `workspace_id`, `number` (folio por negocio, correlativo), `customer_id` (obligatorio), `status`, `channel_id`, `note`, `created_on`, `due_on`, `ready_on?`, `delivered_on?`, `production_on?`, `filament_deducted` (bool), `runs_logged` (bool), `stock_reserved` (jsonb: pieza → cantidad apartada al quedar listo), `cancellation` (jsonb: fecha, motivo, reembolso) | `status`: `quoted`, `accepted`, `in_production`, `ready`, `delivered`, `cancelled` |
| `sale` | `workspace_id`, `on`, `channel_id`, `customer_id?`, `order_id?`, `note`, `tracks_payments` (bool: sin lista de pagos = pagada completa), `return` (jsonb: fecha, repone, reembolso, nota), `order_supplies_cost_cents` (int, 0 por omisión: el costo de los insumos del pedido al entregarlo, ronda 5), `failure_reserve_cents` y `failure_cost_cents` (int, 0 por omisión: la parte del costo que es reserva por fallos y el exceso de los fallos del pedido, copiados al crear la venta, ronda 6) | Una venta nace de una venta directa o al **entregar** un pedido |
| `line_item` | `workspace_id`, `parent_kind` (`order` \| `sale`), `parent_id`, `kind` (`piece` \| `set`), `product_id?`, `collection_id?`, `name`, `qty`, `price_cents`, `list_cents`, `cost_cents` (numeric(14,4): costo unitario con precisión completa), `extras_cents`, `parts` (jsonb, congelado), `printer_id?`, `from_stock` (jsonb: pieza → cantidad de existencias), `print_batches?` (jsonb, ronda 5: `[{ productId, n, minutes, grams: { filamentId → g } }]`, el tiempo y los gramos del laminador de la placa; solo pedidos; nulo = sin lote), `filament_overrides?` (jsonb, ronda 10: `[{ slot, filamentId, grams }]`, solo artículos de pieza; nulo = el filamento de la pieza) | `price/list/cost` son la foto del momento; `cost` ya incluye el lote y el filamento del artículo |
| `order_supply` | `workspace_id`, `order_id`, `supply_id`, `quantity` (numeric(12,2) > 0), `unit_cost_cents` (copia del costo del insumo al agregarlo) | Ronda 5: insumos gastados en un pedido completo; única por (`order_id`, `supply_id`) |
| `payment` | `workspace_id`, `parent_kind` (`order` \| `sale`), `parent_id`, `on`, `amount_cents` (negativo = reembolso), `note` | |

El folio del pedido (`order.number`) se asigna con un contador por negocio dentro de la transacción de creación.

**Canales por id, no por nombre.** El mockup guardaba el nombre del canal en cada venta y pedido y, al renombrarlo, reescribía todos los registros. En el producto cada venta y pedido apunta a `channel_id`, así que renombrar un canal cambia **una** fila. Un canal con ventas o pedidos no se puede quitar (`CHANNEL_IN_USE`). La comisión que se aplica es la **actual** del canal (regla de `04 §6`); cambiarla recalcula las ganancias mostradas, como en el mockup.

## Imprimir con otro filamento (ronda 10)

**Ranura** = la posición de un filamento en la lista de la pieza (`product_filament.position`). Un cambio dice qué filamento llenó esa ranura y cuántos gramos lleva **por pieza**; lo que no se cambió no se guarda (sigue siendo «el de la pieza»).

| Dónde | Columna |
|---|---|
| `catalog_item` (materiales) | `density` |
| `print_run`, `line_item` | `filament_overrides` (jsonb, nulo) |
| `stock_movement` | `fil_key` (texto, `''`) |
| `stock_levels` | por pieza **y** `fil_key`, con `last_on` |

Migración `0014_filament_overrides`: agrega las columnas con su valor por omisión (`''` y nulo), da la densidad por omisión a los materiales que existen con esos nombres (PLA, PETG, ABS, ASA, TPU, PC, Nylon y los que empiezan con ellos seguidos de espacio o signo) y rehace `stock_levels`. Ningún movimiento ni número cambia (prueba: `packages/db/test/migration-filament-overrides.test.ts` con `reference/mockup-backup-v7.json`). Un respaldo anterior entra con todo en el filamento de la pieza y sus materiales con la densidad por omisión; al importar, los ids dentro de `fil_key` y de las llaves de `stock_reserved` se cambian como los demás.

## Placas, preparación, partes y opciones (ronda 10 · producir y vender)

| Dónde | Columna o tabla |
|---|---|
| `product` | + `prep_minutes` (entero 0–100,000, por omisión 0). `hours` sigue siendo el **tiempo por pieza** |
| `product_filament` | + `minutes` (entero, nulo = sin tiempo de ese color) |
| `product_option_group` | `workspace_id`, `product_id`, `name`, `required` (por omisión sí), `position` |
| `product_option` | `workspace_id`, `group_id`, `name`, `hex?`, `supply_id?` (insumo de Piezas: una unidad por pieza), `cost_cents?` (escrito, solo sin insumo), `price_delta_cents` (≥ 0), `position` |
| `line_item` | + `options` (jsonb, nulo): la foto de las opciones elegidas `[{ groupId, group, optionId, name, hex, supplyId, costCents, priceDeltaCents }]`; su costo ya va sumado en `cost_cents` |
| `print_plate` | `workspace_id`, `printer_id`, `on`, `real_minutes?`, `real_grams?` (jsonb por filamento), `result` (`ok` \| `fail`) |
| `print_run` | + `plate_id?`, `part_slot?` (la parte = la ranura; nulo = la pieza completa), `unit_cost_cents?` (costo de una pieza o parte con su reparto) |
| `part_movement` | libro de partes: `workspace_id`, `product_id`, `slot`, `filament_id`, `order_id?`, `order_item_id?` (nulo = Existencias), `on`, `kind` (`print` + · `assemble` − · `discard` −), `qty`, `unit_cost_cents`, `ref_id` (el registro que la imprimió, la unión o el descarte) |

Lo que espera en partes **se suma** (regla 9): por pieza, destino y ranura, las entradas menos las salidas, las más viejas primero. Al juntarse, las piezas completas entran a `stock_movement` (`print`, `ref_id` = la unión) y los insumos de la pieza salen una vez. Descartar escribe `discard` y un `print_run` sin pieza (`kind = 'waste'`) con su costo como pérdida; deshacerlo devuelve las partes.

Migración `0015_plates_parts_options`: solo agrega (preparación 0, tiempos y opciones nulos, tablas vacías); ningún número cambia (prueba: `packages/db/test/migration-plates.test.ts` con `reference/mockup-backup-v7.json`). Un respaldo anterior entra igual: piezas sin preparación ni opciones y sin placas.

## Opciones que son productos (ronda 11, `mejoras/ronda-11.md §5`)

| Dónde | Columna o tabla |
|---|---|
| `product_option_group` | + `pick_count` (entero 1–20, por omisión 1 = «Una»), `allow_repeat` (bool, por omisión `false`) |
| `product_option` | + `kind` (`supply` \| `product` \| `none`), `product_id?` (solo con `product`, del mismo negocio), `fil_key` (texto, `''` = el filamento del producto), `units` (entero 1–1000, por omisión 1). `cost_cents` solo con `none` |
| `line_item` | `options[]` lleva además `count` (veces elegida; las de antes, 1) y, si usa un producto, `kind`, `productId`, `filKey`, `units`; `costCents` y `priceDeltaCents` son por elección. + `option_of` (uuid, nulo; solo pedidos): el artículo cuyas opciones usan esas piezas (precio, lista y costo 0) |
| `stock_movement` | + `kind` = `option`: la pieza salió como opción de otra vendida (`ref_id` = la venta) |

Migración `0016_option_products`: agrega las columnas con lo de hoy (grupos de una sin repetir; opciones con insumo `supply`, las de costo escrito `none`, una unidad) y pone `count: 1` en las opciones elegidas; ningún número cambia (prueba: `packages/db/test/migration-option-products.test.ts` con `reference/mockup-backup-v7.json` y opciones de la ronda 10). Un respaldo anterior entra igual (`workspace-data-r11.ts`).

## Costo de las existencias (ronda 12, `mejoras/ronda-12.md §5`)

| Dónde | Columna o tabla |
|---|---|
| `stock_movement` | + `unit_cost_cents` (numeric(14,4), nulo): el costo de una pieza con que entró o salió. Una impresión o placa con su costo real lo guarda y mueve el promedio; una salida (venta, entrega, opción, ajuste hacia abajo) guarda el promedio con que salió; una devolución, el promedio con que salieron esas piezas. Nulo = entra al promedio (ajuste hacia arriba, conteo inicial, lo que imprime un pedido) o es de antes de la ronda 12 |
| `stock_opening` | `workspace_id`, `product_id`, `fil_key` (`''`), `cost_cents` (numeric(14,4), ≥ 0), único por repisa: el costo fijo de las piezas de antes de una repisa, que se guarda la primera vez que llega una entrada con costo (hasta entonces valen el costo de la pieza, como hoy) |
| `print_run` | + `real_cost_cents` (numeric(14,4), nulo, ≥ 0; migración 0018): el costo real de una pieza buena (o parte) de la impresión **con lo que la pieza agrega** (insumos incluidos), escrito desde la ronda 12 en placas e impresiones que no son de prueba. Es lo único que lee «Última placa» (costo de referencia y «Usar lo de la última placa»): las impresiones de antes quedan nulas y no cambian nada |
| `line_item` | + `stock_costs` (jsonb, nulo; migración 0019): solo pedidos, el costo de una pieza (centavos) de cada repisa («pieza» o «pieza/filamentos») que el artículo toma de Existencias, como se calculó. Al entregar, el pedido y su venta pasan esas piezas al promedio con que salen. Los artículos de antes quedan nulos y se entregan como siempre |

No hay tabla de existencias: el promedio y el valor **se suman** del libro (regla 9) con `core › stockCost`, en orden de `created_at` e `id`; una repisa sin entradas con costo vale el costo de la pieza en su filamento, como antes. Migración `0017_stock_cost`: solo agrega la columna y la tabla (vacía); ningún número cambia (prueba: `packages/db/test/migration-stock-cost.test.ts`). Exportar e importar las copian como cualquier columna.

## Correcciones y cotizaciones (ronda 7)

| Tabla | Columnas principales | Notas |
|---|---|---|
| `correction` | `workspace_id`, `kind` (`split_supply` \| `order_consumption` \| `recipe_change` \| `recalc_consumption`), `reason?`, `note?`, `summary` (jsonb: lo que se mostró al confirmar y lo que hace falta para deshacer), `created_by`, `created_at`, `undone_at?`, `undone_by?` | Una fila por acción de la persona; se deshace marcándola, nunca se borra |
| `cost_revision` | `workspace_id`, `correction_id`, `line_item_id`, `sale_item_id?`, `before_cents`, `after_cents` (numeric(14,4), como `line_item.cost_cents`) | El costo unitario de un artículo del pedido y de su copia en la venta, antes y después |
| `supply_movement` | + `correction_id?` (la que lo creó), `superseded_by?` (la que lo reemplazó), `line_item_id?` (artículo que gastó, sin FK) | Un movimiento no se borra: se reemplaza; `stock = Σ` ignora los reemplazados |
| `supply` | + `archived_at?` (se dividió: no sale en listas ni selectores, conserva su historial), `split_from?` (en cada parte) | `cost_cents` pasa a numeric(14,4): una parte puede costar $0.885 |
| `order_supply` | `unit_cost_cents` pasa a numeric(14,4) | Copia del costo del insumo |
| `order.cancellation` (jsonb) | + `retainedCents`, `lossCents` | Los pedidos cancelados antes de la ronda no los traen (se leen como 0) |
| `print_run` | + `kind?` (`test` \| `waste` \| `fail`; solo sin pieza) | El nombre de una impresión sin pieza es `text` |
| `quote`, `quote_item` | Ver `mejoras/ronda-7.md §3` | Una cotización no es un pedido; folio propio `C-n` |

Migración `0012_correction_kind_recalc` (ajuste): solo ensancha la comprobación de `correction.kind` con `recalc_consumption`; sin datos nuevos.

Migración `0011_corrections_quotes`: solo agrega tablas y columnas nulas, ensancha dos columnas de costo de entero a numeric (sin pérdida) y reemplaza la vista `supply_levels`. La copia de seguridad se exporta e importa con las tablas nuevas (opcionales); una referencia a algo que no está en el archivo es `IMPORT_INVALID_FILE`.

## Producción

| Tabla | Columnas principales |
|---|---|
| `print_run` | `workspace_id`, `on`, `product_id?`, `qty`, `printer_id?`, `result` (`ok` \| `fail`), `hours`, `reason` (`stock` \| `order` \| `test`), `text`, `order_id?` (el pedido al que se carga un fallo, ronda 6), `photo_file_id?`, `loss_cents?` (int ≥ 0: costo real de un fallo, ronda 6; nulo en impresiones correctas y en fallos anteriores), `filament_overrides?` (jsonb, ronda 10: `[{ slot, filamentId, grams }]` por pieza; nulo = el filamento de la pieza) |
| `print_run_filament` | `workspace_id`, `print_run_id`, `filament_id`, `grams` |
| `print_queue_entry` | `workspace_id`, `printer_id`, `order_id`, `text`, `minutes`, `position`, `started_at?` (una entrada por impresora y pedido en producción) |

## Gastos

| Tabla | Columnas principales |
|---|---|
| `expense` | `workspace_id`, `on`, `concept`, `category`, `amount_cents`, `recurring` (bool), `ends_on?` |

Categorías: Renta o espacio, Servicios, Mantenimiento y refacciones, Herramientas, Publicidad, Envíos, Sueldo propio, Otros (catálogo editable).

## Archivos

| Tabla | Columnas principales |
|---|---|
| `file` | `workspace_id`, `kind` (`product_photo` \| `customer_logo` \| `print_photo`), `mime` (solo JPG, PNG o WebP), `size`, `storage_key` |

En el mockup los logos y fotos son *data URL* dentro del estado. En el producto van a un `FileStore` (disco en local, almacenamiento de objetos en nube) y se referencian por `file_id`.

## Vistas calculadas

Para que listas y saldos no sumen fila por fila en la aplicación (`15 §3`):

| Vista | Qué agrupa |
|---|---|
| `spool_levels` | restante por rollo y por filamento (suma de `spool_movement`, sin rollos borrados) |
| `stock_levels` | físicas por pieza y `fil_key` (suma de `stock_movement`, nunca menos de 0) y la fecha de su último movimiento (`last_on`); las apartadas salen de los pedidos en cierto estado (`04 §5`) |
| `supply_levels` | existencia por insumo (suma de `supply_movement` que no fueron reemplazados por una corrección) |

Son vistas de lectura; la fuente de verdad siguen siendo los libros de movimientos.

## Borrado suave

Llevan `deleted_at` (y por tanto "Deshacer" = `restore…`, `12`): `product`, `collection`, `sale`, `order`, `customer`, `expense`, `spool`, `supply`, `supplier`, `printer`. Las filas hijas (artículos, pagos, movimientos) **no** se borran: dejan de contar porque su padre está borrado. Restaurar puede fallar si el nombre ya lo usa otro registro (`RESTORE_CONFLICT`).

## Índices que importan

- Toda tabla: `(workspace_id, …)`.
- `spool_movement (workspace_id, spool_id, on)`, `stock_movement (workspace_id, product_id, on)`, `supply_movement (workspace_id, supply_id, on)`.
- `order (workspace_id, status, due_on)` para el calendario y la lista.
- `sale (workspace_id, on)` para reportes.
- `line_item (workspace_id, parent_kind, parent_id)`.
- `product (workspace_id, parent_id)` para traer las variantes de una página de familias (`parent_id IN (…)`).

**Migración `0007` (ronda 2, aditiva):** agrega `variant_label`, el índice de arriba y la comprobación `product_variant_label` (etiqueta de 1 a 60 letras, obligatoria si hay `parent_id`). Normaliza los datos viejos: una cadena (variante de variante) apunta a la original raíz; una variante sin ninguna original viva arriba queda como pieza independiente (`parent_id` y etiqueta nulos); la etiqueta sale del nombre con la regla de `core › variantLabelFromName`. Ningún nombre cambia.

**Migración `0008` (ronda 4, aditiva):** agrega `spool.number` (se llena por negocio en orden de `purchased_on`, desempate por id, incluidos los borrados; luego no nulo, ≥ 1 e índice único `(workspace_id, number)`), `spool.no_cost` (falso; verdadero donde `cost_cents + shipping_cents = 0`), `filament.reference_cents_per_kg` (nulo, > 0), `catalog_item.spool_tare_grams` (nulo, ≥ 0) y `workspace_settings.cost_avg_purchases` (3, de 1 a 10). No cambia ningún gramo ni ningún otro dato; antes de aplicarla en la Mac se copia la carpeta de datos (`migrate-local`). Una copia de seguridad propia anterior (sin estas columnas) se importa calculando lo mismo.

**Migración `0013` (ronda 9, aditiva):** agrega `catalog_item.is_material_purchase` (falso) y, en cada negocio que ya tiene lista de categorías de gasto, crea «Compra de filamento», «Compra de insumos» y «Compra de equipo» marcadas (con fecha justo antes de «Otros»); si ya existía una categoría con ese nombre solo la marca. Ningún gasto cambia de categoría. Las categorías por omisión de un negocio nuevo son: Renta o espacio · Servicios · Mantenimiento y refacciones · Herramientas · Publicidad · Envíos · Sueldo propio · **Compra de filamento** · **Compra de insumos** · **Compra de equipo** · Otros. Una copia de seguridad de antes de la ronda 9 se normaliza al importarla (las tres categorías se agregan o se marcan). Las categorías se leen en las pantallas en este orden: las de siempre, las de material y «Otros» al final. `packages/db/test/migration-material-purchase.test.ts` prueba la migración con los gastos de `reference/mockup-backup-v7.json`.

## Aislamiento entre negocios

- Todo repositorio recibe `ctx.workspaceId` y lo agrega a **cada** consulta.
- Si la comprobación de PGlite lo confirma, además se activa seguridad por filas (RLS) con una política `workspace_id = current_setting('app.workspace_id')`, fijada al inicio de cada transacción. Es una segunda barrera, no la primera.
- Prueba obligatoria: dos negocios con datos parecidos; cada endpoint, llamado con la sesión de A, nunca devuelve ni modifica nada de B.

## Importar el mockup

El importador lee la copia de seguridad del mockup (v7) y la convierte con estas reglas:
- Los ids del mockup (`f1`, `r1`, …) se reemplazan por UUID y se guarda una tabla temporal de equivalencias.
- `pagos` vacío en una venta → no se crean pagos (se considera pagada completa).
- Los *data URL* de logos y fotos se suben al `FileStore` y se registran en `file`.
- Los nombres de canal de ventas y pedidos se convierten a `channel_id`; si una venta usa un canal que ya no existe en la lista, se crea ese canal con comisión 0 y se anota en el resumen.
- Los estados del mockup se traducen con la tabla de valores internos de `03` (`cotizado` → `quoted`, `inventario` → `stock`, …).
- Un pedido sin cliente (no debería existir) se importa con un cliente "Sin nombre" y se anota en el resumen.
- `pref.copia` del mockup pasa a `workspace_settings.last_backup_on`.
- Los movimientos se importan tal cual (conservan fechas); `Existencias` y `Rollos` se verifican comparando sumas antes y después.
- Al terminar, el importador imprime un resumen: cuántas filas por tabla y las diferencias, si las hay.
