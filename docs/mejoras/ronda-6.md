# Ronda 6 · Fallos de impresión

El dueño imprimió una placa para perro sin crear el pedido (no sabía si saldría bien), salió mal y la registró en Producción como fallida. Hoy eso **gasta el filamento y suma horas a la impresora, pero no baja la ganancia**: los reportes restan a las ventas el costo (que ya trae una reserva por fallos) y los gastos, y un fallo suelto no entra en ninguno. Pidió que una producción fallida sea una pérdida real y que, si se hizo para un pedido, esa pérdida se ligue al pedido y baje su ganancia.

**Decisión del dueño:** de acuerdo con la propuesta (el 19 de noviembre): el fallo tiene costo real; se carga a un pedido (que ya existe o que se crea después) o queda como pérdida sin pedido; la reserva por fallos que ya trae el costo cubre primero los fallos y **solo lo que pase de la reserva baja la ganancia**, para no contar dos veces; y Reportes enseña si el 5 % alcanza.

**Material:** este documento y `reference/ronda-6/` (5 pantallas + `index.html`, `fallos.css`, `fallos.js`, `README.md`; usan el diseño de `reference/ronda-3/` y los diálogos de `reference/ronda-4/`). Va **después de la ronda 5**.

**Qué manda si hay conflicto:** 1) este documento; 2) las maquetas de la ronda 6; 3) `docs/04`, `05`, `06`, `12` y `13` tal como quedan después de aplicar §8.

**Regla de dinero nueva, decidida por el dueño:** el costo real de un fallo y su efecto en la ganancia (§2). Se actualizan `docs/04 §2, §8 y §10` con sus casos; no cambia ningún número de los casos que ya existen, porque sin fallos ligados todo se calcula como hoy.

---

## 1. Qué cambia, en corto

1. **Cada impresión fallida tiene un costo real** (filamento con purga, luz y máquina de lo que se gastó), guardado al registrarla.
2. **Se carga a un pedido** (también cotizado) o queda **«todavía no hay pedido»**. Se puede **ligar o desligar después**, mientras el pedido no esté entregado ni cancelado.
3. **La ganancia de un pedido** baja solo por lo que sus fallos pasen de la **reserva por fallos** de ese pedido.
4. **Los fallos que no están en un pedido** (sin pedido, existencias, pruebas) restan a la **ganancia neta** de Reportes.
5. **Reportes** muestra el costo real de los fallos contra la reserva cobrada en las ventas, para saber si el porcentaje de fallos de Ajustes alcanza.
6. **Producción** muestra la pérdida de cada fallo y «Ligar a un pedido» en los que no tienen pedido.

## 2. Reglas (`docs/04 §2, §8 y §10`; se suman a las existentes)

### 2.1 Costo real de un fallo

Con lo que se registró en la impresión (gramos por filamento, horas, impresora), misma fórmula de `04 §2` **sin extras ni insumos** (la pieza no se terminó) y **sin dividir entre `1 − fallos`** (esto ya es el fallo):

```
M = Σ gramos_i × costo_por_gramo(filamento_i) × (1 + purga/100)
L = horas × kW × kWh
Q = horas × (costo_impresora/vida + mantenimiento)
COSTO_FALLO = M + L + Q
```

Los gramos son los que la persona escribe (los de la pieza o los reales, si pesó). La impresora y el costo por gramo son los de `04 §1`. El resultado se guarda en `print_run.loss_cents` al registrar (foto del momento): cambiar después un precio no lo mueve. Una impresión correcta no tiene pérdida.

> Datos de los casos (taller de ejemplo, los mismos de la ronda 5): kWh $3, purga 5 %, fallos 5 %; Bambu Lab A1 mini: 0.08 kW, máquina $1.80/h; PLA Blanco $0.38/g, PLA Rojo $0.37/g.
>
> **Caso 2.1a** — Placa para perro: 30 g de PLA Blanco, 2.5 h en la A1 mini. M = 30·0.38·1.05 = **11.97** · L = 2.5·0.08·3 = **0.60** · Q = 2.5·1.80 = **4.50** → fallo **$17.07**.
>
> **Caso 2.1b** — Una tacita llavero fallida completa (51 min, 8.6 g de blanco y 1.2 g de rojo): M **3.8976** · L **0.2040** · Q **1.5300** → **$5.6316**.

### 2.2 Cargar el fallo a un pedido

- En `Registrar impresión` con resultado **Fallida** y motivo **Pedido**, se elige el pedido (cotizado, aceptado o en producción) o **«Todavía no hay pedido»**. Un fallo con motivo `pedido` y sin pedido queda sin ligar.
- **Ligar después:** desde Producción («Ligar a un pedido») o desde el pedido. **Desligar** lo deja otra vez sin pedido. Solo en fallos; un pedido entregado o cancelado no recibe ni suelta fallos (`ORDER_NOT_ACTIVE`).
- Los fallos de un pedido no cambian su precio ni su total a cobrar.

