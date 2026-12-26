# 12 · API

Contrato completo entre la interfaz y el servidor: **cada operación con su entrada, su salida y sus errores**. Es la versión detallada de `08 › Forma de la API`. Los esquemas Zod de `packages/contract` se escriben a partir de este documento; si algo cambia, cambia aquí primero.

Los nombres de los casos de uso son los de `06 §16`. Los textos en español de cada error están en `13`.

---

## 1. Reglas generales

| Tema | Regla |
|---|---|
| Base | `/api/v1`. Un cambio que rompa compatibilidad crea `/api/v2`; no se modifica la versión publicada |
| Formato | JSON UTF-8. Claves en `camelCase` en inglés (`unitCostCents`, `dueOn`) |
| Dinero | **Enteros en centavos**, claves terminadas en `Cents`. La interfaz formatea; nunca se manda un decimal de pesos |
| Gramos, horas, porcentajes | Números con un decimal (g), dos (h) y dos (%). Claves `grams`, `hours`, `…Pct` |
| Fechas | Día de calendario: `"2026-11-01"`. Momento: ISO 8601 en UTC (`"2026-11-01T18:30:00Z"`) |
| Ids | UUID v7 en texto |
| Sesión (local) | Encabezado `Authorization: Bearer <secreto de arranque>`. Lo agrega la ventana de Electron (o el proxy de Vite en desarrollo); el código de la interfaz no maneja el secreto |
| Sesión (nube) | Cookie `HttpOnly; Secure; SameSite=Lax` + encabezado `X-CSRF-Token` en toda petición que escribe (fase 5) |
| Contexto | Cada ruta resuelve `ctx = { workspaceId, userId, role }` **antes** de hacer nada. Un id de otro negocio responde `404` |
| Rastreo | Toda respuesta trae `X-Request-Id`. Los errores 500 además traen `errorId` en el cuerpo |
| Idempotencia | Las transiciones de estado se protegen por **estado**, no por llave: repetir `deliver` responde `409 ORDER_INVALID_STATE`. La interfaz además deshabilita el botón mientras la petición está en curso |
| Concurrencia | Una persona por negocio en esta etapa: sin control de versiones por registro. En la fase 5 se agrega `If-Match` con `updatedAt` |

### Éxito

```json
{ "data": { … }, "warnings": [ { "code": "FILAMENT_SHORTFALL", "details": { … } } ] }
```
- `data` es el recurso resultante (o el resumen de la operación). `warnings` es opcional: la operación **se hizo**, pero hay algo que avisar.
- Las listas devuelven `data: { items, page, pageSize, total }`. Parámetros: `page` (desde 1), `pageSize` (50 por defecto, máximo 200), `q` (texto), `sort` (`campo` o `-campo`), `from` y `to` (fechas).
- Una escritura **devuelve el recurso ya actualizado**; la interfaz no necesita volver a pedirlo.

### Error

```json
{ "code": "INSUFFICIENT_STOCK", "message": "Not enough free stock for 2 items", "details": { … }, "errorId": "…" }
```
- `code`: estable, en `UPPER_SNAKE`. La interfaz lo traduce a español con `13`.
- `message`: inglés, para quien depura. **Nunca** se muestra a la persona.
- `details`: los datos con que la interfaz arma el texto (cantidades, nombres, folios). Nunca trazas ni SQL.
- `errorId`: solo en `5xx`; también queda en el registro.
- Un error de validación trae `details.fields = [ { path: "items[0].qty", rule: "too_small", params: { min: 1 } } ]`.

### Códigos HTTP

| Código | Cuándo |
|---|---|
| 200 / 201 / 204 | Éxito / creado / borrado sin cuerpo |
| 401 | Sin sesión o sesión vencida |
| 403 | Sin permiso por rol o por plan (fase 5). Nunca para ids de otro negocio |
| 404 | No existe **o es de otro negocio** |
| 409 | Choca con el estado actual de los datos (estado del pedido, existencias, nombre repetido, tiene historial) |
| 413 / 415 | Archivo o cuerpo demasiado grande / tipo no admitido |
| 422 | El cuerpo tiene forma válida pero rompe una regla (monto mayor al permitido, sin artículos) |
| 429 | Demasiadas peticiones (fase 5, ver `15`) |
| 500 / 503 / 507 | Falla inesperada / la app se está iniciando o migrando / disco lleno |

---

## 2. Catálogo de errores

"Siempre posibles" en cualquier operación: `UNAUTHENTICATED` (401), `VALIDATION_ERROR` (422), `NOT_FOUND` (404), `PAYLOAD_TOO_LARGE` (413), `RATE_LIMITED` (429), `INTERNAL_ERROR` (500), `SERVICE_UNAVAILABLE` (503), `STORAGE_FULL` (507). Las tablas de cada área solo listan los de negocio.

| Código | HTTP | `details` | Cuándo |
|---|---|---|---|
| `VALIDATION_ERROR` | 422 | `fields[]` | Falta un dato, formato inválido, fuera de rango, fecha final antes de la inicial |
| `UNAUTHENTICATED` | 401 | — | Sin sesión / secreto incorrecto |
| `FORBIDDEN` | 403 | `capability` | El rol no puede hacerlo (fase 5) |
| `PLAN_LIMIT` | 403 | `capability`, `limit` | El plan no permite más (fase 5) |
| `NOT_FOUND` | 404 | `entity` | No existe o es de otro negocio |
| `PAYLOAD_TOO_LARGE` | 413 | `maxBytes` | Cuerpo mayor al límite de la ruta |
| `FILE_TOO_LARGE` | 413 | `maxMb` | Archivo mayor al límite: imágenes 8 MB (logos) o 12 MB (fotos de pieza e impresión); copia de seguridad al importar 100 MB en local y 50 MB en la nube (`15 §4`) |
| `UNSUPPORTED_IMAGE` | 415 | `accepted[]` | No es JPG, PNG o WebP, o no se puede leer |
| `RATE_LIMITED` | 429 | `retryAfterSec` | Demasiadas peticiones |
| `STORAGE_FULL` | 507 | — | No hay espacio en el disco al escribir (solo local); lo anterior queda intacto |
| `INTERNAL_ERROR` | 500 | — (+`errorId`) | Falla inesperada; lo hecho se revirtió completo |
| `SERVICE_UNAVAILABLE` | 503 | — | Arrancando o aplicando migraciones |
| `RESTORE_CONFLICT` | 409 | `entity`, `reason` | "Deshacer" ya no es posible (el nombre ya lo usa otro registro) |
| `PRODUCT_IN_ACTIVE_ORDERS` | 409 | `count`, `folios[]` | Eliminar una pieza que está en pedidos sin entregar |
| `PRODUCT_HAS_STOCK` | 409 | `onHand` | Eliminar una pieza con existencias físicas |
| `PRODUCT_HAS_VARIANTS` | 409 | `count` | Eliminar una original que aún tiene variantes vivas (ronda 2) |
| `STOCK_TRACKING_HAS_STOCK` | 409 | `onHand` | Dejar de llevar existencias con piezas en la repisa |
| `COLLECTION_EMPTY` | 422 | — | Colección sin piezas |
| `NO_PRODUCTS` | 409 | — | Crear una colección sin que existan piezas |
| `LINE_ITEMS_REQUIRED` | 422 | — | Venta o pedido sin artículos |
| `CUSTOMER_REQUIRED` | 422 | — | Pedido sin cliente |
| `INSUFFICIENT_STOCK` | 409 | `items[]` (`productId`, `name`, `requested`, `free`) | Venta que pide más de lo libre |
| `PAYMENT_EXCEEDS_BALANCE` | 422 | `balanceCents` | Abono o pago mayor al saldo |
| `REFUND_EXCEEDS_PAID` | 422 | `paidCents` | Reembolso mayor a lo pagado |
| `SALE_ALREADY_RETURNED` | 409 | — | Devolver una venta ya devuelta |
| `ORDER_INVALID_STATE` | 409 | `status`, `expected[]` | Transición que no corresponde al estado actual |
| `ORDER_NOT_ACTIVE` | 409 | `status` | Modificar un pedido entregado o cancelado |
| `PRINTER_ASSIGNMENT_REQUIRED` | 422 | `count`, `lineItemIds[]` | Poner en producción con artículos sin impresora |
| `NO_PRINTERS` | 409 | — | Producir sin impresoras registradas |
| `CUSTOMER_NAME_EXISTS` | 409 | `name` | Nombre de cliente repetido (sin importar mayúsculas ni acentos) |
| `CUSTOMER_HAS_HISTORY` | 409 | `orders`, `sales` | Eliminar un cliente con pedidos o ventas |
| `CHANNEL_NAME_EXISTS` | 409 | `name` | Canal repetido |
| `CHANNEL_IN_USE` | 409 | `name`, `sales`, `orders` | Quitar un canal con ventas o pedidos (se puede renombrar) |
| `LAST_CHANNEL` | 409 | — | Quitar el único canal |
| `NO_SPOOL_FOR_FILAMENT` | 409 | — | Registrar movimiento o usar un filamento sin rollos |
| `NO_SPOOLS` | 409 | — | Registrar una impresión sin ningún rollo |
| `SPOOL_INSUFFICIENT` | 422 | `availableGrams` | Descontar de un rollo más de lo que tiene (también al elegir rollo en `logPrintRun`) |
| `SPOOL_NOT_IN_FILAMENT` | 422 | `spoolId` | Elegir, al imprimir o al poner en producción, un rollo que es de otro filamento (ronda 4) |
| `SPOOL_ALREADY_EMPTY` | 409 | — | Terminar un rollo que ya está vacío (≤ 0.5 g) (ronda 4) |
| `WEIGHT_OUT_OF_RANGE` | 422 | `maxGrams` | Pesar un rollo y que lo que queda (báscula − carrete vacío) sea negativo o mayor que sus gramos × 1.05 (ronda 4) |
| `REFERENCE_COST_REQUIRED` | 422 | — | Agregar un rollo sin costo cuando el filamento no tiene compras con costo, su material tampoco y no hay precio de referencia (ronda 4, `04 §1`) |
| `SUPPLY_NAME_EXISTS` | 409 | `name` | Insumo repetido |
| `SUPPLY_IN_USE` | 409 | `products`, `orders` | Eliminar un insumo que usan piezas; o cambiar «Se usa en» de un insumo que alguna pieza o pedido ya usa (ronda 5) |
| `SUPPLY_NOT_FOR_PIECES` | 422 | `supplyId` | Un insumo de uso Pedidos en una pieza (`saveProduct`) |
| `SUPPLY_NOT_FOR_ORDERS` | 422 | `supplyId` | Un insumo de uso Piezas en un pedido (`createOrder`, `updateOrder`) |
| `SUPPLY_REASON_REQUIRED` | 422 | — | Un ajuste de insumo sin razón |
| `ORDER_SUPPLY_INVALID` | 422 | `supplyId`, `field` | `field` = `quantity` (≤ 0, más de 100,000 o más de dos decimales) o `duplicate` |
| `BATCH_INVALID` | 422 | `productId`, `field` | `field` = `minutes` (no entero, menor que 1 o mayor que 100,000), `grams` (negativo o mayor que 100,000), `filament` (uno de este negocio que la pieza no usa, o repetido; un `filamentId` que no es de este negocio responde `NOT_FOUND` 404 con `entity: filament`) o `piece` (una pieza que no se imprime en ese artículo o repetida) |
| `SUPPLY_INSUFFICIENT` | 422 | `available` | Usar más de lo que hay |
| `COUNT_UNCHANGED` | 422 | — | Ajuste cuyo conteo coincide con el actual |
| `PRINTER_HAS_QUEUE` | 409 | `name`, `jobs` | Eliminar una impresora con trabajos en cola |
| `PRINT_RUN_NOT_FAILED` | 422 | `runId` | Ligar a un pedido una impresión que no es fallida (ronda 6) |
| `QUOTE_NOT_EDITABLE` | 409 | `folio` | Cambiar una cotización que ya se aceptó (ronda 7) |
| `QUOTE_ITEM_INVALID` | 422 | `index`, `field` | Un artículo de la cotización sin nombre (pieza estimada) o con filamentos repetidos o insumos que no son de piezas (ronda 7) |
| `QUOTE_ALREADY_ACCEPTED` | 409 | `folio` (el del pedido) | Aceptar o eliminar una cotización que ya es un pedido (ronda 7) |
| `QUOTE_NEEDS_CUSTOMER` | 422 | — | Crear el pedido de una cotización sin cliente (ronda 7) |
| `QUOTE_ITEM_NOT_PRODUCT` | 422 | `itemId` | Aceptar sin decir cómo guardar un artículo con cambios (variante) o una pieza estimada (producto) (ronda 7) |
| `CANCEL_LOSS_NOT_APPLICABLE` | 422 | — | Mandar `lossCents` al cancelar un pedido que no descontó filamento sin registrar sus impresiones (ronda 7) |
| `PRINT_RUN_NEEDS_PIECE_OR_LABEL` | 422 | — | Registrar una impresión sin pieza y sin nombre (ronda 7) |
| `RECALC_NOTHING_TO_DO` | 409 | — | Recalcular lo gastado cuando todo cuadra con los pedidos (ronda 7, ajuste) |
| `SPLIT_TOTAL_MISMATCH` | 422 | `purchaseId`, `diffCents` | La suma de las partes de un insumo no da lo pagado, a un centavo (ronda 7; `diffCents` > 0 falta, < 0 sobra) |
| `SUPPLY_ARCHIVED` | 409 | `supplyId` | Usar o dividir un insumo que ya se dividió (ronda 7) |
| `ORDER_NOT_CORRECTABLE` | 409 | `status` | Corregir lo gastado de un pedido cancelado (ronda 7) |
| `CORRECTION_INVALID` | 422 | `supplyId`, `field` (`quantity` \| `reason` \| `duplicate` \| `lineItemId` \| `consumption` \| `purchases` \| `usedIn` \| `part`) | Cantidades, razón o partes inválidas, o nada que corregir (ronda 7) |
| `CORRECTION_NOT_LAST` | 409 | `blockedBy[]` | Deshacer una corrección mientras otra posterior toca lo mismo (ronda 7) |
| `CORRECTION_ALREADY_UNDONE` | 409 | — | Deshacer una corrección ya deshecha (ronda 7) |
| `PRINT_RUN_LOCKED` | 409 | `reason` (`order_history` \| `order_delivered` \| `pieces_unavailable`), `pieces` | Eliminar un registro que no se puede deshacer (`04 §8`) |
| `CONFIRMATION_REQUIRED` | 422 | — | Operación destructiva sin `confirm: true` |
| `IMPORT_INVALID_FILE` | 422 | `reason` | Copia ilegible, truncada o con datos inválidos |
| `IMPORT_UNSUPPORTED_VERSION` | 422 | `found`, `supported` | Copia de una versión que la app no entiende |
| `OPTION_REQUIRED` | 422 | `productId`, `group` | Vender o pedir una pieza sin elegir la opción de un grupo obligatorio (ronda 10 §3.2) |
| `OPTION_OUT_OF_STOCK` | 422 | `optionId`, `option`, `available` | En una venta, las líneas piden más de lo que hay del insumo de una opción (caso O2) o de las piezas libres del producto de una opción, contando las líneas de ese producto (caso M2) |
| `PARTS_NOT_WAITING` | 409 | `waiting` | Descartar más partes de las que esperan (ronda 10 §2.5) |
| `OPTION_PICK_COUNT` | 422 | `productId`, `group`, `pickCount`, `picked` | Un grupo de «Varias» con otra cuenta: obligatorio, exactamente `pickCount`; opcional, hasta `pickCount` (ronda 11 §3) |
| `OPTION_NO_REPEAT` | 422 | `productId`, `group`, `option` | Una opción elegida más de una vez en un grupo sin «Se pueden repetir» (ronda 11 §3) |
| `PRODUCT_USED_AS_OPTION` | 409 | `name`, `usedIn` | Eliminar un producto que es opción de otra pieza (ronda 11 §2) |

