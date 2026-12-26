# 04 · Reglas de negocio

Todo esto vive en `packages/core` como funciones puras. Es la traducción fiel del mockup (`core.js`). Cada regla trae un **caso de prueba con números**: son las primeras pruebas automáticas que se escriben y los resultados deben coincidir al centavo (tolerancia ±0.01 por el redondeo a centavos).

Los estados, motivos y tipos de movimiento se escriben aquí con los nombres del mockup (en español); en el código y la base llevan los nombres en inglés de `03 › Valores internos`. Qué prueba cubre cada caso: `14 §5`.

Convenciones:
- `x%` en configuración se guarda como número (5 = 5 %).
- Los pesos se calculan en decimales y se redondean **al guardar**, nunca a la mitad de una fórmula.
- "Hoy" y los ids se **pasan** a las funciones; `core` no los inventa.

---

## 1. Filamento

Un **rollo** es una compra, siempre: «Agregar rollo» nunca suma gramos a un rollo que existe (con cantidad 2 crea dos rollos). Las reglas de esta sección vienen de `mejoras/ronda-4.md §2` (entre paréntesis, su número de caso).

**Número de rollo** (2.4): correlativo por negocio, empieza en 1 y **nunca se reutiliza** (un rollo borrado conserva su número). Al crear: `max(número) + 1` del negocio, dentro de la transacción; con cantidad N, números consecutivos. El envío del pedido se reparte en partes iguales entre los N rollos, en centavos, y **el residuo de centavos va al primero** ($10.00 entre 3 → $3.34, $3.33, $3.33).

**Costo por gramo de un rollo** (2.1) = `(costo + envío) / gramos`. Un rollo **sin costo** (regalo o incluido con la impresora, `no_cost`) tiene costo 0; un rollo cuyo costo + envío es $0 se trata igual.

**Costo por gramo de un filamento** (2.2; material + color; es el que usan piezas, ventas y reportes) = `Σ (costo + envío) / Σ gramos` de sus **últimas N compras con costo**, N = «Compras para el promedio del filamento» de Ajustes (`cost_avg_purchases`, por defecto **3**, de 1 a 10). «Últimas» = por fecha de compra descendente; desempate por número de rollo descendente. Cuentan los rollos con costo **aunque ya estén vacíos** (es el precio de compra, no lo que queda); no cuentan los rollos sin costo ni los borrados. No depende de qué rollo se usa ni de cuánto le queda. Si el filamento no tiene ninguna compra con costo:
1. el mismo cálculo con las últimas N compras con costo **del mismo material** (cualquier color; el material se compara como los nombres: sin mayúsculas, acentos ni espacios de más);
2. si tampoco hay, el **precio de referencia** del filamento (`reference_cents_per_kg`, por kilo; se pide al registrar un rollo sin costo cuando 1 no da resultado);
3. si tampoco hay, 0, y la pieza muestra el aviso «Sin costo de referencia para {filamento}».

El resultado dice de dónde sale (`purchases` · `material` · `reference` · `none`) y qué rollos formaron el promedio. *Decisión del dueño (ronda 4): reemplaza al promedio ponderado por lo que queda en los rollos.*

> Caso 1.1a (2.2a) — PLA Gris: #3 $200 (1,000 g, 20 sep), #5 $250 (1,000 g, 10 oct), #9 $300 (1,000 g, 5 nov), #7 sin costo (1,000 g, 15 sep). N = 3.
> Costo = (200 + 250 + 300) / 3,000 = **$0.25/g**. Una pieza de 50 g: material sin purga = **$12.50**, imprima del #3, del #7 o del #9.
>
> Caso 1.1b (2.2b) — Se compra el #12 a $280 (1,000 g, 20 nov). Últimas 3: #12, #9, #5 → (280 + 300 + 250) / 3,000 = **$0.276667/g** (la pieza de 50 g: $13.83).
>
> Caso 1.1c (2.2c) — Rollos de distinto tamaño: TPU #20 $430 (500 g) y #21 $800 (1,000 g) → (430 + 800) / 1,500 = **$0.82/g**.
>
> Caso 1.1d (2.2d) — PLA Blanco solo tiene el #1 sin costo; PLA Gris es el del caso 1.1a → PLA Blanco usa el material PLA: **$0.25/g**.
>
> Caso 1.1e (2.2e) — PETG Naranja solo tiene un rollo sin costo y no hay compras de PETG; precio de referencia $300 por kg → **$0.30/g**.
>
> Caso 1.1f (2.2f) — Con N = 1, PLA Gris del caso 1.1a = el #9 = **$0.30/g**.
>
> Caso 1.1g (2.2g) — Envío: #30 $250 + $50 de envío (1,000 g) y #31 $250 sin envío → (300 + 250) / 2,000 = **$0.275/g**.

**Valor del inventario** (2.3) = `Σ restante de cada rollo × costo por gramo de ese rollo` (los sin costo valen 0; un restante negativo cuenta 0). Es lo único que usa el precio de cada rollo.

> Caso 1.4 (2.3) — PLA Gris del caso 1.1a con #3 vacío, #5 640 g, #7 100 g, #9 1,000 g → 640·0.25 + 100·0 + 1,000·0.30 = **$460.00**.

**Lo que hay de un filamento** = suma de lo que queda en todos sus rollos, sean de la marca que sean. Un rollo nunca queda en negativo.

**Qué rollo se gasta** (2.5):
- **Sin elección** (orden automático): primero el que ya está abierto (le falta algo), luego el más viejo por fecha; desempate por número de rollo.
- **Rollo sugerido** en los diálogos = el primero de ese orden que no esté vacío.
- **Con elección**: por filamento, una lista de `{ rollo, gramos }` (gramos con purga; sin gramos = todo lo que tenga, hasta lo que falte). Cada parte ≤ lo que le queda a ese rollo (si no, `SPOOL_INSUFFICIENT`); un rollo que no es de ese filamento → `SPOOL_NOT_IN_FILAMENT`. Si las partes pasan de lo necesario, solo se toma lo necesario. Si no lo cubren, lo que falta se toma de los demás rollos en el orden automático y, si aún falta, de lo que les quede a los elegidos; si tampoco alcanza, aviso `FILAMENT_SHORTFALL` como siempre.
- **Empezar con el rollo** (Poner en producción): cada artículo da, por filamento, el rollo con que empieza. Se convierte en partes elegidas en el orden de los artículos: cada una = lo que ese artículo necesita con purga, sin pasar de lo que le quede al rollo después de los artículos anteriores (un rollo vacío no aporta nada); lo demás sigue la regla de «Con elección» (`core › startSpoolPicks`, caso 1.5c).
- Al poner un pedido en producción se puede elegir **el rollo con que empieza** cada artículo: es la elección «ese rollo, todo lo que tenga» y lo demás en el orden automático.

**Descontar un trabajo**: para `g` gramos de consumo con purga `p %`, se necesita `g·(1+p/100)`. Se toma lo que alcance, rollo por rollo. **En cada rollo**, consumo y purga por separado: `consumo = parte / (1 + p/100)` (tipo `consumo`) y `purga = parte − consumo` (tipo `merma`), cada uno redondeado a 0.1 g.

> Caso 1.2 — Purga 5 %, quedan 50 g, el trabajo pide 100 g.
> Se toman 50 g en total: consumo = 50/1.05 = 47.6 g, purga = 2.4 g. El inventario queda en 0. El sistema avisa "faltaron 55 g" y deja continuar.
>
> Caso 1.5a (2.5a) — Purga 5 %, pieza de 50 g, rollo #7 con 100 g → necesita 52.5 g. #7: **100 → 47.5 g** (consumo 50.0, purga 2.5). PLA Gris baja 52.5 g.
>
> Caso 1.5b (2.5b) — Igual, pero el #7 tiene 30 g y se elige «#7 lo que tenga + el resto del #5». #7: 30 → 0 (consumo 28.6, purga 1.4); #5: 640 → 617.5 (22.5 g: consumo 21.4, purga 1.1).
>
> Caso 1.5c (2.5c) — Pedido de 20 piezas de 45 g, purga 5 % → 945 g. Empieza con el #4 (410 g) → #4: 410 → 0; sigue el #13 (1,000 g) → 1,000 → 465 g.

**Faltante**: antes de producir, para cada filamento `need = g·(1+purga/100)`; si `need > hay`, falta `need − hay`.

**Terminar rollo** (2.6): registra un movimiento `merma` por todo lo que le queda, con nota «Rollo terminado»; el rollo queda `Vacío` y deja de salir en los selectores. Si ya está vacío (≤ 0.5 g): `SPOOL_ALREADY_EMPTY`.

**Pesar** (2.7): `queda = peso en báscula − peso del carrete vacío`. Se registra un movimiento `ajuste` por `queda − restante` (si es 0 al décimo de gramo, no se registra nada). El peso del carrete vacío se guarda **por marca** (se propone el último usado con esa marca; se puede cambiar). Válido si `0 ≤ queda ≤ gramos del rollo × 1.05`; si no, `WEIGHT_OUT_OF_RANGE` (con el máximo).

