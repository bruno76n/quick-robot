# 13 · Textos y mensajes de error

Todo lo que la persona lee, en español, y cómo se organiza en `apps/web/src/i18n/es.ts`. Tres fuentes, para que nadie invente redacciones:

| Qué | Dónde está |
|---|---|
| Texto fijo de cada pantalla, cajón y diálogo | `reference/mockup-textos.md` (extraído automáticamente del mockup) |
| Mensajes emergentes del mockup (105) | Este documento, §5 — ya adaptados al producto |
| Mensajes de error del servidor | Este documento, §3 — uno por código de `12 §2` |

**Regla:** si un texto del mockup y uno de este documento difieren, gana el del mockup, salvo que aquí diga "adaptado".

---

## 1. Cómo se escribe

- **Vocabulario fijo:** Total, Costo, Ganancia, Ventas, Saldo, Pagado, Por cobrar, Disponible, Disponibles, Apartadas, Artículos. No se usan sinónimos (nada de "Importe", "Utilidad" ni "Stock" en la interfaz; la única excepción es el estado **Stock bajo**, de la ronda 3, §9.3).
- **Botones y títulos:** verbo en infinitivo o sustantivo, sin segunda persona: "Registrar venta", "Nuevo pedido".
- **Mensajes que explican algo:** cortos, dicen **qué pasó** y **qué hacer**. Se conserva la voz del mockup ("Agrega al menos un artículo.", "Reduce la cantidad…", "Toca de nuevo para eliminar"); los nuevos usan infinitivo ("Revisar los campos marcados.") o frase impersonal ("Sin permiso para hacer esto."). **Nunca** "tu/tus", "tienes/puedes" ni pasados en segunda persona ("escribiste", "elegiste").
- **Los errores no se disculpan, no dicen "error" ni muestran códigos**, salvo el `errorId` de una falla inesperada, para poder reportarla.
- **Una acción se llama igual en el botón y en el aviso:** "Registrar abono" → "Abono registrado".
- **Mayúsculas:** solo la primera letra de la oración y los nombres propios.
- **Comillas:** angulares curvas “así” para nombres de registros (`“Mercado Libre”`).
- **Los avisos de éxito no llevan punto si son de dos o tres palabras** ("Gasto guardado"); las frases completas sí ("Venta registrada.").
- **Código y claves en inglés; textos en español.** Los textos nunca se arman concatenando fragmentos: cada frase es una entrada completa con parámetros, porque el orden de las palabras cambia con el plural.

## 2. Organización de `es.ts`

```ts
export const es = {
  common:   { save: 'Guardar', cancel: 'Cancelar', delete: 'Eliminar', undo: 'Deshacer', … },
  nav:      { home: 'Inicio', products: 'Productos', … },
  status:   { order: {…}, filament: {…}, spool: {…}, supply: {…}, stock: {…}, maintenance: {…}, printRunReason: {…} },
  errors:   { INSUFFICIENT_STOCK: 'Existencias insuficientes. …', … },   // §3, una por código de 12
  warnings: { STOCK_SHORT: '…', … },                                      // §4
  fields:   { required: 'Falta este dato.', 'product.name.required': 'Ponle un nombre a la pieza.', … },  // §6
  toast:    { 'order.accepted': 'Pedido #{folio} aceptado.', … },        // §5
  confirm:  { tapAgainDelete: 'Toca de nuevo para eliminar', … },        // §7
  screens:  { home: {…}, products: {…}, … },                              // texto fijo de cada pantalla
};
```

- **Sintaxis de los textos** (un solo ayudante, `t(key, params)`, en `apps/web/src/i18n/t.ts`, con prueba). Solo hay tres formas y en todas la primera palabra es el nombre del parámetro:
  - `{nombre}`: se sustituye por el valor.
  - `{count|pieza|piezas}`: **plural**; elige según el número `count` (1 → singular; 0 y 2 o más → plural) e imprime solo la palabra. El número se escribe aparte: `{count} {count|pieza|piezas}` → “3 piezas”.
  - `{status|delivered=entregado|cancelled=cancelado}`: **elección** según el valor de `status`; cada opción es `valor=texto`.
  - En las tablas de este documento la barra va escrita `\|` solo por el formato de Markdown; en `es.ts` es `|`.
- **Los parámetros se llaman igual que el campo de `details` en `12 §2`** y se formatean por su sufijo, sin importar mayúsculas, según §2.1: `…Cents` → dinero (`$1,250`), `…Grams` → gramos (`535 g`; la unidad la pone el formato, **nunca** el texto), `…Hours` → horas, `…Pct` → porcentaje; el resto se muestra tal cual. Así `i18n.test.ts` puede comprobar que cada `{x}` existe en `details`.
- **Búsqueda del texto de un error:** `errors[code]`; si no existe, `errors.INTERNAL_ERROR`. Un código sin texto **rompe la prueba** `i18n.test.ts`, que compara las claves de `errors` y `warnings` con las de `12 §2`.
- **Búsqueda del texto de un campo inválido:** `fields['<formulario>.<campo>.<regla>']`, luego `fields['<regla>']`, luego `fields.required`.
- **Ningún texto fuera de `es.ts`.** Un lint (`no-literal-string` en JSX) lo vigila en `apps/web/src/features` y `components`.

## 2.1 Formatos

| Qué | Formato | Ejemplo |
|---|---|---|
| Dinero en totales y listas | Pesos sin centavos, miles con coma, `es-MX` | `$1,250` |
| Dinero con centavos | Solo cuando hay centavos reales (precios, costos unitarios, abonos) | `$35.95` |
| Costo por gramo de un filamento (Filamentos y sus diálogos, ronda 4) | Tres decimales + `/g` | `$0.250/g` |
| Gramos | Un decimal máximo + ` g` | `1,234.5 g` |
| Horas | `2 h`, `2 h 30 min` | `7 h 15 min` |
| Porcentaje | Un decimal máximo | `14.6%` |
| Fecha de calendario | Día y mes corto | `31 oct` |
| Fecha relativa | `hoy`, `mañana`, `en N días`, `hace N d`, `Retrasado N d` | `en 3 días` |
| Duración de cola | `ya` (menos de 1 min), `N min`, `H h M min`, `D d H h` (desde 48 h) | `3 d 4 h` |
| Folio | `#N` | `#12` |

Los formatos salen de `Intl` con `es-MX` y MXN; viven en `apps/web/src/lib/format.ts` y se prueban con los ejemplos de esta tabla.

---

## 3. Mensajes de error (`errors`)

Un renglón por código de `12 §2`. Entre llaves, los parámetros de `details`.

### Generales

| Código | Texto |
|---|---|
| `VALIDATION_ERROR` | Revisar los campos marcados. |
| `UNAUTHENTICATED` | *(escritorio)* No se pudo conectar con la aplicación. Cerrarla y volver a abrirla. · *(nube)* La sesión terminó. Iniciar sesión de nuevo. |
| `FORBIDDEN` | Sin permiso para hacer esto. |
| `PLAN_LIMIT` | El plan actual no permite agregar más. |
| `NOT_FOUND` | No se encontró. Puede que ya se haya eliminado. |
| `PAYLOAD_TOO_LARGE` | Los datos son demasiado grandes. |
| `FILE_TOO_LARGE` | El archivo supera {maxMb} MB. |
| `UNSUPPORTED_IMAGE` | No se pudo leer la imagen. Formatos admitidos: JPG, PNG o WebP. |
| `RATE_LIMITED` | Demasiados intentos. Esperar {retryAfterSec} segundos. |
| `INTERNAL_ERROR` | Algo salió mal y no se guardó nada. Intentar de nuevo; si se repite, avisar con este código: {errorId}. |
| `SERVICE_UNAVAILABLE` | La aplicación se está iniciando. Intentar de nuevo en unos segundos. |
| `STORAGE_FULL` | No hay espacio en el disco. Liberar espacio e intentar de nuevo. No se perdió nada de lo anterior. |
| `NETWORK_ERROR` *(solo cliente)* | *(escritorio)* La aplicación no responde. Cerrarla y volver a abrirla. · *(nube)* No hay conexión. Revisar el internet e intentar de nuevo. |
| `RESTORE_CONFLICT` | No se pudo deshacer: ya existe otro registro con ese nombre. |
| `CONFIRMATION_REQUIRED` | Falta confirmar la operación. |

### Piezas y colecciones

| Código | Texto |
|---|---|
| `PRODUCT_IN_ACTIVE_ORDERS` | Esta pieza está en {count} {count\|pedido sin entregar\|pedidos sin entregar} ({folios}). Primero deben entregarse o eliminarse. |
| `PRODUCT_HAS_STOCK` | No se puede eliminar: quedan {onHand} {onHand\|pieza\|piezas} en Existencias. Primero ajustar el conteo a 0. |
| `PRODUCT_HAS_VARIANTS` | Esta pieza tiene {count} {count\|variante\|variantes}. Primero hay que eliminarlas. |
| `STOCK_TRACKING_HAS_STOCK` | Hay {onHand} en existencias: ajústalas a 0 en Existencias antes de desactivarlo. |
| `COLLECTION_EMPTY` | La colección necesita al menos una pieza. |
| `NO_PRODUCTS` | Primero crea una pieza en Productos. |

### Ventas y pedidos

| Código | Texto |
|---|---|
| `LINE_ITEMS_REQUIRED` | Agrega al menos un artículo. |
| `CUSTOMER_REQUIRED` | Falta elegir el cliente del pedido. |
| `INSUFFICIENT_STOCK` | Existencias insuficientes. Reduce la cantidad o convierte la venta en pedido. *(debajo, por cada pieza de `items`:)* {name}: se piden {requested}, hay {free} disponibles. |
| `PAYMENT_EXCEEDS_BALANCE` | El monto no puede ser mayor al saldo ({balanceCents}). |
| `REFUND_EXCEEDS_PAID` | El reembolso no puede ser mayor a lo pagado ({paidCents}). |
| `SALE_ALREADY_RETURNED` | Esta venta ya se devolvió. |
| `ORDER_INVALID_STATE` | El pedido ya no está en ese paso. Se actualizó la pantalla. |
| `ORDER_NOT_ACTIVE` | Este pedido ya está {status\|delivered=entregado\|cancelled=cancelado} y no se puede modificar. |
| `PRINTER_ASSIGNMENT_REQUIRED` | Falta asignar impresora a {count} {count\|artículo\|artículos}. |
| `NO_PRINTERS` | Primero registra una impresora. |

### Taller

| Código | Texto |
|---|---|
| `NO_SPOOL_FOR_FILAMENT` | Primero agrega un rollo de este filamento. |
| `NO_SPOOLS` | Primero agrega un rollo en Filamentos. |
| `SPOOL_INSUFFICIENT` | Ese rollo solo tiene {availableGrams}. |
| `SPOOL_NOT_IN_FILAMENT` | Ese rollo es de otro filamento. |
| `SPOOL_ALREADY_EMPTY` | Este rollo ya está vacío. |
| `WEIGHT_OUT_OF_RANGE` | El peso no cuadra con el rollo. Revisar el peso de la báscula y el del carrete vacío. |
| `REFERENCE_COST_REQUIRED` | Escribir un precio de referencia por kilo para calcular piezas con este filamento. |
| `SUPPLY_NAME_EXISTS` | Ya existe “{name}”. |
| `SUPPLY_IN_USE` | Está en {products} {products\|pieza\|piezas}. Quítalo de ellas primero. |
| `SUPPLY_INSUFFICIENT` | Solo hay {available} disponibles. |
| `SUPPLY_IN_USE` · `usedIn` | No se puede cambiar «Se usa en»: el insumo está en {products} {products\|pieza\|piezas} y en {orders} {orders\|pedido\|pedidos}. |
| `SUPPLY_NOT_FOR_PIECES` | Ese insumo se usa en pedidos, no en piezas. Cambiar «Se usa en» o elegir otro. |
| `SUPPLY_NOT_FOR_ORDERS` | Ese insumo se usa en piezas, no en pedidos. Cambiar «Se usa en» o elegir otro. |
| `SUPPLY_REASON_REQUIRED` | Elegir la razón del ajuste. |
| `ORDER_SUPPLY_INVALID` | Revisar la cantidad del insumo: debe ser mayor que cero. |
| `ORDER_SUPPLY_INVALID` · `duplicate` | Ese insumo ya está en el pedido. |
| `BATCH_INVALID` | Revisar el tiempo y los gramos del laminador: el tiempo debe ser mayor que cero y los gramos no pueden ser negativos. |
| `COUNT_UNCHANGED` | El conteo coincide con el total actual. |
| `PRINTER_HAS_QUEUE` | No se puede eliminar: {name} tiene {jobs} {jobs\|trabajo\|trabajos} en cola. Primero terminarlos o reasignarlos. |
| `PRINT_RUN_LOCKED` · `order_history` | Este registro se creó solo al terminar un pedido. Se conserva como historial. |
| `PRINT_RUN_LOCKED` · `order_delivered` | Este fallo ya cuenta en el costo de un pedido entregado. Se conserva como historial. |
| `PRINT_RUN_NOT_FAILED` | Solo una impresión fallida se puede ligar a un pedido. |
| `CANCEL_LOSS_NOT_APPLICABLE` | Este pedido no gastó filamento: no hay pérdida que registrar. |
| `PRINT_RUN_NEEDS_PIECE_OR_LABEL` | Escribir una pieza o un nombre para la impresión. |
| `QUOTE_NOT_EDITABLE` | Esta cotización ya se aceptó y no se puede cambiar. |
| `QUOTE_ITEM_INVALID` | Revisar los artículos de la cotización. |
| `QUOTE_ALREADY_ACCEPTED` | Esta cotización ya es el pedido #{folio}. |
| `QUOTE_NEEDS_CUSTOMER` | Elegir el cliente para crear el pedido. |
| `QUOTE_ITEM_NOT_PRODUCT` | Guardar este artículo como variante o producto antes de crear el pedido. |
| `RECALC_NOTHING_TO_DO` | No hay diferencias que corregir: todo cuadra con los pedidos. |
| `SPLIT_TOTAL_MISMATCH` | La suma de las partes no coincide con lo que se pagó: {diffCents}. |
| `SUPPLY_ARCHIVED` | Ese insumo se dividió: usar sus partes. |
| `ORDER_NOT_CORRECTABLE` | Un pedido cancelado no se puede corregir. |
| `CORRECTION_INVALID` | Revisar las cantidades y la razón de la corrección. |
| `CORRECTION_NOT_LAST` | Primero hay que deshacer la corrección más reciente que toca lo mismo. |
| `CORRECTION_ALREADY_UNDONE` | Esa corrección ya se deshizo. |
| `PRINT_RUN_LOCKED` · `pieces_unavailable` | Esta impresión sumó {pieces} {pieces\|pieza\|piezas} a Existencias y ya no hay {pieces\|esa pieza disponible\|tantas disponibles}: se vendieron o están apartadas. Primero debe corregirse Existencias. |