Reservados para la fase 5 (se definen en `16`): `INVALID_CREDENTIALS`, `EMAIL_TAKEN`, `TOKEN_EXPIRED`, `ACCOUNT_LOCKED`, `SUBSCRIPTION_INACTIVE`.

### Avisos (`warnings`): la operación sí se hizo

| Código | `details` | Dónde aparece |
|---|---|---|
| `STOCK_SHORT` | `missing` | `acceptOrder`: no alcanzaron las piezas planeadas de existencias; el resto se imprime |
| `FILAMENT_SHORTFALL` | `items[]` (`filamentId`, `name`, `missingGrams`) | `startProduction`, `logPrintRun`: se descontó lo que había y faltó |
| `ORDER_WAITING_OTHER_PRINTERS` | `orderNumber`, `printerNames[]` | `finishQueueEntry`: el pedido aún tiene trabajos en otras impresoras |
| `PRODUCTS_MISSING` | `count` | `GET /sales/:id` y `/orders/:id` al editar: piezas que ya no existen en el catálogo |
| `BATCH_DISCARDED` | `productId`, `name`, `from`, `to` | `createOrder`, `updateOrder`, `acceptOrder`, `restoreOrder`, `startProduction`: las piezas por imprimir cambiaron y se quitó el lote (ronda 5, `04 §4`) |
| `FILAMENT_NOT_RETURNED` | — | `deletePrintRun` de un registro anterior sin movimientos de rollo |

---

## 3. Tipos comunes

```
LineItemInput = {
  kind: 'piece' | 'set',
  productId?: Id,            // si kind = 'piece'
  collectionId?: Id,         // si kind = 'set'
  qty: int ≥ 1,
  priceCents: int ≥ 0,       // el precio unitario que se cobra
  fromStock?: { [productId]: int },  // solo pedidos: cuántas salen de la repisa
  printBatches?: [{ productId, minutes, grams: [{ filamentId, grams }] }],  // solo pedidos (ronda 5): el tiempo y los gramos del laminador de la placa de cada pieza que se imprime
  filamentOverrides?: FilamentOverride[],  // ronda 10: solo artículos de pieza; la pieza en otro filamento
  options?: (Id | { optionId: Id; count: number })[]  // ronda 10 §3.2: solo artículos de pieza; una opción por grupo. Ronda 11 §3: en un grupo de «Varias», { optionId, count } (un id solo = una vez)
}
FilamentOverride = { slot: int 0–11, filamentId: Id, grams?: number > 0 (un decimal, por pieza) }
FilKey = '' | 'slot:filamentId,…'   // una repisa de Existencias: '' = el filamento de la pieza
```
**Otro filamento (ronda 10, `04 §2` y `§5`).** `slot` es la posición del filamento en la lista de la pieza. Sin `grams`, el servidor pasa los gramos de la pieza al nuevo material por densidad (caso R10.1). El servidor guarda solo los cambios reales (un cambio al filamento de la pieza no se guarda), valida cada filamento (de otro negocio → 404) y cada ranura (una que la pieza no tiene o repetida → `VALIDATION_ERROR` con `path` `…filamentOverrides[i].slot`) y **calcula el costo** con esos filamentos; el precio de lista es el de la pieza. Las piezas del artículo salen de —o entran a— la repisa de ese filamento. Un set con `filamentOverrides` → `VALIDATION_ERROR`. Un artículo sin cambio responde **igual que antes** (sin `filamentOverrides`); uno con cambio trae `filamentOverrides` y `filaments[] { slot, filamentId, name, hex, grams, changed }`.
**Opciones al vender (ronda 10 §3).** El servidor valida que cada opción sea de esa pieza y una por grupo (si no, `VALIDATION_ERROR` en `items[i].options`), que cada grupo obligatorio tenga la suya (`OPTION_REQUIRED`) y, en una venta, que el insumo alcance sumando todas las líneas (`OPTION_OUT_OF_STOCK`, caso O2). Guarda la foto de las opciones en el artículo (`options[]` con su costo y su precio extra): `listCents` = lista de la pieza + extras; `costCents` = costo de la pieza + costo de las opciones. El insumo de cada opción (uno por pieza) sale al registrar la venta, o al marcar listo el pedido; borrar la venta o devolverla con reingreso lo regresa (una venta de pedido no lo mueve: lo gastó el pedido). Un artículo sin opciones responde igual que antes (sin `options`).