### 2.3 Cuánto baja la ganancia de un pedido

```
reserva_del_pedido   = costo_de_los_artículos × fallos/100        (la parte de reserva que ya trae el costo)
fallos_del_pedido    = Σ pérdida de sus fallos ligados
exceso               = max(0, fallos_del_pedido − reserva_del_pedido)
orderCost            = costo de los artículos + insumos del pedido (ronda 5) + exceso
ganancia             = total − orderCost
```

La reserva cubre primero; lo que pasa de ella entra al costo del pedido como «Fallos de impresión». Sin fallos ligados, `exceso = 0` y todo queda como hoy. El precio mínimo y el margen usan este `orderCost`.

> **Caso 2.3a** — Pedido #10: 1 placa para perro a $150 (sin extras, costo de la pieza = 17.07 / 0.95 = **17.9684**). Reserva = 17.9684 × 5 % = **0.8984**. Con el fallo del caso 2.1a ligado: exceso = 17.07 − 0.8984 = **16.1716**. Ganancia: sin el fallo **132.0316**; con el fallo **115.86** (77.2 %). Precio mínimo con 30 %: ⌈(17.9684 + 16.1716) ÷ 0.70⌉ = **$49** (sin el fallo, $26).
>
> **Caso 2.3b** — Pedido #9 de la ronda 5 (costo 147.2032, ganancia 927.7968): reserva = 147.2032 × 5 % = **7.3602**. Con un fallo de tacita completa (2.1b, $5.6316): exceso 0, la ganancia sigue en **927.80**. Con dos (11.2632): exceso **3.9030** y ganancia **923.89**.

### 2.4 Fallos que no están en un pedido

Cuentan como **pérdida** en Reportes los fallos que **no tienen pedido** (sin ligar, existencias, pruebas) o cuyo pedido se **canceló**, por la fecha de la impresión. Restan a la ganancia neta:

```
ganancia neta = ganancia bruta − gastos − pérdidas por fallos sin pedido
```

Los fallos ligados a un pedido **no** se restan aparte: lo que pasó de la reserva ya está en la ganancia bruta (§2.3, la venta copia ese costo al entregar). Mientras el pedido no se entrega, sus fallos no cuentan en ningún lado; Reportes lo avisa («en pedidos abiertos $X»).

### 2.5 La reserva cobrada y si alcanza

Al crear una venta (entrega de un pedido o venta directa), se guarda `failure_reserve_cents` = costo del artículo × `fallos`/100 de ese momento (la parte del costo que es reserva) y, en el pedido, `failure_cost_cents` = el exceso de §2.3. Reportes compara, en el periodo:

```
costo real de los fallos   = Σ pérdida de todos los fallos del periodo (con o sin pedido)
reserva cobrada            = Σ failure_reserve_cents de las ventas del periodo
Faltó / Sobró              = costo real − reserva cobrada
```

> **Caso 2.5a** — Periodo con 4 fallos: sin pedido y existencias $38.10, de pedidos $26.10 → costo real **$64.20**; reserva cobrada en las ventas **$56.40** → **faltó $7.80** («La reserva del 5 % no alcanzó»). Ganancia bruta $5,077, gastos $2,707: ganancia neta = 5,077 − 2,707 − 38.10 = **$2,331.90** (37.2 % de $6,270 de ventas); sin esta ronda sería $2,370.

### 2.6 Lo que no cambia

El costo de las piezas, la reserva por fallos dentro de cada costo (`04 §2`); el filamento y las horas que ya descuenta un fallo (`04 §8`); las impresiones correctas; los fallos anteriores a esta ronda (no tienen `loss_cents`: no cuentan en las pérdidas ni en la comparación, y Reportes lo dice desde la fecha de la actualización).

## 3. Datos (`docs/05`) y migración

| Tabla | Cambio |
|---|---|
| `print_run` | + `order_id` (nulo, FK a `order`): el pedido al que se carga un fallo · + `loss_cents` (int ≥ 0, nulo): costo real del fallo (§2.1); nulo en impresiones correctas y en fallos anteriores |
| `sale` | + `failure_reserve_cents` (int, por defecto 0) y `failure_cost_cents` (int, por defecto 0) (§2.5) |

**Migración** (la siguiente: `0010_print_run_failures.sql` si la ronda 5 usó la `0009`): agrega columnas nulas o con valor 0; no toca datos; copia de seguridad antes, como siempre. Sin relleno: lo que ya existe sigue igual. **Exportar e importar** el respaldo: los campos son opcionales; un respaldo anterior se importa igual; un `order_id` que no existe en el archivo → `IMPORT_INVALID_FILE`. Probada con `reference/mockup-backup-v7.json`.

