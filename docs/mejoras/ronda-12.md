# Ronda 12 · Costo real de existencias

**El problema, contado por el dueño (25 de diciembre de 2026).** Las piezas se registran con lo que cuesta hacer **una sola**. Hay un llavero de 4 colores que, impreso solo, gasta mucho filamento por la purga de los cambios de color; así quedó registrado, y su costo de una sola es de unos **$34**. Pero nunca se imprime solo: siempre va en **placa de 20**, y al registrar la placa se escriben el tiempo y el material reales, que salen en unos **10 g y 9 min por pieza, unos $5**. Se vende en **$30**. Aun así, **al venderlo de Existencias el sistema marca que se pierde dinero** (−$4), porque toma el costo de una sola.

**Por qué pasa.** Desde la ronda 5, solo lo que se imprime **para un pedido** usa lo del laminador. Lo que entra a **Existencias** se sigue costeando con el costo de la pieza (una sola), sin importar cómo se imprimió. El dato real ya existe, porque se captura al registrar la placa (ronda 10), pero no se usa.

**Lo que se descartó y por qué:**

- **Cambiar la pieza para que diga lo de la placa de 20.** Sirve como parche, pero se pierde el costo de imprimir una sola (para quien pide solo una y para cotizar), y si un día se imprime en placa de 10 el número ya no corresponde.
- **Un campo de «excepción» en la pieza.** Es otra cosa que llenar y que se queda vieja, cuando el sistema ya tiene el dato real.

**Decisión del dueño:**

- **Lo que entra a Existencias guarda su costo real** (el de su placa) y **sale al costo promedio**, igual que el costo por gramo de un filamento junta rollos de distinto precio. Si un día se imprime uno solo (costo $34), sube el promedio un poco; no se marca −$4 en una venta y +$25 en otra.
- **No se agrega ningún paso.** Solo se usa lo que ya se registra.
- **Lo que se imprime para un pedido sigue con su propio costo** (el de esa placa o lote), como hoy: si alguien pide uno solo, ese pedido muestra lo que cuesta hacer uno.
- La pieza muestra los dos costos (una sola y el real) y los avisos usan el real.
- Al armar un pedido, **«Usar lo de la última placa»** llena el lote de la ronda 5 en un toque.

**Material:** este documento y `reference/ronda-12/` (4 pantallas con su `index.html`, `costo.css` y `README.md`). Usa el CSS de `reference/ronda-10/` y anteriores. Va **después de la ronda 11** (y de la 10): si algo del plan no coincide con cómo quedaron en el código, manda el código y se anota en `decisiones.md`.

**Qué manda si hay conflicto:** 1) este documento; 2) las maquetas de `reference/ronda-12/`; 3) `docs/04`, `05`, `06`, `12` y `13` como quedaron tras la ronda 11.

---

## 1. Regla de oro

**Esta ronda cambia una regla a propósito:** el costo con que salen las piezas de Existencias. Todo lo demás da los mismos números. Y para que los datos que ya existen no cambien, **el promedio inicial de cada pieza en existencias es el costo con que hoy se vende** (el de la pieza al migrar). Mientras no entren piezas nuevas, vender de Existencias da lo mismo que antes.

> **Prueba obligatoria:** todos los casos y el golden que ya existen siguen iguales, incluidos los de las rondas 10 y 11. Si un caso vende de Existencias **después de registrar una impresión con costo distinto al de la pieza**, su número cambia: ese cambio es el de esta ronda, se explica en el informe y el caso se actualiza en `docs/04` con la regla nueva. Ninguno más.

## 2. El costo de lo que está en Existencias

