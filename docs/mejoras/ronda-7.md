# Ronda 7 · Corregir sin parches

> Ajustada por `ronda-7-ajuste.md` (cuadrar lo gastado; dividir no corrige costos salvo que se pida).

El dueño compró un paquete de 360 piezas por $159 y lo registró como 360 «llaveros» a $0.44. En realidad eran tres cosas: 120 argollas, 120 cadenas y 120 piezas de encaje. Después cambió su producto «Llavero de taza» para que gaste 2 argollas y 1 cadena, pero los pedidos que ya se produjeron o entregaron siguieron con lo que se descontó entonces: el inventario y los costos quedaron lejos de la realidad. Hoy no hay forma de corregirlo: el costo de una venta queda congelado (`CLAUDE.md`, regla 10) y las existencias solo se mueven con movimientos nuevos, pero ninguna operación junta las dos cosas. Cada arreglo manual deja otro descuadre.

El mismo día pidió tres cosas más que nacen de lo mismo: para darle un precio a un cliente tuvo que **crear un pedido** (tres llaveros, uno de ellos un robot que solo existe en blanco aunque va en negro, con otro tiempo) y ese pedido «se queda ahí»; no puede **cancelar** y decidir si el **anticipo** se devolvió o entró a la ganancia, aunque el pedido no se hubiera hecho; y para **probar** el robot en blanco tendría que crear un producto que no existe. Además preguntó si el filamento que se pierde baja la ganancia.

**Decisión del dueño:** el sistema debe poder corregir el pasado **sin parches**: dividir un insumo que en realidad eran varios, corregir lo gastado en un pedido aunque ya esté entregado, y avisar al cambiar una receta qué pedidos toca y desde cuándo corregirlos. El costo y la ganancia **sí se corrigen** en las ventas ya hechas (con el costo original guardado) para que Reportes diga la verdad. El 21 de noviembre de 2026.

**Decisión del dueño, el mismo día:** agregar a esta ronda (1) **cancelar un pedido** eligiendo qué pasó con el anticipo (devuelto, retenido o en parte) y si lo ya gastado cuenta como pérdida, también si el pedido nunca se produjo; (2) **cotizaciones sin pedido** (con otro color u horas solo para la cotización y sin crear el producto); (3) **filamento gastado sin pieza** (pruebas y desperdicio) que baja la ganancia, ligado a un pedido o suelto.

**Material:** este documento y `reference/ronda-7/` (14 pantallas + `index.html`, `correc.css`, `correc.js`, `README.md`; usan el diseño de `reference/ronda-3/` y los diálogos de `reference/ronda-4/`). Va **después de la ronda 6**.

**Qué manda si hay conflicto:** 1) este documento; 2) las maquetas de la ronda 7; 3) `docs/04`, `05`, `06`, `12` y `13` tal como quedan después de aplicar §8.

**Principio (correcciones):** el historial no se sobrescribe; **se corrige con asientos** que guardan quién, cuándo y por qué, y el sistema enseña el efecto antes de aplicarlo. Toda corrección se puede **deshacer**. Es la regla 9 de `CLAUDE.md` (inventarios = libros de movimientos) llevada a los costos.

---

## 1. Qué cambia, en corto

1. **Dividir un insumo:** un insumo con compra y movimientos se convierte en varios, sin perder el historial; las compras y los usos del viejo se reemplazan por los de las partes.
2. **Corregir lo gastado de un artículo de pedido,** aunque el pedido esté entregado: se escribe lo real de cada insumo; se ajustan las existencias y el costo se corrige en el pedido y en su venta.
3. **Aviso al cambiar una receta:** al guardar un producto con otros insumos, el sistema dice qué pedidos abiertos se recalculan solos y qué pedidos ya hechos se pueden corregir, desde qué fecha, con la ganancia antes y después.
4. **Costo corregido:** el pedido y la venta muestran el costo corregido y el de antes. Reportes usa el corregido, en la fecha original de la venta.
5. **Historial de correcciones** con «Deshacer».
6. **Cancelar un pedido** con la decisión del anticipo (devuelto, retenido o en parte): lo retenido entra a la ganancia; lo ya gastado puede contarse como pérdida.
7. **Cotizaciones** que no son pedidos: folio propio, cliente opcional, color y horas distintos solo para esa cotización, piezas estimadas sin crear producto, texto para el cliente; al aceptar se crea el pedido.
8. **Filamento gastado sin pieza** (prueba, desperdicio, fallo): descuenta el rollo y baja la ganancia; se carga a un pedido o queda suelto.

## 2. Reglas (`docs/04 §2, §6, §7 y §9`; se suman a las existentes)

### 2.1 Qué es una corrección

Una **corrección** (`correction`) agrupa todo lo que cambia una acción de la persona: tipo (`split_supply`, `order_consumption` o `recipe_change`), razón, nota, quién y cuándo. Dentro de ella:

- los **movimientos de insumos** que reemplaza (`superseded_by` = la corrección) y los nuevos que crea: **nunca se borran movimientos**; `stock = Σ movimientos` ignora los reemplazados;
- las **revisiones de costo** de artículos de pedido y de venta: `antes`, `después`, y el artículo.

Una corrección es **atómica**: se aplica entera o no se aplica. Deshacerla marca la corrección como deshecha, reactiva lo reemplazado y devuelve los costos a su `antes`. No se puede deshacer una corrección si una posterior toca lo mismo (primero la posterior): `CORRECTION_NOT_LAST` con las correcciones que la bloquean.

### 2.2 Costo corregido de un artículo

El costo de un artículo de pedido es el de `04 §4` (foto del momento). Una corrección de lo gastado cambia solo la parte de **insumos** `E` de `04 §2`, con lo real:

```
E_nuevo   = Σ cantidad_real_i × costo_unitario(insumo_i)  /  piezas del artículo
COSTO_nuevo = (M + L + Q + E_nuevo + extras) / (1 − fallos/100)      (M, L, Q y fallos: los que tenía el artículo)
```