> Caso 1.6 (2.7) — Rollo #7 de 1,000 g con 100 g en el sistema; báscula 348 g, carrete Bambu Lab 248 g → queda 100 g, sin movimiento. Báscula 330 g → queda 82 g, ajuste de −18 g.

**Lo que no cambia con los rollos** (2.8): estado del filamento y del rollo, faltante, compras sugeridas (siguen usando el último rollo para cantidad, marca y proveedor) y las ventas ya hechas (guardan su costo del momento).

**Estado de un filamento** (la etiqueta de color en Filamentos), con `q` = lo que hay en total, evaluado en este orden: sin ningún rollo → `Sin rollos`; `q ≤ 0.5 g` → `Agotado`; `q ≤ 150 g` → `Se acaba`; `q ≤ 300 g` → `Poco`; `q` ≥ 95 % de los gramos de sus rollos con material → `Nuevo`; si no → `Normal`.

**Estado de un rollo**: `Vacío` si le quedan ≤ 0.5 g; `Nuevo` si le queda ≥ 95 % de sus gramos; si no, `En uso`.

> Caso 1.3 — Filamento con un solo rollo de 1000 g. Quedan 960 g → `Nuevo` (960 ≥ 950). 940 g → `Normal`. 301 g → `Normal`. 300 g → `Poco`. 150 g → `Se acaba`. 0.4 g → `Agotado`. Un rollo nuevo de 250 g → `Poco` (se evalúa antes que `Nuevo`).

---

## 2. Costo de una pieza

Con la impresora asignada (o el promedio de las impresoras si es "cualquiera"):

```
M = Σ ( gramos_i × costo_por_gramo(filamento_i) × (1 + purga/100) )     material
L = horas × kW_impresora × precio_kWh                                    luz
Q = horas × ( costo_impresora / vida_en_horas + mantenimiento_por_hora ) máquina
E = extras + Σ ( cantidad_insumo × costo_insumo )                        extras e insumos
sub = M + L + Q + E
COSTO = sub / (1 − fallos/100)                                           reserva de fallos
```

El tiempo de trabajo de la persona **no entra**: el precio es libre.

> Caso 2.1 — Configuración: kWh $3, purga 5 %, fallos 5 %.
> Pieza: 50 g de un filamento a $0.50/g · 2 h · impresora ($6 000, vida 3 000 h, mant. $0.50/h, 0.15 kW) · extras $2.
> M = 50·0.5·1.05 = **26.25** · L = 2·0.15·3 = **0.90** · Q = 2·(6000/3000 + 0.5) = **5.00** · E = **2.00**
> sub = **34.15** · COSTO = 34.15 / 0.95 = **35.9474**

**Con lote del laminador (ronda 5, `docs/mejoras/ronda-5.md §2`).** Una pieza que se imprime en un pedido puede llevar, por artículo, un *lote*: `{ n, minutos, gramos por filamento }` de la placa completa, tal como lo da el laminador. El costo de **una** pieza sale de la misma fórmula con `horas = minutos / n / 60` y `gramos_i = gramos_i / n` (a los gramos se les suma la purga igual que a los de la pieza); extras e insumos de la pieza no cambian. Sin lote todo se calcula como arriba. Un lote solo vale si su `n` es igual a las piezas por imprimir (§4); si no, se descarta (aviso `BATCH_DISCARDED`).

> Datos (ronda 5): kWh $3, purga 5 %, fallos 5 %; impresora Bambu Lab A1 mini ($5,600, vida 4,000 h, mant. $0.40/h, 0.08 kW → máquina $1.80/h); PLA Blanco $0.38/g, PLA Rojo $0.37/g. Tacita llavero: 51 min, 8.6 g blanco, 1.2 g rojo, extras $0.80.
> Caso 2.1a (sin lote) — M **3.8976** · L **0.2040** · Q **1.5300** · E **0.80** · sub **6.4316** · COSTO **6.77011**.
> Caso 2.1b (lote de 25: 381 min, 207 g blanco, 24 g rojo) — por pieza 15.24 min, 8.28 g y 0.96 g: M **3.67668** · L **0.06096** · Q **0.45720** · sub **4.99484** · COSTO **5.25773**. Las 25: **$131.44** (con la pieza $169.25); luz y máquina $12.95 en lugar de $43.35; a $35 c/u la ganancia sube de $705.75 a $743.56.
> Caso 2.1c (lote de 1 pieza con los datos de la pieza) — COSTO **6.77011**, igual que 2.1a.

**Costo real de un fallo (ronda 6, `docs/mejoras/ronda-6.md §2.1`).** Una impresión fallida cuesta `M + L + Q` con los gramos, horas e impresora que se registraron: misma fórmula, **sin extras ni insumos** y **sin dividir entre `1 − fallos`** (esto ya es el fallo). Se guarda al registrar (`loss_cents`); cambiar precios después no lo mueve. Una impresión correcta no tiene pérdida.

> Caso 2.1a (fallo) — 30 g de PLA Blanco, 2.5 h en la A1 mini: M **11.97** · L **0.60** · Q **4.50** → fallo **$17.07**.
> Caso 2.1b (fallo) — Tacita llavero completa (51 min, 8.6 g blanco, 1.2 g rojo): M 3.8976 · L 0.2040 · Q 1.5300 → **$5.6316**.

**Con otro filamento (ronda 10, `docs/mejoras/ronda-10-filamento.md §2.2–2.4`).** La pieza no cambia. Una impresión, un artículo de pedido o un artículo de venta puede decir, por **ranura** (la posición del filamento en la lista de la pieza), con qué filamento se hizo y cuántos gramos lleva **por pieza**: `cambios = [{ ranura, filamento, gramos }]`. Solo se guarda lo que es otro filamento; lo demás es «el de la pieza». Sin cambios todo se calcula como arriba.

- **Gramos por material.** Cada material tiene una densidad (g/cm³; por omisión PLA 1.24 · PETG 1.27 · ABS 1.04 · ASA 1.07 · TPU 1.21 · PC 1.20 · Nylon 1.14, y un nombre que empieza con uno de ellos seguido de espacio o signo —«PLA+», «PLA Silk», «TPU 95A»— toma esa). `gramos nuevos = gramos de la pieza × densidad nueva ÷ densidad de la pieza`, a 0.1 g. Mismo material (otro color) o un material sin densidad: los mismos gramos. Los gramos se pueden escribir a mano; la purga se suma igual sobre los gramos nuevos.
- **Costo.** La misma fórmula con `M` hecho con los filamentos y gramos de la impresión (el costo por gramo de cada filamento elegido); `L`, `Q`, `E` y la reserva por fallos son los de la pieza. El artículo guarda ese costo como foto del momento; el **precio** no cambia solo (es el de la pieza y se puede cambiar como siempre).

> Caso R10.1 — Cocodrilo articulado, 50 g de PLA Verde. En PETG Blanco → **51.2 g** (50 × 1.27 ÷ 1.24 = 51.21). En PLA Blanco → **50 g**. En un material sin densidad → **50 g**.
> Caso R10.2 — Material (sin purga): PLA Verde $0.34/g × 50 g = **$17.00**; PETG Blanco $0.38/g × 51.2 g = **$19.46** (+$2.46). Luz, máquina, extras e insumos, los de la pieza.

(Los casos de esta ronda llevan «R10» porque `§10` ya tiene sus casos 10.1–10.5.)

En `mejoras/ronda-10.md §4` (la ronda ampliada) estos mismos casos se llaman **F1–F5**: F1 = R10.1, F2 = R10.2, F3 = R10.3, F4 = R10.4, F5 = R10.5.

**Preparación y tiempo por pieza (ronda 10 ampliada, `docs/mejoras/ronda-10.md §2.1–2.2`, `core/src/plates.ts`).** Una pieza guarda su **preparación** (minutos enteros ≥ 0, por omisión 0: calentar, calibrar, primera capa) y su **tiempo por pieza** (las horas de siempre). Una pieza sola tarda `preparación + tiempo por pieza`, y ese es el tiempo de su costo de lista (`horas = horas_de_la_pieza + preparación/60`). **N piezas de lo mismo** en una sola vez tardan `preparación + N × tiempo por pieza`, cada una `(preparación + N × t) ÷ N`. Con preparación 0 todo da lo de antes. Un lote del laminador (arriba), si existe, manda.

- **Tiempo de cada color.** Cada filamento de la pieza puede llevar su tiempo (minutos, opcional). Si **todos** lo llevan, el tiempo por pieza es su suma; si no, se escribe y el de cada color se reparte **por gramos** (`t × gramos_i ÷ Σ gramos`; sin gramos, en partes iguales).
- **Partes.** Una pieza con dos o más filamentos se puede imprimir **en partes**, una por filamento (ranura): «Parte blanca», «Parte negra». La parte usa el tiempo de su color y los gramos de su ranura; la preparación es la de la pieza. Las partes no son productos: en Productos, Existencias, Ventas y Pedidos la pieza es una sola.