- Cada combinación de pieza y filamento en Existencias (la `fil_key` de la ronda 10) tiene un **costo promedio** y su **valor** (piezas × promedio).
- **Entradas** (suben las piezas y recalculan el promedio): **una placa o impresión** entra con el costo real de su renglón (el reparto de la ronda 10, con lo del laminador si se escribió); **las piezas en partes** entran con el costo sumado de sus partes; **una venta cancelada o devuelta** regresa al costo con que salió; **«Llevar existencias de otra pieza»** entra al promedio de donde vienen; **un ajuste hacia arriba** entra al promedio actual (no lo cambia).
- **Salidas** (bajan las piezas al promedio, sin cambiarlo): ventas, opciones de la ronda 11, pérdidas, ajustes hacia abajo, apartados que se entregan.
- **Promedio = (valor que había + costo de lo que entra) ÷ (piezas que había + piezas que entran).** Si las piezas llegan a cero, el siguiente que entra pone el promedio.
- **Una venta de Existencias guarda como su costo el promedio del momento** (regla 10: lo vendido conserva su costo). Un artículo de un pedido que se surte de Existencias guarda el promedio **al entregarse**.
- **Lo que se imprime para un pedido no pasa por aquí:** conserva su propio costo (ronda 5 y ronda 10), como hoy.
- **Migración:** cada pieza con existencias empieza con promedio = el costo con que hoy se vende × sus piezas. No se recalcula nada hacia atrás.

> **Caso R1** — Llavero de 4 colores: costo de una sola $34.00, precio $30. Sin existencias, entra una placa de 20 a **$5.00** c/u → promedio **$5.00**, valor $100.00. Vender 1: costo **$5.00**, ganancia **$25.00**.
>
> **Caso R2** — Con esas 20 (sin vender), entra 1 impresa sola a **$34.00** → promedio (100 + 34) ÷ 21 = **$6.38**, valor **$134.00**. Vender 1 a $30: costo $6.38, ganancia **$23.62**. Quedan 20 a $6.38 (el promedio no cambia al salir).
>
> **Caso R3** — Migración: había 5 en existencias de una pieza de costo $34.00 → promedio inicial **$34.00**. Luego entra una placa de 20 a $5.00 → (170 + 100) ÷ 25 = **$10.80**.
>
> **Caso R4** — Un pedido de 1 llavero que se imprime solo para ese pedido: su costo es el de esa impresión (**$34.00**); no usa el promedio ni lo cambia.
>
> **Caso R5** — Vender 1 de existencias y cancelar la venta: regresa a Existencias al costo con que salió y el promedio queda como estaba.

## 3. La pieza: costo de una sola y costo real

- En la tarjeta de costo de la pieza, debajo del desglose (que sigue siendo el de **una sola**), un bloque **«Costo real · de lo que ya imprimiste»**:
  - **En existencias:** «21 piezas · promedio» $6.38 (solo si hay existencias).
  - **Última placa:** «12 dic · 20 piezas · 10 g y 9 min c/u» $5.00 (la última placa o impresión en que entró esta pieza, completa).
  - **Una sola:** el costo de siempre.
- **El costo de referencia** es el primero que exista de: en existencias → última placa → una sola. Lo usan: la **ganancia, el margen y el precio mínimo** de la pieza; la ganancia en **Productos**; las atenciones de Inicio de **«precio por debajo del costo»**; y lo que muestre el armado de una venta de existencias. Una línea dice cuál se usó («con el costo real ($6.38)»).
- **La cotización y el armado de un pedido** siguen calculando con la pieza (una sola, o con la preparación de la ronda 10 si son varias), salvo que se use el lote o la sugerencia de §4.

> **Caso R6** — Llavero de 4 colores con 21 en existencias a $6.38 y precio $30: la pieza muestra ganancia **$23.62**, margen 78.7 %, precio mínimo (30 %) **$9.11**, y ningún aviso de pérdida. La misma pieza sin existencias y con la última placa a $5.00: ganancia **$25.00**. Una pieza que nunca se ha impreso: todo como hoy.

## 4. Pedido: «Usar lo de la última placa»