### Negocio y datos

| Código | Texto |
|---|---|
| `CUSTOMER_NAME_EXISTS` | Ya existe un cliente llamado “{name}”. Cambiar el nombre o editar el cliente existente. |
| `CUSTOMER_HAS_HISTORY` | Ese cliente tiene pedidos o ventas y no se puede eliminar. |
| `CHANNEL_NAME_EXISTS` | Ya existe un canal llamado “{name}”. |
| `CHANNEL_IN_USE` | “{name}” tiene {sales} {sales\|venta\|ventas} y {orders} {orders\|pedido\|pedidos}. No se puede quitar; se puede renombrar. |
| `LAST_CHANNEL` | Debe quedar al menos un canal de venta. |
| `IMPORT_INVALID_FILE` | No se pudo leer la copia. *(si hay `reason`, debajo en gris:)* {reason}. No se cambió ningún dato. |
| `IMPORT_UNSUPPORTED_VERSION` | Esta copia es de una versión que esta aplicación no entiende ({found}). Actualizar la aplicación e intentar de nuevo. |
| `OPTION_REQUIRED` | Falta elegir {group}. |
| `OPTION_OUT_OF_STOCK` | Solo hay {available} de «{option}». |
| `PARTS_NOT_WAITING` | Solo hay {waiting} esperando. |
| `OPTION_PICK_COUNT` | En {group} se eligen {pickCount}; van {picked}. |
| `OPTION_NO_REPEAT` | «{option}» no se puede repetir en {group}. |
| `PRODUCT_USED_AS_OPTION` | {name} va como opción en {usedIn}. Primero hay que quitarla de ahí. |

### Pantallas de falla (`screens.fatal`)

Se muestran cuando la aplicación completa no puede seguir (`15 §5`). Cada una con sus botones.

| Clave | Título y texto | Botones |
|---|---|---|
| `fatal.serverDown` | La aplicación no responde. Cerrarla y volver a abrirla. | Reintentar |
| `fatal.migrationFailed` | No se pudo actualizar los datos. Se restauró la copia anterior; los datos están intactos. | Abrir de nuevo · Mostrar archivo de registro |
| `fatal.dataFileUnreadable` | No se pudo abrir el archivo de datos. | Restaurar la copia más reciente · Elegir otra copia |
| `fatal.screenCrashed` | Esta pantalla no se pudo mostrar. *(debajo, en gris:)* Código: {errorId} | Volver al Inicio |
| `fatal.loadFailed` | No se pudieron cargar los datos de esta pantalla. No se cambió ningún dato. *(si hay `errorId`, debajo en gris:)* Código: {errorId} | Reintentar |
| `fatal.offline` *(nube)* | Sin conexión. Lo escrito sigue aquí; se puede guardar cuando vuelva. | — |
| `fatal.slow` | Tarda más de lo normal. | Reintentar |
| `fatal.importing` | Importando… No cerrar la aplicación. | — |

## 4. Avisos (`warnings`): la operación sí se hizo

| Código | Texto |
|---|---|
| `STOCK_SHORT` | Faltaron {missing} {missing\|pieza\|piezas} en existencias; esas se imprimen. |
| `BATCH_DISCARDED` | Las piezas por imprimir de {name} cambiaron de {from} a {to}: se quitaron el tiempo y los gramos del laminador. |
| `FILAMENT_SHORTFALL` | Faltaron {missingGrams} de {name}; se descontó lo que había. |
| `ORDER_WAITING_OTHER_PRINTERS` | Trabajo terminado. El pedido #{orderNumber} aún tiene trabajos en {printerNames}. |
| `PRODUCTS_MISSING` | Algunas piezas ya no existen en el catálogo y no se cargaron. |
| `FILAMENT_NOT_RETURNED` | El filamento descontado no se devuelve (registro anterior); se puede ajustar en Filamentos. |

Un aviso se muestra **junto** al mensaje de éxito de la operación, en el mismo aviso emergente, separado por un espacio.

**Cómo se llenan los parámetros** (igual que `INSUFFICIENT_STOCK` en §3):
- Los parámetros salen de `details` del código en `12 §2`; el servidor manda números y la interfaz los formatea por su sufijo (§2): `{missingGrams}` → `535 g`.
- Si `details` trae una lista de objetos (`items[]`), el texto se escribe **una vez por elemento** y los campos del elemento son los parámetros.
- Si trae una lista de textos (`printerNames[]`), se une con `Intl.ListFormat('es-MX')`: “Impresora 1 y Impresora 2”.

---

## 5. Avisos emergentes de éxito (`toast`)

Los que traen **Deshacer** (`undo: true`) llaman a `restore<Entidad>` (`12`). Entre llaves, parámetros.

### Piezas y colecciones
| Clave | Texto | Deshacer |
|---|---|---|
| `product.saved` | Guardado en el catálogo | |
| `product.variantSaved` | Variante guardada en el catálogo | |
| `product.deleted` | Pieza eliminada. | ✓ |
| `collection.saved` | Colección guardada | |
| `collection.deleted` | Colección eliminada. Las piezas siguen en el catálogo y las ventas anteriores se conservan. | ✓ |
| `builder.split` | Colección separada en piezas. El precio del set se repartió entre ellas; se pueden quitar o cambiar. | |
| `builder.toOrder` | Convertido en pedido: lo disponible en existencias se aparta y el resto se imprime. Falta elegir cliente y fecha de entrega. | |
| `product.photoTooBig` | → usa `FILE_TOO_LARGE` con 12 MB | |

### Ventas
| Clave | Texto | Deshacer |
|---|---|---|
| `sale.created` | Venta registrada. {count} {count\|pieza salió\|piezas salieron} de Existencias. | |
| `sale.updated` | Venta actualizada. | |
| `sale.deleted` | Venta eliminada. | ✓ |
| `sale.paymentRemoved` | Pago quitado de la venta. | |
| `sale.returned` | Venta devuelta. *(si repone:)* {count} {count\|pieza regresó\|piezas regresaron} a Existencias. |  |

### Pedidos
| Clave | Texto | Deshacer |
|---|---|---|
| `order.created` | Pedido #{folio} creado. Está en Pendientes. *(si aceptado con existencias:)* Se apartaron {count} {count\|pieza\|piezas} de existencias. | |
| `order.updated` | Pedido #{folio} actualizado | |
| `order.accepted` | Pedido #{folio} aceptado. | |
| `order.readyFromStock` | Pedido #{folio} listo para entregar: todo salió de existencias. | |
| `order.ready` | Pedido #{folio} listo para entregar. Impresoras disponibles. | |
| `order.delivered` | Pedido #{folio} entregado. La venta se registró sola. | |
| `order.cancelled` | Pedido #{folio} cancelado. |  |
| `order.deleted` | Pedido #{folio} eliminado. | ✓ |
| `order.restored` | Pedido #{folio} restaurado. | |
| `order.paymentRecorded` | Pago registrado | |
| `order.paymentRemoved` | Pago de {amount} quitado. Saldo del pedido: {balance}. | |
| `order.printersUpdated` | Impresoras actualizadas | |

### Filamentos, insumos, impresoras y producción
| Clave | Texto | Deshacer |
|---|---|---|
| `spool.added` | Rollo {number} agregado a {filament}. Disponible: {available}. *(ronda 4: con su número, para rotular el contenedor)* | |
| `spool.addedMany` | Rollos {numbers} agregados a {filament}. Disponible: {available}. | |
| `spool.deleted` | Rollo eliminado *(si tenía movimientos:)* junto con sus {count} {count\|movimiento\|movimientos}. | ✓ |
| `spool.movementRecorded` | Movimiento registrado | |
| `supply.saved` | Insumo guardado | |
| `supply.deleted` | Insumo eliminado | ✓ |
| `supply.purchaseRecorded` | Compra registrada | |
| `supply.movementRecorded` | Movimiento guardado | |
| `supplier.deleted` | Proveedor eliminado. Los insumos que tenía quedaron sin proveedor. | ✓ |
| `printer.saved` | Impresora guardada | |
| `printer.deleted` | Impresora “{name}” eliminada. | ✓ |
| `maintenance.saved` | Tarea guardada | |
| `maintenance.removed` | Tarea quitada | |
| `maintenance.done` | Mantenimiento registrado | |
| `printRun.recorded` | Impresión registrada. Se descontaron {grams}. | |
| `printRun.testRecorded` | Prueba registrada. Se descontaron {grams}. | |

*{grams} de `printRun.recorded` / `printRun.testRecorded` y de «Se descontaron {grams} de filamento.» al poner un pedido en producción = lo que bajan los rollos: **con la purga y sin lo que faltó** (`FILAMENT_SHORTFALL`). Una pieza de 50 g con 5 % de purga: «Se descontaron 52.5 g» (caso 1.5a de `04`). (Ronda 4 · D.)*
| `printRun.deleted` | Registro eliminado. *(si devolvió filamento:)* Se devolvieron {grams} al inventario de filamento. *(si quitó piezas:)* Se quitaron {count} {count\|pieza\|piezas} de Existencias. | |
| `stock.trackingEnabled` | {name} ahora lleva existencias | |
| `stock.summary` | Existencias de {name}: total {physical}. | |
| `stock.allTracked` | Todas las piezas ya llevan existencias. | |

### Clientes, gastos, canales y datos
| Clave | Texto | Deshacer |
|---|---|---|
| `customer.saved` | Cliente guardado | |
| `customer.deleted` | Cliente “{name}” eliminado. | ✓ |
| `customer.logoRemoved` | Imagen quitada | |
| `expense.saved` | Gasto guardado | |
| `expense.deleted` | Gasto eliminado | ✓ |
| `channel.renamed` | Canal renombrado. *(si cambió registros:)* Se actualizaron {count} {count\|registro\|registros}. | |
| `channel.removed` | Canal “{name}” quitado. | |
| `data.exported` | Copia lista. Quedó guardada en la carpeta elegida. *(adaptado: el mockup mandaba a "Copiar respaldo")* | |
| `data.restored` | Copia restaurada. | |
| `data.cleared` | Datos vaciados. Agregar rollos e impresoras para comenzar. | |
| `csv.ready` | {entity}: archivo listo para abrir en Excel. | |
| `copy.done` | {what} copiado. *(ej.: "Ficha copiada.", "Compras copiado. Pégalo en Excel.")* | |
| `copy.failed` | No se pudo copiar. Selecciona el texto y cópialo. | |
| `print.hint` | En la ventana de impresión, elegir “Guardar como PDF”. | |
| `undo.done` | Cambio deshecho. | |
| `screens.backup.backupMade` *(fase 4)* | Copia automática guardada. | |

**Resumen de una restauración** (fase 4, `es.screens.backup`): "Copia restaurada", "Quedó así:", filas por tabla, "Sin diferencias: los totales coinciden con la copia." o la lista "Diferencias con la copia" (rollos, existencias, ventas, ganancia, por cobrar: "{x} en la copia, {y} aquí"), notas (canal creado, cliente "Sin nombre", imagen no importada) y "Antes se guardó una copia de lo que había ({date}); está en Copias automáticas." Durante la importación: "Importando… No cerrar la aplicación."

**Fuera del producto** (solo existían por ser maqueta): "Datos de ejemplo restaurados", "No se pudieron actualizar los datos anteriores…", "Copiar respaldo como texto" y "Restaurar pegando texto". La carga de ejemplo es solo de desarrollo (`06 §15`).

---

## 6. Mensajes de campos (`fields`)

Salen de `VALIDATION_ERROR.details.fields[]` (`path` + `rule`). Aparecen **debajo del campo** y también se enfoca el primero inválido. En Registrar impresión, que no marca campos, el aviso dice cuál está mal (`printRun.*`).

### Reglas generales (último recurso)
| Regla | Texto |
|---|---|
| `required` | Falta este dato. |
| `too_long` | Es demasiado largo (máximo {max} caracteres). |
| `too_small` | Debe ser al menos {min}. |
| `too_big` | Debe ser como máximo {max}. |
| `not_integer` | Debe ser un número entero. |
| `invalid_format` | El formato no es válido. |
| `invalid_date` | La fecha no es válida. |
| `invalid_email` | El correo no es válido. |

### Específicos del mockup
| Clave | Texto |
|---|---|
| `product.name.required` | Ponle un nombre a la pieza. |
| `product.price.required` | Escribe el precio de venta. |
| `collection.name.required` | Ponle un nombre a la colección. |
| `sale.on.required` | Falta la fecha de la venta. |
| `salePayment.amount.required` | Falta el monto del abono. |
| `orderPayment.amount.required` | Falta el monto del pago. |
| `spool.filament.required` | Elige el material y el color del rollo. |
| `spool.cost.required` | Falta el costo del rollo. *(con «Sin costo» no se pide)* |
| `spool.quantity.range` | La cantidad va de 1 a 20 rollos. |
| `settings.costAvgPurchases.range` | Las compras para el promedio van de 1 a 10. |
| `spool.reference.required` | Falta el precio de referencia por kilo. |
| `spoolMovement.grams.required` | Falta la cantidad en gramos. |
| `printRun.text.required` | Falta describir la prueba. |
| `printRun.text.too_long` | La descripción es demasiado larga (máximo {max} caracteres). |
| `printRun.hours.too_big` | El tiempo debe ser de {max} horas como máximo. |
| `printRun.qty.too_big` | La cantidad debe ser de {max} piezas como máximo. |
| `printRun.filaments.too_big` | Los gramos de un filamento deben ser {max} como máximo. |
| `printRun.filaments.invalid_format` | Los gramos van con un decimal como máximo. |
| `customer.name.required` | Falta el nombre del cliente. |
| `channel.name.required` | Falta el nombre del canal. |
| `expense.concept.required` | Falta el concepto del gasto. |
| `expense.amount.required` | Escribe el monto del gasto. |
| `expense.endsOn.before_start` | La fecha final no puede ser anterior al inicio. |
| `supply.name.required` | Falta el nombre del insumo. |
| `supplyPurchase.qty.required` | Escribe la cantidad comprada. |
| `supplyMovement.value.required` | Escribe la cantidad. |
| `maintenance.task.required` | Falta el nombre de la tarea. |
| `supplier.name.required` | Falta el nombre del proveedor. |

---