> Caso P1 — Tacita llavero: preparación 8 min, 43 min por pieza. Una sola: **51 min**. 25 en un pedido: 8 + 25 × 43 = **1,083 min (18 h 3 min)**, **43.32 min** por pieza (antes 25 × 51 = 1,275 min). Con preparación 0, lo de antes.
> Caso P5 — Mono de nieve: blanco 22 g y 35 min, negro 4 g y 12 min, preparación 8 → tiempo por pieza **47 min**; una pieza sola **55 min**. Sin los tiempos por color y con 47 escrito: blanca 47 × 22 ÷ 26 = **39.8 min**, negra **7.2 min**.

**Promedio de impresoras** (cuando la pieza no fija una): `costo/vida + mant` y `kW` son el promedio simple de todas; vida = 1, mant = 0. Si no hay impresoras: todo en 0.

---

**Costo corregido (ronda 7, `ronda-7.md §2.1–2.3`).** El costo de un artículo de pedido o de venta solo cambia por una **corrección explícita**; la parte de insumos `E` se cambia por lo realmente gastado y lo demás (M, L, Q, extras y la reserva por fallos) se conserva. El original queda guardado en `cost_revision`. Precio, comisión, descuento y cobros no cambian.

```
E_nuevo     = Σ cantidad_real_i × costo_unitario(insumo_i) / piezas
COSTO_nuevo = COSTO_antes + (E_nuevo − E_antes) / (1 − fallos/100)
```

> Caso 2.2a — Llavero de taza: M + L + Q = $2.94, fallos 5 %. Pedido #7, 50 piezas a $15, entregado. Antes: 1 «Llavero (paquete)» a $0.44 → (2.94 + 0.44)/0.95 = **3.5579** → costo **$177.89**, ganancia **$572.11**. Real: 100 argollas y 50 cadenas a $0.22 = $33.00 → **3.7895** → costo **$189.47**, ganancia **$560.53** (**−$11.58**). Pedido #5 (20 argollas y 20 cadenas = $0.44 por pieza): sin cambio.

## 3. Precios

```
sugerido(total, margen, comisión) = total / (1 − margen/100 − comisión/100)
piso(total)                       = total / (1 − margenMínimo/100)
precio de lista (modo "fórmula")  = ceil( sugerido(total, min(95, margen)) )
precio de lista (modo "valor")    = el precio que la persona escribió
```

El margen de una pieza es el suyo o, si no tiene, el margen de fórmula global.

> Caso 3.1 — Con el costo del 2.1 (35.9474) y margen 50 %:
> sugerido = 35.9474 / 0.5 = 71.89 → precio de lista (fórmula) = **$72**.
> Piso con margen mínimo 30 % = 35.9474 / 0.7 = **$51.35**.
> Sugerido para vender por un canal con 17 % de comisión = 35.9474 / (1 − 0.5 − 0.17) = **$108.93**.

**Colecciones (sets)**
- *Sueltas* = Σ precio de lista de cada pieza × su cantidad.
- Precio del set = el que se escribió; si está vacío o 0, es el de *sueltas*.
- Costo del set = Σ (costo de cada pieza × cantidad) + extras del set.

> Caso 3.2 — Set con 2 × pieza A ($72) + 1 × pieza B ($50): sueltas = **$194**. Con precio escrito $170, el precio es $170; sin precio, $194.

**Reparto de un set entre sus piezas** (para rankings y desglose): cada pieza recibe `precio_del_set × (lista_pieza × cantidad) / Σ(lista × cantidad)`; el costo de los extras se reparte igual.

> Caso 3.3 — Mismo set vendido en $170: pieza A recibe 170·144/194 = **$126.19**; pieza B, 170·50/194 = **$43.81**.

---

## 4. Artículos de venta y de pedido

Un artículo es una **pieza** (`k:'p'`) o un **set** (`k:'c'`). Al crearse guarda una **foto del momento**: `precio` cobrado, `lista` (precio de lista), `costo`, y para sets las `partes` que traía. Cambiar precios después **no** modifica lo ya vendido.

- Piezas del artículo = cantidad (o Σ partes × cantidad si es set).
- En un pedido, un artículo puede surtirse en parte de Existencias: `uso = { pieza: cuántas salen de la repisa }`. **Solo lo demás se imprime**, y solo eso cuenta para material, tiempo e impresoras.

> Caso 4.1 — Artículo: 10 llaveros, `uso = {llavero: 4}` → se imprimen 6, salen 4 de Existencias, material y horas de **6**.

**Artículo en otro filamento (ronda 10).** Un artículo de **pieza** puede llevar `cambios` (arriba, §2): su costo es el de la pieza en esos filamentos, su material por imprimir usa esos filamentos y gramos, y sus piezas salen de —o entran a— las existencias **de ese filamento** (§5). Un **set** usa siempre los filamentos de sus piezas.

**Costo del artículo con lote (ronda 5).** Pieza suelta de cantidad `q` con `s` de Existencias y `n = q − s` por imprimir: `costo c/u = (s × costo_pieza + n × costo_con_lote) / q`. **Ronda 12:** las `s` que salen de Existencias valen el **costo promedio** de su repisa (§5 › Costo de las existencias), no el de la pieza; en los datos de antes de la ronda el promedio es el costo de la pieza, así que el caso 2.3a no cambia. En un set, cada pieza aporta lo mismo con sus cantidades y el costo del set es esa suma más los extras del set. El artículo guarda ese costo (foto del momento). **Tiempo y material** de lo que se imprime (cola, horas de impresora, registros de producción, descuento de filamento, plan): si la pieza tiene lote válido, `minutos` y `gramos` del lote reemplazan a `horas × n` y `gramos × n`; la purga se suma donde se suma hoy. **Cuándo se quita un lote:** si las piezas por imprimir cambian (cantidad, Existencias, `STOCK_SHORT`) se borra con aviso `BATCH_DISCARDED`; si ya no se imprime nada, sin aviso; editar la pieza no toca lotes guardados; en producción o después queda como historial.

> Caso 2.3a — 25 tacitas, 5 de Existencias, 20 por imprimir con lote de 304 min, 165 g blanco, 19 g rojo: costo con lote **5.23961**; c/u = (5·6.77011 + 20·5.23961)/25 = **5.54571**; el artículo **$138.64**.
> Caso 2.3b — Set «Kit cafetería» (1 tacita + 1 llavero, sin extras), 10 sets; lote de la tacita 10 piezas, 195 min, 84 g blanco, 10 g rojo → **5.47695**; llavero sin lote **3.94**; costo del set **9.41695** (sin lote 10.71011).
> Caso 2.3c — Pedido #9: 25 tacitas con el lote de 2.1b a $35 y 4 llaveros a $50 (1 de Existencias): costo 25·5.25773 + 4·3.94 = **$147.20**; total $1,075; ganancia **$927.80** (86.3 %); precio mínimo (margen mínimo 30 %) **$211** (sin lote $265).
> Caso 2.4a — Mismo pedido: tiempo 381 + 3·18 = **435 min (7 h 15 min)**; material con 5 % de purga: blanco **217.35 g**, rojo **44.1 g**.
> Caso 2.4b — Al marcar listo se registran 25 tacitas con **6.35 h** y se suman 6.35 h a la impresora (no 21.25); gasta 217.35 g de blanco y 25.2 g de rojo repartidos entre rollos (caso 1.2).

---

## 5. Existencias (piezas terminadas)

Solo las piezas con "llevar existencias" activado tienen libro de movimientos. **Nunca se escribe "tengo 7"; se suma.** Tipos de movimiento: `inicial`, `impresion` (para existencias), `pedido` (impresa para un pedido), `venta`, `devolucion`, `entrega` (de pedido), `ajuste`.

```
físicas   = max(0, Σ movimientos)
apartadas = Σ sobre pedidos:
              aceptado | en producción → lo que ese pedido eligió sacar de existencias (uso)
              listo                    → lo que quedó apartado (stk)
              (cotizado, entregado y cancelado no cuentan)
libres    = max(0, físicas − apartadas)
```

> Caso 5.1 — Físicas 10. Pedido A (aceptado) con `uso = 3`. Pedido B (listo) con `stk = 2`. Pedido C (cancelado) con `uso = 4`.
> Apartadas = 3 + 2 = **5** · Libres = **5**.

**Estado de una pieza en Existencias**, en este orden: `físicas = 0` → `Agotada`; `libres = 0` → `Todo apartado`; `libres ≤ 2` → `Pocas`; si no → `Disponible`.

> Caso 5.2 — Físicas 5 y apartadas 5 → `Todo apartado`. Físicas 5 y apartadas 3 (libres 2) → `Pocas`. Físicas 5 y apartadas 2 (libres 3) → `Disponible`. Físicas 0 → `Agotada`.