## 4. Operaciones (`docs/12`)

| Operación | Cambio |
|---|---|
| `logPrintRun` | + `orderId?` (solo con `result = 'fail'` y `reason = 'order'`; nulo = todavía no hay pedido). El servidor calcula y guarda `loss_cents` con `core` (§2.1); nunca confía en uno del cliente. Un pedido de otro negocio responde 404; entregado o cancelado → `ORDER_NOT_ACTIVE` |
| `linkPrintRun` · `POST /print-runs/:id/order` (nueva) | `{ orderId: string \| null }`: liga el fallo a un pedido o lo desliga (`null`). Solo en fallos con motivo `pedido` (si el motivo era otro, pasa a `pedido`). Errores: `PRINT_RUN_NOT_FAILED` (422) · `ORDER_NOT_ACTIVE` (409) · 404 de otro negocio |
| `deletePrintRun` | Un fallo ligado a un pedido se puede deshacer como hoy; el pedido recalcula su costo |
| `createOrder`, `updateOrder`, `GET /orders/:id`, `GET /orders` | El pedido trae `failures[]` (`runId`, `on`, `lossCents`), `failureReserveCents` y `failureExcessCents`; `orderCost` incluye el exceso (§2.3) |
| `deliverOrder`, venta directa | La venta copia `failure_reserve_cents` y `failure_cost_cents` (§2.5) |
| `GET /print-runs` | Cada impresión trae `orderId`, `orderNumber` y `lossCents` |
| `GET /reports` | + `failures { realCents, reserveChargedCents, withoutOrderCents, inOrdersCents, openOrdersCents }`; `netProfit` resta `withoutOrderCents` |

`PRINT_RUN_NOT_FAILED` trae `details { runId }`. Textos nuevos en `13`: `PRINT_RUN_NOT_FAILED` «Solo una impresión fallida se puede ligar a un pedido.» · `ORDER_NOT_ACTIVE` ya existe (se usa para entregado o cancelado) · textos de §5.

## 5. Pantallas (`docs/06`)

| Pantalla | Maqueta | Qué cambia |
|---|---|---|
| Producción | `produccion.html` | Columna **«Pérdida»** (solo en fallidas) y la cifra **Fallidas** con su pérdida («pérdida $28.27»); chip «Fallidas»; en las fallidas sin pedido, «Sin pedido · **Ligar a un pedido**» |
| Registrar impresión | `impresion-fallo.html` | Con resultado «Fallida» y motivo «Pedido»: lista **«Pedido al que se carga»** (cotizados, aceptados, en producción y «Todavía no hay pedido»); bloque **«Costo del fallo»** con filamento (con purga), luz y máquina que se recalcula al escribir horas o gramos; y un aviso que dice qué pasa: «Va al pedido #10: su reserva por fallos ($0.90) cubre los primeros fallos; el resto baja su ganancia ($16.17).» o, sin pedido, «Sin pedido: la pérdida de $17.07 resta a la ganancia neta en Reportes hasta que se ligue a un pedido.» |
| Ligar a un pedido | `fallo-ligar.html` | Diálogo: el fallo (pieza, fecha, gramos, horas, pérdida), lista de pedidos y el efecto («Reserva por fallos del pedido · Fallos del pedido con este · Baja la ganancia»); «Ligar al pedido» |
| Pedido (detalle) | `pedido.html` | En «Costo y ganancia», la fila **«Fallos de impresión (n)»** («$17.07 reales − $0.90 de la reserva») y «Ganancia» con «sin el fallo habría sido $132.03»; panel **«Fallos de impresión»** con cada fallo, «Cambiar de pedido» y «Desligar». Sin fallos, ni la fila ni el panel |
| Reportes | `reportes.html` | Panel **«Fallos de impresión»**: costo real, reserva cobrada y «Faltó / Sobró»; debajo, lo que resta a la ganancia neta y lo de pedidos; la ganancia neta dice «después de $38.10 de fallos sin pedido» |
| Ajustes, Productos, Ventas, Existencias | — | Sin cambio |

**Textos de las maquetas** (van en `es.ts` y en `13`): «Pérdida» · «Fallidas» · «pérdida {monto}» · «Sin pedido» · «Ligar a un pedido» · «Ligar al pedido» · «Cambiar de pedido» · «Desligar» · «Pedido al que se carga» · «Todavía no hay pedido» · «Se puede ligar después» · «Costo del fallo» · «Filamento (con purga)» · «Luz» · «Máquina» · «El fallo baja la ganancia de ese pedido solo si pasa de su reserva por fallos.» · «Reserva por fallos del pedido {n}» · «Fallos del pedido con este» · «Baja la ganancia» · «Fallos de impresión» · «{reales} reales − {reserva} de la reserva» · «sin el fallo habría sido {monto}» · «Costo real de los fallos» · «Reserva por fallos cobrada en las ventas» · «Faltó» · «Sobró» · «Fallos sin pedido, existencias y pruebas» · «restan a la ganancia neta» · «Fallos de pedidos» · «lo que pasó de su reserva ya está en la ganancia bruta» · «La reserva del {x} % no alcanzó: perdiste más de lo que cobras. Se cambia en Ajustes › Costos del taller.» · «La reserva alcanzó.» · «después de {monto} de fallos sin pedido» · el aviso de Registrar impresión de arriba.