Se guarda en `line_item.cost_cents` y, si el pedido ya se entregó, en el artículo de la venta que se creó; la **revisión** guarda el `antes`. Precio, comisión, descuento y cobros **no cambian**. `orderCost`, `saleGrossCost`, ganancia, margen y precio mínimo se calculan como siempre, con el costo nuevo. El costo unitario de cada insumo es el que tiene ese insumo al corregir.

> Datos del caso (taller de ejemplo): fallos 5 %. **Llavero de taza**: filamento, luz y máquina **$2.94** por pieza (M + L + Q), sin extras; se vende a $15. Insumos, antes: 1 argolla y 1 cadena = $0.44 (o, en la versión sin dividir, 1 «Llavero (paquete)» a $0.44); ahora 2 argollas y 1 cadena = **$0.66** (argolla $0.22, cadena $0.22).
>
> **Caso 2.2a** — Pedido #7: 50 llaveros de taza a $15, entregado. Antes: (2.94 + 0.44) / 0.95 = **3.5579** por pieza → costo **$177.89**, ganancia **$572.11**. Con lo real (100 argollas y 50 cadenas → 100·0.22 + 50·0.22 = 33.00; por pieza 0.66): (2.94 + 0.66) / 0.95 = **3.7895** → costo **$189.47**, ganancia **$560.53**: cambia **−$11.58**. En existencias, Argolla −50 y Cadena sin cambio, con la razón de la corrección.

### 2.3 Corregir lo gastado de un pedido

- Se hace sobre **un artículo** de un pedido en cualquier estado menos cancelado: se ve cada insumo de la receta con lo que el sistema descontó y un campo para lo real (número ≥ 0, hasta 100,000, dos decimales; lo que el producto usa y también insumos que se agreguen).
- Por cada insumo, la diferencia entre lo real y lo descontado se registra como un movimiento `use` (o `adjustment` positivo, si fue menos) con `ref` = el pedido y la corrección. Si el pedido aún no gastó insumos (no ha marcado listo), solo se recalcula su costo.
- Razón obligatoria (lista corta + nota): `recipe` «La receta usa otra cantidad» · `count` «Conteo físico» · `lost` «Se perdió o se dañó» · `other` «Otra».
- Un fallo de impresión (ronda 6) no es esto: se registra como fallo.

### 2.4 Dividir un insumo

Para un insumo con compras y usos que en realidad eran **varias cosas**. Se elige el insumo y se escriben **las partes**: `{ nombre, unidad, cantidad, costo por unidad }`.

1. **Compras:** cada compra del insumo viejo se reparte entre las partes; el total de las partes (`cantidad × costo`) **debe dar lo que se pagó** (a un centavo) o `SPLIT_TOTAL_MISMATCH` con la diferencia. Las compras del viejo quedan reemplazadas por una compra de cada parte.
2. **Usos con pedido** (`use` con `ref` a un pedido): para cada artículo se escribe lo real de cada parte (vienen llenos con la receta del producto × las piezas, y sirve el §2.3). Se reemplazan por usos de las partes y el costo del artículo se corrige (§2.2).
3. **Otros movimientos** (ajustes, mermas, usos sin pedido): cada uno se pasa a la parte que se elija (por defecto la primera).
4. El insumo viejo queda **archivado** con su historial (no sale en pantallas ni en selectores, y sus movimientos siguen visibles).
5. La existencia de cada parte = `Σ` de sus movimientos; si no coincide con lo que hay, se ajusta después con «Ajustar existencias».
6. Las recetas de los productos que usaban el insumo viejo **no cambian solas**: la persona las cambia (el aviso de §2.5 la acompaña). Mientras un producto siga con el insumo archivado, `SUPPLY_ARCHIVED` al guardarlo.
7. Las partes heredan proveedor, mínimo y «Se usa en» (ronda 5) del viejo.