**Estado de una familia de variantes** (original + variantes con existencias, `mejoras/ronda-2.md §4.1`). Sus físicas, apartadas y libres son la **suma** de sus miembros. Estado: `Agotada` si **todos** sus miembros están agotados; `Todo apartado` si la suma de libres es 0; `Pocas` si **algún** miembro tiene 2 libres o menos; si no, `Disponible`. Una pieza sin variantes (o con una sola que lleve existencias) usa la regla de arriba.

> Caso 5.3 — Familia con tres miembros de libres 1, 1 y 2 (apartadas 2, 0 y 1) → suma: libres 4, apartadas 3 · `Pocas` (hay miembros con 2 o menos). Misma familia con libres 3, 4 y 6 → `Disponible`. Con libres 0, 0 y 0 y físicas > 0 → `Todo apartado`. Con físicas 0 en todos → `Agotada`.

**Sets armables hoy** = mínimo, entre las piezas del set, de `floor(libres / cantidad requerida)`; si alguna pieza no lleva existencias, 0.

**Al aceptar un pedido** se apartan las piezas planeadas; si ya no alcanzan, se aparta lo que haya y **el resto se imprime**. El sistema regresa cuántas faltaron para avisar.

**Existencias por filamento (ronda 10, `docs/mejoras/ronda-10-filamento.md §2.5`).** Las existencias de una pieza se cuentan por **combinación de filamentos** (`fil_key`: `''` = el de la pieza; si no, «ranura:filamento» de cada ranura cambiada, por ranura). Cada combinación es una repisa con sus físicas, apartadas y libres (las fórmulas de arriba). Todo lo guardado antes de la ronda está en la del filamento de la pieza.

- La pieza se ve como una **familia** de sus repisas: la suma de todas y el **estado de familia** (caso 5.3). Con una sola repisa, como siempre. Una repisa de otro filamento en cero deja de verse cuando pasan **30 días** sin movimientos (los movimientos se conservan); la del filamento de la pieza siempre se ve.
- **Apartar:** un artículo aparta solo de la repisa de su filamento; uno sin cambio, solo de la del filamento de la pieza. Lo que no alcanza se imprime **en ese filamento**. Al quedar listo, lo impreso entra a esa repisa y al entregar sale de ella.
- **Vender de existencias:** la venta dice de qué repisa sale (con varias se pregunta «¿Cuál?»); su costo es el promedio de esa repisa (ronda 12, abajo), que en una repisa sin entradas con costo es el de la pieza en ese filamento.
- **Ajustar** dice la repisa. **Sets armables** cuentan la repisa del filamento de la pieza. Las **variantes** siguen con sus propias existencias.
- Una pieza con existencias en cualquier repisa no se puede eliminar (como siempre).

> Caso R10.3 — Cocodrilo: 3 en PLA Verde (de la pieza) y 2 en PETG Blanco, nada apartado → pieza: **5** existencias, **5** disponibles; PETG Blanco tiene 2 libres → **«Pocas»** por la regla de familia.
> Caso R10.4 — Vender 1 de PETG Blanco: PETG Blanco 2 → **1**; PLA Verde sigue en **3**; costo de la venta = el del cocodrilo en PETG Blanco.
> Caso R10.5 — Pedido con «2 × Cocodrilo articulado» en PETG Blanco, aceptado con PETG Blanco 2 libres y PLA Verde 3 libres → aparta **2 de PETG Blanco**; PLA Verde no se toca; nada por imprimir. Con PETG Blanco 1 libre → aparta 1 y **1 por imprimir en PETG Blanco**.


**Costo de las existencias (ronda 12, `docs/mejoras/ronda-12.md §2`).** Cada repisa (pieza + `fil_key`) tiene un **costo promedio** y un **valor** = físicas × promedio. No se escriben: salen de sumar el libro de movimientos en el orden en que se registraron, como las piezas.

- **Entradas con costo** (suben las piezas y mueven el promedio): una **placa o impresión para existencias** entra con el costo real de su renglón (el reparto de la ronda 10, con lo del laminador si se escribió; una impresión de un renglón, con su tiempo y gramos); las **piezas completas de partes** entran con la suma de sus partes (material, luz y máquina) más lo que la pieza agrega una vez (extras e insumos), con la reserva por fallos; una **venta cancelada o devuelta** con reingreso regresa **al costo con que salió**.
- **Entradas al promedio** (no lo mueven): ajuste hacia arriba, el conteo inicial al empezar a llevar existencias, y lo impreso para un pedido al quedar listo (pasa por la repisa y sale al entregar). Si la repisa nunca tuvo promedio, entran al costo de la pieza en ese filamento.
- **Salidas** (bajan las piezas al promedio, **sin cambiarlo**): ventas, opciones de la ronda 11, ajustes hacia abajo y entregas de pedido. Cada salida guarda el promedio con que salió.
- `promedio = (valor que había + costo de lo que entra) ÷ (piezas que había + piezas que entran)`. Si las piezas llegan a cero, la siguiente entrada con costo pone el promedio (las que entran al promedio usan el último).
- **Una venta de Existencias guarda como su costo el promedio del momento** (sus piezas, las de un set y las de sus opciones de producto). Un artículo de pedido con piezas de Existencias usa el promedio para esas piezas (lote, arriba §4) **mientras está pendiente; al entregarse, esas piezas toman el promedio con que salen ese día** (en el pedido y en su venta), así la venta y Existencias siempre cuadran (ajuste de la ronda 12, decisión de la persona). **Lo impreso para un pedido no pasa por aquí:** conserva su propio costo.

> Caso R8 — 5 llaveros contados a $6.51; un pedido de 1 de Existencias se arma a $6.51; entra una placa de 20 y el promedio baja a $4.86; al entregar, la pieza sale a $4.86 y el pedido y su venta cuestan **$4.86**. Existencias queda en 24 × $4.86 = $116.72. Lo gastado ($121.58) = Existencias + venta.
- **Lo de antes de la ronda:** los movimientos sin costo valen el costo con que hoy se vende la pieza en ese filamento; la primera entrada con costo fija ese valor inicial (no se recalcula nada hacia atrás). Mientras no entre una placa nueva, todo da lo mismo que antes.
- **Costo de referencia de la pieza:** el primero que exista de: el promedio en Existencias (si hay piezas) → el costo por pieza de la **última placa** o impresión en que salió completa → el de **una sola** (§2). Lo usan la ganancia, el margen y el precio mínimo de la pieza, Productos y la atención «precio por debajo del mínimo»; los costos reales se usan al centavo, como se ven. La cotización y el armado de un pedido siguen con la pieza (§2 y §4) salvo que se use el lote.
- **«Usar lo de la última placa»:** el lote (§2) de un artículo por imprimir se llena con lo que dio por pieza la última placa de esa pieza (o de cada parte, si tiene partes) × las piezas por imprimir: minutos enteros, gramos con un decimal.

> Caso R1 — Llavero de 4 colores: costo de una sola $34.00, precio $30. Sin existencias, entra una placa de 20 a **$5.00** c/u → promedio **$5.00**, valor $100.00. Vender 1: costo **$5.00**, ganancia **$25.00**.
> Caso R2 — Con esas 20, entra 1 impresa sola a **$34.00** → promedio (100 + 34) ÷ 21 = **$6.38**, valor **$134.00**. Vender 1 a $30: costo $6.38, ganancia **$23.62**; quedan 20 a $6.38.
> Caso R3 — Había 5 de antes de la ronda de una pieza de $34.00 → promedio inicial **$34.00**; entra una placa de 20 a $5.00 → (170 + 100) ÷ 25 = **$10.80**.
> Caso R4 — Pedido de 1 llavero impreso solo para ese pedido: su costo es el de esa impresión (**$34.00**); no usa el promedio ni lo cambia.
> Caso R5 — Vender 1 de existencias y cancelar la venta: regresa al costo con que salió y el promedio queda igual.
> Caso R6 — Con 21 en existencias a $6.38 y precio $30: ganancia **$23.62**, margen 78.7 %, precio mínimo (30 %) **$9.11**, sin aviso. Sin existencias y con la última placa a $5.00: ganancia **$25.00**. Nunca impresa: como siempre.
> Caso R7 — Pedido de 20; última placa: 20 piezas, 3 h, 200 g. «Usar» → lote de 20 con **3 h y 200 g**; costo por pieza **$5.00** (fórmula del lote).

---

## 6. Ventas

```
bruto    = Σ precio × cantidad de cada artículo
ingreso  = 0 si la venta se devolvió, si no bruto
comisión = ingreso × comisión_del_canal/100
costo    = 0 si se devolvió Y la pieza regresó a existencias; si no, costo bruto
ganancia = ingreso − comisión − costo
```

> Caso 6.1 — Venta de 1 pieza a $72, costo 35.9474, canal Mercado Libre 17 %:
> comisión = **12.24** · ganancia = 72 − 12.24 − 35.9474 = **23.81**.