**Opciones que son productos y grupos de varias (ronda 11 §2–§3, §6).** En un grupo de «Varias» se eligen exactamente `pickCount` si es obligatorio o hasta `pickCount` si es opcional (`OPTION_PICK_COUNT`); sin «Se pueden repetir», cada opción una vez (`OPTION_NO_REPEAT`). La foto de cada opción lleva `count` (las de antes, `1`) y, si usa un producto, `kind: 'product'`, `productId`, `filKey` y `units`; `listCents` y `costCents` suman extra y costo × `count`. **En una venta**, las piezas del producto de una opción salen de Existencias de la repisa de su filamento (movimiento `option`, con la venta) una sola vez; lo que piden las líneas de ese producto y las opciones juntas debe estar libre (`OPTION_OUT_OF_STOCK` nombra la opción); no cuentan como venta de ese producto. Eliminar la venta o devolverla con reingreso las regresa (también las de una venta de pedido, al devolver con reingreso). Un producto que no lleva existencias no se limita ni se mueve. **En un pedido**, el servidor agrega después de los artículos uno por cada artículo y repisa de esas piezas (`optionOf` = el artículo que las eligió; precio, lista y costo 0: su costo va en ese artículo; pide todo de Existencias): al aceptar se aparta lo libre y lo que falta se imprime (cola, «Poner en producción» le asigna impresora como a cualquiera; no admite lotes ni cambio de filamento), y al entregar sale con el pedido; la venta de la entrega no los copia. Ninguna de estas reglas aplica si no se usa lo nuevo: los cuerpos y respuestas de antes son iguales.
**Preparación (ronda 10 §2.1, caso P1).** En un pedido, las piezas que se imprimen comparten la preparación: cada una cuesta con tiempo por pieza + preparación ÷ las que se imprimen (sin lote del laminador; con lote manda el lote). Una venta cuesta cada pieza como una sola (preparación completa). La cola y las horas suman la preparación una vez por artículo.
**Lo que el servidor agrega y la interfaz nunca manda:** `name`, `listCents`, `costCents`, `extrasCents`, `parts` (las partes del set) — la foto del momento (`04 §4`). Si la interfaz mandara un costo, se ignora. El `name` de una pieza (y de cada parte de un set) es su `displayName` del momento: una variante se guarda como “original · etiqueta”; cambiar la etiqueta después no reescribe ventas ni pedidos ya guardados. Los nombres de `INSUFFICIENT_STOCK`, la búsqueda (que también busca en `variant_label`), las partes de las colecciones y la clasificación de Reportes (cada variante por separado) usan `displayName`.

```
LineItem   = LineItemInput + { id, name, listCents, costCents, parts?, printerId? }
Payment    = { id, on: Date, amountCents (negativo = reembolso), note }
Breakdown  = { materialCents, powerCents, machineCents, extrasCents, failureReserveCents, costCents }
Page<T>    = { items: T[], page, pageSize, total }
```

---

## 4. Sistema, ajustes y negocio

| Operación | Entrada | Salida | Errores |
|---|---|---|---|
| `GET /health` (sin sesión) | — | `{ ok, version, schemaVersion }` | — |
| `GET /me` | — | `{ user, workspace, role }` | — |
| `GET /settings` | — | `{ settings, channels[], catalogs }` donde `catalogs = { materials, colors, brands, customerTypes, expenseCategories }` (cada material trae `density`, g/cm³ o `null` = sin densidad, ronda 10; cada categoría de gasto trae `isMaterialPurchase`: es compra de material o equipo, ronda 9; el orden es el de las pantallas: las de siempre, las de material y «Otros» al final). `settings` incluye `lastBackupOn` (solo lectura: lo fija `exportWorkspace`) y `costAvgPurchases` (1–10). Cada marca de `catalogs.brands` trae `tareGrams` (peso del carrete vacío que guardó `weighSpool`, o `null`) | — |
| `updateSettings` · `PATCH /settings` | Cualquiera de: `kwhPriceCents`, `failurePct`, `purgePct`, `minMarginPct`, `formulaMarginPct`, `costAvgPurchases` (entero 1–10: compras con costo que forman el costo por gramo de un filamento, `04 §1`), `business { name, trade, phone, email, city, quoteValidDays, footer }` | `settings` | — |
| `setMaterialDensity` · `PUT /settings/material-density` (ronda 10) | `{ material (1–40), density: 0.5–3 con dos decimales \| null }`. Un material que no está en la lista se agrega | `catalogs.materials` | `VALIDATION_ERROR` |
| `addChannel` · `POST /channels` | `{ name, commissionPct }` | `channel` | `CHANNEL_NAME_EXISTS` |
| `updateChannel` · `PATCH /channels/:id` | `{ name?, commissionPct?, position? }` | `channel` | `CHANNEL_NAME_EXISTS` |
| `removeChannel` · `DELETE /channels/:id` | — | 204 | `CHANNEL_IN_USE`, `LAST_CHANNEL` |

Los catálogos (material, color, marca, tipo de cliente, categoría de gasto) **no tienen rutas** salvo la densidad de un material: se crean solos cuando una operación recibe un valor nuevo (`addSpool` con un color nuevo, `createCustomer` con un tipo nuevo). Un material nuevo nace con su densidad por omisión (`04 §2`).

**Invalidan:** `settings`, y `reports`/`home` cuando cambia un porcentaje; `filaments` y `products` cuando cambia `costAvgPurchases`.

---

## 5. Productos y colecciones

| Operación | Entrada | Salida | Errores |
|---|---|---|---|
| `GET /products` | `q`, `filter` (`all` \| `technical` \| `with_variants`), `tag`, `page`, `pageSize` (50 por defecto, máx. 200) | **Página de familias** (la paginación cuenta familias, no piezas): `{ id, name, displayName, tags, photoUrl, costCents, listCents, floorCents, tracksStock, free, material, variantCount, variants[], matchedByVariant }`, donde cada variante trae `{ id, name, label, displayName, costCents, listCents, floorCents, tracksStock, free, physical, reserved, soldCount, material, hexes[], technical, … }` (`material` = “PLA Silk Morado”, material y color de sus filamentos). Una pieza sin variantes trae `variants: []`. También devuelve `total` (familias que cumplen) y `counts { families, technical, withVariants }` para los chips y la pestaña; `counts` aplica la búsqueda y la etiqueta pero no el filtro. Una familia cumple la búsqueda, la etiqueta o “Técnica” si **cualquiera** de sus miembros la cumple (nombre, `variant_label` o etiquetas); `matchedByVariant` = el texto solo coincide con una variante (la pantalla abre su panel). Dos consultas de piezas por página (originales y luego `parent_id IN (…)`), no una por tarjeta. (`variant` ya no existe como valor de `filter`: `VALIDATION_ERROR`.) Cada familia conserva además lo que pintan las fichas del mockup: `technical`, `mode`, `hexes[]`, `hours`, `printerId`, `printerName`, `collections[]`, `sold`, `physical`, `reserved`. **Ronda 12:** la familia y cada variante traen `refCostCents` y `refSource` (`stock` \| `lastPlate`) cuando su costo de referencia no es el de una sola (`costCents` sigue siendo el de una sola, con la opción más barata de cada grupo obligatorio; `refCostCents` también la suma) | — |
| `GET /products/options` | — | **Lista plana para selectores** (armar venta o pedido, registrar impresión, colección, CSV): `{ items[] }` con **todas** las piezas vivas, cada una con los campos de una pieza de la lista (`id`, `name`, `displayName`, `variantLabel`, `parentId`, `listCents`, `costCents`, `free`, `physical`, `tracksStock`, `hours`, `hexes[]`, `collections[]`, …), **ordenadas por familia** (la original y enseguida sus variantes). Sin paginar: el catálogo es pequeño (`15 §3.1`). **Ronda 10:** una pieza con existencias de más de un filamento a la vista trae además `shelves[] { filKey, filaments[], physical, reserved, free, status }` (como en `GET /stock`; el armador pregunta «¿Cuál?» con ellas); las demás no traen el campo y `free` sigue siendo la suma. **Ronda 10 §3.2:** una pieza con «Opciones al vender» trae `hasOptions: true` (el armador pide su detalle para mostrar los grupos); las demás no traen el campo. **Ronda 12 §2:** una pieza con existencias y movimientos trae `avgCostCents` (el promedio de su repisa) y cada elemento de `shelves[]` el suyo; el armador costea con él lo que sale de Existencias. No agrupa variantes (`mejoras/ronda-2.md §6`) | — |
| `GET /products/:id` | — | Pieza completa + `breakdown`, `suggestedCents`, `floorCents`, `listCents`, `profitByChannel[]`, `stock { physical, reserved, free }`. **Ronda 12:** `realCost { stock { pieces, avgCents } \| null, lastPlate { on, qty, minutes, grams, costCents } \| null, singleCents, refCostCents, source }` si la pieza tiene una impresión buena registrada desde la ronda 12 (no de prueba) o piezas en Existencias (de su filamento) a otro costo que el de la pieza (`lastPlate`: la última de su filamento, si no la última de cualquiera; `minutes` y `grams` son por pieza); `refCostCents`/`refSource` como en `GET /products` cuando el de referencia no es el de una sola. `costCents`, `floorCents`, `breakdown` y `profitByChannel` siguen siendo los de una sola. **Ronda 12 §4:** `lastPrint { on, qty, minutes, grams[], parts }` = la última placa para «Usar lo de la última placa»: la última impresión buena, no de prueba y registrada desde la ronda 12 (`print_run.real_cost_cents`) de la pieza completa (`minutes` y `grams` del total de sus `qty` piezas; `grams` por ranura de la pieza, repartiendo los de un filamento entre las ranuras que lo usan); sin ella, una pieza impresa por partes suma la última de cada parte por pieza (`qty` 1, `parts: true`); si falta una parte o nunca se imprimió, no viene | — |
| `saveProduct` · `POST /products` y `PUT /products/:id` (un insumo de uso Pedidos → `SUPPLY_NOT_FOR_PIECES`) | `{ name, tags[], mode ('value' \| 'formula'), priceCents?, marginPct?, printerId? (nulo = promedio), hours, batchSize, extrasCents, tracksStock, filaments[{ filamentId, grams, minutes? }], supplies[{ supplyId, qty }], spec{…}, note, photoFileId?, variantLabel?, prepMinutes?, optionGroups?[{ id?, name, required, pickCount? (1–20, ronda 11), allowRepeat?, options[{ id?, name, hex?, supplyId?, costCents?, priceDeltaCents, kind? ('supply' \| 'product' \| 'none', ronda 11), productId?, filKey?, units? }] }] }` (`variantLabel` solo cambia la etiqueta de una variante; en una original se ignora). Ronda 10: `prepMinutes` (si falta: la que tenía, 0 en una nueva), `minutes` de cada color (si todos lo tienen, el tiempo por pieza es su suma y `hours` se ignora), `optionGroups` (si falta, se quedan los que tenía; `[]` los quita; un insumo de una opción debe ser de Piezas; los ids que ya tenía se conservan) | Pieza completa con `displayName` (el costo lo recalcula el servidor); con preparación, `prepMinutes`; con opciones, `optionGroups[]` (cada opción con `costCents` de hoy, `typedCostCents`, `available` de su insumo) y `optionRange { minCostCents, maxCostCents, minProfitCents, maxProfitCents }`. Ronda 11: un grupo de «Varias» trae `pickCount` y `allowRepeat`; una opción de producto trae `kind: 'product'`, `productId`, `productName`, `filKey`, `units`, `filaments[]` de su repisa, `costCents` = unidades × costo de una pieza de esa repisa y `available` = sus piezas libres. Valida: el producto es del negocio (404), no es la pieza ni una que la tiene como opción, y `filKey` cambia ranuras que el producto tiene (`VALIDATION_ERROR`); un grupo obligatorio de «Varias» sin «Se pueden repetir» necesita al menos `pickCount` opciones (`VALIDATION_ERROR` en `pickCount`). Una pieza sin lo nuevo responde igual que antes | `STOCK_TRACKING_HAS_STOCK`, `SUPPLY_NOT_FOR_PIECES`, `SUPPLY_ARCHIVED` |
| `saveProductAsVariant` · `POST /products/:id/variant` | Igual que `saveProduct` más `variantLabel` (1–60, obligatorio); crea una copia con `parentId` = la **original raíz** de `:id` (si `:id` es una variante, se sube a su original). Sin etiqueta o con más de 60 letras: `VALIDATION_ERROR` (`variantLabel`) | Pieza nueva con `displayName` | — |
| `GET /products/:id/variant-by-filaments` (ronda 10) | `filKey` (no vacío) | `{ variant: { id, label, displayName } \| null }`: la pieza de la familia de `:id` (la original o una variante, nunca `:id`) cuyos filamentos son, ranura por ranura, los de `:id` con esos cambios. Para «Ya tienes la variante» | `VALIDATION_ERROR` |
| `deleteProduct` · `DELETE /products/:id` | — | 204 (borrado suave). Una variante se puede eliminar sola; una original con variantes vivas, no | `PRODUCT_HAS_VARIANTS` (`count` = variantes vivas), `PRODUCT_USED_AS_OPTION` (ronda 11), `PRODUCT_IN_ACTIVE_ORDERS`, `PRODUCT_HAS_STOCK` |
| `restoreProduct` · `POST /products/:id/restore` | — | Pieza. Ronda 11: también regresa los productos que usan sus opciones si se eliminaron después de ella (una opción nunca apunta a un producto eliminado) | `RESTORE_CONFLICT` |
| `GET /collections` | `q`, `page` | Página de `{ id, name, tags, listCents, costCents, buildableSets }` más `looseCents`, `pieces`, `partNames[]`, `typedPrice`, `sold`, `hexes[]`, `partHexes[]` | — |
| `GET /collections/:id` | — | Colección + partes `{ productId, name, qty }` + costo, precio, ganancia, `looseCents`, `buildableSets` | — |
| `saveCollection` · `POST /collections` y `PUT /collections/:id` | `{ name, tags[], parts[{ productId, qty }], extrasCents, priceCents? (vacío = suma de sueltas), note }` | Colección completa | `COLLECTION_EMPTY`, `NO_PRODUCTS` |
| `deleteCollection` · `DELETE /collections/:id` | — | 204 | — |
| `restoreCollection` · `POST /collections/:id/restore` | — | Colección | `RESTORE_CONFLICT` |