## 7. Confirmación en dos toques (`confirm`)

Las acciones destructivas **no abren un cuadro de confirmación**: el botón cambia de texto y hay que tocarlo otra vez. Si la persona toca en otra parte o cierra el diálogo, el botón vuelve a su texto.

| Clave | Texto del botón en el segundo toque | Se usa en |
|---|---|---|
| `confirm.tapAgainDelete` | Toca de nuevo para eliminar | Rollo, registro de producción, impresora, pieza, colección, cliente, pedido, venta |
| `confirm.removeQuestion` | ¿Quitar? | Pago, tarea de mantenimiento, canal |
| `confirm.deleteQuestion` | ¿Eliminar? | Gasto, insumo |
| `confirm.tapAgainClear` | Toca de nuevo para borrar todo | Vaciar el negocio |

Después de eliminar, el aviso trae **Deshacer** (§5). Solo `importWorkspace` y `clearWorkspace` exigen `confirm: true` al servidor (`12 §10`).

---

## 8. Estados, etiquetas y catálogos fijos

| Dónde | Valor interno → texto |
|---|---|
| Estado del pedido | `quoted` Cotizado · `accepted` Aceptado · `in_production` En producción · `ready` Listo · `delivered` Entregado · `cancelled` Cancelado |
| Botón del siguiente paso | `quoted` Cliente aceptó · `accepted` Poner en producción (o **Marcar listo** si no hay nada que imprimir) · `in_production` Marcar listo · `ready` Entregar y cobrar |
| Columnas del Tablero | Pendientes (cotizados y aceptados) · En producción · Listos para entregar · Entregados |
| Filtros de la Lista de pedidos | Todos · Pendientes · En producción · Listos · Entregados · Cancelados |
| Motivo de un registro de producción | `stock` Para existencias · `test` Prueba de material · `order` Pedido |
| Estado de filamento | `no_spools` Sin rollos · `out` Agotado · `ending` Crítico · `low` Stock bajo · `new` Nuevo · `ok` Normal |
| Estado de rollo | `empty` Vacío · `new` Nuevo · `in_use` En uso |
| Estado de insumo | `out` Agotado · `low` Stock bajo · `ok` Normal |
| Estado de una pieza en Existencias | `out` Agotado · `all_reserved` Apartado · `few` Stock bajo · `ok` Disponible |
| Estado de mantenimiento | `ok` Al día · `soon` Próximo · `due` Vencido |
| Etiquetas de precio de una pieza | Regalo · Coleccionable · Personalizado · Edición limitada · Negocio |
| Tipos de cliente (iniciales) | Restaurante · Empresa · Persona · Otro |
| Categorías de gasto (iniciales) | Renta o espacio · Servicios · Mantenimiento y refacciones · Herramientas · Publicidad · Envíos · Sueldo propio · **Compra de filamento · Compra de insumos · Compra de equipo** (marcadas como compra de material, ronda 9 · fase E) · Otros |

Color de la etiqueta de estado (ronda 3, `ronda-3.md §2`): rojo = Agotado, Crítico, Vencido, Fallida · ámbar = Stock bajo, Próximo · gris = Nuevo, Apartado, Vacío, Sin rollos · verde = Normal, Disponible, En uso, Al día, Correcta. Siempre con texto; el color solo refuerza.
| Periodos de Reportes | 7 días · 30 días · 90 días · Todo |
| Modo de precio | Precio libre · Costo + margen |
| Vista de Productos | Fichas · Lista |
| Vista de Pedidos | Tablero · Lista · Calendario |

---

## 9. Rótulos de acciones

Texto del botón de cada acción del mockup, para que `es.ts` use los mismos. (El mapa acción → caso de uso está en `06 §16`.)

| Acción | Texto | Acción | Texto |
|---|---|---|---|
| `venta-new` | Registrar venta | `ped-new` | Nuevo pedido |
| `nueva-pieza` | Nueva pieza | `nueva-coleccion` | Nueva colección |
| `save-var` | Guardar como variante nueva | `del-prod` | Eliminar pieza |
| `del-col` | Eliminar colección | `cancel-edit` / `cancel-col` / `b-cancel` | Descartar |
| `cotizar` | Cotizar a cliente | `ficha-copy` | Copiar ficha |
| `foto-quitar` | Quitar | `b-to-ped` | Convertir en pedido |
| `b-sep` | Separar en piezas | `b-lista` | Usar lista |
| `venta-abono` | Registrar abono | `venta-devolver` | Devolver venta |
| `venta-edit` | Editar datos | `venta-del` | Eliminar venta |
| `ped-pago` | Registrar pago | `ped-asignar` | Asignar / Cambiar impresoras |
| `ped-cancelar` | Cancelar pedido | `ped-del` | Eliminar pedido |
| `ped-lista` | Ver los {n} entregados | `ped-edit` | Elegir cliente / Editar |
| `rollo-new` | Agregar rollo | `rollo-edit` | Editar |
| `rollo-del` | Eliminar este rollo | `mov-new` | Registrar movimiento |
| `ins-new` | Nuevo insumo | `ins-compra` | Registrar compra |
| `ins-uso` | Usar o ajustar | `ins-del` | Eliminar insumo |
| `imp-new` | Agregar impresora | `imp-edit` | Editar costos |
| `imp-fin` | Terminó este trabajo | `imp-del` | Eliminar impresora |
| `mant-new` | Agregar tarea | `mant-hecho` | Hecho |
| `mant-del` | Quitar tarea | `print-new` | Registrar placa (antes «Registrar impresión», ronda 10 · C) |
| `prod-del` | Eliminar registro | `ex-on` | Llevar existencias de esta pieza / de otra pieza |
| `ex-ajuste` | Ajustar | `cli-new` | Nuevo cliente |
| `cli-edit` | Editar cliente | `cli-ped` | Nuevo pedido |
| `cli-venta` | Registrar venta | `cli-copy` | Copiar |
| `cli-del` | Eliminar cliente | `cl-logo-quitar` | Quitar imagen |
| `gasto-new` | Nuevo gasto | `gasto-del` | Eliminar gasto |
| `prov-new` | Nuevo proveedor | `prov-del` | Eliminar proveedor |
| `canal-add` | Agregar canal | `canal-del` | Quitar |
| `bak-dl` | Descargar copia | `auto-rest` | Restaurar |
| `demo-reset` | *(solo desarrollo)* Volver a los datos de ejemplo | `doc-print` | Guardar como PDF |
| `exp-copy` | Copiar tabla | `buscar` | Buscar ⌘K |

---

## 9.1 Textos de la ronda 2

Los textos nuevos de variantes agrupadas, Existencias (lista y fichas), Inicio (atención por prioridad) y la barra lateral neutra están en `mejoras/ronda-2.md §9` (claves de `es.ts` incluidas). Los demás textos de esas pantallas no cambian.

## 9.2 Textos de la ronda 2 · fase D (menos clics)

| Clave | Texto | Dónde |
|---|---|---|
| `common.picker.search` | Buscar | Nombre del campo de búsqueda del selector con búsqueda (`06 §1`), seguido del nombre del campo |
| `common.picker.placeholder` | Escribir para buscar… | Campo de búsqueda del selector |
| `common.picker.none` | Sin resultados. | Selector, cuando nada coincide con lo escrito |
| `screens.calculator.usedInPiece` | En esta pieza | Grupo de la lista de filamentos: los que ya usa la pieza |
| `screens.calculator.otherFilaments` | Los demás | Grupo de la lista de filamentos: el resto |
| `screens.stock.sellOne` | Vender {name} | Nombre accesible del botón “Vender” de cada fila o ficha de Existencias |
| `screens.sales.owesPay` | {owes}: registrar abono | Nombre accesible del chip “Saldo $X” de la lista de Ventas, que abre el abono |
| `screens.builder.newCustomerLink`, `screens.sales.newCustomerLink` | Nuevo cliente | Enlace bajo el selector de cliente de Armar venta o pedido y de Editar datos de la venta |

---

## 10. Cómo se prueba

- `i18n.test.ts`: cada código de `12 §2` tiene entrada en `errors` y en `warnings`; ninguna clave de `toast`, `errors` o `fields` está vacía; todo parámetro `{x}` del texto existe en `details` (también el primero de cada plural y de cada elección); ningún texto escribe a mano la unidad de un parámetro `…Cents`, `…Grams`, `…Hours` o `…Pct`.
- `format.test.ts`: los ejemplos de §2.1.
- `t.test.ts`: las tres formas (`{nombre}`, plural y elección), formato por sufijo y parámetros faltantes (no deben imprimir `{x}` en pantalla: se cae a un texto genérico y se registra).
- Lint de textos literales en JSX (§2).
- Revisión visual (modo autónomo, paso 4): cada pantalla se compara con `reference/mockup-textos.md`.

## 9.4 Textos de la ronda 4 (`mejoras/ronda-4.md`)

Los cuatro códigos nuevos de `12 §2` están en §3 › Taller (`SPOOL_NOT_IN_FILAMENT`, `SPOOL_ALREADY_EMPTY`, `WEIGHT_OUT_OF_RANGE`, `REFERENCE_COST_REQUIRED`). `WEIGHT_OUT_OF_RANGE` trae `maxGrams` en `details` para que la pantalla de Pesar diga hasta cuánto puede quedar; el texto del error no lo usa.

| Dónde | Texto | Notas |
|---|---|---|
| Nota del movimiento de `finishSpool` (la escribe el servidor, como «Purga: …») | Rollo terminado | Se ve en Movimientos del rollo |
| Pieza (calculadora), filamento con `costSource = none` (fase C) | Sin costo de referencia para {filamento} | Aviso junto al costo de la pieza |

**Textos de pantalla de la ronda 4** (claves de `es.ts`; salen de las maquetas de `reference/ronda-4/` y de `mejoras/ronda-4.md §5`, con la regla de §1: sin segunda persona). Revisados en la fase D.