**Devolución**
- Con "regresa a existencias": ingreso 0, comisión 0, costo 0 → ganancia **0**; las piezas vuelven al libro (`devolucion`).
- Sin regresar (se perdió o se tiró): ingreso 0, comisión 0, costo se mantiene → ganancia **−costo**.
- Se puede registrar un reembolso con nota. Una venta devuelta no cuenta en rankings ni en "vendidas".

**Cobro de una venta**
- Sin lista de pagos: se considera **pagada completa**.
- Con pagos (abonos): `pagado = Σ pagos`; `debe = max(0, bruto − pagado)` (0 si se devolvió).

**Fallos en la venta (ronda 6).** Al crearla se guardan `failure_reserve_cents` (costo del artículo × `fallos`/100 de ese momento) y, si viene de un pedido, `failure_cost_cents` (el exceso de §7); el costo bruto de la venta suma ese exceso, así que los reportes ya lo incluyen.

> Caso 6.2 — Venta de $300 con un abono de $100 → debe **$200**. Venta de $300 sin lista de pagos → debe **$0**.

**Opciones al vender (ronda 10 ampliada, `docs/mejoras/ronda-10.md §3`, `core/src/options.ts`).** Una pieza puede tener **grupos de opciones** (Correa, Grabado, Empaque…), cada uno **obligatorio u opcional**, con **una opción por pieza**. Cada opción tiene un costo (el del insumo que usa, **una unidad por pieza**, o uno escrito si no usa insumo) y un **precio extra** (≥ 0). Las opciones **no cambian lo que se imprime ni separan existencias**.

```
precio de la línea = precio de la pieza + Σ extras de sus opciones      (se puede cambiar como siempre)
lista de la línea  = lista de la pieza  + Σ extras
costo de la línea  = costo de la pieza  + Σ costos de sus opciones     (se guarda: foto del momento)
```

- Cada línea de una venta (o artículo de un pedido) lleva su elección y su cantidad; una misma pieza puede ir en varias líneas («6 · Negra», «4 · De piel»).
- **Se descuenta** el insumo de cada opción: en una venta, **al registrarla**; en un pedido, **al marcarlo listo**, como los insumos de la pieza.
- No se puede guardar: un grupo obligatorio sin opción (`OPTION_REQUIRED`), una opción que no es de esa pieza o dos del mismo grupo (`VALIDATION_ERROR`), o un insumo que no alcanza sumando todas las líneas (`OPTION_OUT_OF_STOCK`).
- La pieza y Productos muestran el costo **sin opciones** más el rango («Más la correa: de $4.00 a $12.00») y la ganancia «según la correa»; el costo de Productos es el de la pieza con la opción más barata de cada grupo obligatorio (sin grupos, el de siempre).

> Caso O1 — Llavero con switch: costo $13.83, precio $120. Correa negra $4 (+$0), de piel $12 (+$20). Vender 6 negras y 4 de piel (las 10 de Existencias valen $13.83 en promedio, ronda 12): total **$1,280.00**, costo 10 × 13.83 + 6 × 4 + 4 × 12 = **$210.30**, ganancia **$1,069.70**. Existencias del llavero 10 → 0; correas negras 8 → 2; de piel 5 → 1. La pieza: ganancia **$102.17 a $114.17** según la correa.
> Caso O2 — Hay 3 correas rojas: una línea de 4 rojas no se puede guardar («Solo hay 3 correas rojas»).

**Opciones que son productos y grupos de varias (ronda 11, `docs/mejoras/ronda-11.md §2–§3`, `core/src/options.ts`).** Una opción dice **qué usa**: **un insumo** (una unidad por pieza, como en la ronda 10), **un producto** de Existencias (por omisión 1 pieza; si el producto tiene existencias por filamento, de cuál: «Tecla · PLA Rojo») o **nada** (solo un costo escrito, por ejemplo «Envolver para regalo»). Un grupo dice **cuántas se eligen**: **una** (lo de siempre) o **varias** (*N* de 2 a 20), con o sin **«Se pueden repetir»**. Los grupos y opciones que ya existían son «una» y «usa un insumo» (o «nada» si no tenían insumo), así que dan lo mismo.

```
precio de la línea = precio de la pieza + Σ (extra × veces elegida)
costo de la línea  = costo de la pieza  + Σ (costo × veces elegida)
costo de una opción de producto = unidades × costo por pieza del producto en ese filamento (el mismo con que Existencias calcula su valor)
```

- **Grupo obligatorio de varias:** se eligen **exactamente N** (`OPTION_PICK_COUNT` si no). **Opcional:** de 0 a N. Sin «Se pueden repetir», cada opción a lo más una vez (`OPTION_NO_REPEAT`). Un grupo de una sigue con los errores de la ronda 10 (`OPTION_REQUIRED`, `VALIDATION_ERROR`).
- **Al vender**, una opción de producto **sale de Existencias** (de la repisa de su filamento, movimiento `option`) una sola vez, pero **no cuenta como venta** de ese producto: en Reportes es «usada en opciones» del que se vendió. Si no hay suficiente, no se puede guardar (`OPTION_OUT_OF_STOCK`) y la opción se ve «agotada». Al devolver con reingreso o eliminar la venta, regresa.
- **En un pedido**, lo que usan las opciones va con el artículo como una pieza más del pedido: al aceptarlo **se aparta** de Existencias lo que haya libre y **lo que falta se imprime** (cola, placa, listo y entrega como cualquier artículo). No se limita por lo que hay.
- Un producto **no puede ser opción de sí mismo** (ni de una pieza que lo tiene como opción). **Eliminar un producto que es opción de otro** no se puede (`PRODUCT_USED_AS_OPTION`). El producto sigue siendo normal: se imprime, tiene existencias y se vende solo.
- La pieza muestra la ganancia como rango con lo más barato y lo más caro que se puede elegir: un grupo obligatorio de N suma de N × (la más barata) a N × (la más cara) con repetidas, o las N más baratas o más caras distintas sin ellas; uno opcional, de nada a eso.

> Caso M1 — Muñeco: costo $18.00, precio $80. Grupo «Base», opcional: «Con base» usa 1 «Base de muñeco» (costo $6.00), +$20. Hay 10 muñecos y 10 bases. Vender 7 con base y 3 sin base: total 7 × $100 + 3 × $80 = **$940.00**; costo 7 × $24 + 3 × $18 = **$222.00**; ganancia **$718.00**. Quedan **0 muñecos y 3 bases**. Reportes: 10 muñecos vendidos, 7 con base; 0 bases vendidas, 7 usadas en opciones. La pieza: ganancia **$62.00**, con base **$76.00**.
> Caso M2 — Con 3 bases: vender 4 con base no se puede guardar («Solo hay 3 bases»). Un pedido de 100 muñecos con base, con 10 muñecos y 3 bases libres, aparta 10 muñecos y 3 bases; por imprimir: **90 muñecos y 97 bases**.
> Caso L1 — Llavero de teclas: costo $20.62 (base impresa y 3 switches en «Lleva»), precio $79. «Llaveros», obligatorio, elige 1: de color (insumo, $3.00) o de cadenita (insumo, $5.00), +$0. «Teclas», obligatorio, elige 3, se repiten: letra negra, amarilla o roja (la Tecla en ese filamento, $1.20 cada una), +$0. Vender 1 con cadenita, 2 negras y 1 amarilla: costo 20.62 + 5.00 + 3 × 1.20 = **$29.22**; ganancia **$49.78**. Sale 1 llavero de teclas, 1 colgante de cadenita de Insumos y de la Tecla: 2 de PLA Negro y 1 de PLA Amarillo. La pieza: «Más el llavero ($3.00 a $5.00) y 3 teclas ($3.60)», ganancia **$49.78 a $51.78**.
> Caso L2 — Con 2 teclas elegidas no se puede guardar («Falta 1 tecla: el llavero lleva 3»). Con «Se pueden repetir» apagado, «2 negras» no se puede.

---

## 7. Pedidos

**Estados**: `cotizado → aceptado → produccion → listo → entregado`, y `cancelado` desde cualquiera que siga activo.

```
total  = Σ artículos
pagado = Σ pagos (los reembolsos son pagos negativos)
debe   = 0 si cancelado; si no max(0, total − pagado)
activo = no entregado y no cancelado
```

| Paso | Qué ocurre |
|---|---|
| Cotizado → Aceptado ("Cliente aceptó") | Se aparta lo planeado de Existencias; si no alcanza, el resto se imprime y se avisa |
| Aceptado → En producción ("Poner en producción") | Se asigna cada artículo a una impresora (se propone la distribución más rápida); se crea una entrada en la cola por impresora con su duración (`horas × 60`, mínimo 1 min). Opcional: **descontar el filamento** ahora (marca `descontado`) |
| En producción → Listo ("Marcar listo") | Se sale de las colas (y empieza el siguiente trabajo); si ya se descontó y aún no se registró, se crean los **registros de producción** (`motivo: pedido`) y se suman horas a la impresora; las piezas necesarias quedan **apartadas** (`stk`) y las impresas para el pedido entran a Existencias (`pedido`) |
| Listo → Entregado ("Entregar y cobrar") | Se registra el cobro final como pago "Al entregar"; **se crea la venta** copiando los artículos (sin impresora ni uso); salen de Existencias las piezas apartadas (`entrega`) |
| Cualquiera activo → Cancelado | Se quita de las colas; las piezas apartadas pasan a libres; se anota motivo y reembolso (pago negativo, nunca mayor a lo pagado); **el filamento ya descontado no se devuelve** (se ajusta a mano); no cuenta como venta |