## 6. Cómo se trabaja

Mismas reglas que las rondas anteriores (`ronda-2.md §1`). Fases:

| Fase | Qué es |
|---|---|
| **A** | Reglas en `core` con los casos de §2 (primero las pruebas): `failureCost`, reserva y exceso de un pedido, pérdidas sin pedido, reserva cobrada. Actualizar `04 §2, §6, §7, §8 y §13` |
| **B** | Migración y datos (§3); operaciones y errores (§4) con sus pruebas (camino feliz, cada error, fallo a la mitad); la venta copia los campos; `GET /reports` |
| **C** | Pantallas (§5), comparadas con las maquetas en 1440, 820 y 390 |
| **D** | Revisión: flujos A–F de `06 §17` y uno nuevo (registrar un fallo sin pedido → crear el pedido → ligarlo → ver la ganancia bajar → aceptar, entregar y ver Reportes), seguridad y textos |

## 7. Pruebas obligatorias

- Los casos 2.1a–b, 2.3a–b y 2.5a en `core`, con los números exactos de arriba. Sin fallos ligados, todos los casos y el golden actuales siguen en verde sin cambiarlos.
- `logPrintRun` con `orderId` guarda `loss_cents`; con un `orderId` en un resultado correcto o en un motivo que no es `pedido` → 422 de validación; de otro negocio → 404; entregado o cancelado → `ORDER_NOT_ACTIVE`.
- `linkPrintRun`: ligar, cambiar de pedido y desligar recalculan el costo de los pedidos; en una impresión correcta → `PRINT_RUN_NOT_FAILED`; si falla a la mitad no queda nada guardado.
- El pedido con dos fallos del caso 2.3b: ganancia 923.89, precio mínimo y margen con el exceso.
- `deliverOrder` copia `failure_reserve_cents` y `failure_cost_cents`; una venta directa copia solo la reserva.
- Reportes: caso 2.5a (faltó $7.80, neta $2,331.90); un fallo de un pedido cancelado cuenta como pérdida sin pedido; los fallos de pedidos abiertos salen en «en pedidos abiertos» y no restan; los fallos anteriores a la ronda no cuentan.
- Dos negocios: un `runId` u `orderId` de otro negocio responde 404.
- La migración con `mockup-backup-v7.json`: ninguna fila cambia; exportar e importar un fallo ligado lo conserva.

## 8. Documentos que se actualizan

`04 §2, §6, §7, §8, §13` (costo del fallo, reserva y exceso, pérdidas, reserva cobrada, con sus casos) · `05` (§3, `print_run` y `sale`) · `06` (§5, Producción, Pedido y Reportes) · `12` (§4, incluidos `logPrintRun`, `deliverOrder` y `GET /reports`) · `13` (textos y `PRINT_RUN_NOT_FAILED`) · `CLAUDE.md` (la línea de rondas y la excepción) · `decisiones.md` (la regla, por decisión del dueño, y lo marcado para revisión) · `progreso.md` · `prompts.md` y `README` (`docs/` y `reference/`).

## 9. La web

La web de venta (Quick Robot) no habla de fallos. Si la página de Para talleres menciona la «reserva por fallos», se ajusta a «y los fallos reales se ven en Reportes» cuando esta ronda esté en el sistema (pendiente para `docs/25 §13`).

## 10. Qué debe revisar la persona al terminar

- Registrar una impresión fallida sin pedido, ver su pérdida en Producción y en Reportes, crear el pedido, ligarla y ver cuánto baja la ganancia.
- Con un pedido real, ver si la reserva por fallos cubre un fallo común o si el exceso baja la ganancia.
- En Reportes, ver si «Faltó» o «Sobró» y, si falta, subir el porcentaje de fallos en Ajustes.
- **Marcado para revisión:** (1) los fallos de **existencias y pruebas** restan enteros a la ganancia neta aunque las piezas de Existencias que se vendan también traen su reserva: puede contar un poco doble; decidir si conviene que consuman esa reserva. (2) El **precio mínimo** de un pedido sube con el exceso de fallos; decidir si debe mirar solo el costo sin fallos. (3) Los fallos **anteriores** a la ronda no se calculan (sin `loss_cents`); decidir si conviene recalcularlos con los precios de hoy.
