# Ronda 5 · Tiempo y gramos del laminador, insumos del pedido e insumos con «Se usa en»

El dueño notó que el costo de una pieza cambia con la cantidad que imprime: una tacita llavero de 51 minutos, impresa en una placa de 25, no tarda 25 × 51 min (21 h) sino unas 6 h, porque la impresora calibra una vez y no por pieza; y el laminador también gasta un poco menos filamento por pieza. El pedido de 25 tacitas debe costar 6 horas de luz y de máquina, no 21.

**Decisión del dueño:** nada se calcula solo a partir de «piezas por placa». La pieza sigue guardando lo de **una pieza**. En el artículo de un pedido, la persona arma la placa en el laminador, ve el tiempo y los gramos reales y **los escribe a mano**, igual que ya puede cambiar el precio. El sistema recalcula con eso el costo por pieza de ese pedido.

**Segunda decisión del dueño (misma ronda):** un insumo registrado en Insumos (la cola loca, por ejemplo) ya no solo sirve para las piezas: también se puede gastar **en un pedido concreto** (un frasco entero que se terminó en ese pedido). Su costo va entero a ese pedido, no por pieza (§2.7).

**Tercera decisión del dueño (misma ronda):** la cola loca no se cuenta en mililitros ni por pieza: se cuenta por frasco y se asigna a un pedido. Para que eso no se confunda con los insumos de las piezas (argollas, imanes), cada insumo dice **dónde se usa** (Piezas o Pedidos); y los insumos tienen **ajuste de existencias con razón**, como los rollos. Lo que no es de producción (renta, herramientas, mantenimiento) sigue en Gastos (§2.8, §2.9).

**Material:** este documento y `reference/ronda-5/` (3 pantallas + `index.html`, `lote.css`, `lote.js`, `README.md`; usan el diseño de `reference/ronda-3/` y los diálogos de `reference/ronda-4/`). Va **después de la ronda 4**.

**Qué manda si hay conflicto:** 1) este documento; 2) las maquetas de la ronda 5; 3) `docs/04`, `05`, `06`, `12` y `13` tal como quedan después de aplicar §8.

**Regla de dinero nueva, decidida por el dueño:** el costo de las piezas que se imprimen en un pedido puede salir del tiempo y los gramos del laminador en lugar de los de la pieza (§2). Se actualizan `docs/04 §2, §4 y §7` con sus casos; no cambia ningún número de los casos que ya existen, porque sin lote todo se calcula como hoy.

---

## 1. Qué cambia, en corto

1. **La pieza no cambia:** guarda el tiempo y los gramos de una sola pieza, su costo y su precio de lista.
2. **Cada artículo de un pedido puede llevar un «lote»** por cada pieza que se imprime: el tiempo total (horas y minutos) y los gramos totales de cada filamento, tal como los da el laminador para esa placa. Es opcional; sin lote se calcula con la pieza.
3. **El costo por pieza del pedido** se calcula con el lote repartido entre las piezas que se imprimen: tiempo ÷ piezas y gramos ÷ piezas, con la misma fórmula de `04 §2` (material con purga, luz, máquina, extras e insumos, reserva por fallos).
4. **El artículo muestra el desglose** de una pieza (filamento, luz, máquina, extras, fallos y costo) con lo de la pieza al lado de lo del laminador.
5. **El pedido usa el lote** para el tiempo de la cola, las horas de la impresora, los registros de producción y el filamento que se descuenta.
6. **Se puede poner o corregir** al armar o editar el pedido (cotizado o aceptado) y en «Poner en producción». Ya en producción no se cambia.
7. **Ventas directas y piezas de Existencias** siguen con el costo de la pieza. Solo lo que se imprime para un pedido usa el lote.
8. **Insumos del pedido** (y su campo «Se usa en»): el pedido puede llevar insumos propios (cantidad con decimales). Su costo se suma entero al costo del pedido, baja la ganancia y sube el precio mínimo, y se descuenta de Insumos al marcar el pedido listo (§2.7).

## 2. Reglas (`docs/04 §2, §4 y §7`; se suman a las existentes)

### 2.1 El lote

Un artículo de pedido tiene, por cada pieza que se imprime, **a lo más un lote**: `{ pieza, n, minutos, gramos por filamento }`.