> **Caso 2.4a** — «Llavero (paquete)»: 1 compra de 360 piezas por $159.00 (a $0.44), existencia 290 en el sistema (descontó 70: 20 del pedido #5, «Llavero con nombre», y 50 del #7, «Llavero de taza»). Partes: **Argolla** 120 a $0.22 = 26.40 · **Cadena** 120 a $0.22 = 26.40 · **Pieza de encaje** 120 a $0.885 = 106.20 → suma **$159.00**: cuadra. (Con una cantidad en 100, la suma es $154.60: `SPLIT_TOTAL_MISMATCH`, faltan $4.40.) Usos reales: #5 → 20 argollas y 20 cadenas; #7 → 100 argollas y 50 cadenas. Existencias: Argolla 120 − 120 = **0**; Cadena 120 − 70 = **50**; Pieza de encaje **120** → **170** piezas (el sistema decía 290). Costo: #5, 20 argollas + 20 cadenas = $0.44 por pieza, igual que antes → **sin cambio**; #7 → caso 2.2a (+$11.58 de costo).

### 2.5 Cambio de receta: qué pedidos toca

Al guardar un producto cuyos insumos cambiaron (una cantidad, un insumo agregado o quitado), el servidor responde con el **efecto** y la persona decide:

- **Pedidos abiertos** (cotizado, aceptado, en producción, listo) que tienen ese producto: se recalculan solos con la receta nueva, como hoy.
- **Pedidos ya producidos o entregados:** opción **«Solo hacia adelante»** (no se toca nada; por defecto) u opción **«También corregir lo ya hecho»**, con una fecha de inicio (los pedidos entregados o listos desde ese día). Cada artículo con el producto se corrige como §2.3 con la receta nueva × sus piezas, razón `recipe`.
- Mismo costo unitario de los insumos, mismo efecto en existencias, una sola corrección `recipe_change` y una vista previa con costo y ganancia antes y después de cada pedido.
- Cambios de **filamento, horas o extras** de la pieza no entran en esta ronda: siguen solo hacia adelante (marcado para revisión).

> **Caso 2.5a** — «Llavero de taza» pasa de 1 «Llavero (paquete)» ($0.44) a 2 Argolla + 1 Cadena ($0.66). Pedido #9 (aceptado, 25 piezas): se recalcula solo, **+$5.79** de costo (25 × (3.7895 − 3.5579)). Pedido #7 (entregado, 50 piezas): con «También corregir lo ya hecho» desde el 12 nov, costo **$177.89 → $189.47** y ganancia **$572.11 → $560.53**.

### 2.6 Cancelar un pedido: qué pasa con el anticipo y con lo ya gastado

Se puede cancelar desde cualquier estado activo (cotizado, aceptado, en producción o listo), también uno que **nunca se produjo**. Si `pagado > 0`, el diálogo pide qué pasó con ese dinero:

| Elección | `refundCents` | Entra a la ganancia |
|---|---|---|
| **Se devolvió todo** | = pagado | nada |
| **Me lo quedé** | 0 | todo lo pagado |
| **Devolví una parte** | entre 0 y pagado (sin incluir los extremos) | lo que no se devolvió |

```
retenido = pagado − reembolso                       (anticipo retenido)
efecto en la ganancia = retenido − pérdida por lo ya gastado
```

- El **anticipo retenido** es un ingreso del negocio con la fecha de la cancelación y **sin costo**: suma a la ganancia bruta de Reportes en ese día. No es una venta: no cuenta en rankings, en «vendidas» ni en el margen de los productos, y no lleva comisión de canal (marcado para revisión).
- **Lo ya gastado:** si el pedido ya descontó filamento (`filament_deducted`) y no se registraron impresiones (`runs_logged` es falso), el diálogo propone una **pérdida** = filamento con purga + luz + máquina de lo descontado, sin extras ni insumos y sin dividir entre `1 − fallos` (la fórmula de §2.1 de la ronda 6). La persona puede cambiar el monto o ponerlo en 0. Se guarda en la cancelación y cuenta como **pérdida sin pedido** (ronda 6, §2.4) con la fecha de la cancelación. Si el pedido ya registró sus impresiones (listo), no se propone nada: las piezas apartadas pasan a libres.
- Los fallos ligados a un pedido cancelado ya cuentan como pérdida sin pedido (ronda 6, §2.4); no se cuentan dos veces con la pérdida de la cancelación (esta es solo del filamento descontado sin registrar).
- Un pedido sin pagos no pregunta por el anticipo. Un pedido entregado no se cancela: se hace una devolución de la venta, como hoy.

```
ganancia neta = ganancia bruta (ventas + anticipos retenidos − costos) − gastos − pérdidas sin pedido
```

> **Caso 2.6a** — Pedido #11, total $500.00, anticipo $200.00 (caso 7.1 de `docs/04`), en producción con 30 g de PLA Blanco y 2.5 h descontados: pérdida propuesta = **$17.07** (caso 2.1a de la ronda 6). Devolviendo $80.00: retenido **$120.00**, efecto en la ganancia **$102.93**. Con «Se devolvió todo»: **−$17.07**. Con «Me lo quedé»: **$182.93**. El pedido queda cancelado, con pagado $120.00 y debe $0.
>
> **Caso 2.6b** — Reportes del periodo: ventas $6,270, ganancia bruta de ventas $5,077, gastos $2,707, fallos sin pedido $38.10 (caso 2.5a de la ronda 6) y el pedido #11 cancelado. Ganancia bruta = 5,077 + 120 = **$5,197**; pérdidas sin pedido = 38.10 + 17.07 = **$55.17**; ganancia neta = 5,197 − 2,707 − 55.17 = **$2,434.83**; margen = 2,434.83 ÷ (6,270 + 120) = **38.1 %**.

### 2.7 Cotizaciones sin pedido

Una **cotización** es un precio para dar a un cliente y **no es un pedido**: no aparta existencias, no entra a colas ni a Compras, no gasta filamento ni insumos, no cuenta en Reportes ni en «Por cobrar», y no usa el folio de los pedidos.

- **Datos:** folio propio `C-n` (correlativo por negocio), cliente opcional (uno existente o solo un nombre), vigencia (`valid_until` = fecha + «vigencia» de Ajustes), nota y estado: `draft` Borrador · `sent` Enviada · `accepted` Aceptada · `lost` No aceptada. «Vencida» no es un estado: es una enviada con la vigencia pasada.
- **Artículos**, de dos clases:
  1. **De un producto**, con cambios **solo para esta cotización**: filamento (cada filamento de la pieza se cambia por otro, con los mismos gramos), horas, cantidad y precio. No cambia el producto.
  2. **Pieza estimada:** nombre, filamentos con gramos, horas, impresora, extras e insumos, sin crear producto.
- **Costo:** la fórmula de `04 §2` con los precios de hoy; no se guarda foto mientras la cotización sea borrador o enviada (el precio que se dio al cliente es el de cada artículo; el costo solo lo ve la persona). Total, costo, ganancia, margen y precio mínimo se calculan como en un pedido.
- **Comparar colores:** para un artículo de producto, una tabla con cada filamento del mismo material: horas, costo y precio mínimo (con el margen mínimo de Ajustes). El sistema no sabe cuánto tarda cada color; las horas por color las escribe la persona y se recuerdan dentro de la cotización.
- **Texto para el cliente** y hoja imprimible: el documento de `06 §14` hecho desde la cotización (piezas, cantidades, precios, total y vigencia). Nunca lleva costo ni ganancia.
- **Cliente aceptó → Crear pedido:** crea un pedido **Aceptado** con los artículos; pide el cliente si la cotización no lo tenía, la entrega y el anticipo (opcional). Un artículo con otro filamento u horas se guarda como **variante** del producto (`saveProductAsVariant`, con la etiqueta que se escriba, por ejemplo «Negro»); una pieza estimada se guarda como **producto nuevo**. Sin eso no se crea el pedido (`QUOTE_ITEM_NOT_PRODUCT`). La cotización queda `accepted`, ligada al pedido (`order_id`), y ya no se edita. El costo del pedido es el de ese momento.
- **Eliminar:** una cotización que no se aceptó se elimina sin dejar rastro, con «Deshacer». Una aceptada no se elimina (el pedido ya existe).
- **Cotizar rápido** de la ficha de un producto (`06`) no cambia: sigue sin guardarse.

> Datos del caso (taller de ejemplo): kWh $3, purga 5 %, fallos 5 %, margen mínimo 30 %; A1 mini 0.08 kW y $1.80/h. **Llavero robot**: 18 g de PLA; insumos 2 argollas y 1 cadena = $0.66; PLA Blanco $0.38/g, Negro $0.41/g, Amarillo $0.39/g; tarda 1.5 h en blanco, 1.8 h en negro y 1.6 h en amarillo.
>
> **Caso 2.7a** — Costo del llavero robot por pieza = (18·g·1.05 + h·0.24 + h·1.80 + 0.66) / 0.95: **blanco $11.4758** (precio mínimo $17) · **negro $12.7168** ($19) · **amarillo $11.8895** ($17).
>
> **Caso 2.7b** — Cotización C-5, Cafetería Alma: 2 llaveros de taza a $15 (costo **$3.7895** c/u, el del caso 2.2a) y 1 llavero robot **en negro** a $30. Total **$60.00** · costo 2 × 3.7895 + 12.7168 = **$20.2958** · ganancia **$39.7042** (66.2 %). Con el robot en blanco el costo sería $19.0547 y la ganancia $40.9453: por eso se cotiza en el color que se entrega. Al aceptarla: pedido #12 (Aceptado, $60.00) y variante «Negro» del llavero robot con 1.8 h.

### 2.8 Filamento gastado sin pieza

En `Registrar impresión`, además de «Una pieza» hay **«Sin pieza»**: un nombre libre (por ejemplo «Llavero robot, prueba en blanco») y un tipo: `test` Prueba · `waste` Desperdicio (purga extra, soportes, un rollo enredado) · `fail` Fallo.

- Se escriben los filamentos con sus gramos (con la elección de rollo de `04 §1`), las **horas** (0 si no hubo máquina) y la impresora (obligatoria si hay horas).
- **Descuenta el filamento** de los rollos y suma las horas a la impresora, como cualquier impresión (`04 §8`). **No toca Existencias ni insumos**: no hay pieza.
- **Pérdida** = filamento con purga + luz + máquina, siempre completa (misma fórmula que §2.1 de la ronda 6; sin extras, insumos ni `1 − fallos`). Se guarda en `print_run.loss_cents`.
- **Destino:** un pedido que no esté entregado ni cancelado (también uno cotizado o aceptado) o **«todavía sin pedido»**. Con pedido, entra a los fallos del pedido: la **reserva por fallos cubre primero** y lo que pase baja la ganancia (ronda 6, §2.3). Sin pedido, resta a la ganancia neta (ronda 6, §2.4). Se puede **ligar, cambiar o desligar** después, como un fallo.
- **Deshacer** el registro devuelve el filamento y las horas (`04 §8`); si estaba ligado a un pedido, el pedido recalcula.
- Una impresión **con pieza** no cambia: una prueba correcta sigue sin pérdida y un fallo con pieza sigue la ronda 6.

> **Caso 2.8a** — «Llavero robot, prueba en blanco»: 18 g de PLA Blanco, 1.5 h en la A1 mini. M = 18·0.38·1.05 = **7.182** · L = 1.5·0.08·3 = **0.36** · Q = 1.5·1.80 = **2.70** → pérdida **$10.242**. Ligada al pedido #12 (costo de sus artículos $20.2958): reserva = 20.2958 × 5 % = **$1.0148**; exceso = 10.242 − 1.0148 = **$9.2272**; ganancia del pedido 39.7042 → **$30.477**. Sin pedido: resta **$10.24** a la ganancia neta.

### 2.9 Las compras de filamento y la ganancia (no cambia, se deja escrito)

- **Comprar un rollo no baja la ganancia:** es existencias (`04 §1`, valor del inventario). El filamento se vuelve **costo** cuando se usa: en la pieza que se vende (con la purga y la reserva por fallos) o como **pérdida** (fallos, pruebas, desperdicio y lo gastado de pedidos cancelados). Por eso el filamento no se registra también en Gastos: se contaría dos veces.
- **Perder filamento sí baja la ganancia** desde la ronda 6 y esta ronda. Antes de la ronda 6, un fallo o una prueba gastaba el filamento pero no entraba a ninguna cuenta.
- **La ganancia no es dinero en caja.** Lo que el dueño puso de su bolsillo para comprar rollos no aparece en la ganancia: es lo que el negocio todavía tiene en filamento o ya recuperó al vender. Una vista de «dinero del negocio» (puesto, recuperado, en existencias) queda **marcada para revisión** (§10); no entra en esta ronda.

> **Caso 2.9a** — Un rollo de 1,000 g a $166 → $0.166/g y el valor del inventario sube $166.00 con la compra; la ganancia no cambia. Se pierden 18 g sin horas (desperdicio): pérdida = 18 × 0.166 × 1.05 = **$3.1374** → baja la ganancia neta $3.14.

### 2.10 Lo que no cambia

El costo de una venta **solo** cambia por una corrección explícita; un cambio de precio de un insumo, de un filamento o de una receta sigue sin reescribir el historial (`CLAUDE.md`, regla 10). Los precios, ingresos, comisiones y cobros de ventas y pedidos (salvo el anticipo retenido de §2.6); los pedidos y sus estados (una cotización no es un estado nuevo del pedido); el filamento (tiene su ajuste por rollo, `ronda-4.md`); los fallos de impresión (ronda 6); las impresiones. Los reportes leen el costo vigente de cada venta, con la fecha original: **la ganancia de un periodo cambia al corregir**, y por eso lo marca con «Corregido».

## 3. Datos (`docs/05`) y migración

| Tabla | Cambio |
|---|---|
| `correction` (nueva) | `id`, `workspace_id`, `kind` (`split_supply`, `order_consumption`, `recipe_change`), `reason` (texto, nulo), `note` (nulo), `summary` (`jsonb`: lo que se mostró al confirmar), `created_by`, `created_at`, `undone_at` (nulo), `undone_by` (nulo) |
| `cost_revision` (nueva) | `id`, `workspace_id`, `correction_id`, `line_item_id`, `sale_item_id` (nulo), `before_cents`, `after_cents` (4 decimales, como `cost_cents`), `created_at` |
| `supply_movement` | + `correction_id` (nulo) y `superseded_by` (nulo, FK a `correction`) |
| `supply` | + `archived_at` (nulo) y `split_from` (nulo, FK a `supply`) en las partes |
| `line_item`, artículo de venta | Sin columnas nuevas: `cost_cents` toma el costo corregido; el de antes está en `cost_revision` |
| `order.cancellation` (`jsonb`) | + `refund_cents`, `retained_cents` y `loss_cents` (§2.6). Pedidos cancelados antes de la ronda: sin esos campos (se leen como 0) |
| `quote` (nueva) | `id`, `workspace_id`, `number` (correlativo por negocio, folio `C-n`), `customer_id` (nulo), `customer_name` (nulo), `status` (`draft`, `sent`, `accepted`, `lost`), `valid_until` (date), `note` (nulo), `order_id` (nulo, FK a `order`), `created_on`, `sent_on` (nulo) |
| `quote_item` (nueva) | `id`, `quote_id`, `position`, `product_id` (nulo = pieza estimada), `name`, `quantity`, `price_cents`, `overrides` (`jsonb`: `filaments[{ filamentId, grams }]`, `hours`, `printerId`, `extras`, `supplies[{ supplyId, quantity }]`) |
| `print_run` | `piece_id` pasa a admitir nulo; + `label` (nulo; obligatorio si no hay pieza, 1–80 caracteres) y `kind` (`test`, `waste`, `fail`; nulo si hay pieza). Una comprobación: `piece_id` o `label` |

**Migración** (la siguiente: `0011_corrections_quotes.sql` si la ronda 6 usó la `0010`): solo agrega tablas y columnas nulas y quita el `NOT NULL` de `print_run.piece_id`; no toca datos; copia de seguridad antes, como siempre. Sin relleno. **Exportar e importar:** los campos y tablas son opcionales; un respaldo anterior se importa igual; un `correction_id`, `supply_id`, `quote_id` o `order_id` que no está en el archivo → `IMPORT_INVALID_FILE`; las cotizaciones y sus artículos se exportan e importan completos. Probada con `reference/mockup-backup-v7.json`.

## 4. Operaciones (`docs/12`)

| Operación | Cambio |
|---|---|
| `splitSupply` · `POST /supplies/:id/split` (nueva) | `{ parts: [{ name, unit, quantity, unitCostCents }], purchases?: [...], consumption: [{ lineItemId, parts: [{ part, quantity }] }], other?: [{ movementId, part }], note? }`. Sin `purchases` se reparten las compras en las proporciones de `parts`. Valida §2.4, crea las partes, reemplaza movimientos, corrige costos y archiva el viejo, todo en una transacción. Con `dryRun: true` solo devuelve el efecto (existencias antes/después y costos antes/después). Errores: `SPLIT_TOTAL_MISMATCH` (422, `details { purchaseId, diffCents }`) · `SUPPLY_ARCHIVED` · `SUPPLY_NOT_FOUND` (404) |
| `correctOrderConsumption` · `POST /orders/:id/consumption` (nueva) | `{ lineItemId, supplies: [{ supplyId, quantity }], reason, note? }`. Con `dryRun`. Errores: `ORDER_NOT_CORRECTABLE` (409, si está cancelado) · `CORRECTION_INVALID` (422, `details { supplyId, field }`, `field` = `quantity` o `reason`) · 404 de otro negocio |
| `saveProduct` | La respuesta trae `recipeImpact { openOrders[], doneOrders[] }` cuando cambian los insumos (cada pedido con `costBefore`, `costAfter`, `profitBefore`, `profitAfter`); no cambia nada por sí sola. Aplicar: `applyRecipeChange` |
| `applyRecipeChange` · `POST /products/:id/recipe-change` (nueva) | `{ since?: date, includeDone: boolean, note? }`: crea una corrección `recipe_change`. Errores: `CORRECTION_INVALID` |
| `undoCorrection` · `POST /corrections/:id/undo` (nueva) | Deshace una corrección (§2.1). Errores: `CORRECTION_NOT_LAST` (409, `details { blockedBy[] }`) · `CORRECTION_ALREADY_UNDONE` (409) |
| `GET /corrections`, `GET /corrections/:id` (nuevas) | Lista y detalle con lo que cambió |
| `GET /orders/:id`, `GET /sales/:id` | Los artículos traen `costRevised: boolean`, `costBeforeCents` (el original) y el insumo gastado por artículo |
| `GET /reports` | Usa el costo vigente; `corrected { sales, profitDeltaCents }` para la marca «Corregido»; + `retained { cents, count }` (anticipos retenidos, §2.6); la ganancia bruta los suma y `netProfit` resta también la pérdida de las cancelaciones (`withoutOrderCents` de la ronda 6 los incluye) |
| `cancelOrder` · `POST /orders/:id/cancel` | + `lossCents?` (≥ 0; solo si `filament_deducted` y no `runs_logged`, si no `CANCEL_LOSS_NOT_APPLICABLE`, 422). `refundCents` sigue siendo el reembolso (0 = «Me lo quedé»; = pagado = «Se devolvió todo»). La respuesta trae `retainedCents` y `suggestedLossCents`. Errores: `REFUND_EXCEEDS_PAID`, `ORDER_INVALID_STATE` como hoy |
| `logPrintRun` · `POST /print-runs` | `pieceId` opcional: sin pieza, `label` (1–80) y `kind` obligatorios, `filaments[]` y `hours`; no admite insumos ni `quantity`. Sin pieza el servidor calcula `loss_cents` con `core` (§2.8); `orderId` como en la ronda 6. Error: `PRINT_RUN_NEEDS_PIECE_OR_LABEL` (422) |
| `createQuote`, `updateQuote` · `POST /quotes`, `PATCH /quotes/:id` (nuevas) | `{ customerId?, customerName?, validUntil?, note?, items[{ productId?, name, quantity, price, overrides? }] }`. El servidor calcula costos con `core`; nunca usa los del cliente. Errores: `QUOTE_NOT_EDITABLE` (409, aceptada) · `QUOTE_ITEM_INVALID` (422, `details { index, field }`) · 404 de otro negocio |
| `listQuotes`, `getQuote` · `GET /quotes`, `GET /quotes/:id` (nuevas) | Cada artículo trae `costCents`, `minPriceCents` y, si es de producto, `colorOptions[]` (filamento, horas, costo, precio mínimo) para «Comparar colores»; la cotización trae `totalCents`, `costCents`, `profitCents` y `expired` |
| `setQuoteStatus` · `POST /quotes/:id/status` (nueva) | `{ status: 'sent' \| 'lost' }`; `sent` guarda `sent_on` |
| `acceptQuote` · `POST /quotes/:id/accept` (nueva) | `{ customerId?, dueOn?, depositCents?, variants[{ itemId, label }] }`: en una transacción crea las variantes y productos nuevos que hagan falta, crea el pedido **Aceptado**, deja la cotización `accepted` con `order_id`. Errores: `QUOTE_ALREADY_ACCEPTED` (409) · `QUOTE_NEEDS_CUSTOMER` (422) · `QUOTE_ITEM_NOT_PRODUCT` (422, `details { itemId }`) |
| `deleteQuote` · `DELETE /quotes/:id` (nueva) | Elimina sin rastro una cotización no aceptada; `QUOTE_ALREADY_ACCEPTED` si ya es pedido |

Textos nuevos en `13`: `SPLIT_TOTAL_MISMATCH` «La suma de las partes no coincide con lo que se pagó: {diferencia}.» · `SUPPLY_ARCHIVED` «Ese insumo se dividió: usar sus partes.» · `ORDER_NOT_CORRECTABLE` «Un pedido cancelado no se puede corregir.» · `CORRECTION_INVALID` «Revisar las cantidades y la razón de la corrección.» · `CORRECTION_NOT_LAST` «Primero hay que deshacer la corrección más reciente que toca lo mismo.» · `CORRECTION_ALREADY_UNDONE` «Esa corrección ya se deshizo.» · `CANCEL_LOSS_NOT_APPLICABLE` «Este pedido no gastó filamento: no hay pérdida que registrar.» · `PRINT_RUN_NEEDS_PIECE_OR_LABEL` «Escribir una pieza o un nombre para la impresión.» · `QUOTE_NOT_EDITABLE` «Esta cotización ya se aceptó y no se puede cambiar.» · `QUOTE_ITEM_INVALID` «Revisar los artículos de la cotización.» · `QUOTE_ALREADY_ACCEPTED` «Esta cotización ya es el pedido #{folio}.» · `QUOTE_NEEDS_CUSTOMER` «Elegir el cliente para crear el pedido.» · `QUOTE_ITEM_NOT_PRODUCT` «Guardar este artículo como variante o producto antes de crear el pedido.» · textos de §5.

## 5. Pantallas (`docs/06`)

| Pantalla | Maqueta | Qué cambia |
|---|---|---|
| Insumos | `insumos.html` | Botón **«Dividir un insumo»** y la ayuda «¿Un paquete trae piezas distintas? «Dividir un insumo» las separa sin perder el historial.» |
| Dividir un insumo · 1 Partes | `dividir-1.html` | Diálogo con pasos (Partes · Lo ya gastado · Revisar). Resume la compra («una compra de 360 piezas por $159.00 (a $0.44 cada una)»); cada parte con nombre, cantidad y costo por unidad (con su total); aviso de que la suma cuadra («Suma $159.00 de $159.00: cuadra con la compra.») o de cuánto falta o sobra; **Siguiente** se deshabilita si no cuadra |
| Dividir · 2 Lo ya gastado | `dividir-2.html` | Los artículos de pedidos que ya gastaron el insumo, con lo que el sistema descontó y un campo por parte (llenos con la receta × piezas); nota de los otros movimientos |
| Dividir · 3 Revisar | `dividir-3.html` | Existencias antes y después, costo y ganancia de cada pedido corregido, y el aviso de que se aplica todo junto y se puede deshacer; **Aplicar corrección** |
| Pedido (detalle) | `pedido.html` | En «Costo y ganancia», la etiqueta **«Corregido»** con «antes $177.89 · {fecha} · {razón}» y la ganancia con «antes $572.11»; panel **«Insumos gastados»** y el botón **«Corregir lo gastado»** (también en entregados) |
| Corregir lo gastado | `pedido-corregir.html` | Diálogo: por cada insumo de la receta, «En el sistema» y «Real» (se escribe), razón y nota, y el costo del artículo con el cambio en la ganancia, que se recalculan al escribir |
| Cambio de receta | `receta-aviso.html` | Aviso al guardar un producto con otros insumos: pedidos abiertos (se recalculan solos) y pedidos ya hechos con «Solo hacia adelante» o «También corregir lo ya hecho» (con la fecha y la vista previa de costo y ganancia) |
| Ajustes › Correcciones | `correcciones.html` | Lista del historial: fecha, qué se corrigió, efecto en la ganancia y **Deshacer** |
| Pedidos › Cotizaciones | `cotizaciones.html` | Pestaña «Pedidos · Cotizaciones» y «Nueva cotización»; lista con folio, cliente, artículos, total, ganancia, vigencia y estado; filtros Todas · Borrador · Enviadas · Aceptadas · No aceptadas |
| Cotización | `cotizacion.html` | Artículos (de producto o pieza estimada) con cantidad, precio, horas y **filamento solo para esta cotización**; «Comparar colores»; Total, costo y ganancia que se recalculan al escribir; «Copiar texto para el cliente» y «Cliente aceptó» |
| Cliente aceptó | `cotizacion-aceptar.html` | Diálogo: artículos del pedido (los que piden variante o producto nuevo lo dicen, con su etiqueta), cliente, entrega y anticipo; «Crear pedido» |
| Cancelar pedido | `pedido-cancelar.html` | Diálogo: motivo; **«¿Qué pasó con el anticipo?»** (Se devolvió todo · Me lo quedé · Devolví una parte); **«Lo ya gastado»** con la pérdida propuesta; el efecto en la ganancia se recalcula al elegir o escribir |
| Registrar impresión | `impresion-sin-pieza.html` | Selector «Una pieza · Sin pieza»; sin pieza: nombre, tipo (Prueba · Desperdicio · Fallo), impresora, horas, gramos por filamento, pedido (o «todavía sin pedido»), costo de lo gastado y el aviso del efecto |
| Reportes | `reportes.html` | «Ganancia bruta» con «con $120.00 de anticipos retenidos»; panel **«Anticipos retenidos»**; en «Fallos de impresión», la fila «Pedidos cancelados, lo ya gastado»; la ganancia neta dice «después de {monto} de pérdidas sin pedido» |
| Ventas | — | Sin cambio de diseño: usa el costo corregido y marca «Corregido» en la venta |

**Textos de las maquetas** (van en `es.ts` y en `13`): «Dividir un insumo» · «Partes» · «Lo ya gastado» · «Revisar» · «Cantidad» · «Costo por unidad» · «Suma {a} de {b}: cuadra con la compra.» · «Suma {a} de {b}: faltan {x}.» / «sobran {x}.» · «Siguiente» · «Atrás» · «Aplicar corrección» · «Corregido» · «antes {monto}» · «Insumos gastados» · «Corregir lo gastado» · «En el sistema» · «Real» · «Razón» · «La receta usa otra cantidad» · «Guardar corrección» · «Cambia la ganancia» · «Pedidos abiertos» · «Se recalculan solos» · «Pedidos ya producidos o entregados» · «¿Desde cuándo vale el cambio?» · «Solo hacia adelante» · «También corregir lo ya hecho» · «Guardar y corregir» · «Correcciones» · «Deshacer» · «Se aplica todo junto: existencias, pedidos y ventas. Si algo falla, no queda nada a medias.» · «Deshacer devuelve existencias, costo y ganancia a como estaban antes de esa corrección.» · «Cotizaciones» · «Nueva cotización» · «Cliente aceptó» · «Crear pedido» · «Borrador» · «Enviada» · «Aceptada» · «No aceptada» · «Filamento solo en esta cotización» · «Comparar colores» · «Precio mínimo» · «Agregar pieza estimada» · «Copiar texto para el cliente» · «Una cotización no aparta existencias, no gasta filamento ni cuenta en Reportes. Al aceptarla se crea el pedido.» · «Se guarda como variante.» · «Cancelar pedido» · «No cancelar» · «¿Qué pasó con el anticipo de {monto}?» · «Se devolvió todo» · «Me lo quedé» · «Devolví una parte» · «Lo ya gastado» · «Contarlo como pérdida» · «Se queda en el negocio (anticipo retenido)» · «Efecto en la ganancia» · «Una pieza» · «Sin pieza» · «Prueba» · «Desperdicio» · «Fallo» · «Costo de lo gastado» · «Todavía sin pedido» · «Descuenta el filamento del rollo y suma las horas a la impresora. No toca Existencias ni insumos porque no hay pieza.» · «Anticipos retenidos» · «con {monto} de anticipos retenidos» · «Pedidos cancelados, lo ya gastado» · «después de {monto} de pérdidas sin pedido».

## 6. Cómo se trabaja

Mismas reglas que las rondas anteriores (`ronda-2.md §1`). Fases:

| Fase | Qué es |
|---|---|
| **A** | Reglas en `core` con los casos de §2 (primero las pruebas): costo corregido, partes de una compra, efecto de un cambio de receta, **efecto de cancelar** (retenido y pérdida), **costo de una cotización** y de sus colores, **pérdida sin pieza**. Actualizar `04 §2, §6, §7, §8 y §9` |
| **B** | Migración y datos (§3); operaciones de **correcciones** (§4) con sus pruebas (camino feliz, cada error, fallo a la mitad, `dryRun`); deshacer |
| **C** | Operaciones de **cancelar con anticipo, cotizaciones y filamento sin pieza** (§4) con sus pruebas; `GET /reports` con los anticipos retenidos |
| **D** | Pantallas (§5), comparadas con las maquetas en 1440, 820 y 390 |
| **E** | Revisión: flujos A–F de `06 §17` y tres nuevos (dividir el paquete con dos pedidos entregados → ver existencias y ganancia corregidas en Reportes → cambiar una receta y corregir lo ya hecho → deshacer una corrección; cotizar con otro color → aceptar → registrar una prueba sin pieza ligada al pedido → ver la ganancia; cancelar un pedido con anticipo retenido → ver Reportes), seguridad y textos |

## 7. Pruebas obligatorias

- Los casos 2.2a, 2.4a y 2.5a en `core`, con los números exactos de arriba. Sin correcciones, todos los casos y el golden actuales siguen en verde sin cambiarlos.
- `splitSupply`: atómica (si falla al reemplazar los usos, no queda ni la parte ni el archivado); la suma de las partes contra lo pagado, con un centavo de tolerancia; un movimiento que no se borra nunca (solo se reemplaza); `stock = Σ` sin los reemplazados; guardar un producto con el insumo archivado → `SUPPLY_ARCHIVED`; `dryRun` no cambia nada.
- `correctOrderConsumption`: pedido entregado (la venta cambia de costo), pedido cancelado → `ORDER_NOT_CORRECTABLE`, `quantity` negativo o con más de dos decimales → `CORRECTION_INVALID`, razón vacía.
- `applyRecipeChange`: «solo hacia adelante» no toca nada; con la fecha, solo los pedidos desde ese día; los pedidos abiertos se recalculan sin corrección.
- `undoCorrection`: devuelve existencias y costos exactos; en orden inverso; `CORRECTION_NOT_LAST`; `CORRECTION_ALREADY_UNDONE`.
- Reportes: la ganancia de un periodo cambia con la corrección y vuelve al deshacerla; la marca «Corregido».
- Dos negocios: un `lineItemId`, `supplyId` o `correctionId` de otro negocio responde 404.
- Cancelar: los casos 2.6a y 2.6b con los números exactos (devuelto $80 → retenido $120 y efecto $102.93; todo devuelto → −$17.07; me lo quedé → $182.93); un pedido sin pagos no pregunta; `refundCents` mayor a lo pagado → `REFUND_EXCEEDS_PAID`; `lossCents` en un pedido que no descontó filamento → `CANCEL_LOSS_NOT_APPLICABLE`; cancelar un pedido cotizado con anticipo funciona; Reportes suma el retenido a la bruta, no a las ventas ni a los rankings.
- Cotizaciones: los casos 2.7a y 2.7b (costos por color, total, costo y ganancia de C-5); una cotización no mueve Existencias, colas, Compras ni Reportes; cambiar el filamento en la cotización no cambia el producto; `acceptQuote` crea la variante «Negro» y el pedido #12 en una transacción (si falla a la mitad no queda nada); `QUOTE_ITEM_NOT_PRODUCT`, `QUOTE_NEEDS_CUSTOMER`, `QUOTE_NOT_EDITABLE`, `QUOTE_ALREADY_ACCEPTED`; eliminar sin rastro; el texto para el cliente nunca trae costo ni ganancia.
- Sin pieza: el caso 2.8a (pérdida $10.242; con el pedido #12, ganancia $30.477; sin pedido, −$10.24); descuenta el rollo y las horas y no toca Existencias ni insumos; sin `label` y sin pieza → `PRINT_RUN_NEEDS_PIECE_OR_LABEL`; deshacer lo devuelve; ligar y desligar recalculan el pedido; el caso 2.9a.
- La migración con `mockup-backup-v7.json`: ninguna fila cambia; exportar e importar una corrección y sus partes, una cotización con sus artículos y una impresión sin pieza lo conserva.

## 8. Documentos que se actualizan

`04 §2, §6, §7, §8, §9` (costo corregido, dividir un insumo, cambio de receta, cancelar con anticipo, cotizaciones —una sección nueva en §7—, filamento sin pieza y la nota de §2.9, con sus casos) · `05` (§3: `correction`, `cost_revision`, `supply_movement`, `supply`, `order.cancellation`, `quote`, `quote_item`, `print_run`) · `06` (§5, Insumos, Pedidos y Cotizaciones, Producción, Reportes, Ajustes › Correcciones, y §14 Documentos: la cotización hecha desde una cotización guardada) · `12` (§4, las operaciones nuevas y `saveProduct`) · `13` (textos y códigos de error) · `CLAUDE.md` (la línea de rondas, la excepción y la regla 10: «el costo solo cambia por una corrección explícita, con el original guardado») · `decisiones.md` (la regla, por decisión del dueño, y lo marcado para revisión) · `progreso.md` · `prompts.md` y `README` (`docs/` y `reference/`).

## 9. La web

La web de venta (Quick Robot) puede decir que el historial se corrige sin perder lo original; cuando esta ronda esté en el sistema, se agrega a la sección de inventarios (pendiente para `docs/25 §13`).

## 10. Qué debe revisar la persona al terminar

- Con su paquete real de 360 piezas: dividirlo con los precios de cada pieza, escribir lo real de los pedidos ya entregados y comparar las existencias con lo que tiene en la mano.
- Ver cómo cambió la ganancia de esos pedidos en Reportes y que «Deshacer» la regresa.
- Cambiar una receta de un producto y probar «Solo hacia adelante» contra «También corregir lo ya hecho».
- Cancelar el pedido que se creó solo para dar un precio, elegir qué pasó con el anticipo y ver que Reportes cuadra; crear la cotización de esos tres llaveros con el robot en negro y compararla con el costo en blanco.
- Registrar una prueba del robot en blanco **sin crear el producto**, cargarla al pedido y ver cuánto baja la ganancia.
- **Marcado para revisión:** (1) el costo unitario de los insumos al corregir es el **actual** de cada insumo, no el de la compra del momento; si cambió, decidir si conviene el costo de cada compra. (2) Los cambios de **filamento, horas o extras** de una pieza no corrigen lo ya hecho todavía. (3) El costo de las partes se parte a mano al dividir: decidir si conviene un reparto automático por unidad o por peso. (4) Si se deshace una corrección que ya se usó en un corte de reportes, el periodo cambia otra vez. (5) El **anticipo retenido** no lleva comisión de canal y no cuenta en «Ventas»; decidir si debe. (6) La **pérdida propuesta al cancelar** sale de lo que se descontó, no de lo que de verdad se perdió; decidir si conviene pedir el peso real. (7) Las **horas por color** de una cotización las escribe la persona; decidir si el producto debe guardar horas por color. (8) Una **prueba o desperdicio sin pedido** resta entera a la ganancia neta; decidir si las pruebas deben tener un tope o quedar aparte. (9) Una vista de **«dinero del negocio»** (lo que el dueño puso, lo recuperado y lo que sigue en existencias) no entra en esta ronda; decidir si se hace en otra.