**Fallos de un pedido (ronda 6, `ronda-6.md §2.2–2.3`).** Un fallo se carga a un pedido (cotizado, aceptado o en producción) o queda sin pedido; se puede ligar, cambiar o desligar mientras el pedido no esté entregado ni cancelado. No cambia el precio ni el total a cobrar.

```
reserva_del_pedido = costo de los artículos × fallos/100
exceso             = max(0, Σ pérdida de sus fallos − reserva_del_pedido)
orderCost          = artículos + insumos del pedido + exceso
```

> Caso 7.4a — Pedido #10: placa a $150, costo de la pieza 17.9684 (= 17.07 / 0.95). Reserva **0.8984**. Con el fallo 2.1a: exceso **16.1716**; ganancia **132.0316 → 115.86** (77.2 %); precio mínimo con 30 % **$26 → $49**.
> Caso 7.4b — Pedido #9 (costo 147.2032, ganancia 927.7968): reserva **7.3602**. Un fallo de tacita (5.6316): exceso 0, ganancia **927.80**. Dos (11.2632): exceso **3.9030**, ganancia **923.89**.

**Cancelar con anticipo (ronda 7, `ronda-7.md §2.6`).** Si `pagado > 0` se elige qué pasó con ese dinero: *Se devolvió todo* (reembolso = pagado), *Me lo quedé* (0) o *Devolví una parte* (entre 0 y pagado). `retenido = pagado − reembolso` es un ingreso del negocio sin costo, con la fecha de la cancelación; no es una venta (no cuenta en rankings, «vendidas» ni margen de productos) y no lleva comisión. Si el pedido descontó filamento y no registró impresiones, se propone una **pérdida** = filamento con purga + luz + máquina (§2.1 de la ronda 6) que cuenta como pérdida sin pedido.

```
efecto en la ganancia = retenido − pérdida
ganancia neta = (ventas + anticipos retenidos − costos) − gastos − pérdidas sin pedido
margen neto   = ganancia neta ÷ (ventas + anticipos retenidos)
```

> Caso 7.5a — Pedido #11 de $500, anticipo $200, 30 g de PLA Blanco y 2.5 h descontados: pérdida **$17.07**. Devolviendo $80: retenido **$120.00**, efecto **$102.93**. Todo devuelto: **−$17.07**. Me lo quedé: **$182.93**.
> Caso 7.5b — Ventas $6,270, ganancia bruta de ventas $5,077, gastos $2,707, fallos sin pedido $38.10 y el pedido #11: bruta 5,077 + 120 = **$5,197**; pérdidas sin pedido 38.10 + 17.07 = **$55.17**; neta **$2,434.83**; margen **38.1 %**.

**Cotizaciones (ronda 7, `ronda-7.md §2.7`).** Una cotización no es un pedido: no aparta existencias, no entra a colas, Compras ni Reportes, no gasta filamento y tiene folio propio `C-n`. Su costo es la fórmula de §2 con los precios de hoy; el filamento, las horas, la cantidad y el precio de un artículo se cambian solo para la cotización. «Comparar colores» da el costo y el precio mínimo (redondeado hacia arriba con el margen mínimo) con cada filamento; las horas por color las escribe la persona. Al aceptarla se crea un pedido *Aceptado*; un artículo con otro filamento u horas se guarda como variante y una pieza estimada como producto nuevo.

> Caso 7.6a — Llavero robot (18 g de PLA, 2 argollas y 1 cadena = $0.66; kWh $3, purga 5 %, fallos 5 %, A1 mini): blanco 1.5 h **$11.4758** (mínimo $17) · negro 1.8 h **$12.7168** ($19) · amarillo 1.6 h **$11.8895** ($17).
> Caso 7.6b — Cotización C-5: 2 llaveros de taza a $15 (costo 3.7895) y 1 robot en negro a $30: total **$60.00**, costo **$20.2958**, ganancia **$39.7042** (66.2 %). Con el robot en blanco: costo $19.0547, ganancia $40.9453.

**Terminar un trabajo de la cola** (botón en Impresoras): saca la entrada de esa impresora y arranca la siguiente. Si el pedido ya **no tiene nada pendiente en ninguna impresora**, se ejecuta *Marcar listo* automáticamente; si aún le falta otra impresora, solo se avisa.

Atajo: si **todo** el pedido sale de Existencias (nada por imprimir), "Aceptado" pasa directo a "Listo".

> Caso 7.1 — Pedido de $500 con anticipo de $200 → debe **$300**. Al cancelar con reembolso de $200 → pagado **$0**, debe **$0**, estado cancelado.
> Caso 7.2 — Pedido de 10 piezas, 4 de Existencias. Al marcar listo: `stk = 10` (apartadas), movimiento `pedido` de **+6** (las impresas). Al entregar: movimiento `entrega` de **−10**. Neto en Existencias: −4.

**Insumos del pedido (ronda 5, `ronda-5.md §2.7`).** Un insumo de uso *Pedidos* se liga a un pedido con una cantidad (> 0, ≤ 100,000, dos decimales) y su costo unitario se copia al agregarlo. `orderCost = Σ costo de artículos + Σ cantidad × costo_unitario`; no se reparte entre piezas. Ganancia, margen y precio mínimo usan ese costo; el total a cobrar no cambia solo. Se descuenta de Insumos (`uso`, ref = pedido) al marcar listo, y se registra solo la diferencia si cambia con el pedido ya listo. Al entregar, la venta copia el costo en `order_supplies_cost_cents`.

> Caso 7.3a — Pedido #9 con 1 frasco de cola loca a $38 (hay 3): costo 147.2032 + 38 = **185.2032**; ganancia **889.7968** (82.8 %); precio mínimo con 30 % **$265**; quedan 2 frascos al marcar listo.
> Caso 7.3b — 2.5 frascos: $95.00; costo **242.2032**; ganancia **832.7968**; precio mínimo **$347**; quedan 0.5.

**Tiempo de cola**: lo que falta del primero (según su `inicio`) + la duración de los anteriores; el que sigue empieza solo cuando sale el actual.

---

## 8. Producción (registros)

Un registro dice: pieza, cantidad, impresora, resultado (`bien` / `fallo`), horas, filamento gastado por rollo, y **motivo**: `inventario` (para existencias), `pedido`, `prueba`.

- Un registro `bien` con motivo `inventario` suma piezas a Existencias (`impresion`).
- Un registro `bien` que no sea `prueba` gasta los insumos de la pieza (`uso`, negativo).
- Un registro `fallo` guarda su **pérdida** (costo real, §2) y, con motivo `pedido`, puede ligarse a un pedido (§7) o quedar «todavía no hay pedido». Los fallos anteriores a la ronda 6 no tienen pérdida y no cuentan.
- **Se puede deshacer** un registro (devuelve filamento e insumos, quita las piezas que sumó, resta las horas) **salvo** que esas piezas ya se vendieron o apartaron, o que sea de motivo `pedido` (se conserva como historial).

- **Sin pieza (ronda 7, `ronda-7.md §2.8`).** Un registro puede ser *Sin pieza*: nombre libre y tipo `prueba`, `desperdicio` o `fallo`. Descuenta filamento y suma horas como cualquier registro, no toca Existencias ni insumos y guarda su **pérdida** completa (§2.1 de la ronda 6). Se carga a un pedido no entregado ni cancelado (la reserva por fallos cubre primero, §7) o queda sin pedido (resta a la ganancia neta); se puede ligar, cambiar o desligar.

> Caso 8.1 — «Llavero robot, prueba en blanco»: 18 g de PLA Blanco, 1.5 h → M 7.182 · L 0.36 · Q 2.70 → pérdida **$10.242**. Ligada al pedido #12 (costo $20.2958): reserva **$1.0148**, exceso **$9.2272**, ganancia **$39.7042 → $30.477**. Sin pedido: resta **$10.24** a la ganancia neta.
> Caso 8.2 — Un rollo de 1,000 g a $166 sube el valor del inventario $166.00 y no cambia la ganancia; perder 18 g sin horas cuesta 18 × 0.166 × 1.05 = **$3.1374**.

**Placas (ronda 10 ampliada, `docs/mejoras/ronda-10.md §2.3–2.5`).** Una **placa** es todo lo que se imprimió junto en una impresora: varios renglones, cada uno con pieza, parte («Completa» o una de sus partes), cantidad, motivo y, si hay, piezas que fallaron. Cada renglón se guarda como un registro de los de arriba (con sus piezas buenas y, aparte, las fallidas), así que todo lo de esta sección sigue igual. Una placa de un solo renglón es el registro de siempre. Una placa es de **una sola impresora**.