- `n` = piezas de esa pieza que se imprimen en este artículo (`itemToPrint`, la cantidad menos las que salen de Existencias). Se guarda con el lote.
- `minutos` = entero ≥ 1 (la persona escribe horas y minutos; se guardan los minutos totales). Máximo 100,000.
- `gramos` = por cada filamento **que la pieza usa**, un número ≥ 0 a 0.1 g (0 es válido: «ese color no entró en esta placa»). Máximo 100,000 g. Sin filamentos de más: el lote no agrega ni cambia filamentos.
- En una pieza suelta, el lote es de esa pieza. En un **set**, hay un lote por cada pieza del set que se imprime.
- Un lote **solo vale si su `n` es igual a las piezas por imprimir de ese momento**. Si no, se ignora y se borra (§2.5).

### 2.2 Costo de una pieza con lote

Misma fórmula de `04 §2`, con el lote repartido entre las `n` piezas:

```
horas_por_pieza  = minutos / n / 60
gramos_i_pieza   = gramos_i / n
M = Σ gramos_i_pieza × costo_por_gramo(filamento_i) × (1 + purga/100)
L = horas_por_pieza × kW × kWh
Q = horas_por_pieza × (costo_impresora/vida + mantenimiento)
E = extras + insumos de la pieza            (no cambian con el lote)
COSTO = (M + L + Q + E) / (1 − fallos/100)
```

La impresora es la de la pieza (o el promedio, como hoy). El costo por gramo es el de `04 §1` (ronda 4). **A los gramos del laminador se les suma la purga de Ajustes**, igual que a los de la pieza. Nada se redondea a la mitad: se redondea al guardar (`cost_cents` con 4 decimales, como hoy).

> Datos de los casos (taller de ejemplo): kWh $3, purga 5 %, fallos 5 %; impresora Bambu Lab A1 mini ($5,600, vida 4,000 h, mantenimiento $0.40/h, 0.08 kW → máquina $1.80/h); PLA Blanco $0.38/g, PLA Rojo $0.37/g. **Tacita llavero**: 51 min, 8.6 g de blanco y 1.2 g de rojo, extras $0.80 (la argolla), lista $50. **Llavero con nombre**: 18 min, 6 g de rojo, extras $0.80, lista $50.
>
> **Caso 2.1a (sin lote)** — Tacita: M = (8.6·0.38 + 1.2·0.37)·1.05 = **3.8976** · L = 0.85·0.08·3 = **0.2040** · Q = 0.85·1.80 = **1.5300** · E = **0.80** → sub **6.4316** → COSTO = 6.4316 / 0.95 = **6.77011**.
>
> **Caso 2.1b (lote de 25)** — 6 h 21 min (381 min), 207 g de blanco y 24 g de rojo, 25 piezas por imprimir. Por pieza: 15.24 min, 8.28 g de blanco, 0.96 g de rojo. M = (8.28·0.38 + 0.96·0.37)·1.05 = **3.67668** · L = 0.254·0.08·3 = **0.06096** · Q = 0.254·1.80 = **0.45720** · E = **0.80** → sub **4.99484** → COSTO = **5.25773**. Las 25 cuestan **$131.44** (con la pieza: $169.25). Luz y máquina de las 25: **$12.95** en lugar de **$43.35**. A $35 cada una, la ganancia sube de **$705.75** a **$743.56**.
>
> **Caso 2.1c (un lote igual a la pieza)** — Lote de 1 pieza con 51 min, 8.6 g de blanco y 1.2 g de rojo → COSTO **6.77011**, el mismo que 2.1a.

### 2.3 Costo del artículo

- **Pieza suelta**, cantidad `q`, `s` de Existencias y `n = q − s` por imprimir: `costo c/u = (s × costo_pieza + n × costo_con_lote) / q`. Sin lote, `costo_con_lote = costo_pieza` y es el de hoy.
- **Set**: cada pieza del set aporta lo mismo calculado con sus cantidades (las de Existencias a su costo de pieza, las que se imprimen a su costo con lote si lo tiene); el costo del set es esa suma más los extras del set, entre `q`. Es el mismo `setCost` de hoy con el costo de cada pieza ya promediado.
- El artículo guarda este costo en `cost_cents` (la «foto del momento»), y `parts[].costCents` con el costo promedio de cada pieza. Las ventas y los reportes leen ese costo, sin recalcular.