*Cotizar* (cantidad → total y tiempo) y la vista previa de la calculadora se calculan en el navegador con `core`; no tienen ruta.

**Invalidan:** `products`, `collections`, y `stock` / `reports` / `home` cuando cambia costo o existencias.

---

## 6. Ventas

| Operación | Entrada | Salida | Errores |
|---|---|---|---|
| `GET /sales` | `channelId`, `customerId`, `from`, `to`, `q`, `page` | Página de `{ id, on, channel, customer, itemsText, totalCents, profitCents, owedCents, returned, orderId? }` | — |
| `GET /sales/:id` | — | Venta con `items[]` (cada uno con `breakdown` por pieza y su origen), `payments[]`, `totals { grossCents, commissionCents, costCents, profitCents, paidCents, owedCents }` | — |
| `createSale` · `POST /sales` | `{ on, channelId, customerId?, note?, items: LineItemInput[], paidNowCents? }`. Si `paidNowCents` es menor al total, se crea un pago parcial; si falta, se considera pagada completa | Venta. Descuenta existencias de las piezas con `tracksStock`, de la repisa del filamento de cada artículo (ronda 10, caso R10.4). **Ronda 12:** el costo de una pieza que sale de Existencias es el promedio de su repisa (también las partes de un set y las opciones que son productos); al borrarla o devolverla, las piezas regresan con el costo con que salieron (caso R5) | `LINE_ITEMS_REQUIRED`, `INSUFFICIENT_STOCK` (cada elemento de `items[]` trae `filKey`) |
| `updateSale` · `PATCH /sales/:id` | `{ on?, channelId?, customerId?, note? }` (los artículos no se editan) | Venta | — |
| `deleteSale` · `DELETE /sales/:id` | — | 204. Las piezas que salieron regresan a existencias (a la repisa de donde salieron) | — |
| `restoreSale` · `POST /sales/:id/restore` | — | Venta | `RESTORE_CONFLICT`, `INSUFFICIENT_STOCK` |
| `recordSalePayment` · `POST /sales/:id/payments` | `{ on, amountCents > 0, note? }` | Venta | `PAYMENT_EXCEEDS_BALANCE` |
| `deleteSalePayment` · `DELETE /sales/:id/payments/:paymentId` | — | Venta | — |
| `returnSale` · `POST /sales/:id/return` | `{ on, restock: bool, refundCents? ≥ 0, note? }` | Venta (ingreso 0; `restock` repone existencias y costo 0, si no se pierde el costo) | `SALE_ALREADY_RETURNED`, `REFUND_EXCEEDS_PAID` |

**Invalidan:** `sales`, `stock`, `customers`, `reports`, `home`.

---

## 7. Pedidos