- Al armar un pedido o al poner en producción, en un artículo que se va a imprimir, si la pieza **ya tiene una placa registrada**, aparece **«Usar lo de la última placa»** con lo que dio por pieza («12 dic · 20 piezas · 3 h · 200 g → 9 min y 10 g c/u»).
- «Usar» llena el **lote** de la ronda 5 con esos números × las piezas por imprimir (tiempo y gramos de cada filamento), y se puede corregir. Es lo mismo que escribirlo a mano.
- Si la pieza tiene partes (ronda 10), se usa lo de la última placa de cada parte; si falta alguna, no se ofrece.

> **Caso R7** — Pedido de 20 llaveros de 4 colores; última placa: 20 piezas, 3 h, 200 g. «Usar» → lote de 20: **3 h y 200 g**; costo por pieza **$5.00** (con la fórmula de la ronda 5).

## 5. Datos (`docs/05`)

| Dónde | Cambio |
|---|---|
| Existencias (por pieza y `fil_key`) | + `avg_cost` (4 decimales) y `value`. Se actualizan con cada movimiento, en la misma transacción |
| Movimientos de existencias | + `unit_cost` (el costo con que entró o salió) |
| Venta y artículo de pedido surtido de existencias | Guardan el costo del momento (ya lo hacen; ahora es el promedio) |

**Migración:** agrega las columnas y pone `avg_cost` = el costo con que hoy se vende cada pieza con existencias; los movimientos viejos quedan sin `unit_cost` (no se recalcula hacia atrás). Copia de seguridad antes; prueba con el respaldo v7 y con una copia de datos con placas de la ronda 10.

## 6. Operaciones (`docs/12`)

- Todas las que mueven existencias (`logPlate`, ventas, opciones, pérdidas, ajustes, llevar existencias, cancelar y devolver, entregar pedido) calculan el promedio con `core` y lo guardan en la misma transacción.
- La pieza devuelve `referenceCost` con su origen (`stock` · `lastPlate` · `single`) y el bloque de costo real.
- Nuevo: `lastPlateFor(productId, filKey?)` para la sugerencia del pedido.

## 7. Pantallas (`docs/06`)

| Pantalla | Maqueta | Qué trae |
|---|---|---|
| Índice | `index.html` | Antes y ahora |
| La pieza | `pieza.html` | El desglose de una sola ($34.00) y debajo «Costo real»: en existencias $6.38, última placa $5.00, una sola $34.00; la ganancia ($23.62) y el precio mínimo ($9.11) con el costo real |
| Existencias | `existencias.html` | Debajo del nombre: «Costo promedio $6.38 c/u · valor $134.00»; los movimientos con su costo y cómo cambia el promedio |
| Vender de existencias | `vender.html` | Costo $6.38 («promedio de las 21 en existencias») y ganancia $23.62 |
| Pedido de 20 | `pedido-lote.html` | «Usar lo de la última placa» y la tabla «Con la pieza · De la última placa» |

**Textos** (van en `es.ts` y en `13`): «Costo real» · «de lo que ya imprimiste» · «En existencias» · «{n} piezas · promedio» · «Última placa» · «{fecha} · {n} piezas · {g} y {min} c/u» · «Una sola» · «con el costo real ({costo})» · «Costo promedio {costo} c/u · valor {valor}» · «promedio de las {n} en existencias» · «Usar lo de la última placa» · «Usar» · «De la última placa».

## 8. Cómo se trabaja: medir, construir, medir

Igual que las rondas 9, 10 y 11: cada fase **mide antes, construye, mide después y compara**; toda diferencia tiene que ser una que la fase pidió, y no se avanza con una medida en rojo. Medidas en `docs/mejoras/medidas-ronda12/<fase>-antes.json` y `-despues.json` con sus capturas; informe por fase en `docs/mejoras/informe-ronda12-<fase>.md`.

**Qué se mide:** pruebas completas y e2e; los casos de `04`, el golden y los de las rondas 10 y 11; los números de pantalla con el seed, el respaldo v7 y una copia con placas (costo de cada pieza, **valor de Existencias**, ganancia de ventas, pedidos y Reportes, atenciones de Inicio); los cuerpos de las operaciones (iguales a antes); clics contra `e2e/clicks/budget.ts`; capturas en 1440, 820 y 390 (Productos igual salvo la ganancia de piezas con costo real); accesibilidad; tamaño del build.

