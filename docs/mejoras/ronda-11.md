# Ronda 11 · Opciones que son productos

La ronda 10 trajo **opciones al vender** (la correa del llavero), que descuentan un insumo. Con el uso salieron tres casos que no caben:

1. **El muñeco con o sin base.** El muñeco se vende en $80 y con su base en $100. Hoy la base se registra como otro producto con un precio inventado ($20) y se venden dos cosas. La base **solo se usa con ese muñeco**, pero tiene sus propias existencias: si de 10 se vendieron 7 con base, quedan 3 bases y la próxima vez se imprimen menos.
2. **El llavero de teclas, a $79.** Lleva 3 switches (siempre), un llavero o colgante que el cliente elige entre varios diseños (todos +$0, cada uno con su costo) y **3 teclas que el cliente elige** por el color de su letra. Las teclas son un producto con existencias por filamento (ronda 10) que también se vende solo a $5.
3. **Teclas con letras de varios colores en la misma placa:** 20 de letra negra, 20 amarilla y 20 roja. Hoy hay que agregar un renglón por color.

**Decisiones del dueño (22 de diciembre de 2026):**

- Lo que siempre va, en **«Lleva»** (los 3 switches). Lo que elige el cliente, en **«Opciones al vender»** (el colgante, las teclas, la base del muñeco).
- **Una opción puede usar un producto de Existencias**, no solo un insumo: la base (+$20) y las teclas (+$0).
- **Un grupo puede pedir varias:** «Teclas: elige 3», con repetidas.
- El muñeco cuesta **$80** y «Con base» suma **+$20**. El llavero de teclas cuesta **$79** con todo incluido.
- **«Varios colores»** en un renglón de la placa.

**Principio:** todo lo que ya existe da los mismos números. Los grupos que ya existen quedan como «elige 1» y sus opciones como «usa un insumo», que es lo de hoy. **El diseño no cambia:** todo usa los componentes de la ronda 10.

**Material:** este documento y `reference/ronda-11/` (7 pantallas con su `index.html`, `opciones.css`, `opciones.js` y `README.md`). Usa el CSS y JS de `reference/ronda-10/` y lo de antes. Va **después de la ronda 10** y supone que está aplicada: si algo del plan no coincide con cómo quedó la ronda 10 en el código, manda el código y se anota en `decisiones.md`.

**Qué manda si hay conflicto:** 1) este documento; 2) las maquetas de `reference/ronda-11/`; 3) `docs/04`, `05`, `06`, `12` y `13` como quedaron tras la ronda 10.

---

## 1. Regla de oro

Ningún caso numérico de `docs/04` ni número del golden cambia, ni los de la ronda 10 (P1–P5, O1–O2, F1–F5). Vender, armar un pedido o registrar una placa sin usar lo nuevo manda el mismo cuerpo y guarda lo mismo.

> **Prueba obligatoria:** todos los casos y el golden que ya existen siguen iguales; los datos que existen (seed y respaldo v7, y una copia de los datos de la ronda 10 con grupos de opciones) dan los mismos números después de migrar.

## 2. Opciones que usan un producto

- Al crear o editar una opción se elige **«¿Qué usa?»**: **un insumo** (como hoy), **un producto** o **nada** (solo cambia el precio; su costo se escribe, por ejemplo «Envolver para regalo»).
- **Un producto:** se elige el producto y, si tiene existencias por filamento (ronda 10), **cuál** («Tecla · PLA Rojo»). Cuántas piezas usa la opción: por omisión 1.
- **Costo de la opción** = el costo por pieza de las existencias de ese producto y filamento, el mismo con que Existencias calcula su valor. Se guarda en la venta o en el pedido al momento (regla 10).
- **Al vender:** sale de Existencias, como si se vendiera, pero **no cuenta como venta de ese producto**: en Reportes y en «Piezas con más ganancia» cuenta como **«usada en opciones»** del producto que se vendió. Su costo va dentro del costo de la línea.
- **En un pedido:** al aceptarlo se **aparta** de Existencias igual que un artículo. Lo que falte se **imprime**: entra a lo «por imprimir» del pedido como ese producto y ese filamento (con su cola, su placa y todo lo de siempre).
- **Si no hay:** al vender, la opción sale **«agotada»** y no se puede elegir. En un pedido sí se puede, porque se imprime.
- Un producto **no puede ser opción de sí mismo**. **Eliminar un producto que es opción de otro** se bloquea («Base de muñeco se usa como opción en Muñeco») con `PRODUCT_USED_AS_OPTION`.
- El producto de la opción **sigue siendo un producto normal**: se imprime, tiene existencias, se vende solo a su precio y aparece en Productos y Existencias. En Existencias se ve debajo de su nombre «Va como opción en Muñeco».