```
esperadoᵢ = qᵢ × tᵢ                         (tᵢ: tiempo por pieza, o el de su parte)
prep      = la mayor preparación de las piezas con qᵢ > 0      (se cuenta una vez)
impresión = Σ esperadoᵢ          calculado = prep + impresión
k         = 1; o, si se escribió el real R:  (R − prep) ÷ impresión
            (si R ≤ prep: todo × R ÷ calculado)
minutosᵢ  = esperadoᵢ × k + prep × esperadoᵢ ÷ impresión
gramosᵢ   = qᵢ × gᵢ × (real del filamento ÷ calculado del filamento, si se escribió)
```

Sin tiempo en ningún renglón, la preparación se reparte por piezas. Lo que se guarda va a **0.01 min** y **0.1 g**, y lo que deja el redondeo va al renglón más grande, así que **lo repartido suma exactamente el total** (calculado o real). Lo que se muestra por pieza es el valor sin redondear. Las piezas que fallaron de un renglón se llevan su parte (por piezas) y son pérdida con las reglas de la ronda 6.

> Caso P2 — Placa negra en la Bambu Lab P1S: 4 × Mono de nieve (parte negra: 12 min, 4 g, prep 8), 5 × Llavero con switch (25 min, 9 g, prep 6), 1 × Servilletero con logo (150 min, 45 g, prep 0). Impresión 48 + 125 + 150 = **323 min**; prep **8**; calculado **331 min (5 h 31 min) · 106 g**. Cada mono (parte negra): 12 + 8 × 48 ÷ 323 ÷ 4 = **12.30 min**; cada llavero **25.62 min**; el servilletero **153.72 min** (guardados 49.19 · 128.10 · 153.71, que suman 331).
> Caso P3 — La misma placa con el laminador en 5 h 10 min (310) y 100 g: k = 302 ÷ 323 = 0.935; cada mono **11.52 min** y 4 × 100 ÷ 106 = **3.77 g**.

**Partes que esperan.** Un renglón de una parte no suma piezas: suma **partes impresas**, con su costo (`M + L + Q` de su parte), a su destino (Existencias o el artículo de un pedido). Cuando para un mismo destino hay de **todas** las partes, se juntan: **piezas completas = el mínimo** de lo que espera de cada parte, tomando primero las más viejas; cada una cuesta la suma de sus partes. Entran a Existencias (en la combinación de filamentos de sus partes, §5) o cuentan como impresas en el pedido, y gastan entonces los insumos de la pieza, una vez por pieza completa. Lo que sobra de una parte sigue esperando; se puede descartar (pérdida). Una parte que falla es pérdida y no suma.

> Caso P4 — 4 partes blancas del mono (15 dic) + la placa negra del caso P2 (4 partes negras) → **4 monos completos a Existencias**, cada uno con el costo de su parte blanca + el de su parte negra. Con 6 blancas y 4 negras: 4 completos y **2 blancas esperando**.

**«Varios colores» en un renglón (ronda 11, `docs/mejoras/ronda-11.md §4`, `core/src/plates.ts › colourRows`).** Si la pieza tiene más de un filamento o se le puede cambiar, el renglón puede llevar **varios colores**: se elige qué filamento cambia y una cantidad por color. Es **igual que varios renglones** de la misma pieza con ese filamento cambiado, y se guarda así: preparación una vez, cada renglón × su tiempo, cada color descuenta de su rollo, Existencias suma por filamento. Los demás filamentos de la pieza quedan igual.

> Caso C1 — Tecla: preparación 6 min, 14 min por tecla, 2 g de PLA Blanco y 0.3 g de letra. Placa con 20 de letra negra, 20 amarilla y 20 roja: **6 + 60 × 14 = 846 min (14 h 6 min)**; PLA Blanco 120 g; 6 g de cada color de letra; Existencias de la Tecla: +20 en cada filamento. Mismo resultado que tres renglones.

---

## 9. Insumos y compras

- `stock = Σ movimientos` (`compra`, `uso`, `ajuste`, `merma`).
- Estado: `Agotado` si ≤ 0; `Poco` si ≤ mínimo; si no `Suficiente`.
- **Compras** es una lista calculada (no una tabla), agrupada por proveedor y copiable como texto para mandar por mensaje:
  - **Filamento** entra si (a) un pedido **aceptado** que aún no descontó filamento necesita más de lo que hay (se pide lo que falta), o (b) tiene rollos y quedan **300 g o menos**. Cantidad = `ceil(faltante / gramos del último rollo)`, mínimo 1 rollo. Costo estimado = costo + envío del último rollo × cantidad. Proveedor = el que tenga la marca del último rollo.
  - **Insumo** entra si `stock ≤ mínimo`. Cantidad = `ceil(2 × mínimo − stock)`, mínimo 1. Costo estimado = cantidad × costo. Proveedor = el asignado al insumo.

**«Se usa en» (ronda 5, `ronda-5.md §2.8`).** Cada insumo es de uso *Piezas* (por pieza, cantidad por pieza en `E`, se descuenta al registrar una impresión `bien` que no sea de prueba; es el valor de todo lo que ya existe) o *Pedidos* (una vez por pedido, ver §7; no se puede agregar a una pieza: `SUPPLY_NOT_FOR_PIECES`). Uno de Piezas no se agrega a un pedido (`SUPPLY_NOT_FOR_ORDERS`). Se puede cambiar mientras ninguna pieza ni pedido lo use (`SUPPLY_IN_USE`). Lo que no se gasta por unidad en lo que se vende (renta, herramientas, mantenimiento) va en Gastos.

**Ajuste de existencias con razón (§2.9).** «Cuántos hay ahora» (o la diferencia) y una razón obligatoria (`unregistered_use`, `count`, `lost`, `other`) registran un movimiento `adjustment` por la diferencia; con diferencia 0 no se registra nada. No cambia el costo del insumo ni se carga a ningún pedido ni a Gastos.

> Caso 2.8a — Caja de 10 frascos de cola loca por $380: costo por frasco **$38.00**, existencia 10, uso Pedidos; agregarla a una pieza → `SUPPLY_NOT_FOR_PIECES`; «Argolla para llavero» (Piezas) a un pedido → `SUPPLY_NOT_FOR_ORDERS`.
> Caso 2.9a — Cola loca con 7 frascos; se cuentan 5: `adjustment` de **−2** con razón `unregistered_use`, existencia **5**, costo **$38.00**. Con 7 no se registra nada; con 4.5 → −2.5.

> Caso 9.1 — Insumo con mínimo 30 y stock 12 → entra a Compras, cantidad = ceil(60 − 12) = **48**. Con costo $0.50 → estimado **$24**. Si el stock fuera 31, no entra.

**Dividir un insumo (ronda 7, `ronda-7.md §2.4`).** Un insumo con compras y usos que eran varias cosas se reemplaza por **partes** `{ nombre, unidad, cantidad, costo por unidad }`. La suma `cantidad × costo` de las partes debe dar lo pagado en la compra, a un centavo (`SPLIT_TOTAL_MISMATCH`). Las compras y los usos del viejo se **reemplazan** por los de las partes (un movimiento nunca se borra; `stock = Σ movimientos` ignora los reemplazados); los usos de pedidos se corrigen como el caso 2.2a; el insumo viejo queda archivado. Las recetas no cambian solas.