| Operación | Entrada | Salida | Errores |
|---|---|---|---|
| `GET /orders` | `status` (uno o varios), `view` (`board` \| `list` \| `calendar`), `month` (`2026-11`), `q`, `page`. En `board` devuelve todos los activos y los 3 entregados más recientes | Página de `{ id, number, customer, status, dueOn, itemsText, items[], jobs[], totalCents, owedCents, profitCents, origins[], queueProgress? }`; cada artículo trae su `id` (ronda 10 · C: el renglón «Pedido #N» de Registrar placa lo manda como `orderItemId`) y, si está en otro filamento, sus `filamentOverrides` (ronda 10 · E: el renglón de la placa imprime en ese filamento); un artículo en el de la pieza no trae el campo | — |
| `GET /orders/:id` | — | Pedido con `failures[]` (`runId`, `on`, `lossCents`: los fallos ligados), `failureReserveCents` y `failureExcessCents` (ronda 6; `totals.costCents` ya incluye el exceso), `items[]` (desglose y origen de cada pieza; cada uno con `printBatches[]` = `{ productId, n, minutes, grams[{ filamentId, grams }] }`), `supplies[]` (`supplyId`, `name`, `unit`, `quantity`, `unitCostCents`), `suppliesCostCents`, `payments[]`, `totals`, `queue[]` (por impresora, con avance), `material { needs[], shortfall[] }`, `nextStep` | — |
| `createOrder` · `POST /orders` | `{ customerId, channelId, createdOn, dueOn, accepted: bool, note?, items: LineItemInput[], depositCents?, supplies?: [{ supplyId, quantity }] }`. `supplies` (ronda 5): insumos del pedido; el servidor copia el costo del insumo al agregarlo. `accepted = false` crea un **cotizado**; `true` crea y ejecuta `acceptOrder`. El anticipo crea un pago | Pedido (folio asignado por el servidor) + `warnings` (`STOCK_SHORT`, `BATCH_DISCARDED`) | `CUSTOMER_REQUIRED`, `LINE_ITEMS_REQUIRED`, `BATCH_INVALID`, `ORDER_SUPPLY_INVALID`, `SUPPLY_NOT_FOR_ORDERS` |
| `updateOrder` · `PUT /orders/:id` | Igual que `createOrder` (sin `accepted`). Solo en Cotizado o Aceptado. **«Cambiar filamento»** de un artículo (ronda 10) es esta operación con `filamentOverrides` en el artículo: se recalcula su costo, sus lotes (hechos para otro filamento) se quitan y, aceptado, aparta de la repisa del nuevo filamento hasta lo que tomaba antes (lo demás se imprime). Un artículo sin `printBatches` conserva sus lotes si es el mismo (misma posición, tipo y pieza) y sus piezas por imprimir no cambiaron; con `[]` se quitan; lo que cambió se quita con `BATCH_DISCARDED`. `supplies` ausente conserva los insumos; `[]` los quita; lo enviado reemplaza la lista (los que ya estaban conservan su costo). **En producción o listo** solo se aplican `supplies` y `note` (hasta entregar; con el pedido listo se registra la diferencia de inventario) y un cuerpo sin `supplies` es `ORDER_NOT_ACTIVE` | Pedido + `warnings` (`STOCK_SHORT`, `BATCH_DISCARDED`) | `ORDER_NOT_ACTIVE`, `CUSTOMER_REQUIRED`, `LINE_ITEMS_REQUIRED`, `BATCH_INVALID`, `ORDER_SUPPLY_INVALID`, `SUPPLY_NOT_FOR_ORDERS` |
| `deleteOrder` · `DELETE /orders/:id` | — | 204. Sale de colas; las piezas apartadas se liberan | — |
| `restoreOrder` · `POST /orders/:id/restore` | — | Pedido. Un pedido ya producido conserva su filamento descontado: borrar no lo regresa, y restaurar no lo vuelve a descontar | `RESTORE_CONFLICT` |
| `GET /orders/deleted` | — | `{ items[] }` con `{ id, number, customer, status, itemsText, totalCents, deletedAt }`, el borrado más reciente primero (hasta 100). Se registra antes de `/orders/:id`. Permiso de lectura; restaurar pide el de borrar | — |
| `acceptOrder` · `POST /orders/:id/accept` | — | Pedido en `accepted`; aparta lo planeado de existencias, cada artículo solo de la repisa de su filamento (caso R10.5). `items[].freeNow` es lo libre de esa repisa | `ORDER_INVALID_STATE` · aviso `STOCK_SHORT` |
| `startProduction` · `POST /orders/:id/start-production` | `{ assignments: [{ lineItemId, printerId, startSpools?: [{ filamentId, spoolId }], filamentOverrides?: FilamentOverride[] }], deductFilament: bool, batches?: [{ lineItemId, printBatches: [...] }] }`. `filamentOverrides` (ronda 10): cambia el filamento de ese artículo de pieza antes de todo lo demás (`[]` = vuelve al de la pieza; ausente = como está): se recalcula su costo, se quitan sus lotes y aparta de la nueva repisa; el filamento se descuenta del elegido. `batches` (ronda 5): pone, corrige o quita (`[]`) los lotes de esos artículos **antes** de calcular el plan, la cola, el descuento y el costo del artículo; un `lineItemId` de otro pedido o negocio → `NOT_FOUND`. `startSpools` (ronda 4): el rollo con que empieza cada artículo por filamento; al descontar, ese artículo toma primero de ese rollo (hasta lo que necesita con purga o lo que el rollo tenga) y lo demás sale en el orden de `04 §1` (caso 1.5c). Sin `startSpools`, el orden automático de siempre. Un rollo de otro negocio o borrado → `NOT_FOUND` | Pedido en `in_production` con su cola | `ORDER_INVALID_STATE`, `PRINTER_ASSIGNMENT_REQUIRED`, `NO_PRINTERS`, `SPOOL_NOT_IN_FILAMENT`, `BATCH_INVALID` · avisos `FILAMENT_SHORTFALL`, `BATCH_DISCARDED` |
| `reassignPrinters` · `POST /orders/:id/reassign-printers` | `{ assignments }` | Pedido (quita de las colas y vuelve a asignar) | `ORDER_INVALID_STATE`, `PRINTER_ASSIGNMENT_REQUIRED` |
| `markOrderReady` · `POST /orders/:id/ready` | — | Pedido en `ready`: sale de colas, registra impresiones (con las horas y los gramos del lote si lo hay, y el filamento del artículo) si se descontó filamento, descuenta de Insumos lo del pedido (`use`, ref = pedido), aparta piezas; lo impreso entra a la repisa del filamento de cada artículo y `stockReserved` se nombra por repisa (`pieza` o `pieza/filKey`) | `ORDER_INVALID_STATE` |
| `deliverOrder` · `POST /orders/:id/deliver` | `{ on, collectCents? ≥ 0 (cobro final; por omisión el saldo), note? }` | `{ order, sale }`: el pedido en `delivered` y la venta creada (sus artículos conservan su filamento; las piezas salen de su repisa; ronda 12 ajuste: las piezas que el pedido toma de Existencias cuestan, en el pedido y en la venta, el promedio con que salen ese día en vez del que tenían al calcularse (`line_item.stock_costs`); lo impreso conserva su costo y los pedidos de antes, sin `stock_costs`, se entregan como siempre; copia el costo de los insumos del pedido en `order_supplies_cost_cents` y sus costos entran al costo de la venta; ronda 6: copia también `failure_reserve_cents` = costo de los artículos × `fallos`/100 y `failure_cost_cents` = el exceso de los fallos del pedido sobre esa reserva, que entra al costo de la venta). Una venta directa copia solo `failure_reserve_cents` | `ORDER_INVALID_STATE`, `PAYMENT_EXCEEDS_BALANCE` |
| `cancelOrder` · `POST /orders/:id/cancel` | `{ reason, refundCents? ≥ 0, lossCents? ≥ 0 }` (ronda 7). `refundCents` es lo que se devolvió del anticipo (0 = «Me lo quedé», = pagado = «Se devolvió todo»); lo retenido (`pagado − reembolso`) es un ingreso del negocio sin costo ni comisión. `lossCents` es el filamento ya gastado que cuenta como pérdida (solo si descontó filamento y no registró sus impresiones) | Pedido en `cancelled` (pago negativo por el reembolso; no cuenta como venta) con `retainedCents` y `suggestedLossCents`; `cancellation { on, reason, refundCents, retainedCents, lossCents }`. `GET /orders/:id` trae `suggestedLossCents` (lo que propone el diálogo) | `ORDER_INVALID_STATE`, `REFUND_EXCEEDS_PAID`, `CANCEL_LOSS_NOT_APPLICABLE` |
| `recordOrderPayment` · `POST /orders/:id/payments` | `{ on, amountCents > 0, note? }` | Pedido | `ORDER_NOT_ACTIVE`, `PAYMENT_EXCEEDS_BALANCE` |
| `deleteOrderPayment` · `DELETE /orders/:id/payments/:paymentId` | — | Pedido | `ORDER_NOT_ACTIVE` |

*Estados:* `quoted → accepted → in_production → ready → delivered`, y `cancelled`. Los pasos válidos están en `04 §7`; cualquier otro responde `ORDER_INVALID_STATE` con `expected[]`.
*Atajo:* si todo el pedido sale de existencias, `markOrderReady` es válido desde `accepted`.
*El plan de producción* (distribución más rápida, tiempos, fecha de término, faltante de filamento) se calcula en el navegador con `core` para mostrarlo en el diálogo, y el servidor lo **recalcula** al ejecutar `startProduction`.

**Invalidan:** `orders`, `stock`, `printers`, `filaments` (si descuenta), `printRuns`, `sales` y `customers` (al entregar), `reports`, `home`, `purchases`.

---

### Cotizaciones (ronda 7)

Ver `mejoras/ronda-7.md §2.7`. Una cotización **no es un pedido**: no aparta existencias, no entra a colas, a Compras ni a Reportes, no gasta filamento y tiene folio propio `C-n`. Los costos los calcula el servidor con los precios de hoy; nunca usa los del cliente.

| Operación | Entrada | Salida | Errores |
|---|---|---|---|
| `GET /quotes` | `status` (`draft` \| `sent` \| `accepted` \| `lost`), `q` | `{ items[Cotización] }`, la más reciente primero | — |
| `GET /quotes/:id` | — | Cotización: `{ id, number, folio, customerId, customerName, status, expired, validUntil, note, orderId, orderNumber, createdOn, sentOn, items[], totalCents, costCents, profitCents, marginPct }`. Cada artículo: `{ id, productId?, name, quantity, priceCents, totalCents, overrides, colorHours, hours, costCents, minPriceCents, needsProduct (`variant` \| `product` \| null), colorOptions[{ filamentId, name, hex, hours, costCents, minPriceCents, current }] }` | 404 |
| `createQuote` · `POST /quotes` | `{ customerId?, customerName?, validUntil? (hoy + vigencia de Ajustes), note?, items[{ productId? (sin él es una pieza estimada y `name` es obligatorio), name?, quantity, priceCents, overrides?{ filaments[{ filamentId, grams }], hours, printerId, extrasCents, supplies[{ supplyId, quantity }] }, colorHours? }] }`. Solo se guarda lo que de verdad cambia respecto al producto | Cotización (`draft`) | `LINE_ITEMS_REQUIRED`, `QUOTE_ITEM_INVALID`, `SUPPLY_ARCHIVED`, 404 (cliente, pieza, filamento, impresora o insumo de otro negocio) |
| `updateQuote` · `PATCH /quotes/:id` | El mismo cuerpo (reemplaza los artículos) | Cotización | `QUOTE_NOT_EDITABLE`, los de `createQuote` |
| `setQuoteStatus` · `POST /quotes/:id/status` | `{ status ('sent' \| 'lost') }`; `sent` guarda `sentOn` | Cotización | `QUOTE_NOT_EDITABLE` |
| `acceptQuote` · `POST /quotes/:id/accept` | `{ customerId?, channelId? (el primero por omisión), dueOn? (hoy + 7), depositCents?, variants[{ itemId, label? }] }`. En una transacción crea las variantes (`label` obligatoria) y los productos nuevos (una pieza estimada) que hagan falta y el pedido **Aceptado**; la cotización queda `accepted` con `orderId` | `{ quote, order }` + avisos del pedido | `QUOTE_ALREADY_ACCEPTED`, `QUOTE_NEEDS_CUSTOMER`, `QUOTE_ITEM_NOT_PRODUCT`, 404 |
| `deleteQuote` · `DELETE /quotes/:id` | — | 204 (borrado suave: «Deshacer» la restaura) | `QUOTE_ALREADY_ACCEPTED` |
| `restoreQuote` · `POST /quotes/:id/restore` | — | Cotización | 404 |

## 8. Taller

### Filamentos y rollos

| Operación | Entrada | Salida | Errores |
|---|---|---|---|
| `GET /filaments` | `q`, `page` | Página de `Filament = { id, material, color, hex, remainingGrams, spoolCount, spools: Spool[], costPerGram, costSource, costSpoolNumbers[], referenceCentsPerKg, status (`no_spools` \| `out` \| `ending` \| `low` \| `new` \| `ok`), activeSpools, noCostSpools, brands[], capacityGrams, valueCents }` (rollos con material, sus marcas y capacidad para la barra, y el valor de lo que queda). `spools[]`: los rollos vivos, primero en el orden en que se gastan (`04 §1`) y luego los vacíos, del más nuevo al más viejo. `costSource` (`purchases` \| `material` \| `reference` \| `none`) dice de dónde sale `costPerGram` y `costSpoolNumbers[]` los números de los rollos que formaron el promedio (del más nuevo al más viejo; vacío con `reference` y `none`). `noCostSpools`: rollos sin costo con material. La página trae además `nextSpoolNumber`: el número que recibirá el próximo rollo (`max(number) + 1` del negocio, **contando los borrados**; 1 si no hay), para la vista previa de Agregar rollo; el número real lo da `addSpool` en su transacción | — |
| `GET /filaments/:id` | — | `Filament` + `movements[]` | — |

`Spool = { id, number, filamentId, brand, costCents, shippingCents, grams, purchasedOn, supplierId, noCost, remainingGrams, costPerGram, status (`empty` \| `new` \| `in_use`) }`. `costPerGram` es el del rollo (`(costo + envío) / gramos`, 0 si `noCost`); el costo de las piezas usa el del filamento.

| Operación | Entrada | Salida | Errores |
|---|---|---|---|
| `addSpool` · `POST /spools` | `{ filamentId? \| filament { material, color, hex? }, brand, costCents, shippingCents, grams, purchasedOn, supplierId?, quantity? (1–20, 1 por omisión), noCost? (falso), referenceCentsPerKg? (> 0) }`. Si el filamento no existe, se crea. Crea `quantity` rollos iguales con números consecutivos (`max(number) + 1` del negocio, borrados incluidos, dentro de la transacción) y un movimiento `purchase` por rollo. `costCents` es el precio **por rollo**; `shippingCents` es el envío **del pedido** y se reparte entre los rollos en centavos, el residuo al primero. Un rollo con `costCents + shippingCents = 0` queda `noCost`. `referenceCentsPerKg` se guarda en el filamento | `{ spool (el primero), spools[] (los creados, en orden de número), filament }` | `REFERENCE_COST_REQUIRED` (si se envía `noCost: true` y ni el filamento ni su material tienen compras con costo, ni hay precio de referencia guardado o enviado; un rollo de $0 enviado sin `noCost` —clientes anteriores, el importador— queda sin costo sin pedirlo) |
| `updateSpool` · `PATCH /spools/:id` | Los mismos campos que `addSpool` salvo `quantity` y `referenceCentsPerKg`; todos opcionales (`noCost` incluido). El número no cambia | `{ spool, filament }`. Si cambian los gramos, se registra un movimiento `adjustment` por la diferencia (el libro no se reescribe). Si el rollo queda con costo + envío = 0, queda `noCost` | — |
| `deleteSpool` · `DELETE /spools/:id` | — | `{ movements }` (cuántos tenía, para el aviso). Borrado suave; sus movimientos se conservan y dejan de sumar; el número no se reutiliza | — |
| `restoreSpool` · `POST /spools/:id/restore` | — | `{ spool, filament }` | — |
| `recordSpoolMovement` · `POST /spools/:id/movements` | `{ kind ('consumption' \| 'failure' \| 'waste' \| 'adjustment'), grams, on, note? }`. `grams` con signo: negativo saca material (consumo, fallo y merma siempre restan); un ajuste puede sumar o restar | `{ spool, filament }` | `SPOOL_INSUFFICIENT`, `NO_SPOOL_FOR_FILAMENT` |
| `finishSpool` · `POST /spools/:id/finish` (ronda 4) | `{ on? }` (hoy por omisión) | `{ spool, filament }`. Movimiento `waste` por todo lo que le queda, con nota «Rollo terminado»; el rollo queda `empty` (`04 §1`, terminar rollo) | `SPOOL_ALREADY_EMPTY` |
| `weighSpool` · `POST /spools/:id/weigh` (ronda 4) | `{ scaleGrams (0–100 000, un decimal), tareGrams (entero 0–10 000), on? }` | `{ spool, filament, leftGrams, adjustmentGrams }`. `queda = scaleGrams − tareGrams`; movimiento `adjustment` por `queda − restante` (si es 0, `adjustmentGrams = null` y no se registra nada). `tareGrams` se guarda en la marca del rollo (`catalog_item.spool_tare_grams`; si la marca no está en la lista, se agrega; un rollo sin marca no guarda nada) | `WEIGHT_OUT_OF_RANGE` (`maxGrams` = gramos del rollo × 1.05) |

### Insumos y proveedores

| Operación | Entrada | Salida | Errores |
|---|---|---|---|
| `GET /supplies` | `q`, `page` | Página de `{ id, name, unit, stock, minimum, status (`out` \| `low` \| `ok`), usedIn (`piece` \| `order`), supplier }` | — |
| `GET /supplies/:id` | — | Insumo con `movements[]` (los ajustes traen `reason`) y las piezas que lo usan | — |
| `createSupply` · `POST /supplies` | `{ name, unit, costCents, minimum, supplierId?, note?, initialStock?, usedIn? ('piece' por omisión) }` | Insumo | `SUPPLY_NAME_EXISTS` |
| `updateSupply` · `PATCH /supplies/:id` | Los mismos campos (`usedIn` ausente conserva el actual; cambiarlo con una pieza o un pedido que ya lo usa → `SUPPLY_IN_USE`) | Insumo | `SUPPLY_NAME_EXISTS`, `SUPPLY_IN_USE` |
| `deleteSupply` · `DELETE /supplies/:id` | — | 204 (borrado suave) | `SUPPLY_IN_USE` |
| `restoreSupply` · `POST /supplies/:id/restore` | — | Insumo | `RESTORE_CONFLICT` |
| `recordSupplyPurchase` · `POST /supplies/:id/purchases` | `{ qty > 0, on, costCents?, note? }`. `costCents` es el **total pagado**: el costo por unidad pasa a ser total ÷ cantidad (como el mockup) | Insumo | — |
| `recordSupplyMovement` · `POST /supplies/:id/movements` | `{ kind ('use' \| 'adjustment' \| 'waste'), mode ('delta' \| 'count'), value, on, note?, reason? }`. `reason` (`unregistered_use` \| `count` \| `lost` \| `other`) es **obligatoria** en un ajuste (`SUPPLY_REASON_REQUIRED`); el ajuste no cambia el costo ni se carga a ningún pedido. Con `mode = 'count'` se manda el conteo real y el servidor calcula la diferencia | Insumo | `SUPPLY_INSUFFICIENT`, `COUNT_UNCHANGED`, `SUPPLY_REASON_REQUIRED` |
| `GET /suppliers` | — | Lista | — |
| `createSupplier` · `POST /suppliers` | `{ name, phone?, brands?, note? }` | Proveedor | — |
| `updateSupplier` · `PATCH /suppliers/:id` | Los mismos campos | Proveedor | — |
| `deleteSupplier` · `DELETE /suppliers/:id` | — | 204 (borrado suave). Los insumos y rollos que tenía se muestran sin proveedor mientras esté borrado; conservan el vínculo y lo recuperan al restaurar | — |
| `restoreSupplier` · `POST /suppliers/:id/restore` | — | Proveedor | — |

### Correcciones (ronda 7)

Ver `mejoras/ronda-7.md §2–§4`. Cada corrección es **una transacción**: se aplica entera o no se aplica. Con `dryRun: true` se hace todo, se lee el efecto y se revierte (`applied: false`, `correction: null`). Todas responden `{ applied, correction, effect }`, con `effect { stock[{ supplyId, name, before, after }], orders[{ orderId, number, saleId, costBeforeCents, costAfterCents, profitBeforeCents, profitAfterCents }], profitDeltaCents }`. Un movimiento de insumo **nunca se borra**: se reemplaza (`replaced: true` en `GET /supplies/:id`) y no cuenta en la existencia.

| Operación | Entrada | Salida | Errores |
|---|---|---|---|
| `previewRecalcConsumption` · `GET /supplies/recalc-consumption?since=&supplyIds=` (ajuste) | `since` (fecha, opcional), `supplyIds` (ids separados por coma, opcional) | `{ since, supplies[{ supplyId, name, unit, stockBefore, stockAfter, deltaQty, negative, rows[{ orderId, orderNumber, lineItemId, product, pieces, should, deducted, diff, spentOn, lessThanTaken }] }], matching[{ supplyId, name, unit, stock }], ordersTouched, costChangedCents: 0 }`. No cambia nada. Sin diferencias → `supplies: []`; `matching` son los insumos de piezas que ya cuadran | 404 (insumo de otro negocio), `SUPPLY_ARCHIVED` |
| `recalcConsumption` · `POST /supplies/recalc-consumption` (ajuste) | `{ since?, supplyIds?, note?, dryRun? }`. Compara, por artículo de un pedido listo o entregado (no cancelado), la receta de hoy × las piezas que imprime con lo que el libro descontó y mueve la diferencia de existencias (un `use`, o un `adjustment` positivo si se descontó de más; fecha = el día en que el pedido gastó sus insumos). **No toca costos, ventas ni ganancia y no crea `cost_revision`.** Una existencia negativa se avisa y se permite | Lo mismo que la vista previa, más `applied`, `correction` y `correctionId`; con `dryRun` no cambia nada | `RECALC_NOTHING_TO_DO`, `SUPPLY_ARCHIVED`, 404 |
| `splitSupply` · `POST /supplies/:id/split` | `{ parts[{ name, unit?, quantity > 0, unitCostCents }] (2 a 10; el costo admite medio centavo), purchases?[{ purchaseId, paidCents }] (lo que se pagó; por omisión cantidad × costo), consumption[{ lineItemId, parts[{ part, quantity }] }] (lo real de cada artículo de pedido que gastó el insumo; `part` es la posición en `parts`), other?[{ movementId, part }] (a qué parte pasa cada otro movimiento; la primera por omisión), note?, dryRun? }`. Las partes heredan proveedor, mínimo, nota y «Se usa en»; las compras y los usos del viejo se reemplazan; el viejo se archiva | `{ applied, correction, effect, costChanged }` (sin `correctCost`, `effect.orders` va vacío) | `SPLIT_TOTAL_MISMATCH`, `SUPPLY_ARCHIVED`, `SUPPLY_NAME_EXISTS`, `CORRECTION_INVALID` (`consumption` si falta un artículo, `purchases` si no hay compras, `usedIn` si el insumo es de pedidos), 404 |
| `correctOrderConsumption` · `POST /orders/:id/consumption` | `{ lineItemId, supplies[{ supplyId, quantity }] (0 a 100,000, dos decimales; el que no se manda no cambia), reason (`recipe` \| `count` \| `lost` \| `other`), note?, dryRun? }`. Solo artículos de una pieza (no sets). Si el pedido ya gastó insumos, la diferencia es un `use` o un `adjustment` positivo ligado al artículo; antes solo cambia el costo | `{ applied, correction, effect }` | `ORDER_NOT_CORRECTABLE`, `CORRECTION_INVALID` (`quantity`, `reason`, `duplicate`, `lineItemId`; también si no hay nada que cambiar), `SUPPLY_ARCHIVED`, 404 |
| `saveProduct` (cambia) | Si cambian los insumos de una pieza que ya existía, la respuesta trae `recipeImpact { openOrders[], doneOrders[] }` (filas como `effect.orders`). Los pedidos **abiertos** (cotizado, aceptado, en producción) ya se recalcularon con la receta nueva; los **hechos** (listo, entregado) solo se ven | Pieza | + `SUPPLY_ARCHIVED` |
| `applyRecipeChange` · `POST /products/:id/recipe-change` | `{ includeDone, since? (fecha), note?, dryRun? }`. Sin `includeDone` no toca nada («Solo hacia adelante»); con él corrige los pedidos listos o entregados desde `since` con la receta de hoy × lo que imprimen | `{ applied, correction, effect }` | 404 |
| `undoCorrection` · `POST /corrections/:id/undo` | — | La corrección | `CORRECTION_NOT_LAST`, `CORRECTION_ALREADY_UNDONE`, 404 |
| `GET /supplies/:id/split-preview` | — | `{ supplyId, name, unit, stock, costCents, purchases[{ purchaseId, on, qty }], items[{ orderId, number, status, on, lineItemId, name, qty, taken }] (artículos de pedidos que gastaron el insumo y cuánto tomó cada uno), others[{ movementId, on, kind, qty, note }] (los demás movimientos) }`. Solo lectura: lo que pregunta el diálogo «Dividir un insumo» | 404 |
| `GET /corrections` | — | `{ items[{ id, kind, reason, note, createdAt, createdBy, undoneAt, canUndo, profitDeltaCents, summary }] }`, la más reciente primero | — |
| `GET /corrections/:id` | — | La corrección con sus `revisions[{ lineItemId, saleItemId, beforeCents, afterCents }]` | 404 |

`GET /orders/:id` y `GET /sales/:id`: cada artículo trae `costRevised` y `costBeforeCents` (el original, o `null`); el pedido trae además `spentSupplies[]` por artículo (lo que gastó, o lo que pide su receta si aún no gasta). `GET /reports` trae `corrected { sales, profitDeltaCents }`: las ventas del periodo con una corrección vigente y cuánto cambió su ganancia.

### Impresoras y mantenimiento

| Operación | Entrada | Salida | Errores |
|---|---|---|---|
| `GET /printers` | — | Lista con estado (imprimiendo/libre), `queue[]` con avance y tiempo restante (ronda 10: cada trabajo trae `hexes[]`, los colores de los filamentos con que imprime sus artículos, los cambiados incluidos; la cola de `GET /orders/:id` no los trae), horas, `maintenance[]` con estado (`ok` \| `soon` \| `due`) y `roi { recoveredCents, pct }` | — |
| `createPrinter` · `POST /printers` | `{ name, costCents, lifeHours, maintenanceCentsPerHour, kw, purchasedOn }`. Crea las 3 tareas base | Impresora | — |
| `updatePrinter` · `PATCH /printers/:id` | Los mismos campos | Impresora | — |
| `deletePrinter` · `DELETE /printers/:id` | — | 204 (borrado suave; sus registros de producción, horas y mantenimiento se conservan, y las piezas que la usaban se calculan con el promedio mientras esté borrada) | `PRINTER_HAS_QUEUE` |
| `restorePrinter` · `POST /printers/:id/restore` | — | Impresora | — |
| `finishQueueEntry` · `POST /printers/:id/queue/:entryId/finish` | — | `{ printer, order, readyTriggered: bool }`. Arranca el siguiente trabajo; si el pedido ya no tiene nada pendiente, ejecuta `markOrderReady` | — · aviso `ORDER_WAITING_OTHER_PRINTERS` |
| `createMaintenanceTask` · `POST /printers/:id/maintenance` | `{ task, everyHours, lastHours? }` | Tarea | — |
| `updateMaintenanceTask` · `PATCH /printers/:id/maintenance/:taskId` | Los mismos campos | Tarea | — |
| `completeMaintenance` · `POST /printers/:id/maintenance/:taskId/complete` | `{ on, costCents? }`. Fija `lastHours` a las horas actuales y, si hay costo, crea un **gasto** | `{ task, expense? }` | — |
| `deleteMaintenanceTask` · `DELETE /printers/:id/maintenance/:taskId` | — | 204 | — |

### Producción y existencias

| Operación | Entrada | Salida | Errores |
|---|---|---|---|
| `GET /print-runs` | `reason` (`stock` \| `order` \| `test`), `page` | Página + totales (piezas, horas, gramos); cada registro trae `orderId`, `orderNumber` y `lossCents` (ronda 6; nulo en impresiones correctas y en fallos anteriores). Uno en otro filamento (ronda 10) trae además `filamentOverrides` y `slots[] { slot, filamentId, name, hex, grams, changed }` | — |
| `GET /print-runs/:id` | — | Registro con filamento por rollo y foto | — |
| `logPrintRun` · `POST /print-runs` | `{ on, productId? (o `text` si es prueba), qty, printerId?, result ('ok' \| 'fail'), hours, reason, filaments[{ filamentId, grams, spools?: [{ spoolId, grams? }] }], photoFileId?, orderId? }`. `orderId` (ronda 6): solo con `result = 'fail'` y `reason = 'order'` (si no, `VALIDATION_ERROR`); `null` u omitido = «todavía no hay pedido»; pedido de otro negocio → 404; entregado o cancelado → `ORDER_NOT_ACTIVE`. Un fallo guarda `loss_cents` = filamento con purga + luz + máquina (`04 §2`, sin extras ni insumos ni reserva), calculado por el servidor con `core`; un `lossCents` del cliente se ignora. `spools` (ronda 4, hasta 10 por filamento): los rollos elegidos, cada uno con los gramos **con purga** que se toman de él (sin `grams`: lo que tenga, hasta lo que falte); lo que no cubran sale de los demás rollos en el orden de `04 §1`. Sin `spools`, el orden automático de siempre. Un rollo de otro negocio o borrado → `NOT_FOUND` | Registro. El filamento se descuenta rollo por rollo con la purga (consumo y purga por separado en cada rollo). `ok` + `stock` suma piezas a existencias; `ok` que no sea prueba gasta los insumos de la pieza | `NO_SPOOLS`, `SPOOL_INSUFFICIENT` (una parte mayor a lo que tiene ese rollo), `SPOOL_NOT_IN_FILAMENT` · aviso `FILAMENT_SHORTFALL` |

> `logPrintRun` en otro filamento (ronda 10): `filamentOverrides?: FilamentOverride[]` (solo con `productId`; sin pieza → `VALIDATION_ERROR`). `filaments[]` sigue diciendo qué se descuenta y de qué rollos (la interfaz lo arma con el filamento elegido). Lo impreso para existencias entra a la repisa de ese filamento (`fil_key`); deshacer la quita de ahí. `saveAsVariant?: { label (1–60) }` («Guardar también como variante»): pide `filamentOverrides` con un cambio real; crea la variante de la familia con esos filamentos (todo lo demás copiado de la pieza, como `saveProductAsVariant`) y la impresión es **de la variante** (sus piezas entran a sus existencias, sin `filamentOverrides`), todo en la misma transacción.

> `logPrintRun` sin pieza (ronda 7): con `kind` (`test` \| `waste` \| `fail`) la impresión no lleva `productId`, `qty`, `result` ni `reason`; `text` es su nombre (1–80, `PRINT_RUN_NEEDS_PIECE_OR_LABEL` si falta) y `printerId` es obligatoria si hay `hours`. Descuenta filamento y suma horas como cualquiera, no toca Existencias ni insumos y guarda su **pérdida completa** (`04 §8`); siempre queda como `result: 'fail'` y `reason` `order` (con `orderId`) o `test`. Se liga, cambia o desliga como un fallo. La respuesta y la lista traen `kind`.
| `logPlate` · `POST /print-plates` (ronda 10 §2.3) | `{ on, printerId, rows[{ productId, partSlot?, qty, reason, orderItemId?, failedQty?, filamentOverrides?, saveAsVariant? }], real?: { minutes?, grams?: [{ filamentId, grams }] }, spools?: [{ filamentId, spoolId }], photoFileId? }`. El servidor reparte tiempo y gramos con `core` (`04`, casos P2–P3): la preparación una vez (la mayor), el resto por lo esperado de cada renglón y, con el real del laminador, en proporción. Cada renglón es un `print_run` (dos si `failedQty`: los buenos y la pérdida) con `plate_id`, `part_slot` y su costo por pieza. Un renglón completo hace lo de `logPrintRun`; una parte (`partSlot`, solo en piezas con dos o más filamentos) entra al libro de partes de su destino (Existencias o el artículo) y, si ya hay de todas, se juntan (P4). Un renglón «Pedido» toma el filamento del artículo si no se cambia. Todo en una transacción | `{ id, runIds[], joined[{ productId, orderItemId, pieces }], prepMinutes, computedMinutes, totalMinutes, rows[{ minutes, grams, perPieceMinutes, perPieceGrams }] }` | `VALIDATION_ERROR` (`rows[i].partSlot`, `failedQty` > `qty`), `ORDER_NOT_ACTIVE`, 404 (pieza, impresora, artículo o filamento de otro negocio) · aviso `FILAMENT_SHORTFALL` |
| `listPartStock` · `GET /parts` | — | `{ items[{ productId, name, orderId, orderNumber, orderItemId, slots[{ slot, filamentId, waiting, since }] }] }`: lo que espera en partes (Producción › En partes) | — |
| `discardParts` · `POST /parts/discard` | `{ productId, slot, orderItemId?, qty, on }` | `{ id, discarded, lossCents }`: las más viejas primero; la pérdida es un registro sin pieza (`waste`) que se puede deshacer | `PARTS_NOT_WAITING`, 404 |
| `linkPrintRun` · `POST /print-runs/:id/order` (ronda 6) | `{ orderId: string \| null }`: liga el fallo a un pedido (cotizado, aceptado, en producción o listo), lo cambia de pedido o lo desliga (`null`); si el motivo era otro pasa a `pedido`. Los pedidos de origen y destino deben seguir abiertos | Registro (como `GET /print-runs/:id`); recalcula el costo de los pedidos | `PRINT_RUN_NOT_FAILED` (422), `ORDER_NOT_ACTIVE` (409), 404 (registro o pedido de otro negocio) |
| `deletePrintRun` · `DELETE /print-runs/:id` | — | 204. Devuelve filamento e insumos, quita las piezas que sumó, resta las horas. Una parte (ronda 10) solo mientras todo lo que imprimió sigue esperando (si no, `PRINT_RUN_LOCKED` `pieces_unavailable`); deshacer un descarte devuelve las partes | `PRINT_RUN_LOCKED` · aviso `FILAMENT_NOT_RETURNED` |
| `GET /stock` (ronda 10: una pieza con más de una repisa a la vista trae `shelves[] { filKey, filaments[{ slot, filamentId, name, hex }], physical, reserved, free, status }`, la suya primero; sus números son la suma y su `status` sigue la regla de familia; una repisa de otro filamento en cero se deja de mostrar a los 30 días sin movimientos) | `q` (nombre o etiqueta de cualquier miembro), `status` (`all` \| `few` \| `all_reserved` \| `ok` \| `out`), `sort` (`free_asc` por defecto \| `free_desc`; a igualdad, por nombre), `page`, `pageSize` | **Página de filas** (una pieza simple o una familia; solo piezas con `tracksStock`): `{ productId, name, displayName, photoUrl, hexes[], listCents, costCents, printerName, physical, reserved, free, status, members[] }`. Una familia suma sus miembros y su `status` sigue `04 §5` (caso 5.3); `members[]` trae `{ productId, name, label, displayName, isOriginal, printerName, physical, reserved, free, status, … }` (la original primero, con `label` nulo) y va vacío en una pieza simple. Si de una familia solo un miembro lleva existencias, sale como fila simple con su `displayName`. Además `counts { all, few, allReserved, ok, out }` (familias, sin aplicar `status`), `totals { units, pieces, free, reserved, physical }` (`pieces` cuenta familias; `physical` = `units`), `untracked[]` (piezas sin existencias, para “Llevar existencias de otra pieza”) y `sets[]` (sets armables por colección). **Ronda 11 §2:** una pieza (fila o miembro) que va como opción en otras trae `optionIn[]` con sus nombres («Va como opción en Muñeco»); las demás no traen el campo. **Ronda 12 §2:** cada pieza, miembro y repisa con movimientos trae `avgCostCents` (costo promedio de una pieza) y `valueCents` (piezas × promedio); una familia trae `valueCents` (la suma) y `totals.valueCents` el valor de todo lo que se muestra | — |
| `GET /stock/:productId` | `filKey?` (ronda 10; '' por omisión = la repisa del filamento de la pieza) | La repisa con `movements[]` (solo los suyos) y `costCents` = el de la pieza en ese filamento; con `filKey` trae `filKey` y `filaments[]`; si la pieza tiene más de una repisa a la vista, `shelves[]`. **Ronda 12 §2:** además `avgCostCents` (el promedio de la repisa; el costo de la pieza si no tiene movimientos) y `valueCents`; cada movimiento trae `unitCostCents` (con lo que entró o salió), `after` (piezas después) y `avgCents` (promedio después) | `VALIDATION_ERROR` |
| `enableStockTracking` · `POST /stock/:productId/enable` | `{ initialCount ≥ 0, filKey? }` | La repisa | `VALIDATION_ERROR` (`filKey` con una ranura que la pieza no tiene) |
| `adjustStock` · `POST /stock/:productId/adjust` | `{ mode ('count' \| 'delta'), value, note, filKey? }`. El conteo no baja de lo apartado; una salida no pasa de las libres (de esa repisa). Un filamento de `filKey` de otro negocio → 404 | La repisa | `COUNT_UNCHANGED`, `INSUFFICIENT_STOCK`, `VALIDATION_ERROR` (`value` < apartadas, o `filKey` inválido) |
| `GET /purchases` | — | Lista calculada de compras agrupada por proveedor: filamento e insumos con cantidad, costo estimado y motivo (`04 §9`) | — |

**Invalidan:** `filaments`, `supplies`, `suppliers`, `printers`, `printRuns`, `stock`, `purchases`, `home`, y `expenses` (mantenimiento con costo).

---

## 9. Clientes, gastos, reportes e inicio

| Operación | Entrada | Salida | Errores |
|---|---|---|---|
| `GET /customers` | `q`, `page` | Página de `{ id, name, type, phone, purchases, owedCents }` | — |
| `GET /customers/:id` | — | Ficha: datos, logo, nota, totales (pedidos, ventas, ingreso, ganancia, por cobrar) e historial combinado de pedidos y ventas | — |
| `createCustomer` · `POST /customers` | `{ name, type, phone?, note?, logoFileId? }` | Cliente | `CUSTOMER_NAME_EXISTS` |
| `updateCustomer` · `PATCH /customers/:id` | Los mismos campos | Cliente | `CUSTOMER_NAME_EXISTS` |
| `removeCustomerLogo` · `DELETE /customers/:id/logo` | — | Cliente | — |
| `deleteCustomer` · `DELETE /customers/:id` | — | 204 | `CUSTOMER_HAS_HISTORY` |
| `restoreCustomer` · `POST /customers/:id/restore` | — | Cliente | `RESTORE_CONFLICT` |
| `GET /expenses` | `from`, `to`, `category`, `page` | Página (cada gasto con `material`: su categoría es compra de material o equipo) + `periodTotalCents` y `fixedPerMonthCents` (**de operación**, ronda 9: el mismo número de antes cuando no hay categorías de material), `operatingExpensesCents`, `materialPurchasesCents`, `outflowsCents` (todo lo que salió), `byCategory` (solo de operación) y `materialByCategory` | — |
| `createExpense` · `POST /expenses` | `{ on, concept, category, amountCents, recurring, endsOn? }` | Gasto | — (la fecha final anterior a la inicial es `VALIDATION_ERROR`) |
| `updateExpense` · `PATCH /expenses/:id` | Los mismos campos | Gasto | — |
| `deleteExpense` · `DELETE /expenses/:id` | — | 204 | — |
| `restoreExpense` · `POST /expenses/:id/restore` | — | Gasto | — |
| `GET /reports` | `period` (`7` \| `30` \| `90` \| `all`) o `from` y `to` | **Ronda 11 §2:** `usedInOptions[] { productId, name, qty }` (solo si hay): piezas que salieron como opción de otro producto en ventas del periodo sin devolver; no cuentan en `topProducts`. `{ totals { salesCents, costCents, profitCents, marginPct, pieces }, byChannel[], topProducts[], expensesCents, operatingExpensesCents, materialPurchasesCents, outflowsCents, collectedCents, cashDiffCents, netProfitCents, failures { realCents, reserveChargedCents, withoutOrderCents, inOrdersCents, openOrdersCents }, investmentRecovered }`. `failures` (ronda 6): `realCents` = fallos sin pedido (o de pedidos cancelados) + fallos de pedidos entregados, por la fecha de la impresión; `reserveChargedCents` = Σ `failure_reserve_cents` de las ventas del periodo; `openOrdersCents` = fallos de pedidos abiertos (no cuentan todavía); `netProfitCents` resta `withoutOrderCents`. **Ronda 9:** `expensesCents` (= `operatingExpensesCents`) son los gastos de operación, los únicos que resta la ganancia; `materialPurchasesCents` las compras de material, `outflowsCents` = operación + material, `collectedCents` lo cobrado en el periodo (`04 §10`) y `cashDiffCents` = `collectedCents` − `outflowsCents`; `previousExpensesCents` también es de operación. Los fallos anteriores a la ronda (sin `loss_cents`) no cuentan | — |
| `GET /home` | — | `{ stats, printingNow[], attentions[] }`; cada atención trae `kind`, `severity` (`urgent` \| `soon` \| `review`, calculado por `core › classifyAttention`, `06 §2`), `target { type, id }` y `params`. Ya no manda la cuadrícula de rollos de filamento | — |
| `GET /search` | `q` (mín. 2 letras) | Grupos `{ products, customers, orders, sales, filaments, actions }`, máximo 8 por grupo | — |

**Invalidan:** `customers`, `expenses`, `reports`, `home`.

---

## 10. Archivos y datos

| Operación | Entrada | Salida | Errores |
|---|---|---|---|
| `POST /files` | `multipart/form-data`: `kind` (`product_photo` \| `customer_logo` \| `print_photo`) + `file` | `{ fileId, url }` | `FILE_TOO_LARGE`, `UNSUPPORTED_IMAGE` |
| `GET /files/:id` | — | El archivo, con `Content-Type` de la lista permitida, `X-Content-Type-Options: nosniff` y `Content-Disposition: inline` | — |
| `exportWorkspace` · `GET /workspace/export` | — | Archivo `.json` con `schemaVersion`, fecha y todas las tablas del negocio; actualiza `lastBackupOn` | — |
| `importWorkspace` · `POST /workspace/import` | `multipart`: `file` + `confirm: true`. Acepta la exportación de la app **o la copia del mockup v7**. **Primero** guarda una copia automática de lo actual; valida todo el archivo y lo aplica en **una transacción** (ids nuevos, referencias reescritas). Una copia anterior a la ronda 4 (rollos sin `number` ni `noCost`) recibe números en orden de compra y `noCost` donde costo + envío = 0, como la migración `0008`; un lote (`print_batches`) con minutos fuera de 1–100,000, gramos negativos o mayores que 100,000 o una pieza o filamento que no está en el archivo, un insumo del pedido repetido, de cantidad ≤ 0 o que no está en el archivo, un `used_in` o una `reason` desconocidos (ronda 5; una copia anterior se importa igual, sin lotes y con todos los insumos en Piezas), un número repetido o menor que 1, `costAvgPurchases` fuera de 1–10, un precio de referencia ≤ 0 o una tara negativa → `IMPORT_INVALID_FILE`. La copia del mockup numera sus rollos en orden de compra | `{ format, counts { tabla: filas }, differences[], notes[], backupId }` | `CONFIRMATION_REQUIRED`, `IMPORT_INVALID_FILE`, `IMPORT_UNSUPPORTED_VERSION`, `FILE_TOO_LARGE` |
| `clearWorkspace` · `POST /workspace/clear` | `{ confirm: true }`. Guarda una copia antes | `{ backupId }` | `CONFIRMATION_REQUIRED` |
| `GET /backups` | — | Copias automáticas: `{ id, on, sizeKb }` (una por día, se conservan las últimas 7) | — |
| `POST /backups` | — | Crea una copia ahora | — |
| `POST /backups/:id/restore` | `{ confirm: true }` | Igual que `importWorkspace` con esa copia | `CONFIRMATION_REQUIRED`, `IMPORT_INVALID_FILE` |

Las copias automáticas las maneja la dependencia inyectada `BackupStore` (`08`). Los CSV de Ajustes (ventas, pedidos, clientes, piezas y costos, filamentos y rollos, insumos, gastos) se generan en el navegador con `apps/web/src/lib/csv.ts`, que neutraliza las celdas que empiezan con `=`, `+`, `-` o `@` (`11 › A05`).

**Invalidan:** todo (`importWorkspace`, `clearWorkspace`, restaurar).

---

## 11. Cómo se prueba este contrato

- **Una prueba por operación** (`packages/server/test/<área>.test.ts`): camino feliz, cada error de su fila, y "falla a la mitad → no queda nada escrito".
- **Matriz de acceso** (`access-matrix.test.ts`): recorre las rutas registradas con ids de otro negocio y exige `404`. Una ruta nueva que no esté en esta lista **rompe la prueba**.
- **Contrato**: las respuestas se validan contra el esquema Zod de salida en las pruebas; así `docs/12`, `contract` y el servidor no se separan.
- Más detalle en `14`.