> **Caso 2.3a (con existencias)** — 25 tacitas, 5 de Existencias y 20 por imprimir, lote de 20: 5 h 4 min (304 min), 165 g de blanco y 19 g de rojo. Costo con lote = **5.23961**. Costo c/u = (5·6.77011 + 20·5.23961) / 25 = **5.54571**; el artículo cuesta **$138.64**.
>
> **Caso 2.3b (set)** — Set «Kit cafetería» = 1 tacita + 1 llavero, sin extras, 10 sets, nada de Existencias. Lote de la tacita: 10 piezas, 3 h 15 min (195 min), 84 g de blanco y 10 g de rojo → costo con lote **5.47695**. El llavero sin lote: **3.94**. Costo del set = **9.41695** (sin lote sería 10.71011).
>
> **Caso 2.3c (pedido completo)** — Pedido #9: 25 tacitas con el lote de 2.1b a $35 y 4 llaveros a $50, uno de Existencias (3 por imprimir, sin lote). Costo = 25·5.25773 + 4·3.94 = **$147.20**; total $1,075; ganancia **$927.80** (86.3 %). Precio mínimo (margen mínimo 30 %) = 147.20 / 0.70 = **$211** (sin lote: $265).

El precio **no** cambia solo: lo decide la persona, con el costo nuevo a la vista (ganancia, margen y precio mínimo se calculan con él).

### 2.4 Tiempo y material de lo que se imprime

Donde hoy se usan las horas y los gramos de la pieza para un artículo (`itemHours`, `itemMaterial`), se usa el lote si lo tiene y vale:

- **Tiempo** de una pieza del artículo = `minutos` del lote (en lugar de `horas de la pieza × n`).
- **Material** = los `gramos` del lote por filamento (en lugar de `gramos de la pieza × n`); la purga se suma donde se suma hoy.
- Lo usan: la distribución más rápida y la duración en la cola (`jobMinutes`, mínimo 1 min), las horas que se suman a la impresora, los registros de producción de «Marcar listo» (una pieza, `n` piezas, horas = minutos / 60 a 0.01) y el descuento de filamento por rollo (`04 §1`), el plan de producción, «Material suficiente» y las compras sugeridas.

> **Caso 2.4a** — Pedido #9 del caso 2.3c. Tiempo = 381 + 3·18 = **435 min (7 h 15 min)**. Material con 5 % de purga: blanco 207 × 1.05 = **217.35 g**; rojo (24 + 18) × 1.05 = **44.1 g**.
>
> **Caso 2.4b** — Al marcar listo se registran 25 tacitas con **6.35 h** y se suman 6.35 h a la impresora (no 21.25). Gasta 217.35 g de blanco y 25.2 g de rojo, repartidos entre los rollos como en `04 §1` (caso 1.2).

### 2.5 Cuándo se quita un lote

- **Cambia lo que se imprime:** si, al guardar el pedido, al aceptarlo (`STOCK_SHORT` pasa piezas a imprimir) o al poner en producción, las piezas por imprimir de una pieza ya no son las `n` del lote, el lote se borra y esa pieza vuelve a calcularse con los datos de la pieza. Aviso `BATCH_DISCARDED` con la pieza, el `n` anterior y el nuevo. En la interfaz se ve en el artículo al momento de cambiar la cantidad.
- **La pieza se quita del artículo** o todo sale de Existencias (`n = 0`): el lote se borra sin aviso.
- **Se edita la pieza** (su tiempo, sus gramos): no afecta lotes ya guardados; esos números son de la placa.
- **Ya en producción** (en producción, listo, entregado, cancelado): el lote queda como historial y no se cambia.

### 2.6 Lo que no cambia

La pieza y su calculadora; el costo por gramo y el precio de lista; Existencias; **ventas** directas y rápidas (costo de la pieza); lo que ya se vendió (guarda su costo); el cálculo del descuento y del precio mínimo (solo cambia el costo que usan); los registros de producción que no son de pedido (con las horas que escribe la persona). Al **entregar**, la venta que se crea copia el costo del artículo, así que los reportes ya muestran el costo con lote.

### 2.7 Insumos del pedido (solo insumos «Pedidos»)

Un insumo de uso **Pedidos** (§2.8; `supply`, `04 §9`) puede ligarse a **un pedido** con una cantidad (`> 0`, hasta 100,000, dos decimales). Es aparte de los insumos de las piezas: esos se cobran por pieza; estos, una sola vez al pedido.