> **Caso M1** — Muñeco: costo $18.00, precio $80. Grupo «Base», opcional: «Con base» usa 1 «Base de muñeco» (costo $6.00), +$20. Hay 10 muñecos y 10 bases. Vender 7 con base y 3 sin base: total 7 × $100 + 3 × $80 = **$940.00**; costo 7 × $24 + 3 × $18 = **$222.00**; ganancia **$718.00**. Quedan **0 muñecos y 3 bases**. Reportes: 10 muñecos vendidos, 7 con base; 0 bases vendidas, 7 usadas en opciones.
>
> **Caso M2** — Con 3 bases: vender 4 con base no se puede guardar («Solo hay 3 bases»). Un pedido de 100 muñecos con base, con 10 muñecos y 3 bases libres, aparta 10 muñecos y 3 bases; por imprimir: **90 muñecos y 97 bases**.

## 3. Grupos donde se eligen varias

- El grupo dice **cuántas se eligen**: **Una** (lo de hoy) o **Varias**, con un número *N* (2 a 20) y la casilla **«Se pueden repetir»**.
- **Obligatorio:** se eligen **exactamente N**. **Opcional:** **de 0 a N**. Con «Se pueden repetir» la misma opción puede contar varias veces (2 de letra negra y 1 amarilla); sin ella, cada opción a lo más una vez.
- Al vender, un grupo de «Varias» se elige con **+ y −** por opción y una línea «Elige 3 · llevas 2». No deja guardar si no se cumple.
- **Precio** de la línea = precio de la pieza + la suma de los extras de cada elección. **Costo** = costo de la pieza + la suma del costo de cada elección.
- La venta, el pedido, el ticket y los documentos muestran lo elegido debajo de la pieza: «Llavero de teclas · Llavero de cadenita · 2 letra negra, 1 amarilla».
- La página de la pieza muestra la ganancia como rango (con lo más caro y lo más barato que se puede elegir) y «Más el llavero ($3.00 a $5.00) y 3 teclas ($3.60)».

> **Caso L1** — Llavero de teclas: costo $20.62 (base impresa y 3 switches, que están en «Lleva» y se descuentan al imprimir), precio $79. «Llaveros», obligatorio, elige 1: de color (insumo, $3.00) o de cadenita (insumo, $5.00), +$0. «Teclas», obligatorio, elige 3, se repiten: letra negra, amarilla o roja (producto Tecla en ese filamento, $1.20 cada una), +$0. Vender 1 con cadenita y 2 negras y 1 amarilla: costo 20.62 + 5.00 + 3 × 1.20 = **$29.22**; ganancia **$49.78**. Sale 1 llavero de teclas, 1 colgante de cadenita de Insumos, y de la Tecla: 2 de PLA Negro y 1 de PLA Amarillo.
>
> **Caso L2** — Con 2 teclas elegidas no se puede guardar («Falta 1 tecla: el llavero lleva 3»). Con «Se pueden repetir» apagado, «2 negras» no se puede.

## 4. «Varios colores» en un renglón de la placa

- En un renglón de «Registrar placa», si la pieza tiene más de un filamento o se le puede cambiar (ronda 10), el renglón tiene el switch **«Un color · Varios colores»**.
- Con **Varios colores** se elige **qué filamento cambia** («Cambia: la letra (PLA Negro)») y se escribe una cantidad por color, con «Otro color». Los demás filamentos de la pieza quedan igual (el blanco de la tecla).
- Es **igual que varios renglones** de la misma pieza con el filamento cambiado: se guarda así, con el mismo cálculo de la ronda 10 (preparación una vez; cada renglón × su tiempo; cada color descuenta de su rollo; Existencias suma por filamento).

> **Caso C1** — Tecla: preparación 6 min, 14 min por tecla, 2 g de PLA Blanco y 0.3 g de letra. Placa con 20 de letra negra, 20 amarilla y 20 roja: **6 + 60 × 14 = 846 min (14 h 6 min)**; PLA Blanco 120 g; 6 g de cada color de letra; Existencias de la Tecla: +20 en cada filamento. Mismo resultado que tres renglones.