| Clave | Texto | Dónde |
|---|---|---|
| `screens.spools.number` | #{number} | Compartidos (número, costo por gramo y de dónde sale) |
| `screens.spools.perGram` | {amount}/g | Compartidos (número, costo por gramo y de dónde sale) |
| `screens.spools.noCost` | Sin costo | Compartidos (número, costo por gramo y de dónde sale) |
| `screens.spools.beforeAfter` | {before} → {after} | Compartidos (número, costo por gramo y de dónde sale) |
| `screens.spools.source.purchases` | promedio de {numbers} | Compartidos (número, costo por gramo y de dónde sale) |
| `screens.spools.source.material` | promedio de {material} | Compartidos (número, costo por gramo y de dónde sale) |
| `screens.spools.source.reference` | precio de referencia | Compartidos (número, costo por gramo y de dónde sale) |
| `screens.spools.source.none` | sin costo de referencia | Compartidos (número, costo por gramo y de dónde sale) |
| `screens.spools.sourceLong.purchases` | Promedio de {count\|la última compra con costo\|las últimas compras con costo}: {numbers}. Los rollos sin costo no cuentan. | Compartidos (número, costo por gramo y de dónde sale) |
| `screens.spools.sourceLong.material` | Sin compras con costo de este color: promedio de las compras de {material} ({numbers}). | Compartidos (número, costo por gramo y de dónde sale) |
| `screens.spools.sourceLong.reference` | Sin compras con costo: precio de referencia de {price} por kilo. | Compartidos (número, costo por gramo y de dónde sale) |
| `screens.spools.sourceLong.none` | Sin costo de referencia para {filament}. | Compartidos (número, costo por gramo y de dónde sale) |
| `screens.spools.sourceAria` | De dónde sale el costo por gramo | Compartidos (número, costo por gramo y de dónde sale) |
| `screens.spools.info` | i | Compartidos (número, costo por gramo y de dónde sale) |
| `screens.spoolUse.spool` | Rollo | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.spoolOf` | Rollo de {name} | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.suggested` | Sugerido | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.suggestedOpen` | Sugerido · abierto | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.from` | `{before} → ` | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.split` | Repartir entre dos rollos | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.oneSpool` | Usar un solo rollo | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.noSpools` | Sin rollos con material: se avisa el faltante. | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.need` | {pieceGrams} + {purgePct} de purga = {needGrams} | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.plusPurge` | + {purgePct} de purga = {needGrams} | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.spent` | se gastan {consumptionGrams} de la pieza y {purgeGrams} de purga | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.restFrom` | Lo que falta ({takenGrams}) sale del {number}: {before} → {after}. | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.missing` | Faltan {missingGrams}: se avisa como faltante. | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.total` | {name}: {beforeGrams} → {afterGrams}. El costo de la pieza no cambia con el rollo: {perGram}. | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.option` | {number} · {brand} · {leftGrams} | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.firstSpool` | Empezar con | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.fromIt` | Gramos de ese rollo | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.thenSpool` | Sigue con | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.theRest` | y lo que falte, de este. | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.ends` | se termina | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.continues` | sigue con este | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.startsHere` | empieza con este | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.startWith` | Empezar con el rollo | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.endsThen` | Al terminarse el {ended} sigue el {next}. | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.filamentAfter` | {name}: {beforeGrams} → {afterGrams}. | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.allItems` | Es el reparto de todos los artículos con este filamento. | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.spoolUse.take` | −{takenGrams} | Registrar impresión y Poner en producción (qué rollo se usa) |
| `screens.filaments.valueSub` | lo que costó cada rollo | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.lowOrCritical` | Stock bajo o crítico | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.noCostSpools` | Rollos sin costo | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.noCostSub` | no entran al promedio | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.availableSub` | disponibles | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.emptyHidden` | {count} {count\|rollo vacío oculto\|rollos vacíos ocultos} | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.hideEmpty` | Ocultar los rollos vacíos | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.spoolLeft` | {leftGrams} de {totalGrams} | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.spoolAria` | Rollo {number} de {name} | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.spoolMenu` | Opciones del rollo {number} | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.menuDots` | ··· | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.weigh` | Pesar | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.finish` | Terminar rollo | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.spoolKind` | Rollo | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.spoolTitle` | {name} · {brand} | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.left` | Quedan | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.ofSpool` | Del rollo | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.cost` | Costo | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.spoolBought` | compra del {date} | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.noCostNote` | Sin costo: no entra al promedio. Para calcular piezas, {name} usa {perGram} ({source}). | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.costNote` | Para calcular piezas, {name} usa {perGram} ({source}), no el precio de un solo rollo. | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.weighTitle` | Pesar en báscula | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.scale` | Peso en la báscula | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.tare` | Carrete vacío | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.tareOf` | Carrete vacío ({brand}) | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.weighSame` | sin cambio | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.weighAdjust` | ajuste de {adjustmentGrams} | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.weighAsk` | escribir el peso de la báscula | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.weighMax` | El peso no cuadra con el rollo: puede quedar de 0 a {maxGrams}. | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.saveWeight` | Guardar peso | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.finishHint` | Terminar rollo registra lo que quede como merma y lo pasa a Vacío. | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.weighed` | Peso guardado: quedan {leftGrams}. | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.weighedAdjust` | Peso guardado: quedan {leftGrams} (ajuste de {adjustmentGrams}). | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.finishTitle` | Terminar rollo {number} | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.finishText` | Lo que queda ({leftGrams}) se registra como merma y el rollo pasa a Vacío. {name} queda con {afterGrams}. | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.finished` | Rollo {number} terminado. | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.filaments.noSpoolMovements` | Sin movimientos. | Filamentos (lista, franja, cajón del rollo, Pesar, Terminar rollo) |
| `screens.order.deductHint` | Resta {grams} de los rollos, empezando por el rollo elegido de cada filamento. Al terminar, las impresiones se registran solas en Producción. | Poner en producción *(cambia)* |
| `screens.settings.avgPurchases` | Compras para el promedio del filamento | Ajustes › Costos del taller |
| `screens.settings.avgPurchasesUnit` | compras | Ajustes › Costos del taller |
| `screens.settings.avgPurchasesHint` | De 1 a 10: el costo por gramo es el promedio de las últimas compras con costo | Ajustes › Costos del taller |
| `screens.spoolDialog.titleEditNumber` | Editar rollo {number} | Agregar rollo / Editar rollo |
| `screens.spoolDialog.submitOne` | Agregar rollo {number} | Agregar rollo / Editar rollo |
| `screens.spoolDialog.submitMany` | Agregar {count} rollos | Agregar rollo / Editar rollo |
| `screens.spoolDialog.exists` | {name} ya existe: el rollo se agrega como uno nuevo, no se suma a los que ya hay. | Agregar rollo / Editar rollo |
| `screens.spoolDialog.existsMany` | {name} ya existe: los rollos se agregan como nuevos, no se suman a los que ya hay. | Agregar rollo / Editar rollo |
| `screens.spoolDialog.weightPerSpool` | Gramos por rollo | Agregar rollo / Editar rollo |
| `screens.spoolDialog.quantity` | Cantidad | Agregar rollo / Editar rollo |
| `screens.spoolDialog.spoolsUnit` | rollos | Agregar rollo / Editar rollo |
| `screens.spoolDialog.date` | Fecha | Agregar rollo / Editar rollo *(cambia)* |
| `screens.spoolDialog.pricePerSpool` | Precio por rollo | Agregar rollo / Editar rollo |
| `screens.spoolDialog.orderShipping` | Envío del pedido | Agregar rollo / Editar rollo |
| `screens.spoolDialog.shippingSplitHint` | Se reparte entre los rollos. | Agregar rollo / Editar rollo |
| `screens.spoolDialog.supplier` | Proveedor | Agregar rollo / Editar rollo |
| `screens.spoolDialog.noSupplier` | Sin proveedor | Agregar rollo / Editar rollo |
| `screens.spoolDialog.noCost` | Sin costo (regalo o incluido con la impresora) | Agregar rollo / Editar rollo |
| `screens.spoolDialog.referencePerKg` | Precio de referencia por kilo | Agregar rollo / Editar rollo |
| `screens.spoolDialog.thisFilament` | este filamento | Agregar rollo / Editar rollo |
| `screens.spoolDialog.referenceHint` | No hay compras con costo de {name} ni de su material: con este precio se calculan sus piezas. | Agregar rollo / Editar rollo |
| `screens.spoolDialog.result` | Resultado | Agregar rollo / Editar rollo |
| `screens.spoolDialog.resultOne` | Rollo nuevo de {name} · {brand} · {perSpool} · {price} | Agregar rollo / Editar rollo |
| `screens.spoolDialog.resultMany` | {count} rollos nuevos de {name} · {brand} · {perSpool} cada uno · {price} | Agregar rollo / Editar rollo |
| `screens.spoolDialog.eachPrice` | {price} cada uno | Agregar rollo / Editar rollo |
| `screens.spoolDialog.resultEdit` | Rollo de {name} · {brand} · {perSpool} · {price} | Agregar rollo / Editar rollo |
| `screens.spoolDialog.chipNoCost` | {leftGrams} · sin costo | Agregar rollo / Editar rollo |
| `screens.spoolDialog.costForPieces` | Costo para piezas | Agregar rollo / Editar rollo |
| `screens.spoolDialog.arrow` | ` → ` | Agregar rollo / Editar rollo |
| `screens.spoolDialog.notCounted` | ; {count\|el\|los} {numbers} no {count\|cuenta\|cuentan} | Agregar rollo / Editar rollo |
| `screens.production.gramsHint` | Se descuentan del rollo elegido; si no alcanza, sigue con los demás. Los gramos son editables si el consumo fue distinto. | Registrar impresión *(cambia)* |

## 9.5 Textos de la ronda 5 (`mejoras/ronda-5.md §5`)

Textos nuevos de pantalla de la fase C (`es.ts › screens.builder.batch`, `screens.builder.supplies`, `screens.order`, `screens.supplies`, `screens.expenses`). Los errores y avisos (`BATCH_INVALID`, `BATCH_DISCARDED`, `ORDER_SUPPLY_INVALID`, `SUPPLY_NOT_FOR_PIECES`, `SUPPLY_NOT_FOR_ORDERS`, `SUPPLY_REASON_REQUIRED`) están en §3 y §4. Los porcentajes llevan su signo dentro del parámetro (`{pct}`), sin otro % en la plantilla.

| Clave | Texto |
|---|---|
| `title` | Impresión de {count} {count\|pieza\|piezas} |
| `put` | Poner los del laminador |
| `pieceOnly` | Con el tiempo y los gramos de la pieza. |
| `withPiece` | Con la pieza |
| `fromSlicer` | Del laminador |
| `fromSlicerSum` | Del laminador: {sum} |
| `fromSlicerMeta` | Impresión de {count} {count\|pieza\|piezas}; con la pieza serían {sum}. |
| `change` | Cambiar |
| `usePiece` | Usar los de la pieza |
| `allPieces` | Las {count} piezas |
| `onePiece` | La pieza |
| `eachPiece` | Cada pieza |
| `time` | Tiempo |
| `timeMaterial` | Tiempo y material |
| `filament` | Filamento (con purga) |
| `power` | Luz |
| `machine` | Máquina |
| `extras` | Extras e insumos |
| `failures` | Reserva por fallos ({pct}) |
| `costPer` | Costo por pieza |
| `purgeNote` | A estos gramos se les suma el {pct} de purga, igual que a los de la pieza. |
| `concept` | Concepto |
| `hours` | h |
| `minutes` | min |
| `grams` | g |
| `hoursAria` | Horas del laminador |
| `minutesAria` | Minutos del laminador |
| `gramsAria` | Gramos de {name} del laminador |
| `zeroTime` | El tiempo debe ser mayor que cero: mientras tanto se calcula con el de la pieza. |
| `tag` | {time} y {grams} del laminador |
| `material` | {piece}: tiempo y gramos del laminador. |
| `perPiece` | {time} · {grams} |
| `set` | Impresión de {name} |
| `title` | Insumos del pedido |
| `intro` | Lo que se gasta en todo el pedido y no en una pieza: cola, empaque, etiquetas. El costo se suma entero al pedido y se descuenta de Insumos. |
| `perUnit` | {cost} por {unit} · hay {have} · quedan {left} |
| `perUnitShort` | {cost} por {unit} · hay {have} · faltan {missing} |
| `qty` | Cantidad |
| `qtyAria` | Cantidad de {name} |
| `add` | Agregar otro insumo |
| `addFirst` | Agregar insumo |
| `choose` | Elegir insumo |
| `none` | Este pedido no lleva insumos propios. |
| `noneAvailable` | No hay insumos de uso Pedidos. Crear uno en Insumos con «Se usa en: Pedidos». |
| `remove` | Quitar insumo |
| `includes` | Incluye insumos del pedido: {amount} |
| `invalid` | Revisar la cantidad del insumo: debe ser mayor que cero. |
| `summary` | {count} {count\|insumo\|insumos} · Valor en inventario: {value} · Por reponer: {low}. |
| `filterAria` | Filtrar por estado |
| `all` | Todos |
| `noMatch` | No hay insumos con ese estado. |
| `colUsedIn` | Se usa en |
| `usedInPiece` | Piezas |
| `usedInOrder` | Pedidos |
| `usedInLabel` | Se usa en |
| `usedInPieceHelp` | Se agrega a la pieza con una cantidad por pieza y se descuenta al imprimir. Argollas, imanes, bolsas. |
| `usedInOrderHelp` | Se gasta por pedido, en unidades enteras, y se descuenta al marcar el pedido listo. Cola, cinta, cajas de envío. |
| `usedInHint` | Un insumo de Pedidos no aparece al armar una pieza, y uno de Piezas no aparece en «Insumos del pedido». Se puede cambiar mientras ninguna pieza ni pedido lo use. |
| `footNote` | Renta, servicios, herramientas que duran y mantenimiento (aceite, lubricante, boquillas) no son insumos: van en Gastos. |
| `noOrdersUse` | Se agrega a cada pedido desde «Insumos del pedido». |
| `adjust` | Ajustar existencias |
| `adjustTitle` | Ajustar existencias |
| `adjustSub` | {name} · en el sistema: {qty} {unit} |
| `howMany` | Cuántos hay ahora |
| `diffLess` | Faltan {n} {unit}: la existencia queda en {to}. |
| `diffMore` | Sobran {n} {unit}: la existencia queda en {to}. |
| `diffZero` | No hay diferencia: no se registra ningún ajuste. |
| `reasonField` | Razón |
| `noteOptional` | Nota (opcional) |
| `unregistered_use` | Se usó sin registrarlo en un pedido |
| `count` | Conteo físico |
| `lost` | Se perdió o se dañó |
| `other` | Otra |
| `adjustHint` | El ajuste queda en el historial del insumo con su razón. No cambia el costo de {unit} ni se carga a ningún pedido. |
| `saveAdjust` | Guardar ajuste |
| `reasonOf` | Razón: {reason} |
| `batchTag` | {time} y {grams} del laminador |
| `suppliesRow` | Insumos del pedido |
| `supplyLine` | {name} · {qty} {unit} |
| `batchHint` | Para cambiar el tiempo o los gramos del laminador: «Editar» o al poner el pedido en producción. |
| `batchTime` | {piece}: {time} del laminador. Con el tiempo de la pieza serían {own}. |
| `costBatch` | {pieces} con el tiempo y los gramos del laminador |
| `editSupplies` | Editar insumos |
| `suppliesTitle` | Insumos del pedido · Pedido #{folio} |
| `suppliesSaved` | Insumos del pedido guardados. |
| `suppliesReadyNote` | El pedido ya está listo: lo que cambie se descuenta o se devuelve a Insumos al guardar. |
| `suppliesAtReady` | Al marcar listo se descuentan de Insumos: {list}. |
| `title` | Gastos |
| `sub` | Todo el dinero que sale del negocio *(ronda 9 · fase E; antes «Dinero que sale y no se cuenta por unidad: renta, servicios, herramientas, mantenimiento»; ver §9.14)* |
| `newExpense` | Registrar gasto |
| `firstExpense` | Registrar el primer gasto |
| `Herramientas` | se compran una vez y duran (pistola de calor, espátula, calibrador) |
| `isSupplyTitle` | ¿Es un insumo? |
| `isSupplyBody` | {name} está en Insumos. Lo que se gasta por unidad en lo que vendes va ahí, para que cada pedido cargue su costo. |
| `goSupplies` | Ir a Insumos |

## 9.6 Textos de la ronda 6 (`mejoras/ronda-6.md §5`)

Textos nuevos de pantalla de la fase C (`es.ts › screens.production`, `screens.order`, `screens.reports.fail`). Los errores (`PRINT_RUN_NOT_FAILED`, `PRINT_RUN_LOCKED › order_delivered`) están en §3. Los textos nuevos van en infinitivo o impersonales: la maqueta decía «perdiste más de lo que cobras» y queda «se perdió más de lo que se cobra» *(para revisión)*.

### Producción (`screens.production`)

Los textos de «Registrar impresión» que cambiaron en la ronda 9 (fase D) están en §9.13; aquí ya no van los que se quitaron.

| Clave | Texto |
|---|---|
| `colLoss` | Pérdida |
| `filterFailed` | Fallidas |
| `lossSub` | pérdida {amount} |
| `noOrder` | Sin pedido |
| `linkOrder` | Ligar a un pedido |
| `linkTo` | Ligar al pedido |
| `changeOrder` | Cambiar de pedido |
| `reasonOrderHint` | Solo para fallos: lo que sale bien de un pedido aparece solo en Producción al marcarlo listo. |
| `unlink` | Desligar |
| `reasonOrder` | Pedido |
| `lossLabel` | Pérdida |
| `failFilament` | Filamento (con purga) |
| `failPower` | Luz |
| `failMachine` | Máquina |
| `effectOrder` | Va al pedido #{folio}: su reserva por fallos ({reserve}) cubre los primeros fallos; el resto baja su ganancia ({drop}). |
| `effectOrderCovered` | Va al pedido #{folio}: su reserva por fallos ({reserve}) cubre este fallo; no baja su ganancia. |
| `effectNone` | Sin pedido: la pérdida de {loss} resta a la ganancia neta en Reportes hasta que se ligue a un pedido. |
| `linkTitle` | Ligar a un pedido |
| `changeTitle` | Cambiar de pedido |
| `linkPedido` | Pedido |
| `linkReserve` | Reserva por fallos del pedido #{folio} |
| `linkWith` | Fallos del pedido con este |
| `linkDrops` | Baja la ganancia |
| `linkProfit` | La ganancia del pedido pasa de {from} a {to}. Se puede ligar o desligar mientras el pedido no esté entregado ni cancelado. |
| `linkIntro` | {date} · {grams} · {hours} h · {loss} de pérdida |
| `linkNoOrders` | No hay pedidos abiertos a los que ligar. |
| `linked` | Fallo ligado al pedido #{folio}. |
| `unlinked` | Fallo desligado del pedido. |
| `linkedTo` | Cargado al pedido #{folio}. |

### Pedido (`screens.order`)