> Caso 9.2 — «Llavero (paquete)»: 360 piezas por $159.00, el sistema descontó 70 (20 del #5, 50 del #7). Partes: Argolla 120 × 0.22 = 26.40 · Cadena 120 × 0.22 = 26.40 · Pieza de encaje 120 × 0.885 = 106.20 → **$159.00** cuadra (con 100 argollas: $154.60, faltan **$4.40**). Usos reales: #5 → 20 y 20; #7 → 100 y 50. Existencias: Argolla **0**, Cadena **50**, Pieza de encaje **120**. Costo: #5 sin cambio; #7 caso 2.2a.

**Recalcular lo gastado (ronda 7, ajuste: `ronda-7-ajuste.md §2.1`).** Compara, por artículo de un pedido que ya gastó insumos (listo o entregado, no cancelado), lo que la receta de hoy × las piezas que imprime pide de cada insumo con lo que el libro descontó (`use` activos con ese pedido y artículo, más lo que escribieron las correcciones). La diferencia mueve **solo existencias**: un `use` si falta, un `adjustment` positivo si se descontó de más. **Nunca toca costo, ventas ni ganancia** y no crea `cost_revision`. Es una corrección (`recalc_consumption`): atómica, con `dryRun` y se deshace.

> Caso 9.4a — Existencias hoy: Aro 230 · Cadenita 120 · Arito 120 · Clavito 120. «Llavero con nombre» 1 Aro + 1 Cadenita + 1 Arito; «Llavero de taza» 2 Aro + 1 Cadenita + 1 Arito. #5 (20 piezas) y #7 (50) descontaron solo 1 Aro por pieza. Debería: #5 → 20/20/20; #7 → 100/50/50. Diferencias: #5 → Aro 0, Cadenita +20, Arito +20; #7 → +50 de cada uno. Existencias: Aro **180** · Cadenita **50** · Arito **50** · Clavito **120**; 5 movimientos; el costo y la ganancia de #5 y #7 no cambian.
> Caso 9.4b — Justo después no hay diferencias («Todo cuadra»). Caso 9.4c — «Pedidos desde» 10 nov: solo #7 (Aro 180, Cadenita 70, Arito 70). Caso 9.4d — Con Arito sin marcar: 180 / 50 / 120. Caso 9.4e — Si la receta pasó a 1 Aro por pieza, #7 debería 50 y descontó 100: `adjustment` de +50, Aro 280. Caso 9.4f — Deshacer devuelve 230 / 120 / 120 y deja los 5 movimientos como reemplazados.

**El pasado no se mueve solo.** Cambiar el costo de un insumo, de un filamento, de la máquina o de la luz, o cambiar una pieza o su receta, no cambia el costo de un pedido entregado ni de su venta (caso 2.2a del ajuste: con #7 entregado, el Aro de $0.22 a $0.30 deja igual el costo del pedido, el de su venta y la ganancia; un pedido nuevo sí usa $0.30). El costo del pasado solo cambia por una corrección explícita (`ronda-7.md`).

**Cambio de receta (ronda 7, `ronda-7.md §2.5`).** Los pedidos abiertos se recalculan solos con la receta nueva; los ya producidos o entregados se corrigen solo si la persona elige «También corregir lo ya hecho» desde una fecha (receta nueva × piezas, razón `receta`). Filamento, horas y extras no entran todavía.

> Caso 9.3 — «Llavero de taza» pasa de 1 paquete ($0.44) a 2 argollas + 1 cadena ($0.66). Pedido #9 (aceptado, 25 piezas): **+$5.79** de costo, solo. Pedido #7 (entregado, 50 piezas) con «También corregir» desde el 12 nov: costo **$177.89 → $189.47**.

**Historial de correcciones.** Cada corrección (`dividir`, `gastado de un pedido`, `cambio de receta`) guarda quién, cuándo y por qué, es atómica y se puede **deshacer**: reactiva lo reemplazado y devuelve los costos a su valor de antes. Solo la más reciente que toca lo mismo (`CORRECTION_NOT_LAST`).

---

## 10. Gastos

- Un gasto único cuenta en el rango si su fecha cae dentro.
- Un gasto **recurrente** (mensual) se prorratea: `monto × días_en_el_rango / 30.4375`, respetando fecha de inicio y de fin.
- *Fijos al mes* = Σ montos recurrentes vigentes.

> Caso 10.1 — $1 000 al mes recurrente, rango de 30 días completos → **$985.63** (1 000 × 30 / 30.4375).

**Gastos = todo el dinero que sale (ronda 9, `mejoras/ronda-9.md §2.6`).** El material que se compra no es un gasto del mes: se vuelve costo cuando se usa en lo que se vende. Cada **categoría** de gasto tiene el sí/no `is_material_purchase` («Es compra de material o equipo»); vienen marcadas «Compra de filamento», «Compra de insumos» y «Compra de equipo».

- **Gastos de operación** = los gastos del periodo cuya categoría **no** es de material (con el prorrateo de arriba). Es lo que resta la ganancia neta, «Gastos» de Inicio, la inversión recuperada (§11) y «fijos al mes».
- **Compra de material** = los gastos del periodo en categorías de material. **No se resta otra vez de la ganancia**: su costo ya entra pieza por pieza.
- **Salidas** = gastos de operación + compra de material: todo el dinero que salió.
- **Cobrado** = el dinero que de verdad entró en el periodo, con fecha dentro de él: cada pago de un pedido o de una venta (lo pagado al vender, los abonos, el anticipo, el saldo al entregar), una venta **sin lista de pagos y que no viene de un pedido** cuenta cobrada completa en su fecha, y **menos** lo que se devolvió (reembolsos de pedidos cancelados, lo que devuelve una venta devuelta, en la fecha de la devolución). El anticipo de un pedido es un pago **del pedido**; su venta no lo repite, así que no se cuenta dos veces. Los pedidos y ventas borrados no cuentan.
- **Dinero que entró y salió** = Cobrado − Salidas. **No es la ganancia**: cuenta lo comprado aunque no se haya usado y solo lo que ya se cobró.
- **Agregar un rollo** o comprar un insumo desde su cajón **no es un gasto** ni mueve dinero: solo da el costo por gramo, el costo de cada pieza y el valor del inventario.

> Caso 10.2 — Periodo de 30 días: ganancia bruta $5,077; gastos de operación $2,707; compra de material $1,500 ($520 + $300 de filamento, $680 de insumos). → **Gastos de operación $2,707 · Ganancia neta $2,370** (igual que sin las compras) · **Salidas $4,207**.
>
> Caso 10.3 — Mismo periodo, cobrado $5,900 → **Dinero que entró y salió: +$1,693** ($5,900 − $4,207). Si se reembolsan $200, Cobrado = $5,700 y la diferencia = **+$1,493**.
>
> Caso 10.4 — Inversión recuperada (caso 11.2) con un gasto «Compra de equipo» de $6,000: la neta sigue siendo **$4,000** (la compra no se resta: la impresora se recupera con su propio porcentaje).
>
> Caso 10.5 — Taller nuevo que carga 10 rollos de $300 y no registra gastos: Salidas **$0**, ganancia neta **$0**, valor del inventario **$3,000**. Nada en rojo.

---

## 11. Impresoras

**Mantenimiento** por tarea: cada `cadaH` horas desde `ultH`.
`falta = ultH + cadaH − horas_actuales`; `uso = clamp((horas − ultH)/cadaH, 0, 1.2)`.
Estado: `falta ≤ 0` → "Toca ya"; `uso ≥ 0.8` → "Pronto"; si no "Al corriente". Tareas base: boquilla cada 300 h, ejes cada 200 h, cama cada 100 h.

> Caso 11.1 — Boquilla (cada 300 h, última vez a las 0 h): a 240 h → uso 0.8, falta 60 → **Pronto**. A 300 h → falta 0 → **Toca ya**.

**Inversión recuperada**: `neta = max(0, ganancia bruta − gastos de operación)` desde siempre (§10: una compra de equipo no se resta), repartida entre las impresoras **según sus horas**; `% recuperado = min(100, aporte / costo × 100)`.

> Caso 11.2 — Ganancia bruta $5 000, gastos $1 000 → neta **$4 000**. Impresora 1 (100 h) y 2 (300 h), cada una de $6 000: aportes **$1 000** y **$3 000** → **16.7 %** y **50 %**.

---

## 12. Clientes

Por cliente: pedidos, pedidos activos, ventas, ingreso y ganancia (sin ventas devueltas), **por cobrar** = Σ deuda de pedidos activos + Σ deuda de ventas, y fecha de la última actividad.

---

## 13. Reportes

Mismos totales y rankings que las ventas: por periodo, por canal, por pieza (los sets se abren en sus piezas con el reparto de §3), margen = ganancia / ingreso. Las ventas devueltas no cuentan en rankings.

**Fallos (ronda 6, `ronda-6.md §2.4–2.5`).** `ganancia neta = ganancia bruta − gastos − pérdidas por fallos sin pedido`. Cuentan como «sin pedido» los fallos sin ligar, de existencias o pruebas y los de pedidos **cancelados** (por la fecha de la impresión). Los fallos de un pedido ya entregado no se restan aparte (el exceso ya está en el costo de la venta); los de pedidos abiertos no cuentan en ningún lado y se avisan. Panel de fallos: `costo real = sin pedido + de pedidos entregados`; `reserva cobrada = Σ failure_reserve_cents de las ventas`; `Faltó / Sobró = costo real − reserva cobrada`.

**Ronda 9.** «Gastos» de Reportes es **«Gastos de operación»** (`ganancia neta = ganancia bruta − gastos de operación − pérdidas por fallos sin pedido`; «De cada $100 vendidos» usa los gastos de operación). Debajo, aparte, **«Dinero que entró y salió»**: Cobrado, Salidas (con cuánto es de operación y cuánto de material) y la Diferencia (§10, casos 10.2 y 10.3). «Copiar resumen» suma esas tres cifras.

> Caso 13.1 — Periodo con 4 fallos: sin pedido $38.10, de pedidos $26.10 → costo real **$64.20**; reserva cobrada **$56.40** → **faltó $7.80**. Ganancia bruta $5,077, gastos $2,707: neta = 5,077 − 2,707 − 38.10 = **$2,331.90** (37.2 % de $6,270).

---

## 14. Lo que no existe a propósito

Facturación (CFDI) e IVA; etiquetas con QR; adjuntar archivos 3MF/STL; recordatorios de cobro automáticos. Son opcionales y quedan fuera de la primera versión.