## 5. Datos (`docs/05`)

| Dónde | Cambio |
|---|---|
| Grupo de opciones | + `pick_count` (entero 1–20, por omisión 1) y `allow_repeat` (bool, por omisión `false`) |
| Opción | + `kind` (`supply` \| `product` \| `none`, por omisión `supply` para las que ya existen), `product_id?`, `fil_key?`, `units` (entero ≥ 1, por omisión 1). `cost_cents` solo con `none` |
| Opciones elegidas en un artículo de venta o pedido | Pasan a ser una lista de elecciones con cantidad: `[{ optionId, count, costCents, priceDeltaCents }]` (las de hoy se migran con `count = 1`) |
| Existencias (movimientos de pieza) | + motivo `option` (salió como opción de otro producto, con el artículo) |

**Migración:** solo agrega columnas con valores que dan lo de hoy y convierte las opciones elegidas al formato de lista. Copia de seguridad antes; prueba con el respaldo v7 y con una copia de datos de la ronda 10 que tenga grupos y ventas con opciones. Exportar e importar incluyen lo nuevo.

## 6. Operaciones (`docs/12`)

- Guardar la pieza acepta los grupos con `pickCount`, `allowRepeat` y opciones con `kind`, `productId`, `filKey`, `units`. Valida: sin ciclos (un producto no es opción de sí mismo), el producto existe y es del taller.
- Venta y pedido: los artículos aceptan `options: [{ optionId, count }]`. El servidor valida la cuenta del grupo (`OPTION_PICK_COUNT`), las repetidas (`OPTION_NO_REPEAT`), lo que hay (`OPTION_OUT_OF_STOCK`, solo en venta) y calcula precio y costo con `core`.
- Aceptar un pedido aparta también los productos de las opciones y agrega lo que falta a lo por imprimir.
- `logPlate` sin cambios: «Varios colores» se manda como varios renglones.
- Eliminar producto: `PRODUCT_USED_AS_OPTION` (409).

## 7. Pantallas (`docs/06`)

| Pantalla | Maqueta | Qué trae |
|---|---|---|
| Índice | `index.html` | Antes y ahora |
| Pieza: Muñeco | `pieza-muneco.html` | $80; grupo «Base», opcional, hasta 1: «Con base» usa el producto «Base de muñeco», +$20; ganancia $62.00 y con base $76.00 |
| Vender el muñeco | `vender-muneco.html` | Dos líneas (3 con base, 7 sin base) con el switch; total, costo y ganancia; si pides más bases de las que hay, avisa y no deja guardar |
| Pieza: Llavero de teclas | `pieza-llavero-teclas.html` | $79; «Lleva» 3 switches; «Llaveros» elige 1 (insumos); «Teclas» elige 3, se pueden repetir (productos) |
| Editar un grupo | `grupo.html` | ¿Hay que elegir? · ¿Cuántas se eligen? (Una · Varias, el número, «Se pueden repetir») · Nueva opción con ¿Qué usa? (un insumo · un producto · nada) |
| Vender el llavero | `vender-llavero.html` | El llavero con el switch y las teclas con + y −; «Elige 3 · llevas 3»; no deja guardar con menos |
| Placa con varios colores | `placa-colores.html` | Un renglón de Tecla con «Varios colores»: 20 negra, 20 amarilla, 20 roja; el cálculo, los rollos y lo que entra |
| Existencias | `existencias.html` | La Tecla por color de letra; el Muñeco; la Base «Va como opción en Muñeco» |

**Textos** (van en `es.ts` y en `13`): «¿Qué usa?» · «Un insumo» · «Un producto» · «Nada» · «¿Cuántas se eligen?» · «Una» · «Varias» · «Se pueden repetir» · «Obligatorio · elige {n}» · «Opcional · hasta {n}» · «Elige {n} · llevas {m}» · «Falta 1 {cosa}» · «Faltan {n} {cosas}» · «Solo hay {n} {producto}» · «agotada» · «Va como opción en {producto}» · «usada en opciones» · «Un color» · «Varios colores» · «Cambia: {filamento}» · «Otro color» · y los de las maquetas.

## 8. Cómo se trabaja: medir, construir, medir