| Clave | Texto |
|---|---|
| `failuresRow` | Fallos de impresión ({count}) |
| `failuresRowMeta` | {real} reales − {reserve} de la reserva |
| `costIncludesReserve` | incluye {reserve} de reserva por fallos |
| `profitWithout` | sin {count\|el fallo\|los fallos} habría sido {amount} |
| `failuresTitle` | Fallos de impresión |
| `failureMeta` | {what} · {hours} h |
| `failureBefore` | registrado antes de crear el pedido |
| `failuresHint` | La reserva por fallos del pedido cubre los primeros fallos. Lo que pasa de la reserva baja la ganancia. |

### Reportes (`screens.reports.fail`)

| Clave | Texto |
|---|---|
| `title` | Fallos de impresión |
| `count` | {count} {count\|fallo\|fallos} en el periodo |
| `real` | Costo real de los fallos |
| `reserve` | Reserva por fallos cobrada en las ventas |
| `short` | Faltó |
| `over` | Sobró |
| `withoutOrder` | Fallos sin pedido, existencias y pruebas |
| `withoutOrderMeta` | restan a la ganancia neta |
| `inOrders` | Fallos de pedidos |
| `inOrdersMeta` | lo que pasó de su reserva ya está en la ganancia bruta |
| `open` | En pedidos abiertos {amount}: todavía no cuentan. |
| `notReached` | La reserva del {pct} no alcanzó: se perdió más de lo que se cobra. Se cambia en Ajustes › Costos del taller. |
| `reached` | La reserva alcanzó. |
| `netAfter` | después de {amount} de pérdidas sin pedido (ronda 7: incluye lo ya gastado de pedidos cancelados) |
| `none` | Sin fallos con costo en el periodo. |

## 9.7 Textos de la ronda 7 · correcciones (`mejoras/ronda-7.md §5`, fase D parte 1)

Viven en `es.ts › screens.corrections`. Insumos: «Dividir un insumo» (botón y ayuda), pasos «Partes · Lo ya gastado · Revisar», «Suma {a} de {b}: cuadra con la compra.» / «faltan {x}.» / «sobran {x}.», «Siguiente», «Atrás», «Aplicar corrección», «Se aplica todo junto: existencias, pedidos y ventas. Si algo falla, no queda nada a medias. Después se puede deshacer desde Cuadrar › Historial de correcciones.» Pedido y venta: «Corregido», «antes {monto} · {fecha} · {razón}», «Insumos gastados», «Corregir lo gastado», «En el sistema», «Real», «Razón» (La receta usa otra cantidad · Conteo real · Pérdida o daño · Otra razón), «Guardar corrección», «Cambia la ganancia». Cambio de receta: «Pedidos abiertos · Se recalculan solos», «Pedidos ya producidos o entregados · ¿Desde cuándo vale el cambio?», «Solo hacia adelante», «También corregir lo ya hecho», «Guardar y corregir». Historial (ronda 9: sale de Ajustes y es «Historial de correcciones» de Cuadrar, §9.12): «Deshacer» (sin poder: el texto de `CORRECTION_NOT_LAST`), «Deshacer devuelve existencias, costo y ganancia a como estaban antes de esa corrección.» Avisos: «Corrección aplicada. Se puede deshacer en Cuadrar › Historial de correcciones.» · «Corrección deshecha.» (`corrections.title` «Correcciones» ya no existe: era el título del panel de Ajustes.)

## 9.8 Textos de la ronda 7 · cotizaciones (`mejoras/ronda-7.md §2.7 y §5`, fase D parte 2)

Viven en `es.ts › screens.quotes`; el documento para el cliente usa `screens.documents` (suma `txtFolioRef` «{business} · {kind} {ref}» y `txtValidUntil` «Válida hasta el {date}.»). Ninguno menciona costo ni ganancia en lo que ve el cliente.

- **Lista** (`cotizaciones.html`): «Cotizaciones» · «Precios para dar a un cliente, sin crear un pedido» · pestañas «Pedidos» / «Cotizaciones» · «Nueva cotización» · filtros «Todas · Borrador · Enviadas · Aceptadas · No aceptadas» · columnas Folio, Cliente, Total, Ganancia, Vigencia, Estado · «Sin cliente» · vigencia «hasta {date}», «venció {date}» o «Pedido #{folio}» · estados «Borrador · Enviada · Vencida (enviada con la vigencia pasada) · Aceptada · No aceptada» · aviso «Una cotización no aparta existencias, no gasta filamento ni cuenta en Reportes. Al aceptarla se crea el pedido.»
- **Cotización** (`cotizacion.html`): «Cotización {folio}», línea «{estado} · {cliente} · vigente hasta {fecha}» · «Copiar texto para el cliente» · «Hoja para el cliente» · «Cliente aceptó» · «Artículos» · «Filamento solo en esta cotización» · «Cantidad · Horas · Precio c/u · Costo c/u» · «Agregar producto» · «Agregar pieza estimada» (con nombre, filamentos con gramos, impresora, extras e insumos) · «Comparar colores» (Horas, Costo c/u, Precio mínimo, «En uso», «Usar este color», «{precio} por gramo») · «Total, costo y ganancia» (Total a cobrar, Costo, Ganancia) · «Cliente y vigencia» · «Marcar como enviada» · «No aceptó» · «Eliminar cotización» («Cotización {folio} eliminada.» con «Deshacer») · guardado «Guardando…» / «Guardado».
- **Cliente aceptó** (`cotizacion-aceptar.html`): «Crear el pedido de esta cotización» · «Artículos del pedido» · «Producto existente · sin cambios» · «Con otro filamento, horas o insumos. Se guarda como variante.» · «Pieza estimada. Se guarda como producto nuevo.» · «Nombre de la variante» («Escribir el nombre de la variante (por ejemplo, el color).») · «Cliente» («Elegir el cliente para crear el pedido.») · «Entrega» · «Anticipo» · «Crear pedido» · «Pedido #{folio} creado desde la cotización {quote}.» Errores `QUOTE_*` con los textos de `messages.ts`.

## 9.9 Textos de la ronda 7 · cancelar, impresión sin pieza y anticipos retenidos (`mejoras/ronda-7.md §2.6, §2.8 y §5`, fase D parte 3)