- **Costo:** `costo_insumos_pedido = Σ cantidad × costo_unitario`. El costo unitario se **copia** al agregar el insumo al pedido (foto del momento; cambiar después el costo del insumo no lo mueve). `orderCost = Σ costo de los artículos (§2.3) + costo_insumos_pedido`. No se reparte entre las piezas: el costo de cada artículo y de cada pieza no cambia.
- **Ganancia, margen y precio mínimo** usan ese `orderCost`. El precio de venta y el total a cobrar no cambian solos.
- **Inventario:** se descuenta de Insumos con un movimiento `use` (ref = el pedido) al **marcar el pedido listo**. Si el insumo se agrega o cambia con el pedido ya listo (se puede hasta entregar), se registra la diferencia como otro movimiento `use` (o un `adjustment` positivo si bajó la cantidad). Mientras el pedido no está listo, solo se ve «quedan N»; si la cantidad pasa de lo que hay, la pantalla avisa «faltan N» y no bloquea (igual que los insumos de las piezas).
- **Se puede cambiar** en cotizado, aceptado, en producción y listo; no al entregar ni cancelado.
- **Al entregar,** la venta copia ese costo en `sale.order_supplies_cost_cents` y su costo bruto lo suma, así los reportes lo incluyen. Ventas directas y Existencias no llevan insumos de pedido.
- **Sin insumos del pedido,** todo se calcula exactamente como antes.