Igual que las rondas 9 y 10: cada fase **mide antes, construye, mide después y compara**; toda diferencia tiene que ser una que la fase pidió, y no se avanza con una medida en rojo. Medidas en `docs/mejoras/medidas-ronda11/<fase>-antes.json` y `-despues.json` con sus capturas; informe por fase en `docs/mejoras/informe-ronda11-<fase>.md`.

**Qué se mide:** pruebas completas y e2e; los casos de `04`, el golden y los de la ronda 10; los números de pantalla con el seed, el respaldo v7 y la copia de datos de la ronda 10; los cuerpos de vender, armar pedido, aceptar y registrar placa **sin usar lo nuevo** (iguales a antes); clics contra `e2e/clicks/budget.ts`; capturas en 1440, 820 y 390 (Productos idéntica); accesibilidad; tamaño del build.

| Fase | Qué se construye | Qué tiene que mostrar la medida después |
|---|---|---|
| **0 · Línea base** | Nada: medir y escribir lo que falte para medir | Todo guardado y en verde |
| **A · Reglas** | En `core`, pruebas primero: opción que usa producto (M1, M2), grupos de varias (L1, L2), varios colores (C1) | Casos nuevos en verde; todos los demás iguales |
| **B · Datos y operaciones** | Migración, operaciones de §6, apartar e imprimir lo de las opciones, exportar e importar | Con los datos de prueba, todos los números iguales; cuerpos sin lo nuevo, iguales |
| **C · La pieza** | Editar grupo (cuántas, repetir) y opción (qué usa); la pieza con el rango de ganancia; Existencias «Va como opción en …» | Las maquetas `pieza-*` y `grupo` en la interfaz |
| **D · Vender y pedidos** | Vender con producto como opción y con + y −; artículo del pedido con opciones; ticket y documentos; Reportes «usada en opciones» | Casos M1, M2, L1 y L2 en la interfaz |
| **E · Varios colores** | El switch en el renglón de la placa | Caso C1 en la interfaz: mismos números que tres renglones |
| **F · Cierre** | Textos, documentos, revisión | Tabla final línea base → resultado en `informe-ronda11-f.md` |

## 9. Pruebas obligatorias

- Casos M1, M2, L1, L2 y C1 en `core`; todos los anteriores sin cambiar.
- Una opción que usa producto descuenta de Existencias **una sola vez** y del filamento correcto; al cancelar la venta o el pedido, regresa.
- Reportes no cuenta como venta lo que salió como opción.
- No se puede: un producto como opción de sí mismo; eliminar un producto que es opción; vender una opción agotada; guardar con un grupo sin cumplir.
- Los grupos y opciones que ya existen se comportan igual que antes de migrar.
- Todo en una transacción; si algo falla a la mitad, no queda nada a medias.
- Accesibilidad: los + y − con teclado y con su etiqueta; el switch «Varios colores».

## 10. Documentos que se actualizan

`04` (opciones con producto, grupos de varias, varios colores, con los casos) · `05` · `06` (pieza, vender, pedido, placa, Existencias, Reportes) · `12` · `13` · `CLAUDE.md` (línea de rondas) · `decisiones.md` · `progreso.md` · `prompts.md` y `README` (`docs/` y `reference/`).

## 11. Qué revisar al terminar y lo marcado para revisión

**Al terminar:** en el Muñeco, cambia el precio a $80 y crea el grupo «Base» con «Con base» usando el producto «Base de muñeco» (+$20); vende unos con base y otros sin ella y revisa las existencias de las dos. En el Llavero de teclas, cambia el precio a $79, deja los switches en «Lleva», pon tu grupo de llaveros como «elige 1» y crea «Teclas» como «elige 3, se pueden repetir»; véndelo. Registra una placa de teclas con «Varios colores».

**Marcado para revisión (decide Code con lo más simple y lo anota en `decisiones.md`):**

1. Qué costo toma una opción de producto cuando sus existencias tienen costos distintos: el mismo método con que Existencias ya calcula su valor.
2. Si el producto de una opción se queda sin existencias entre aceptar el pedido y entregarlo: lo que falte se imprime, como cualquier artículo.
3. Cómo se elige el filamento de una opción de producto cuando el producto no separa por filamento: no se pregunta.
4. El máximo de *N* en «Varias» (20).

**Fuera de esta ronda:** opciones que cambian lo que se imprime (eso es una variante); armar productos antes de venderlos («Armar 10 llaveros»); grupos que dependen de otro grupo.