- **Cancelar pedido** (`pedido-cancelar.html`; `es.ts › screens.order`): título «Cancelar pedido #{folio}» · intro «{estado} · total {total} · pagado {monto}» · «Motivo» · «¿Qué pasó con el anticipo de {monto}?» («Decide si cuenta como ganancia») con «Se devolvió todo» («Reembolso de {monto}; no entra nada a la ganancia»), «Me lo quedé» («Los {monto} entran a la ganancia») y «Devolví una parte» («Lo demás entra a la ganancia», con el campo «Monto devuelto»; debe ser mayor que $0 y menor que lo pagado: «El monto devuelto debe ser mayor que $0 y menor que {monto}.») · «Lo ya gastado» («Al ponerlo en producción se descontó filamento y tiempo de máquina.») con «Contarlo como pérdida» («Propuesto: {monto}. Se puede cambiar o dejar en $0.»; solo si `suggestedLossCents` > 0) · resumen «Se devuelve al cliente» · «Se queda en el negocio (anticipo retenido)» · «Pérdida por lo ya gastado» · «Efecto en la ganancia» (se calcula con `cancelOutcome` de `core`) · botones «Cancelar pedido» / «No cancelar». Por omisión: «Se devolvió todo».
- **Pedido cancelado**: «Se quedaron {monto} del anticipo (anticipo retenido).» (o, en cancelaciones anteriores a la ronda, «Quedaron {monto} cobrados que no se devolvieron.») y «Lo ya gastado cuenta como pérdida de {monto}.»
- **Registrar impresión** (`impresion-sin-pieza.html`; `screens.production` y `status.printRunKind`; los rótulos de las preguntas y de «Pérdida» y «Se carga a» cambiaron en la ronda 9, §9.13): «Nombre» (1–80), «Tipo» «Prueba · Desperdicio · Fallo», impresora (con «Sin impresora»; «Elegir la impresora de las horas.» si hay horas y no hay impresora), «Tiempo real» (dos campos: «h» y «min», con los nombres accesibles «Horas» y «Minutos» de `common`), «Gramos que se gastaron» por filamento («Agregar filamento» / «Quitar filamento»), «Todavía sin pedido» («Resta a la ganancia neta») y «Descuenta el filamento del rollo y suma las horas a la impresora. No toca Existencias ni insumos porque no hay pieza.» En la lista y el detalle la fila dice el tipo («Prueba», «Prueba · Pedido #12»).
- **Reportes** (`reportes.html`; `screens.reports`): «con {monto} de anticipos retenidos» bajo la ganancia bruta · panel «Anticipos retenidos» («{count} pedido(s) cancelado(s)», «Anticipos que se quedaron en el negocio», «de pedidos cancelados» y «Entran a la ganancia bruta el día de la cancelación, sin costo. No cuentan como venta ni en los rankings.») · en «Fallos de impresión», «Pedidos cancelados, lo ya gastado» («restan a la ganancia neta»); «Fallos sin pedido, existencias y pruebas» deja fuera lo de los cancelados.


## 9.10 Textos del ajuste de la ronda 7 · recalcular lo gastado y dividir sin costo (`mejoras/ronda-7-ajuste.md §2.1, §2.2 y §5`, fase C)

Viven en `es.ts › screens.corrections` (`recalc`, `split` y las llaves `kindRecalc`, `kindRecalcSub`, `noProfitEffect`).

- **Insumos:** «Recalcular lo gastado» es la segunda entrada de «Cuadrar ▾» (ronda 9, §9.12; ya no es un botón del encabezado y `recalc.button` se quitó). Aviso (debajo de la tabla; los nombres en negrita y «Recalcular lo gastado» es un enlace que abre el diálogo) cuando la vista previa trae diferencias: «{insumos} no cuadran con los pedidos ya hechos: la receta de hoy gasta más de lo que se descontó en {n} pedidos. Recalcular lo gastado los cuadra sin cambiar costos.» (en singular: «no cuadra… lo cuadra»). Si alguna fila gasta menos de lo descontado, el aviso es neutro: «{insumos} no cuadran con los pedidos ya hechos ({n} pedidos). Recalcular lo gastado los cuadra sin cambiar costos.» Tras aplicar, y mientras nada quede sin cuadrar, aviso que se puede cerrar («Cerrar aviso»): «Todo cuadra con los pedidos. Falta ajustar cada insumo a lo que tienes en la mano con «Ajustar existencias» (razón «Conteo físico»); ese ajuste no cambia costos ni ganancia.» + enlace «Ver la corrección» (abre el historial de Cuadrar: `?cuadrar=historial`); el título en negrita es «Todo cuadra con los pedidos.»
- **Diálogo** (`recalcular.html`): «Recalcular lo gastado» · «Compara, pedido por pedido, lo que la receta de hoy gasta con lo que se descontó cuando el pedido se produjo, y mueve solo la diferencia.» · «Pedidos desde» (ayuda: «Vacío: desde el primer pedido. Solo pedidos que ya gastaron insumos.») · «Existencias» («Elige los insumos que quieres cuadrar»): Insumo, Hoy, Cambio, Quedaría; «Cuadra» (etiqueta verde) con la casilla apagada y sin poder cambiarse; en negativo: «Quedaría en negativo: ajustar después.» · «Por pedido» («Solo pedidos que ya gastaron insumos»): una tarjeta por pedido, «Pedido #{n} · {producto}» y «{n} piezas · {fecha}», con una fila por insumo (Insumo con «{n} por pieza», Receta de hoy, Descontado, Falta; «—» si no falta nada); al quitar la casilla de un insumo sus filas se atenúan; «La receta de hoy gasta menos de lo que se descontó» · «El costo y la ganancia de esos pedidos no cambian.» + «Siguen con el costo de cuando se hicieron. Si quieres corregir el costo de uno, abre el pedido y usa «Corregir lo gastado».» · «Se aplica todo junto y se puede deshacer desde Cuadrar › Historial de correcciones. Después, ajusta cada insumo a lo que tienes con «Ajustar existencias».» · botón «Aplicar a {n} insumos» (deshabilitado sin ninguno) · aviso «Recalculado: existencias cuadradas con los pedidos. Se puede deshacer en Cuadrar › Historial de correcciones.» · si con una fecha no hay diferencias: «Ningún pedido de ese periodo tiene diferencias.»
- **Cuando ya cuadra** (`recalcular-cuadra.html`): título «Recalcular lo gastado», aviso «Todo cuadra.» (negrita) + «Lo que gastaron los pedidos ya hechos coincide con la receta de hoy. No hay nada que recalcular.» y «Cerrar».
- **Dividir · 3 Revisar** (`dividir-3.html`): casilla «Corregir también el costo de esos pedidos» («Usa el costo de hoy de cada parte. Apagado, el costo y la ganancia de los pedidos no cambian.»), apagada por omisión. Apagada: «El costo y la ganancia de los pedidos {#5 y #7} no cambian. Solo cambian las existencias.» (el título de la sección es siempre «Solo existencias, o también costo»). Si las partes no suman lo que decía el sistema: «El sistema decía {a} {unidad}; en realidad quedan {b}. Si no coincide con lo que tienes, se ajusta después con «Ajustar existencias».» Encendida: la tabla de costo y ganancia de antes y después.
- **Historial de correcciones (antes Ajustes › Correcciones):** «Recalcular lo gastado» con «{insumos} · {n} pedidos[ desde el {fecha}] · existencias {−50, −70 y −70}» y «Sin efecto en la ganancia»; dividir sin la casilla también dice «Sin efecto en la ganancia».

## 9.11 Textos de la ronda 9 · Materiales (`mejoras/ronda-9.md §2.2 y §5`, fase B)

Filamentos, Insumos y Compras son **secciones de una sola pantalla**, Materiales, con un solo encabezado. Viven en `es.ts › nav.materials` y `screens.materials`.

| Clave | Texto | Dónde |
|---|---|---|
| `nav.materials` | Materiales | Menú (Taller), título de la barra superior en tableta y celular; la insignia gris es la de Compras de antes (`nav.purchasesCount`: «{count} artículo(s) por comprar», solo para lectores de pantalla) |
| `screens.materials.title` | Materiales | Encabezado de la pantalla |
| `screens.materials.sub` | Filamentos, insumos y lo que hay que comprar | Línea bajo el título (fija; no cambia con la sección) |
| `screens.materials.tabsAria` | Secciones de Materiales | Nombre del grupo del switch (el gris de siempre, `.seg`) |
| `screens.materials.tabs.filamentos` · `.insumos` · `.comprar` | Filamentos · Insumos · Por comprar | Las tres opciones del switch, cada una con su número (filamentos, insumos y artículos por comprar) |
| `screens.materials.shortcut` | Materiales · {section} | Lista de atajos (`?`): `g f` Materiales · Filamentos, `g n` Materiales · Insumos, `g o` Materiales · Por comprar |

- **Búsqueda (⌘K):** además de «Materiales», las tres secciones se encuentran por su nombre («Filamentos», «Insumos», «Por comprar», con «Materiales» como segunda línea).
- **Se quitan** (el encabezado ya no es el de cada sección): `nav.filaments`, `nav.supplies`, `nav.purchases`, `screens.filaments.title` y `.sub`, `screens.supplies.title`, `.sub` y `.subEmpty`, `screens.purchases.title` y `.sub`. Los botones de cada sección («Agregar rollo»; «Cuadrar ▾» (§9.12) y «Nuevo insumo»; «Nuevo proveedor») y todos los demás textos de sus pantallas no cambian.

## 9.12 Textos de la ronda 9 · Cuadrar (`mejoras/ronda-9.md §2.3`, fase C)

Un solo botón, **«Cuadrar ▾»**, en Materiales › Insumos (junto a «Nuevo insumo») junta las cinco puertas de corrección. Viven en `es.ts › screens.corrections.cuadrar`; los de cada diálogo siguen donde estaban (`corrections.recalc`, `.split`, `.order`, `supplies`).

| Clave (`corrections.cuadrar.`) | Texto | Dónde |
|---|---|---|
| `button` · `caret` | Cuadrar · ▾ | Botón del menú (el nombre accesible es «Cuadrar»; la flecha es decorativa) y nombre del menú |
| `count.title` · `.line` | Contar lo que hay · Pones la existencia de un insumo en lo que tienes en la mano. No cambia costos. | 1.ª entrada (abre «Ajustar existencias» del insumo que se elija) y título de su pregunta |
| `count.pickLabel` · `.pickNone` | Insumo que se cuenta · Todavía no hay insumos. | Campo de la pregunta y su texto sin insumos |
| `recalc.title` · `.line` | Los pedidos ya hechos gastaron otra cosa · Cuadra las existencias con la receta de hoy, pedido por pedido. No cambia costos. | 2.ª entrada (abre «Recalcular lo gastado») |
| `recalc.pill` | {n} no cuadra / {n} no cuadran | Etiqueta ámbar de esa entrada; **solo si n > 0** (n = insumos de la vista previa de «Recalcular lo gastado», la misma del aviso de la pantalla) |
| `split.title` · `.line` | Un paquete traía piezas distintas · Lo separa en varios insumos sin perder el historial. | 3.ª entrada (pide el insumo y abre «Dividir un insumo»; los textos de la pregunta son `split.pickLabel`, `.pickChoose`, `.pickNone`, `.help`) |
| `order.title` · `.line` | Corregir un pedido · Lo gastado en un artículo, aunque ya se entregó. Corrige existencias y costo. | 4.ª entrada (pide el pedido y abre «Corregir lo gastado», que ya pregunta por el artículo) |
| `order.pickLabel` · `.pickChoose` · `.option` | Pedido · Elegir pedido · #{n} · {customer} · {status} | Pregunta de la 4.ª entrada: lista solo pedidos que no están cancelados y tienen una pieza con producto (la regla de «Insumos gastados» del pedido), el más reciente primero |
| `order.pickNone` · `.help` | No hay pedidos con artículos que gasten insumos. · En el siguiente paso se elige el artículo y lo que de verdad se gastó. | Sin pedidos y ayuda |
| `history.title` · `.line` | Historial de correcciones · Cada una con «Deshacer». | 5.ª entrada, separada por una línea; abre la lista con «Deshacer» (la de §9.7) en un diálogo con «Cerrar» (`close`) |

Las preguntas llevan «Siguiente» (`corrections.split.next`) y «Cancelar»; los diálogos de cada entrada son los de siempre.

- **El historial** (`?cuadrar=historial`, `06 §7`): ya no está en Ajustes. «Ver la corrección» (aviso de «Todo cuadra con los pedidos» y nota «Corregido» del pedido) y la dirección vieja `/ajustes#set-corrections` abren este diálogo.
- **Avisos que nombraban Ajustes › Correcciones** ahora dicen «Cuadrar › Historial de correcciones»: `corrections.applied`, `split.together`, `recalc.together`, `recalc.applied` y `recipe.note`.

## 9.13 Textos de la ronda 9 · Producción y Registrar impresión (`mejoras/ronda-9.md §2.4 y §2.5`, fase D)

La cola de impresión vive solo en Producción y «Registrar impresión» hace dos preguntas (`06 §8` y `§9`). Los textos son los de `reference/ronda-9/produccion.html`, `impresoras.html` e `impresion.html`. Van en `es.ts › screens.production`, `screens.printers` y `screens.spoolUse`.

**Nuevos y que cambian de texto**

| Clave | Texto | Dónde |
|---|---|---|
| `production.sub` | La cola de cada impresora y lo que se imprimió | Subtítulo de Producción *(antes «Todo lo que se imprimió: para existencias, pedidos y pruebas.»)* |
| `production.printingOf` | {count} de {total} {total\|impresora\|impresoras} · aquí se termina cada trabajo | Dato del panel «En impresión» |
| `production.leftNext` | Tiempo restante: {time} · Sigue: {text}, Pedido #{folio} | Bajo el trabajo de una impresora que tiene otro en su cola |
| `production.leftNextMore` | Tiempo restante: {time} · Sigue: {text}, Pedido #{folio} y {count} más | Igual, con más trabajos detrás del siguiente *(no está en la maqueta: sin esto no se vería lo que sigue después del siguiente)* |
| `production.leftLast` | Tiempo restante: {time} · Sin cola | Sin nada detrás |
| `production.free` · `.freeHint` | Libre · Sin trabajo ni cola | Impresora sin trabajo (etiqueta verde y su línea) |
| `production.finish` | Terminó este trabajo | Botón de cada impresora con trabajo (`finishQueueEntry`; antes en Impresoras) |
| `production.finished` · `.finishedReady` · `.nowPrinting` | {printer} terminó: {text}. · Pedido #{folio} listo para entregar. · En impresión: {text}. | Aviso al terminar un trabajo (los mismos de antes, movidos desde `printers`) |
| `printers.inProduction` | Su trabajo y su cola están en {place}. | Línea de cada impresora; `{place}` es «Producción» (`nav.production`) y es el enlace a `/produccion` |
| `production.whatPrinted` | ¿Qué imprimiste? | Primera pregunta *(antes «Qué se imprimió»)* |
| `production.onePiece` · `.noPiece` | Una pieza · Otra cosa | Sus opciones *(antes «Una pieza» · «Sin pieza»)* |
| `production.reason` | ¿Para qué? | Pregunta de una pieza *(antes «Motivo»)* |
| `production.reasonStock` · `.reasonOrder` · `.reasonTest` | Existencias · Pedido · Prueba | Sus opciones *(antes «Para existencias» · «Pedido» · «Prueba de material»; la lista y el detalle de un registro siguen diciendo «Para existencias» y «Prueba de material», `status.printRunReason`)* |
| `production.result` | ¿Cómo salió? | Pregunta de una pieza *(antes «Resultado»)* |
| `production.howOk` · `.howFail` | Bien · Falló | Sus opciones *(antes «Correcta» · «Fallida»; la lista de registros sigue diciendo «Correcta» y «Fallida», `production.ok` y `.fail`)* |
| `production.addsToStock` | Suma {count} {count\|pieza\|piezas} a Existencias. | Aviso verde con Existencias y Bien |
| `production.isTest` | Es una prueba: no suma a Existencias ni baja la ganancia. | Aviso verde con Prueba y Bien |
| `production.lossLabel` | Pérdida | Título del bloque de costo del fallo *(antes «Costo del fallo» y «Costo de lo gastado»)* |
| `production.chargedTo` · `.chargedToHint` | Se carga a · Se puede cambiar después | Título de la lista de pedidos dentro de «Pérdida» *(antes «Pedido al que se carga»)* |
| `production.noOrderLoose` · `.noOrderLooseMeta` | Todavía sin pedido · Resta a la ganancia neta | Primera fila de «Se carga a» *(antes también «Todavía no hay pedido» · «Se puede ligar después» con motivo Pedido)* |
| `production.effectNone` | Sin pedido: la pérdida de {loss} resta a la ganancia neta en Reportes hasta que se ligue a un pedido. | Aviso de «Pérdida» sin pedido, en cualquier pérdida *(antes solo con motivo Pedido; sin pedido y con otro motivo decía «La pérdida de {loss} resta a la ganancia neta en Reportes.», que se quita)* |
| `spoolUse.change` | Cambiar rollo | Botón de la línea del rollo; abre la elección de la ronda 4 |
| `spoolUse.useSuggestedOpen` · `.useSuggested` · `.useChosen` · `.useSplit` | Sale del rollo {number} (el sugerido: el que ya está abierto) · Sale del rollo {number} (el sugerido) · Sale del rollo {number} · Sale de los rollos {first} y {second} | La línea del rollo en Registrar impresión (el abierto, el sugerido nuevo, el que se eligió y los dos de un reparto) |

**Se quitan** (nada los usa): `production.left`, `.queued`, `.queuedChip` (los trabajos que esperan ya no tienen etiqueta propia: están en «Sigue:»), `.qtyHint` («Si salió bien, se suman a Existencias.», lo dice el aviso verde), `.orderPick`, `.orderPickHint`, `.noOrderYet`, `.linkLater`, `.failCost`, `.spentCost`, `.noPieceOrder`, `.noPieceOrderMeta`, `.effectLoss`; y de `printers`: `nowLabel`, `queue`, `queueEmpty`, `left`, `free`, `freeHint`, `inQueue`, `startsIn`, `orderLink`, `orderLinkShort`, `looseJob`, `finish`, `finished`, `finishedReady`, `nowPrinting`.

*(Para revisión)* «Libre» (Producción) y «Disponible» (la etiqueta de una impresora en Impresoras, `printers.idle`, ronda 3) dicen lo mismo en dos pantallas; la maqueta de la ronda 9 lo escribe así.

## 9.14 Textos de la ronda 9 · Gastos y la ganancia (`mejoras/ronda-9.md §2.6`, fase E)

Gastos es todo el dinero que sale del negocio; una compra de material cuenta como salida pero **no se resta otra vez de la ganancia** (`04 §10`). Los textos son los de `reference/ronda-9/gastos.html`, `gasto-nuevo.html` y `reportes.html`. Van en `es.ts › screens.expenses` y `screens.reports`.

**Gastos (`screens.expenses`)**

| Clave | Texto | Dónde |
|---|---|---|
| `sub` · `subRange` | Todo el dinero que sale del negocio · Todo el dinero que sale del negocio · {range} | Subtítulo: el primero en el estado vacío, el segundo con gastos (`{range}` es el de los 30 días de la franja, «3 oct al 1 nov») |
| `figures` | Salidas, gastos de operación y compra de material de los últimos 30 días | Nombre accesible de la franja |
| `kOut` · `kOutSub` | Salidas del periodo · todo el dinero que salió | 1.ª cifra |
| `operating` · `operatingSub` | Gastos de operación · se restan de la ganancia · fijos {fixed} al mes | 2.ª cifra, y título del panel lateral |
| `material` · `materialSub` | Compra de material · ya va en el costo de cada pieza | 3.ª cifra, y título del panel lateral de material |
| `materialType` | Material | Etiqueta de la columna Tipo de una fila de compra de material (junto a «Fijo mensual» y «Variable») |
| `byCategory` · `materialAside` | por categoría · no se resta otra vez | Texto a la derecha del título de cada panel lateral *(`byCategory` antes era el título «Por categoría»)* |
| `materialWhy` | Lo que pagas por filamento e insumos sale del dinero, pero en la ganancia ya se cuenta pieza por pieza, por lo que usa cada una. | Línea bajo la lista de compra de material (el panel solo se dibuja si hay compras) |
| `materialNoticeTitle` · `materialNotice` | Compra de material. · Cuenta como dinero que salió. No se resta otra vez de la ganancia: el costo del filamento ya va en cada pieza que vendes. | Aviso de «Registrar gasto» con una categoría de material (el título va en negritas) |
| `operatingNotice` | Se resta de la ganancia del periodo. | Aviso con cualquier otra categoría |
| `spoolsNotExpense` | Los rollos se siguen agregando en Materiales para saber el costo por gramo; agregarlos no es un gasto. | Línea fija bajo el aviso |
| `categoryExamples` | Compra de filamento: rollos de PLA, PETG o el material que se compra para imprimir · Compra de insumos: argollas, imanes, bolsas, cajas de envío · Compra de equipo: impresoras, secadores, básculas y otro equipo que dura | Ejemplo de cada categoría nueva, con el formato «{categoría}: {ejemplo}.» *(no están en la maqueta)* |

`periodTotal` («Total del periodo: {total} · Fijos al mes: {fixed}») no cambia de texto: `{total}` es ahora todo lo que salió en el periodo (la suma de las filas) y `{fixed}` los fijos de operación.

**Reportes (`screens.reports`)**

| Clave | Texto | Dónde |
|---|---|---|
| `kExpenses` | Gastos de operación | Tercera de las cinco cifras *(antes «Gastos»)* |
| `cash` · `cashSub` | Dinero que entró y salió · lo que te pagaron y lo que pagaste en el periodo | Título del bloque y la nota a su derecha |
| `kCollected` · `kCollectedSub` | Cobrado · ventas y abonos cobrados | 1.ª cifra del bloque |
| `kOutflows` · `kOutflowsSub` | Salidas · {operating} de operación · {material} de material | 2.ª cifra |
| `kDiff` | Diferencia | 3.ª cifra, con signo («+$1,693», «−$320», «$0»); verde si es cero o más, roja si es negativa |
| `cashNote` | No es la ganancia: aquí cuenta lo que compraste de material aunque todavía no lo uses, y solo lo que ya te pagaron. | Línea bajo la franja |
| `summary.cash` | Cobrado: {collected} · Salidas: {outflows} · Diferencia: {diff} | Línea de «Copiar resumen», después de «Gastos del negocio: … · Ganancia real: …» |

«De cada $100 vendidos» sigue diciendo «Gastos del negocio» (ahora son los de operación, como la maqueta).

**Se quitan** (nada los usa): `screens.expenses.k30`, `kFixed`, `kFixedSub`, `kReal`, `kRealSub` (la franja de ronda 3: gastos de 30 días, fijos al mes y ganancia neta).

**Ronda 9 · fase F:** el texto del estado vacío de Gastos dice ahora «Anotar todo el dinero que sale del negocio: la renta, el internet, las herramientas, la publicidad y también lo que se compra de filamento, insumos o equipo. … Lo que se compra de material no se resta otra vez de la ganancia (ya va en el costo de cada pieza); la luz y la máquina tampoco se capturan aquí.» (una compra de filamento sí se anota aquí, como salida de dinero). La ayuda de Insumos dice «¿Un paquete trae piezas distintas? «Cuadrar» › «Un paquete traía piezas distintas» las separa sin perder el historial.».

## 9.3 Vocabulario de la ronda 3 (`mejoras/ronda-3.md §5`)

Palabras de un sistema en lugar de frases coloquiales. Los valores internos (`free`, `reserved`, `few`, …) no cambian. `04` describe las reglas con los nombres anteriores (Poco, Se acaba, Pocas, Todo apartado, libres…): son los mismos estados con su valor interno; en la interfaz se leen como dice esta tabla.

| Dónde (clave de `es.ts`) | Antes | Ahora |
|---|---|---|
| Inicio (`screens.home.attention.title`) | Atención | Alertas |
| Existencias (`screens.stock.summary`, `.col.free`, `.card.*`, `.drawer free`, `.counts`, `.onlyFree`, `.sort*`; `screens.products.variants.free`; `screens.builder.free`, `.noFree`, `.sxFree`; `screens.reports.inventoryLine`; `screens.csv.head.pieces`; `screens.order.cancelFrees`, `.freedToast`; `INSUFFICIENT_STOCK.item`, `PRINT_RUN_LOCKED.pieces_unavailable`, `order.ready`) | libre(s) | disponible(s) |
| Estado en Existencias (`status.stock`, `screens.stock.filter`, `screens.builder.soldOut`) | Agotada · Todo apartado · Pocas | Agotado · Apartado · Stock bajo |
| Estado de filamento (`status.filament`) | Poco · Se acaba | Stock bajo · Crítico |
| Estado de insumo (`status.supply`) | Poco · Suficiente | Stock bajo · Normal |
| Mantenimiento (`status.maintenance`) | Al corriente · Pronto · Toca ya | Al día · Próximo · Vencido |
| Impresoras (`screens.printers.idle`; `screens.home.bayFree`; `screens.order.printerFree`, `.printerFreeIn`) | Libre | Disponible |
| Clientes y ventas (`screens.sales.owes`, `screens.customers.colOwes`, `.phraseOwes`, `.hOwes`; `screens.order.tabPaymentsOwed`) | Debe {amount} · No debe nada. | Saldo {amount} · Sin saldo. |
| Pedidos (`screens.orders.colDue`, `.due`; `screens.order.dueK`, `.due`; `screens.builder.dueOn`; `screens.documents.due`) | Entrega | Fecha de entrega |
| Producción (`screens.production.ok`, `.fail`) | Salió bien · Falló | Correcta · Fallida |
| Precios (`screens.calculator.floor`, `.belowFloor`; `screens.builder.refFloor`, `.belowFloor`) | Piso · piso de margen | Precio mínimo |
| Ajustes (`screens.settings.minMargin`, D-5) | Piso de margen | Margen mínimo |
| Inicio y Reportes (`screens.home.top`, `screens.reports.summary.top`) | Piezas con más ganancia | Productos con más ganancia |

**Marco de la ronda 3 (C1).** Textos nuevos del marco (solo para lectores de pantalla): `common.breadcrumb` «Ruta» (nombre de la ruta de un detalle) y los contadores grises del menú (D-6), `nav.ordersCount` «{count} en curso» y `nav.purchasesCount` «{count} artículo(s) por comprar»; en pantalla solo se ve el número. La barra de tableta y celular muestra el título de la pantalla (el mismo de su encabezado) y «+» con el nombre accesible «Nueva pieza».

**Pantallas de la ronda 3 (fase C).** Textos nuevos que dibujan las maquetas:

| Clave | Texto | Dónde |
|---|---|---|
| `screens.orders.kProfit` | Ganancia estimada | Última cifra de la franja de Pedidos (`06 §5`) |

El dato corto bajo el título va sin punto final (es un dato, no una frase): `screens.sales.sub` «Últimos 60 días» (fase D).

- **Pedido corregido:** la razón de «Corregido» que viene de «Corregir lo gastado» es «La receta usa otra cantidad»; en «Insumos gastados», nota «Corregido el {fecha} con «Corregir lo gastado».» (o «por «Dividir un insumo».») y el enlace «Ver la corrección».

## 9.15 Textos de la ronda 9 · Inicio (`mejoras/ronda-9.md §2.7`, fase F)

- **Atención** `screens.home.att.supply_mismatch`: «{count} {count|insumo no cuadra|insumos no cuadran} con los pedidos ya hechos.» (el número en negrita); botón `screens.home.btn.reconcile`: «Cuadrar». Grupo «Para revisar».
- **Estado vacío de Gastos** y **ayuda de Insumos** (arriba, §9.14): actualizados para decir que una compra de material se anota en Gastos y que Dividir un insumo se hace desde «Cuadrar».

## 9.16 Textos de la ronda 10 · Imprimir con otro filamento (`mejoras/ronda-10-filamento.md §5`, fases C, D y E)

Van en `es.ts › screens.filSwap` y los usa la línea de filamento de Registrar impresión y de Poner en producción (y en la fase D, los artículos de pedido y venta).

| Clave | Texto | Dónde |
|---|---|---|
| `change` | Cambiar filamento | Enlace bajo el nombre de cada filamento de la pieza; abre la lista |
| `insteadOf` | en lugar de {name} | Junto al enlace, cuando la ranura tiene otro filamento («en lugar de PLA Verde») |
| `own` | El de la pieza | Marca del filamento de la pieza en la lista (va primero) |
| `search` | Buscar material o color | Campo de búsqueda de la lista |
| `pickerLabel` | Filamento que reemplaza a {name} | Nombre accesible de la lista *(no está en la maqueta)* |
| `heavier` · `lighter` | El {to} pesa un poco más / menos que el {from}: {pieceGrams} de la pieza son {grams}. Si tu laminador dice otra cosa, corrígelo. | Aviso al cambiar de material con densidad |
| `sameMaterial` | Mismo material: los mismos {grams}. Solo cambia el costo por gramo. | Aviso al cambiar solo de color |
| `noDensity` | Sin densidad del {material}: los mismos {grams}. Si tu laminador dice otra cosa, corrígelo. | Aviso cuando uno de los dos materiales no tiene densidad *(no está en la maqueta)* |
| `backToOwn` | Volver al de la pieza | Reservado *(no se usa: la lista ya ofrece «El de la pieza» primero)* |
| `perPiece` | {name} · en lugar de {own} · {grams} por pieza | Bajo un artículo de pedido en otro filamento (Pedido › Piezas) |
| `which` · `whichOption` · `whichHint` | ¿Cuál? · {name} · {count} · Hay de {count} filamentos | Switch de la venta cuando la pieza tiene existencias de más de un filamento (fase D) |
| `changeAria` | Cambiar filamento de {name} | Nombre accesible del enlace en el artículo del pedido *(no está en la maqueta)* |
| `itemTitle` · `itemPrice` · `itemList` | Filamento de {name} · Precio c/u · Precio de lista: {amount}. | Diálogo «Filamento de un artículo» (maqueta `pedido-filamento`) |
| `itemNote` | Se recalcula el costo con el filamento elegido. Lo apartado sale de las existencias de ese filamento; lo que falte, se imprime. | Nota del mismo diálogo *(no está en la maqueta)* |
| `density` · `noDensity2` · `densityChange` | Densidad del {material}: {density} g/cm³ · Sin densidad del {material}: al cambiar a otro material se usan los mismos gramos. · Cambiar | Línea del cajón del filamento (fase D) *(no están en la maqueta)* |
| `densityTitle` · `densityField` · `densityHint` | Densidad del {material} · Densidad · Con ella se pasan los gramos de una pieza a otro material. Vacía: los mismos gramos. | Diálogo de la densidad |
| `densitySaved` · `densityInvalid` | Densidad del {material} guardada. · Escribir una densidad entre 0.5 y 3, o dejarla vacía. | Aviso al guardar · al escribir una fuera de rango |
| `hasVariant` · `useIt` | Ya tienes la variante «{label}». · Usarla | Aviso cuando la familia ya tiene una variante con los filamentos elegidos (fase E): «+ Variante», Registrar impresión y los artículos de un pedido |
| `saveAsVariant` · `saveAsVariantHint` | Guardar también como variante «{label}» · Solo si lo vas a repetir: queda en Productos con su costo y lo impreso entra a sus existencias. | Casilla de Registrar impresión con un filamento cambiado, Existencias y «Bien» (fase E) |
| `variantCreated` | Se guardó la variante «{label}». | Se agrega al aviso de la impresión registrada cuando se marcó la casilla |
| `variantTitle` · `whatChanges` · `onlyFilament` · `moreThings` | Variante de {name} · ¿Qué cambia? · Solo el filamento · Más cosas | Diálogo «+ Variante» (maqueta `variante`) |
| `variantName` · `variantNameHint` · `saveVariant` | Nombre de la variante · Se llena con el filamento elegido; se puede escribir otro. · Guardar variante | Mismo diálogo *(la pista no está en la maqueta)* |
| `variantNeedsChange` · `variantCopies` | Cambiar al menos un filamento para guardar la variante. Para cambiar otra cosa: «Más cosas». · Lo demás es de la pieza: impresora, tiempo, insumos, foto y ajustes de impresión. | Nota bajo las cifras del diálogo, antes y después de cambiar un filamento *(no están en la maqueta)* |

En `es.ts › screens.stock` (Existencias, fase D):

| Clave | Texto | Dónde |
|---|---|---|
| `filamentsSub` | {count} filamentos | Bajo el nombre de una pieza con existencias de más de un filamento |
| `showFilaments` · `hideFilaments` | Ver filamentos · Ocultar filamentos | Nombre accesible de la flecha de esa pieza |
| `shelfAdjustTitle` | Ajustar existencias · {name} · {shelf} | Título de Ajustar desde el cajón de un filamento |

## 9.17 Textos de la ronda 10 · Placas, preparación y partes (`mejoras/ronda-10.md §2.1–2.5 y §7`, fase C)

«Registrar impresión» pasa a **«Registrar placa»** (`screens.production.register`, `screens.stock.register`).

En `es.ts › screens.calculator` (la pieza):

| Clave | Texto | Dónde |
|---|---|---|
| `time` | Tiempo por pieza | Antes «Tiempo de impresión» |
| `prep` · `prepHint` | Preparación · La preparación (calentar, calibrar, primera capa) se cuenta una vez por placa; el tiempo por pieza, una vez por cada pieza. | Campo de Impresión y su línea (solo con preparación) |
| `colourSum` · `colourSumNoPrep` | Tiempo por pieza = la suma de sus colores ({parts}). Una pieza sola tarda {prep} + {time} = {total}. · (sin la segunda frase) | Cuando todos los colores tienen tiempo |
| `colourTime` · `colourTimeAny` | Tiempo de {name} · Tiempo de este color | Nombre accesible del tiempo de cada filamento *(no está en la maqueta)* |
| `parts` · `partsMore` | Se puede imprimir en {n} partes, una por color. · Al registrar una placa se elige «Completa» o una de sus partes. Sin el tiempo de cada color, se reparte por gramos. | Nota bajo los filamentos de una pieza de dos o más colores |
| `metaPrep` | {prep} + {time} | Encabezado del resultado («8 min + 47 min») |

En `es.ts › screens.plate` (Registrar placa y En partes):

| Clave | Texto | Dónde |
|---|---|---|
| `title` · `printer` · `date` | Registrar placa · Impresora · Fecha | Título, botón y campos de arriba |
| `what` · `whatSub` | Qué iba en la placa · Pieza, parte, cantidad y para qué | Bloque de renglones |
| `piece` · `choosePiece` · `part` · `complete` · `partOf` | Pieza · Elegir pieza… · Parte de {name} · Completa · Parte {color} | Pieza y parte de un renglón |
| `qty` · `qtyAny` · `pieces` | Cantidad de {name} · Cantidad · pza | Cantidad del renglón |
| `why` · `stock` · `test` · `order` | ¿Para qué? ({name}) · Existencias · Prueba · Pedido #{folio} | ¿Para qué? del renglón |
| `calc` | {qty} × {time} · {grams} | Lo calculado del renglón («4 × 12 min · 4 g») |
| `remove` · `removeAny` · `addPiece` · `addAnother` | Quitar {name} · Quitar renglón · Agregar pieza · Agregar otra pieza a la placa | Botones (el último, en el diálogo de una pieza) |
| `failedOf` · `failedUnit` | Fallaron de {name} · fallaron | Con «Algo falló» |
| `totals` · `prep` · `prepSub` · `printing` · `printingSub` · `computed` · `computedValue` | Tiempo y material de la placa · Preparación · una vez, la mayor de la placa · Impresión · suma de los renglones · Calculado · {time} · {grams} | Bloque de totales |
| `real` · `realSub` · `realH` · `realM` · `realG` · `realGOf` | Del laminador · opcional: si se escribe, todo se ajusta en proporción · Horas / Minutos / Gramos del laminador · Gramos de {name} del laminador | Lo que dijo el laminador |
| `scale` · `timeLess` · `timeMore` · `timeSame` · `gramsLess` · `gramsMore` · `gramsSame` | Cada renglón {time} y {grams}. · tardó {pct} menos / más · tardó lo calculado · usó {pct} menos / más filamento · usó el filamento calculado | La línea del ajuste |
| `how` · `allOk` · `someFailed` · `failHint` | ¿Cómo salió? · Todo bien · Algo falló · En cada renglón se escribe cuántas fallaron; cuentan como pérdida con las reglas de siempre. | Resultado |
| `outcome` · `outStock` · `outOrder` · `outTest` | Lo que va a pasar · +{qty} × {name} a Existencias. · {qty} × {name} para el pedido #{folio}. · {qty} × {name}: prueba, no suma a Existencias. | Aviso verde |
| `outPartWait` · `outJoin` · `outJoinOrder` · `outFailed` | {qty} × {name}, parte {color}: falta(n) {missing}. · +{qty} × {name} completos a Existencias. · {qty} × {name} completos para el pedido #{folio}. · {qty} de {name} falló / fallaron: pérdida. | Mismo aviso, partes y fallos |
| `needPrinter` · `needRows` · `needQty` | Elegir la impresora de la placa. · Agregar al menos una pieza. · Cada renglón lleva al menos una pieza. | Al registrar sin eso |
| `saved` · `joined` | Placa registrada. · Se juntó / juntaron {count} pieza(s) completa(s). | Aviso al guardar |
| `partsTitle` · `partsSub` · `partsList` | En partes · Piezas con una parte impresa que esperan las demás · Partes que esperan | Bloque de Producción |
| `readyLine` · `missingLine` · `partReady` · `partReadyN` · `partName` | Lista: {ready} · Falta(n): {missing} · parte {color} ({date}) · {qty} de parte {color} ({date}) · parte {color} | Línea de cada pieza en partes |
| `register` · `discard` · `discardTitle` · `discardPart` · `discardQty` · `discardNote` · `discarded` | Registrar placa · Descartar · Descartar partes de {name} · Parte · Cantidad · Las partes descartadas son pérdida con su costo y dejan de esperar. · Se descartó / descartaron {count} parte(s). | Botones y diálogo de descartar *(descartar no está en la maqueta)* |
| `partRun` | Parte de {filament} | En la lista de Producción, bajo un renglón de una parte |

## 9.18 Textos de la ronda 10 · Opciones al vender (`mejoras/ronda-10.md §3`, fase D)

En `es.ts › screens.calculator` (la pieza, `reference/ronda-10/pieza-opciones.html`):

| Clave | Texto | Dónde |
|---|---|---|
| `options` · `optionsSub` · `optionsHint` | Opciones al vender · Se eligen al vender o en el pedido; no cambian lo que se imprime · Ejemplos: correa, grabado con nombre, empaque de regalo. El costo y la ganancia de cada venta salen con lo que elija el cliente. | Panel de la pieza |
| `addGroup` · `editGroup` · `editGroupOf` | Agregar grupo de opciones · Editar grupo · Editar grupo {name} (nombre accesible) | Panel |
| `groupRequired` · `groupOptional` · `pieceWord` | Obligatorio · elige {n} · Opcional · hasta {n} · pieza (ronda 11; antes «Obligatoria · una por {piece}») | Etiqueta del grupo; `{piece}` es la primera palabra del nombre de la pieza («llavero») |
| `colOption` · `colOptionSupply` · `colOptionCost` · `colOptionDelta` · `colOptionHas` · `noSupply` · `delta` | Opción · Usa (ronda 11; antes «Insumo que se usa») · Costo · Precio extra · Hay · Sin insumo · +{amount} | Tabla del grupo |
| `groupNew` · `groupTitle` · `groupName` · `groupNamePlaceholder` | Nuevo grupo de opciones · Grupo «{name}» · Nombre del grupo · Correa, grabado, empaque | Diálogo del grupo *(no está en la maqueta: se edita como los demás diálogos)* |
| `requiredLabel` · `required` · `optional` · `requiredHint` | ¿Hay que elegir? · Obligatorio · Opcional · Obligatorio: no se puede vender sin elegir. Opcional: se puede vender sin ninguna. (ronda 11, `reference/ronda-11/grupo.html`) | Diálogo |
| `optionName` · `optionNamePlaceholder` · `optionSupply` · `optionCost` · `optionDelta` · `optionNth` · `optionSupplyHint` | Nombre de la opción · Negra · Insumo de {name} · Costo de {name} · Precio extra de {name} · opción {n} · Con insumo, su costo es el del insumo y se descuenta uno por pieza al vender; sin insumo, se escribe el costo. | Renglones del diálogo |
| `addOption` · `removeOption` · `removeGroup` · `saveGroup` · `groupSaveNote` | Agregar opción · Quitar opción · Quitar grupo · Listo · Se guarda con la pieza. | Diálogo |
| `groupNeedsName` · `groupNeedsOption` | Escribir el nombre del grupo. · Agregar al menos una opción con nombre. | Aviso al dar «Listo» |
| `groupNeedsMore` | Para elegir {n} sin repetir hacen falta al menos {n} opciones. | Aviso al dar «Listo» en un grupo obligatorio de varias sin repetir (ronda 11) |
| `optionsMore` · `optionsCharge` · `gainRange` · `theOptions` | Más {group}: de {min} a {max}. · Con {option} se cobra {price}. · a {amount} según {group} · las opciones | Resultado de la pieza: «Más la correa: de $4.00 a $12.00. Con correa de piel se cobra $140.00.» y la ganancia «$102.17 a $114.17 según la correa»; con más de un grupo, «las opciones» |

En `es.ts › screens.saleOptions` (armar venta o pedido, `reference/ronda-10/vender-opciones.html`):

| Clave | Texto | Dónde |
|---|---|---|
| `option` · `optionDelta` · `optionNoStock` · `optionNoStockDelta` · `soldOut` | {name} · {count} · {name} +{amount} · {count} · {name} · {name} +{amount} · {name} · agotada | Cada opción del switch («Negra · 8», «De piel +$20 · 5», «Roja · agotada») |
| `none` | Ninguna | Primera opción de un grupo opcional |
| `anotherF` · `anotherM` | Otra {group} · Otro {group} | «Otra correa», «Otro grabado»: otra línea de la misma pieza |
| `hint` | Se elige para cada pieza de la línea; para otra elección, otra línea. | Bajo el switch |
| `suppliesOutSale` · `suppliesOutOrder` · `supplyCount` | Salen de Insumos: {list}. · Salen de Insumos al terminar el pedido: {list}. · {count} {name} | Bajo las líneas |
| `chosen` | {group}: {name} | Bajo el artículo en la venta y el pedido («Correa: Negra») |

Errores (ya publicados en la fase B): `OPTION_REQUIRED` «Falta elegir {group}.» (el armado lo dice antes de guardar, con el artículo: «Falta elegir la correa.») y `OPTION_OUT_OF_STOCK` «Solo hay {available} de «{option}».».

## 9.19 Textos de la ronda 10 · Filamento y variantes en la placa (fases E y F)

La placa usa los textos de `screens.filSwap` que ya tenía el diálogo de una pieza («Cambiar filamento», «en lugar de {name}», la nota de gramos, «Guardar también como variante «{label}»», «Ya tienes la variante «{label}».», «Usarla», «Se guardó la variante «{label}».»). Nuevo en `screens.plate`:

| Clave | Texto | Dónde |
|---|---|---|
| `asVariantName` | {name} · {label} (variante nueva) | «Lo que va a pasar» de un renglón que también se guarda como variante |

## 9.20 Textos de la ronda 11 · Opciones que son productos en la pieza (`mejoras/ronda-11.md §2–§3`, fase C)

En `es.ts › screens.calculator` (`reference/ronda-11/pieza-*.html`, `grupo.html`):

| Clave | Texto | Dónde |
|---|---|---|
| `groupRepeat` | se pueden repetir | Etiqueta del grupo: «Obligatorio · elige 3 · se pueden repetir» |
| `usesSupply` · `usesProduct` · `usesNothing` · `productUnits` | Insumo · Producto · Nada · {name} · {units} | Columna «Usa» |
| `howMany` · `howManyHint` · `one` · `several` · `perPiece` · `pickCountLabel` | ¿Cuántas se eligen? · Por cada {piece} · Una · Varias · por {piece} · Cuántas se eligen por {piece} | Diálogo del grupo |
| `repeat` · `repeatHint` · `exactly` · `upTo` | Se pueden repetir · Por ejemplo, 2 de una opción y 1 de otra. · Al vender hay que elegir exactamente {n}. · Al vender se eligen hasta {n}. | Diálogo del grupo |
| `uses` · `usesOf` · `aSupply` · `aProduct` · `nothing` · `unitsOf` | ¿Qué usa? · ¿Qué usa {name}? (nombre accesible) · Un insumo · Un producto · Nada (se escribe el costo) · Piezas de {product} por cada {name} | Renglón de la opción |
| `productHint` · `productOwn` | Sale de las existencias de {product}: hay {free}. Costo por pieza {cost}. Si no hay, la opción sale agotada al vender y en un pedido se imprime. · «{product}» sigue siendo su propio producto: se imprime, tiene existencias y se puede vender sola. Aquí solo se descuenta cuando el cliente la elige. | Opción de producto; bajo el grupo |
| `optionsMoreParts` · `partRange` · `partOne` · `partCount` · `and` | Más {parts}. · {what} ({min} a {max}) · {what} ({amount}) · {n} {name} · y | «Más el llavero ($3.00 a $5.00) y 3 teclas ($3.60).» |
| `optionOne` · `gainWith` | {option}: costo {cost} y se cobra {price}. · {option}: {amount} | Una sola opción opcional: «Con base: costo $24.00 y se cobra $100.00.» y «con base: $76.00» |

En `es.ts › screens.stock`: `optionIn` = «Va como opción en {names}» (bajo el nombre en Existencias, `reference/ronda-11/existencias.html`). En `screens.stock.kinds`: `option` = «Salió como opción» (fase B).

## 9.21 Textos de la ronda 11 · Vender, pedidos y Reportes (`mejoras/ronda-11.md §2–§3`, fase D)

| Clave | Texto | Dónde |
|---|---|---|
| `saleOptions.anotherLine` | Otra línea | Botón de otra línea en una pieza con opciones de producto o de varias |
| `saleOptions.pickHead` · `has` · `out` · `more` · `less` | Elige {n} · llevas {m} · hay {count} · agotada · Una más de {name} · Una menos de {name} | Grupo de «Varias» (+ y −, nombres accesibles) |
| `saleOptions.pickCount` | {count} {name} | «Teclas: 2 Letra negra, 1 Letra amarilla» bajo el artículo y en los documentos |
| `saleOptions.missing` · `missingMany` | Falta 1 de {group}: {piece} lleva {n}. · Faltan {count} de {group}: {piece} lleva {n}. | Aviso al guardar (caso L2) |
| `saleOptions.productsOutSale` · `productsOutOrder` · `productCount` | Salen de Existencias para las opciones: {list}. · Para las opciones: {list}; lo que no hay se imprime. · {count} {name} | Bajo las líneas |
| `order.optionOf` | Para las opciones de {name} | Artículo del pedido que es pieza de una opción |
| `reports.usedInOptions` · `usedInOptionsItem` | Usadas en opciones (no cuentan como venta suya): {list}. · {count} {name} | Reportes (caso M1) |

## 9.22 Textos de la ronda 11 · Varios colores en la placa (`mejoras/ronda-11.md §4`, fase E)

En `es.ts › screens.plate`:

| Clave | Texto | Dónde |
|---|---|---|
| `oneColour` · `manyColours` · `coloursOf` | Un color · Varios colores · Colores de {name} (nombre accesible) | Switch del renglón |
| `changes` · `changesOf` · `changesSlot` | Cambia · Qué filamento cambia en {name} · {name} | Qué filamento cambia |
| `colour` · `chooseColour` · `ownColour` · `colourQty` · `colourFailed` · `otherColour` · `removeColour` | Color {n} · Elegir color… · el de la pieza · Piezas en {name} · Fallaron en {name} · Otro color · Quitar {name} | Una línea por color |
| `inColour` | {name} en {colour} | «Lo que va a pasar»: «+20 × Tecla en PLA Amarillo a Existencias.» |

## 9.23 Textos de la ronda 12 · Existencias y vender al promedio (`mejoras/ronda-12.md §2 y §7`, fase C)

En `es.ts › screens.stock` y `screens.builder`:

| Clave | Texto | Dónde |
|---|---|---|
| `stock.avgLine` | Costo promedio {cost} c/u · valor {value} | Bajo el nombre de la pieza en la lista (si el promedio no es el costo de la pieza) y en su cajón |
| `stock.colUnitCost` · `stock.colAfter` · `stock.colAvg` | Costo c/u · Hay · Promedio | Columnas de Movimientos del cajón |
| `stock.costHint` | Cada pieza que entra suma su costo real; el promedio es como el costo por gramo de un filamento. Las que salen (ventas, opciones, pérdidas) salen al promedio y no lo cambian. | Bajo los movimientos |
| `builder.costFromStock` | promedio de {count\|la\|las} {count} en existencias | Bajo Costo al vender un renglón de Existencias a otro costo que el de la pieza |

## 9.24 Textos de la ronda 12 · La pieza y Productos con el costo real (`mejoras/ronda-12.md §3 y §7`, fase D)

En `es.ts › screens.calculator` y `screens.products`:

| Clave | Texto | Dónde |
|---|---|---|
| `calculator.realCost` · `calculator.realCostSub` | Costo real · de lo que ya imprimiste | Título del bloque bajo el desglose de la pieza |
| `calculator.realStock` · `calculator.realStockSub` | En existencias · {count} {count\|pieza\|piezas} · promedio | Renglón del bloque (solo con piezas) |
| `calculator.realPlate` · `calculator.realPlateSub` | Última placa · {date} · {count} {count\|pieza\|piezas} · {grams} y {time} c/u | Renglón del bloque (con una impresión con costo real) |
| `calculator.realSingle` · `calculator.realSingleSub` | Una sola · lo de arriba, si se imprime sola | Renglón del bloque (el maquetado decía «si la imprimes sola»: va impersonal, `§1`) |
| `calculator.realHint` | La ganancia y los avisos usan el costo de existencias. Si no hay, el de la última placa; si nunca se ha impreso, el de una sola. | Bajo los renglones |
| `calculator.withReal` | con el costo real ({cost}) | Bajo la ganancia de la pieza cuando usa el costo real |
| `calculator.aboveFloorReal` | Arriba del precio mínimo: {floor} (margen {minPct} sobre el costo real) | El aviso del precio con el costo real |
| `calculator.floorSingle` | Precio mínimo · una sola | El atajo de precio mínimo cuando la pieza usa el costo real (ajuste: el atajo sigue con el costo de una sola) |
| `products.withReal` · `products.realCostLabel` | con el costo real · Costo real | Bajo el costo en la lista de Productos y en el panel de variantes · etiqueta del costo en la ficha |

## 9.25 Textos de la ronda 12 · «Usar lo de la última placa» (`mejoras/ronda-12.md §4 y §7`, fase E)

En `es.ts › screens.builder.batch`:

| Clave | Texto | Dónde |
|---|---|---|
| `batch.useLast` · `batch.use` | Usar lo de la última placa · Usar | Bajo el lote de un artículo de pedido (armar y poner en producción) cuando la pieza tiene placa |
| `batch.lastMeta` | {date} · {count} {count\|pieza\|piezas} · {time} · {grams} → {each} | Lo que dio la última placa |
| `batch.lastMetaParts` | De la última placa de cada parte → {each} | Una pieza impresa por partes |
| `batch.lastEach` | {time} y {grams} c/u | Lo de cada pieza |
| `batch.fromLast` | De la última placa | Columna y etiqueta del lote lleno con «Usar» |