**Caso 2.7a** (pedido #9 del ejemplo de §2.3, con 1 frasco de Cola loca a $38.00, hay 3): costo de los artículos 147.2032 + 38.00 = **185.2032**; total $1,075; ganancia **889.7968** (82.8%); precio mínimo con 30%: ⌈185.2032 ÷ 0.7⌉ = **$265**; en Insumos quedan 2 frascos al marcar listo.

**Caso 2.7b** (2.5 frascos): 2.5 × 38 = $95.00; costo **242.2032**; ganancia **832.7968**; precio mínimo **$347**; quedan 0.5 frascos.

### 2.8 Dónde va cada compra y «Se usa en»

**Regla para la persona:** ¿se gasta por unidad en lo que vendes? Va en **Insumos**. Si no (renta, servicios, herramientas que duran, mantenimiento: aceite, lubricante, boquillas, refacciones), va en **Gastos**. El filamento sigue en Filamentos.

Cada insumo tiene **«Se usa en»** (`used_in`):
- **Piezas** (el valor de todo lo que ya existe): se agrega a la pieza con una cantidad por pieza (`04 §2`, `E`) y se descuenta al registrar una impresión `bien` que no sea de prueba. Argollas, imanes, bolsas.
- **Pedidos:** se gasta por pedido, en unidades enteras o con decimales (§2.7), y se descuenta al marcar el pedido listo. Cola loca, cinta de empaque. **No** se puede agregar a una pieza.

Un insumo de Pedidos no aparece al armar una pieza; uno de Piezas no aparece en «Insumos del pedido». Se puede cambiar `used_in` mientras ningún producto ni pedido (ni su borrador) use el insumo; si lo usa, `SUPPLY_IN_USE`. La unidad de la cola es el frasco: la compra de una caja de 10 se registra como 10 frascos con el total pagado, y el costo por frasco es total ÷ 10 (regla de hoy, `recordSupplyPurchase`).

**Aviso en Gastos:** al escribir el concepto de un gasto, si se parece al nombre de un insumo registrado (sin mayúsculas ni acentos, uno contiene al otro), se muestra «¿Es un insumo? … Ir a Insumos». Solo es un aviso, calculado en la pantalla con la lista de insumos; no bloquea. Las categorías de Gastos muestran su ejemplo: Herramientas «se compran una vez y duran»; Mantenimiento y refacciones «aceite, lubricante, boquillas».

> **Caso 2.8a** — Caja de 10 frascos de cola loca por $380: costo por frasco **$38.00**, existencia 10 frascos, uso Pedidos. Agregar «Cola loca» a una pieza → `SUPPLY_NOT_FOR_PIECES`. Agregar «Argolla para llavero» (Piezas) a un pedido → `SUPPLY_NOT_FOR_ORDERS`.

### 2.9 Ajuste de existencias de un insumo, con razón

Igual que el ajuste de un rollo: la persona escribe **cuántos hay ahora** (o la diferencia) y la razón; el sistema registra un movimiento `adjustment` por la diferencia. Nunca se escribe «hay 5»: se suma la diferencia (regla 9 de `CLAUDE.md`).

- **Razón (obligatoria en un ajuste):** `unregistered_use` «Se usó sin registrarlo en un pedido» · `count` «Conteo físico» · `lost` «Se perdió o se dañó» · `other` «Otra»; más una nota opcional.
- Si la diferencia es 0, no se registra nada.
- El ajuste **no** cambia el costo del insumo y **no** se carga a ningún pedido ni a Gastos; queda en el historial del insumo con su razón.
- Sirve para lo que dijo el dueño: faltan frascos porque se terminaron en pedidos sueltos que nunca se registraron.

> **Caso 2.9a** — Cola loca con 7 frascos en el sistema; se cuentan 5. Movimiento `adjustment` de **−2** con razón `unregistered_use`; existencia **5**; costo por frasco sigue en **$38.00**. Con 7 → 7 no se registra nada. Con 4.5 → −2.5 y queda 4.5.

## 3. Datos (`docs/05`) y migración

| Tabla | Cambio |
|---|---|
| `line_item` | + `print_batches` (`jsonb`, nulo): lista de `{ productId, n, minutes, grams: { [filamentId]: número } }`. Nulo = sin lotes |
| `order_supply` (nueva) | `id`, `workspace_id`, `order_id`, `supply_id`, `quantity` (`numeric(12,2)`, > 0), `unit_cost_cents` (int, copia del costo del insumo), `created_at`, `updated_at`; única por (`order_id`, `supply_id`); índices por `workspace_id` y `order_id` |
| `supply` | + `used_in` (`'piece' \| 'order'`, por defecto `'piece'`): dónde se usa el insumo (§2.8) |
| `supply_movement` | + `reason` (texto, nulo): solo en ajustes (`unregistered_use`, `count`, `lost`, `other`) |
| `sale` | + `order_supplies_cost_cents` (int, por defecto 0): el costo de los insumos del pedido al entregarlo |

**Migración `0009_print_batches_order_supplies.sql`** (agrega una columna nula, una tabla nueva y una columna con valor 0; no toca datos; copia de seguridad antes, como siempre; `supply.used_in` entra con `'piece'` en todos los insumos que ya existen). Sin relleno: todo lo existente sigue sin lote. **Exportar e importar** el respaldo: el campo es opcional; un respaldo anterior se importa igual (sin lotes); `minutes` < 1, `grams` negativos o un `productId` o `filamentId` que no existe en el archivo → `IMPORT_INVALID_FILE`. Probada con `reference/mockup-backup-v7.json`.

## 4. Operaciones (`docs/12`)

| Operación | Cambio |
|---|---|
| `LineItemInput` | + `printBatches?: [{ productId, minutes, grams: [{ filamentId, grams }] }]`. Sin el campo, un artículo conserva sus lotes si sus `n` no cambiaron; con `[]` se quitan todos. El servidor guarda `n` con cada lote y recalcula `cost_cents` (§2.3) con `core`: nunca confía en el costo que mande el cliente |
| `createOrder`, `updateOrder` | Aceptan `printBatches` en cada artículo. Solo en cotizado o aceptado (`ORDER_NOT_ACTIVE` como hoy). Errores: `BATCH_INVALID` (422) · aviso `BATCH_DISCARDED` |
| `startProduction` | + `batches?: [{ lineItemId, printBatches: [...] }]`: pone, corrige o quita (`[]`) los lotes de esos artículos **antes** de calcular el plan, la cola, el descuento de filamento y el costo. El servidor recalcula el plan con lo guardado. Solo en aceptado. Errores: `BATCH_INVALID` · aviso `BATCH_DISCARDED` |
| `createOrder`, `updateOrder` (insumos) | Aceptan `supplies?: [{ supplyId, quantity }]` en el pedido: sin el campo se conservan; `[]` los quita todos; lo enviado reemplaza la lista. El servidor copia `unit_cost_cents` del insumo al agregar uno nuevo (los que ya estaban conservan el suyo) y recalcula `orderCost`. Estados: cotizado, aceptado, en producción y listo; si no, `ORDER_NOT_ACTIVE`. Si el pedido está listo, registra la diferencia de inventario (§2.7). Errores: `ORDER_SUPPLY_INVALID` (422) con `details { supplyId, field }`, `field` = `quantity` (≤ 0, más de 100,000 o más de dos decimales) o `duplicate`; un `supplyId` de otro negocio o borrado → 404 |
| `markOrderReady` | + descuenta de Insumos lo de `order_supply` (movimientos `use`, ref = pedido), en la misma transacción |
| `deliverOrder` | La venta copia `order_supplies_cost_cents` |
| `createSupply`, `updateSupply` | + `usedIn` (`'piece' \| 'order'`, por defecto `'piece'`). Cambiarlo con un producto o pedido que ya lo usa → `SUPPLY_IN_USE` (409, `details { products, orders }`) |
| `saveProduct` | Un insumo de uso Pedidos en una pieza → `SUPPLY_NOT_FOR_PIECES` (422, `details { supplyId }`) |
| `createOrder`, `updateOrder` (insumos) | Un insumo de uso Piezas → `SUPPLY_NOT_FOR_ORDERS` (422, `details { supplyId }`) |
| `recordSupplyMovement` | Con `kind = 'adjustment'`: + `reason` obligatoria (`unregistered_use`, `count`, `lost` u `other`), si no `SUPPLY_REASON_REQUIRED` (422). Diferencia 0: no registra nada y responde igual. Sin cambio de contrato para `use`, `waste` y `purchase` |
| `GET /supplies`, `GET /supplies/:id` | Cada insumo trae `usedIn`; los movimientos de ajuste traen `reason` |
| `GET /orders/:id`, `GET /orders` | Cada artículo trae `printBatches[]` (`productId`, `n`, `minutes`, `grams[]`); el pedido trae `supplies[]` (`supplyId`, `name`, `unit`, `quantity`, `unitCostCents`) y `suppliesCostCents` |
| `markOrderReady`, `finishQueueEntry`, colas de impresoras, `GET /attention`, compras sugeridas | Sin cambio de contrato: sus tiempos y gramos salen de §2.4 |

`BATCH_INVALID` trae `details { productId, field }` con `field` = `minutes` (menor que 1 o mayor que 100,000), `grams` (negativo o mayor que 100,000; los decimales de más se redondean a 0.1 g), `filament` (un filamento que la pieza no usa) o `piece` (una pieza que no se imprime en ese artículo). Se valida en el borde con Zod y otra vez en `core`.

Textos nuevos en `13`: `SUPPLY_NOT_FOR_PIECES` «Ese insumo se usa en pedidos, no en piezas. Cambiar «Se usa en» o elegir otro.» · `SUPPLY_NOT_FOR_ORDERS` «Ese insumo se usa en piezas, no en pedidos. Cambiar «Se usa en» o elegir otro.» · `SUPPLY_REASON_REQUIRED` «Elegir la razón del ajuste.» · `SUPPLY_IN_USE` ya existe: se agrega el caso de cambiar «Se usa en» · textos de Insumos y Gastos de §5 · `ORDER_SUPPLY_INVALID` «Revisar la cantidad del insumo: debe ser mayor que cero.» (`duplicate`: «Ese insumo ya está en el pedido.») · `BATCH_INVALID` «Revisar el tiempo y los gramos del laminador: el tiempo debe ser mayor que cero y los gramos no pueden ser negativos.» · aviso `BATCH_DISCARDED` «Las piezas por imprimir de {pieza} cambiaron de {de} a {a}: se quitaron el tiempo y los gramos del laminador.»

## 5. Pantallas (`docs/06`)

| Pantalla | Maqueta | Qué cambia |
|---|---|---|
| Nuevo pedido / Editar pedido | `pedido-nuevo.html` | En cada artículo con piezas por imprimir, un recuadro **«Impresión de N piezas»**. Cerrado: el tiempo y los gramos calculados con la pieza (× N) y el botón «Poner los del laminador». Abierto: tabla «Con la pieza» contra «Del laminador» con **horas, minutos y gramos de cada filamento** escribibles (vienen llenos con lo calculado), y debajo, por pieza: tiempo y material, filamento, luz, máquina, extras e insumos, reserva por fallos y **Costo por pieza**. «Usar los de la pieza» lo quita. Cambiar la cantidad o las piezas de Existencias, con el lote abierto, lo quita con el aviso del artículo. El pie del artículo (ganancia por pieza), el resumen (costo, ganancia, precio mínimo, «Para imprimir»: tiempo y material, con la línea «{pieza}: tiempo y gramos del laminador.») y la barra del celular se recalculan al escribir. Un tiempo en cero se marca y se calcula con el de la pieza hasta corregirlo |
| Nuevo pedido / Editar pedido (insumos) | `pedido-nuevo.html` | Panel **«Insumos del pedido»** debajo de Artículos: cada insumo con su costo por unidad, lo que hay («hay 3 · quedan 2»), la **cantidad** escribible (decimales) y su costo; «Agregar otro insumo». El resumen dice «Incluye insumos del pedido: $38.00» bajo el Costo; costo, ganancia, precio mínimo y la barra del celular se recalculan al escribir |
| Pedido (detalle) | `pedido.html` | Una fila «Insumos del pedido» en el desglose (cola loca · 1 frasco; costo $38, total $0, ganancia −$38); «Costo y ganancia» incluye insumos. Se cambian con «Editar» hasta entregar. Un pedido sin insumos no muestra la fila |
| Pedido (detalle) | `pedido.html` | El desglose marca los artículos con lote («6 h 21 min y 231 g del laminador»); «Costo y ganancia» dice cuáles usan el lote; en Producción, el tiempo y el material del pedido son los del lote («Con el tiempo de la pieza serían 21 h 15 min») |
| Poner en producción | `produccion-pedido.html` | Una línea dice qué insumos del pedido se descuentan al marcar listo. Cada artículo muestra su tiempo y, si tiene lote, «Del laminador: 6 h 21 min · 231 g» con **Cambiar**; si no tiene, «Poner los del laminador» (para cuando el pedido se armó antes de laminar). El tiempo de la cola, el plan de impresoras, el material y el reparto por rollos (ronda 4) se recalculan al escribir |
| Insumos | `insumos.html` | Subtítulo «Lo que se gasta al producir y se cuenta por unidad»; columna y filtro **«Se usa en»** (Piezas · Pedidos); nota al pie: «Renta, servicios, herramientas que duran y mantenimiento (aceite, lubricante, boquillas) no son insumos: van en Gastos.» |
| Nuevo insumo / Editar insumo | `insumo-nuevo.html` | Campo **«Se usa en»** con dos opciones: «Piezas» (se agrega a la pieza con una cantidad por pieza y se descuenta al imprimir) y «Pedidos» (se gasta por pedido, en unidades enteras, y se descuenta al marcar el pedido listo); ayuda abajo (qué aparece dónde y cuándo se puede cambiar) |
| Ajustar existencias (en el cajón del insumo) | `insumo-ajuste.html` | «Cuántos hay ahora» con la diferencia al escribir («Faltan 2 frascos: la existencia queda en 5.»), **Razón** (cuatro opciones), nota opcional y «Guardar ajuste». Con diferencia 0 el botón queda deshabilitado |
| Nuevo gasto | `gasto-nuevo.html` | Ejemplo bajo Categoría y el aviso «¿Es un insumo?» cuando el concepto se parece a uno registrado, con «Ir a Insumos» |
| Ajustes, Productos, Ventas, Reportes | — | Sin cambio (en la pieza, el selector de insumos solo lista los de uso Piezas) |

El diálogo en celular sigue siendo una hoja desde abajo (`rollos.css`). En 390 px la tabla del lote se apila: cada concepto con su valor de la pieza y el del laminador debajo, y el desglose por pieza en tres columnas.

**Textos de las maquetas** (van en `es.ts` y en `13 §9.5`): «Impresión de {n} piezas» · «Poner los del laminador» · «Con la pieza» · «Del laminador» · «Las {n} piezas» · «La pieza» · «Cada pieza» · «Tiempo» · «Tiempo y material» · «Filamento (con purga)» · «Luz» · «Máquina» · «Extras e insumos» · «Reserva por fallos ({x}%)» · «Costo por pieza» · «A estos gramos se les suma el {x}% de purga, igual que a los de la pieza.» · «Usar los de la pieza» · «Cambiar» · «Con el tiempo y los gramos de la pieza.» · «Del laminador: {tiempo} · {gramos}» · «Impresión de {n} piezas; con la pieza serían {tiempo} · {gramos}.» · «{pieza}: tiempo y gramos del laminador.» · «{tiempo} y {gramos} del laminador» · «Con el tiempo de la pieza serían {tiempo}.» · «Para cambiar el tiempo o los gramos del laminador: «Editar» o al poner el pedido en producción.» · el aviso de §4. Los nombres de las horas y los gramos usan los formatos de `13 §2.1`.

## 6. Cómo se trabaja

Mismas reglas que las rondas anteriores (`ronda-2.md §1`). Fases:

| Fase | Qué es |
|---|---|
| **A** | Reglas en `core` con los casos de §2 (primero las pruebas): `batchCost`, costo del artículo con lote y con Existencias, `itemHours` e `itemMaterial` con lote, descarte por `n`. Actualizar `04 §2, §4 y §7` con sus casos |
| **B** | Migración `0009` y datos (§3); operaciones y errores (§4) con sus pruebas (camino feliz, cada error, fallo a la mitad); cola, registros de producción, horas de impresora y descuento de filamento con lote |
| **C** | Pantallas (§5), comparadas con las maquetas en 1440, 820 y 390 |
| **D** | Revisión: flujos A–F de `06 §17` y uno nuevo (armar un pedido de 25 con lote → ver el costo y la ganancia → poner en producción corrigiendo el tiempo → marcar listo y ver las horas de la impresora y el filamento → entregar y ver el costo en reportes), seguridad y textos |

## 7. Pruebas obligatorias

- Los casos 2.1a–c, 2.3a–c y 2.4a–b en `core`, con los números exactos de arriba.
- Un artículo sin lote da exactamente el mismo costo, tiempo y material que antes (todos los casos y el golden actuales siguen en verde sin cambiarlos).
- Cambiar la cantidad o las piezas de Existencias quita el lote y avisa `BATCH_DISCARDED`; `acceptOrder` con `STOCK_SHORT` también.
- Casos 2.7a y 2.7b en `core` (costo, ganancia, precio mínimo); sin insumos de pedido todo queda igual. Insumos del pedido: `ORDER_SUPPLY_INVALID` por cada `field`; cambiar el costo del insumo no mueve un pedido que ya lo tiene; `markOrderReady` descuenta una vez (marcar de nuevo no duplica) y agregar o cambiar con el pedido listo registra solo la diferencia; entregar copia el costo a la venta y los reportes lo suman; un `supplyId` de otro negocio responde 404.
- Casos 2.8a y 2.9a: `SUPPLY_NOT_FOR_PIECES` y `SUPPLY_NOT_FOR_ORDERS`; cambiar `usedIn` con uso → `SUPPLY_IN_USE`; el ajuste sin razón → `SUPPLY_REASON_REQUIRED`; diferencia 0 no registra movimiento; el ajuste no mueve el costo ni ningún pedido; `mode = 'count'` y `delta` dan el mismo resultado. Los insumos que ya existen quedan en Piezas tras la migración. El aviso de Gastos (concepto parecido).
- `BATCH_INVALID` por cada `field`; un `filamentId` o `productId` que no es de la pieza; un lote en un pedido ya en producción → `ORDER_NOT_ACTIVE` o `ORDER_INVALID_STATE` según el caso.
- `startProduction` con `batches` recalcula el plan, la cola (435 min en el caso 2.4a) y el costo del artículo; si falla a la mitad, no queda nada guardado.
- `markOrderReady`: registros con 6.35 h, horas de la impresora y filamento por rollo del caso 2.4b.
- Dos negocios: un `lineItemId` o un filamento de otro negocio responde 404.
- La migración `0009` (columna, tabla y columna de la venta) con `mockup-backup-v7.json`: ninguna fila cambia; exportar e importar un pedido con lotes los conserva.
- Reportes: tras entregar, el costo de la venta es el del artículo con lote.

## 8. Documentos que se actualizan

`04 §2, §4, §7, §9` (también «Se usa en» y el ajuste con razón) (lote, insumos del pedido, costo del artículo, tiempo y material, cuándo se quita, con sus casos) · `05` (§3, `order_supply` y `sale`) · `06` (§5, Insumos y Gastos) · `12` (§4, incluidos `createOrder`, `markOrderReady` y `deliverOrder`) · `13` (textos, `BATCH_INVALID`, `BATCH_DISCARDED` y `ORDER_SUPPLY_INVALID`, §5) · `CLAUDE.md` (la línea de rondas y la excepción) · `decisiones.md` (la regla, por decisión del dueño) · `progreso.md` · `prompts.md` y `README` (`docs/` y `reference/`).

## 9. La web

La web de venta (Quick Robot) no habla del costo por pedido. Si la página de Para talleres dice que el costo de las piezas sale de «su tiempo y sus gramos», se ajusta a «y, si se quiere, del tiempo y los gramos del laminador por pedido» cuando esta ronda esté en el sistema (pendiente para `docs/25 §13`).

## 10. Qué debe revisar la persona al terminar

- Armar un pedido de 25 piezas reales con el tiempo y los gramos de su laminador y ver el costo por pieza, la ganancia y el precio mínimo con y sin lote.
- Poner ese pedido en producción corrigiendo el tiempo, y ver las horas de la impresora al marcarlo listo.
- Que una venta directa de una pieza de Existencias siga con el costo de la pieza.
- Agregar a un pedido un frasco de cola loca, ver bajar la ganancia $38 y quedar 2 en Insumos al marcarlo listo.
- Crear «Cola loca» en Insumos con uso Pedidos, registrar la compra de una caja de 10 y ver que no sale al armar una pieza. Ajustar de 7 a 5 con la razón «Se usó sin registrarlo en un pedido».
- Mover a Insumos lo que ya registró en Gastos y que sea de producción (la cola); los gastos viejos se editan o borran a mano.
- **Marcado para revisión:** si faltan insumos al marcar listo se avisa pero no se bloquea (como los de las piezas); decidir si conviene bloquear. La venta guarda el costo de insumos del pedido en una columna aparte para no mezclarlo con el costo por artículo.