**La diferencia esperada**, y la única: después de la fase B, una pieza con existencias que entraron por una placa con costo distinto al de la pieza vende y se valúa con el promedio. En los datos que existen, como el promedio inicial es el costo de hoy, **no cambia nada hasta registrar una placa nueva**; la prueba de la fase B lo comprueba registrando una en una copia.

| Fase | Qué se construye | Qué tiene que mostrar la medida después |
|---|---|---|
| **0 · Línea base** | Nada: medir y escribir lo que falte para medir (valor de Existencias y costo de cada venta en JSON) | Todo guardado y en verde |
| **A · Reglas** | En `core`, pruebas primero: el promedio con cada entrada y salida (R1, R2, R3, R5), lo de pedido sin promedio (R4), el costo de referencia (R6), la sugerencia (R7) | Casos nuevos en verde; todos los demás iguales |
| **B · Datos y operaciones** | Migración, columnas, cada operación que mueve existencias, exportar e importar | Con los datos que existen, **todos los números iguales**; en una copia, registrar una placa cambia el promedio como el caso R2 |
| **C · Existencias y ventas** | Existencias con su costo promedio y valor; los movimientos con su costo; vender, opciones y pérdidas al promedio | Casos R1, R2 y R5 en la interfaz |
| **D · La pieza, Productos e Inicio** | El bloque «Costo real», el costo de referencia en la ganancia, Productos y las atenciones | Caso R6 en la interfaz |
| **E · Pedido** | «Usar lo de la última placa» en el armado y en poner en producción | Caso R7 en la interfaz; menos clics que escribir el lote |
| **F · Cierre** | Textos, documentos, revisión | Tabla final línea base → resultado en `informe-ronda12-f.md` |

## 9. Pruebas obligatorias

- Casos R1 a R7 en `core`; todos los anteriores sin cambiar (salvo lo que §1 explica).
- El valor de Existencias siempre es la suma de piezas × promedio, y cuadra después de cualquier secuencia de entradas y salidas.
- Una salida no cambia el promedio; una entrada al promedio actual tampoco.
- Lo impreso para un pedido no toca el promedio.
- La migración con el respaldo v7: ningún número cambia.
- Todo en una transacción.

## 10. Documentos que se actualizan

`04` (costo de existencias: promedio, entradas y salidas, costo de referencia, sugerencia; casos R1–R7; y la nota en el §5 de la ronda 5 que decía que Existencias usa el costo de la pieza) · `05` · `06` (pieza, Existencias, vender, pedido) · `12` · `13` · `CLAUDE.md` (línea de rondas) · `decisiones.md` (la regla nueva, por decisión del dueño) · `progreso.md` · `prompts.md` y `README`.

## 11. Qué revisar al terminar y lo marcado para revisión

**Al terminar:** abrir el llavero de 4 colores y ver «Costo real»; registrar una placa de 20 con lo del laminador y ver que el promedio de Existencias baja; venderlo a $30 y ver la ganancia real; armar un pedido de 20 y tocar «Usar lo de la última placa».

**Marcado para revisión (decide Code con lo más simple y lo anota en `decisiones.md`):**

1. Si una placa tuvo fallos (ronda 6), las buenas entran con su costo y la pérdida va aparte, como hoy.
2. Qué «última placa» se muestra cuando la pieza se imprimió con otro filamento (ronda 10): la última de esa combinación; si no hay, la última de la pieza.
3. Si Productos muestra el costo de referencia o el de una sola en su columna de costo: el de referencia, con la misma línea «con el costo real».
4. Redondeo del promedio: 4 decimales guardados, 2 a la vista.

**Fuera de esta ronda:** recalcular el costo de ventas pasadas; costear Existencias con «primeras entradas, primeras salidas»; sugerir el precio a partir del costo real.
