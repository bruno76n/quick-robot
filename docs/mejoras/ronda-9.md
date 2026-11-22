# Ronda 9 · Simplificar pantallas y pasos

Después de ocho rondas el sistema creció por capas: cada una agregó su botón, su diálogo y su aviso donde le quedaba más cerca. El resultado es que **la misma cosa se hace en varios lugares**: el menú tiene 15 entradas; hay cinco puertas para corregir existencias y costos (Recalcular lo gastado, Dividir un insumo y Ajustar existencias en Insumos, Corregir lo gastado en el pedido, Correcciones en Ajustes); la cola de impresión se ve en Impresoras, en Producción y en Inicio; y Registrar impresión pide tres selectores que se parecen (Motivo, Resultado y Una pieza o Sin pieza).

**Decisiones del dueño (21 y 22 de noviembre de 2026):**

- «Simplificar pantallas y procesos; juntar lo que vaya junto.»
- **El sistema se piensa como un producto para cualquier taller, no solo para el dueño.** Funciona como un punto de venta normal: lo que cuesta un rollo sirve para el costo por gramo, el costo de cada pieza y la ganancia; el dinero que sale del negocio se anota en **Gastos** como una salida, con su categoría («Compra de filamento», por ejemplo).
- **La ronda 8 («Dinero del negocio») se descarta y no se aplica.** No hay «Pagado con», ni «Te debe el negocio», ni «Debes tener en caja», ni «Sacar dinero» o «Meter dinero», ni repaso de compras. Si algo de ella llegó al repositorio, se quita.
- **No baja el nivel de diseño.** La página de Productos y la de una pieza no se tocan. El switch de siempre (la barra gris con la opción elegida en blanco) es el que se usa para las secciones de una pantalla.

**Principio de la ronda:** cambia dónde está cada cosa y cuántos pasos lleva. **Solo una regla cambia, a propósito** (§2.6): la ganancia no resta dos veces la compra de material. Lo que movería otra regla o un estado de un pedido **no se hace aquí**: está en §10 para que lo decida el dueño.

**Material:** este documento y `reference/ronda-9/` (9 pantallas con su `index.html`, `simplificar.css`, `simplificar.js` y `README.md`). Lee el CSS de `reference/ronda-3/`, `ronda-4/rollos.css` y `ronda-7/correc.css`. Va **después de la ronda 7 y su ajuste**; la ronda 8 no existe para efectos de esta ronda.

**Qué manda si hay conflicto:** 1) este documento; 2) las maquetas de `reference/ronda-9/`; 3) `docs/04`, `05`, `06`, `07`, `12` y `13`. Las pantallas que no cambian (Inicio, Productos, Ventas, Pedidos, Existencias, Clientes y Ajustes) se ven como siempre en `reference/ronda-3/`; en las maquetas de esta ronda solo cambia su menú.

---

## 1. Qué cambia, en corto

1. **El menú pasa de 15 entradas a 12.** Materiales junta Filamentos, Insumos y Compras («Por comprar»).
2. **Un botón «Cuadrar»** en Insumos junta las cinco puertas de corrección, con su historial.
3. **La cola de impresión vive solo en Producción;** Impresoras queda con las máquinas.
4. **Registrar impresión con dos preguntas** en lugar de tres selectores; el costo del fallo y el pedido aparecen solo cuando hace falta.
5. **Gastos es todo el dinero que sale.** Las categorías de compra de material («Compra de filamento», «Compra de insumos», «Compra de equipo») cuentan como salida de dinero, **pero no se restan otra vez de la ganancia**, porque ese costo ya va en cada pieza.
6. **Reportes muestra dos cosas separadas:** la ganancia de siempre y **«Dinero que entró y salió»** (lo cobrado contra todas las salidas).
7. **Inicio avisa** cuando hay insumos que no cuadran con los pedidos ya hechos.

## 2. Reglas

### 2.1 Lo que no cambia (regla de oro)

Ningún caso numérico de `docs/04` y ningún número del golden cambian, **salvo lo que dice §2.6, que solo pesa cuando hay gastos en una categoría de material** (el golden y el seed no tienen ninguno, así que dan lo mismo). Cada botón movido llama a la misma operación que llamaba el de antes con los mismos datos.

> **Prueba obligatoria:** todos los casos y el golden que ya existen siguen iguales, y cada formulario movido manda **exactamente el mismo cuerpo** a la misma operación que mandaba antes (por cada combinación de la tabla de §2.5).

**El diseño no baja ni se rediseña lo que ya funciona.** Juntar pantallas es poner el switch de siempre encima de las pantallas de siempre, no dibujarlas otra vez. Cada lista, tabla, tarjeta, cajón y diálogo es **el mismo componente, con el mismo aspecto y la misma forma de usarse**, con los mismos tokens, espacios y estados de la ronda 3.

- **Las secciones de una pantalla usan el switch de siempre** (`ui-seg`: la barra gris con la opción elegida en blanco y levantada), igual que «Piezas 9 · Colecciones 1» en Productos, con el número junto al nombre. **No se inventan pestañas con línea abajo ni ningún otro control nuevo.**
- **Productos y la página de una pieza no cambian en nada.**
- **El cajón lateral se queda como hoy** (`06 §1`): la lista ocupa todo el ancho y el cajón **se abre al seleccionar una fila** (un rollo, un insumo); **Esc, la × o un clic fuera lo cierran**. Nunca queda fijo a un lado. En la maqueta, `materiales.html` entra con la lista completa y el cajón sale al tocar un rollo.
- Lo único que se dibuja nuevo es el menú «Cuadrar», las preguntas de «Registrar impresión», el aviso de material en «Nuevo gasto» y el bloque «Dinero que entró y salió», y se hacen con las piezas que ya existen (botones, switch, campos, avisos, franja de cifras).

> **Prueba obligatoria:** en Filamentos e Insumos el cajón **no está visible al entrar**; se abre al seleccionar una fila, muestra los datos de **esa** fila y se cierra con Esc, con la × y con un clic fuera.

### 2.2 El menú de 12

| Grupo | Entrada | Antes | Ruta |
|---|---|---|---|
| — | Inicio | igual | `/inicio` |
| Vender | Productos | **igual, no se toca** | `/productos` |
| Vender | Ventas | igual | `/ventas` |
| Vender | Pedidos | igual (con Cotizaciones de la ronda 7) | `/pedidos` |
| Taller | **Materiales** (Filamentos · Insumos · Por comprar) | Filamentos + Insumos + Compras | `/materiales?tab=filamentos\|insumos\|comprar` |
| Taller | Impresoras | sin la cola | `/impresoras` |
| Taller | Producción | con la cola | `/produccion` |
| Taller | Existencias | igual | `/existencias` |
| Negocio | Clientes | igual | `/clientes` |
| Negocio | Gastos | todo el dinero que sale (§2.6) | `/gastos` |
| Negocio | Reportes | con «Dinero que entró y salió» (§2.6) | `/reportes` |
| Negocio | Ajustes | sin «Correcciones» | `/ajustes` |

- **Las rutas de antes siguen funcionando:** `/filamentos`, `/insumos` y `/compras` redirigen a su sección de Materiales **conservando sus parámetros** (`?f=`, `?r=`, `?a=`, `?i=`, `?compra=1`, `?p=`). Los enlaces que ya existen en otras pantallas, en las atenciones de Inicio y en la búsqueda (⌘K) siguen llegando donde llegaban.
- **La sección va en la dirección** (`?tab=`); no se guarda como preferencia.
- **Atajos `g` + letra:** se conservan las letras de hoy; las de Filamentos, Insumos y Compras llevan a su sección de Materiales. La lista de atajos (`?`) se actualiza.
- **Insignias:** Pedidos conserva la suya; **Materiales** lleva la de Compras de antes. El switch muestra el contador de cada sección.
- Cada sección es **la misma pantalla de antes** con su encabezado nuevo; su contenido, filtros, cajones y botones no cambian («Agregar rollo», «Nuevo insumo», «Registrar compra» del insumo en su cajón, «Nuevo proveedor»).

### 2.3 Cuadrar

Un botón **«Cuadrar ▾»** en Materiales › Insumos con cinco entradas, cada una con su explicación en una línea:

| Entrada | Lleva a (lo de hoy) |
|---|---|
| Contar lo que hay | «Ajustar existencias» del insumo (ronda 5) |
| Los pedidos ya hechos gastaron otra cosa | «Recalcular lo gastado» (ronda 7, ajuste); lleva la etiqueta «N no cuadran» cuando hay diferencias |
| Un paquete traía piezas distintas | «Dividir un insumo» (ronda 7) |
| Corregir un pedido | Elige el pedido y el artículo y abre «Corregir lo gastado»; también se abre desde el pedido, como hoy |
| Historial de correcciones | La lista con «Deshacer» (sale de Ajustes; si tenía dirección propia, esa dirección redirige aquí) |

- **Nada de lo que hace cada corrección cambia** (ronda 7, `§2.1` a `§2.6` y su ajuste). Se juntan las puertas, no las reglas.
- «Recalcular lo gastado» y los pasos 2 y 3 de «Dividir» comparten **el mismo componente** «Por pedido» y la misma casilla «Corregir también el costo» (hoy son dos copias).
- En pantalla angosta el menú se abre alineado a la izquierda del botón, para que no se salga.

### 2.4 La cola de impresión, en un solo lugar

- **Producción** muestra «En impresión» con, por impresora: el trabajo, el avance, el tiempo restante, **lo que sigue en la cola** y el botón **«Terminó este trabajo»** (`finishQueueEntry`, con su regla de `04 §7`: si ya no queda nada del pedido en ninguna impresora, se marca listo). Una impresora sin trabajo dice «Libre».
- **Impresoras** conserva por máquina: estado, horas de uso, mantenimiento e inversión recuperada. Donde estaban el trabajo y la cola, una línea lleva a Producción.
- **Inicio** conserva «En impresión» como resumen (con enlace a Producción); no cambia.

### 2.5 Registrar impresión con dos preguntas

Se pregunta **«¿Qué imprimiste?»** (Una pieza · Otra cosa) y, para una pieza, **«¿Para qué?»** (Existencias · Pedido · Prueba) y **«¿Cómo salió?»** (Bien · Falló). Todo lo demás aparece cuando hace falta: el bloque de **Pérdida** y **«Se carga a»** (Todavía sin pedido · un pedido) solo si la impresión es una pérdida; el rollo es **el sugerido** en una línea con **«Cambiar rollo»**, que abre la elección de la ronda 4 (otro rollo o repartir entre dos) sin cambiarla. Las opciones usan el switch de siempre.

| ¿Qué? | ¿Para qué? | ¿Cómo salió? | Se guarda como hoy |
|---|---|---|---|
| Una pieza | Existencias | Bien | motivo `inventario`, resultado `bien` |
| Una pieza | Pedido | Bien | motivo `pedido`, `bien` |
| Una pieza | Prueba | Bien | motivo `prueba`, `bien` (sin pérdida, como hoy) |
| Una pieza | cualquiera | Falló | resultado `fallo` con ese motivo; pérdida de la ronda 6 |
| Otra cosa | — (se elige el Tipo) | — | sin pieza `test` · `waste` · `fail`; pérdida de la ronda 7 |

- Es **la misma operación** (`logPrintRun`) con los mismos campos; los casos de las rondas 4, 6 y 7 (`§2.1` de la 6 y `§2.8a` de la 7) dan los mismos números. **«Se carga a»** aparece en cualquier pérdida: con «Todavía sin pedido» es lo que pasa hoy y elegir un pedido equivale a «Ligar a un pedido» después (ronda 6).
- Los avisos de efecto son los de las rondas 6 y 7: «Va al pedido #10: su reserva por fallos ($0.90) cubre los primeros fallos; el resto baja su ganancia ($16.17).» · «Sin pedido: la pérdida de $17.07 resta a la ganancia neta en Reportes hasta que se ligue a un pedido.»

### 2.6 Gastos = todo el dinero que sale, sin restar dos veces el material

Es como lo hacen los puntos de venta y la contabilidad de cualquier negocio que vende lo que produce: **el material que compras no es un gasto del mes; se vuelve costo cuando se usa en lo que vendes.** El dinero que pagaste por él sí salió, y eso se ve aparte.

**Lo que no cambia:**

- **Agregar un rollo** (o comprar un insumo desde su cajón) sigue guardando su costo solo para el costo por gramo, el costo de cada pieza y el valor del inventario. **No es un gasto ni mueve dinero.** Alguien que empieza a usar el sistema y carga sus rollos no sale en números rojos.
- Las piezas, los pedidos y las ventas calculan su costo y su ganancia igual que hoy.

**Lo nuevo:**

- Cada **categoría de gasto** tiene un sí/no **«Es compra de material o equipo»**. Las categorías que traen todos los talleres pasan a ser: Renta o espacio · Servicios · Mantenimiento y refacciones · Herramientas · Publicidad · Envíos · Sueldo propio · **Compra de filamento** · **Compra de insumos** · **Compra de equipo** · Otros. Las tres nuevas vienen marcadas; las demás, no. Se edita donde hoy se edita el catálogo de categorías.
- **Gastos de operación** = los gastos del periodo cuya categoría **no** es de material (con el prorrateo de siempre, `04 §10`). Es lo que se resta para la **ganancia neta**, en Reportes, en Gastos, en Inicio y en la **inversión recuperada** de Impresoras (`04 §11`).
- **Compra de material** = los gastos del periodo en categorías de material. **No se restan de la ganancia** (su costo ya entra pieza por pieza).
- **Salidas** = gastos de operación + compra de material: todo el dinero que salió.
- **Cobrado** = el dinero que de verdad entró en el periodo: cada cobro con fecha dentro del periodo (lo pagado al registrar una venta, los abonos a ventas, los pagos a pedidos y el saldo cobrado al entregar), **sin contar dos veces** un anticipo que pasa a la venta al entregar, y menos los reembolsos.
- **Dinero que entró y salió** = Cobrado − Salidas. **No es la ganancia**: cuenta lo comprado aunque no se haya usado y solo lo que ya te pagaron.

**Pantallas** (`gastos.html`, `gasto-nuevo.html`, `reportes.html`):

- **Gastos:** subtítulo «Todo el dinero que sale del negocio». La franja de tres cifras pasa a ser **Salidas del periodo** («todo el dinero que salió») · **Gastos de operación** («se restan de la ganancia · fijos $X al mes») · **Compra de material** («ya va en el costo de cada pieza»). La tabla es la de siempre; las filas de material dicen **«Material»** en la columna Tipo. El panel lateral muestra **Gastos de operación por categoría** (como hoy) y, debajo, **Compra de material** por categoría, con una línea que explica por qué no se resta otra vez.
- **Nuevo gasto:** los campos de hoy (Concepto, Monto, Categoría, Fecha, «¿Se repite?» Una vez · Cada mes). Al elegir una categoría de material aparece el aviso **«Compra de material. Cuenta como dinero que salió. No se resta otra vez de la ganancia: el costo del filamento ya va en cada pieza que vendes.»**; con cualquier otra, «Se resta de la ganancia del periodo.». Debajo, siempre: «Los rollos se siguen agregando en Materiales para saber el costo por gramo; agregarlos no es un gasto.»
- **Reportes:** las cinco cifras de siempre, con «Gastos» renombrado **«Gastos de operación»**. Debajo, el bloque **«Dinero que entró y salió»** con la misma franja de cifras: **Cobrado** · **Salidas** («$X de operación · $Y de material») · **Diferencia** (verde si es positiva, roja si es negativa), y la línea «No es la ganancia: aquí cuenta lo que compraste de material aunque todavía no lo uses, y solo lo que ya te pagaron.». «Copiar resumen» suma estas tres cifras. «De cada $100 vendidos» usa los gastos de operación.

> **Caso 10.2** — Periodo de 30 días: ganancia bruta $5,077; gastos de operación $2,707 (renta, servicios, publicidad, mantenimiento, acabado); compra de material $1,500 ($520 + $300 de filamento, $680 de insumos). → **Gastos de operación $2,707 · Ganancia neta $2,370** (igual que sin las compras de material) · **Salidas $4,207**.
>
> **Caso 10.3** — Mismo periodo, cobrado $5,900 → **Dinero que entró y salió: +$1,693** ($5,900 − $4,207). Si en el periodo se reembolsan $200, Cobrado = $5,700 y la diferencia = +$1,493.
>
> **Caso 10.4** — Inversión recuperada (`04 §11`, caso 11.2) con un gasto «Compra de equipo» de $6,000 por una impresora nueva: la neta sigue siendo **$4,000**; la compra no se resta, porque la impresora se recupera con su propio porcentaje.
>
> **Caso 10.5** — Taller nuevo que carga 10 rollos de $300 y no registra gastos: Salidas $0, ganancia neta $0, valor del inventario $3,000. **Nada en rojo.**

### 2.7 Inicio

Se suma una atención en **Para revisar** (`classifyAttention`): **«N insumos no cuadran con los pedidos ya hechos»** (ronda 7, ajuste) → Cuadrar › Recalcular lo gastado. Su aviso dentro de Insumos se conserva. No cambia ninguna otra atención ni su prioridad. Lo que Inicio muestre de ganancia neta usa los gastos de operación (§2.6).

## 3. Datos (`docs/05`)

- `catalog_item`: columna nueva **`is_material_purchase`** (bool, por omisión `false`; solo tiene sentido en `kind = expense_category`).
- **Migración:** agrega la columna; en cada taller crea «Compra de filamento», «Compra de insumos» y «Compra de equipo» con `is_material_purchase = true` si no existe ya una categoría con ese `name_key` (si existe, solo la marca). Ningún gasto existente cambia de categoría.
- Si algo de la ronda 8 llegó al repositorio (columnas de «Pagado con», movimientos de dinero del dueño, la pantalla Dinero), una migración lo quita sin tocar los gastos, rollos, insumos ni impresoras.

## 4. Operaciones (`docs/12`)

- Las de categorías de gasto aceptan y devuelven `isMaterialPurchase`.
- Los resúmenes de gastos y de reportes devuelven, además de lo de hoy: `operatingExpenses`, `materialPurchases`, `outflows`, `collected` y `cashDiff`. El campo que hoy se llama gastos en esos resúmenes pasa a ser el de operación (mismo número cuando no hay categorías de material).
- Ninguna otra operación cambia. Las rutas de pantalla de Materiales son nuevas (§2.2) y las de antes redirigen.

## 5. Pantallas (`docs/06`)

| Pantalla | Maqueta | Qué trae |
|---|---|---|
| Índice | `index.html` | La tabla «antes y ahora», la regla que cambia y lo que queda para decidir |
| Materiales › Filamentos | `materiales.html` | Los rollos de siempre con «Agregar rollo». Entra con la lista a todo el ancho; el cajón del rollo sale al tocarlo |
| Materiales › Insumos | `materiales-insumos.html` | «Cuadrar ▾» con sus cinco entradas (se ve abierto) y «Nuevo insumo» |
| Materiales › Por comprar | `materiales-comprar.html` | La lista de compras sugeridas por proveedor y «Nuevo proveedor» |
| Producción | `produccion.html` | «En impresión» con la cola, «Sigue:» y «Terminó este trabajo» por impresora |
| Impresoras | `impresoras.html` | Solo máquinas: mantenimiento, horas e inversión recuperada |
| Registrar impresión | `impresion.html` | Las dos preguntas; el bloque de pérdida y «Se carga a» aparecen al elegir «Falló» u «Otra cosa» |
| Gastos | `gastos.html` | Salidas · Gastos de operación · Compra de material; filas «Material»; los dos paneles por categoría |
| Nuevo gasto | `gasto-nuevo.html` | El aviso cambia al elegir categoría (prueba con «Compra de filamento» y con «Publicidad») |
| Reportes | `reportes.html` | «Gastos de operación» y el bloque «Dinero que entró y salió» |

**Textos** (van en `es.ts` y en `13`): «Materiales» · «Por comprar» · «Cuadrar» · «Contar lo que hay» · «Los pedidos ya hechos gastaron otra cosa» · «Un paquete traía piezas distintas» · «Corregir un pedido» · «Historial de correcciones» · «N no cuadran» · «Terminó este trabajo» · «Sigue:» · «Libre» · «Su trabajo y su cola están en Producción.» · «¿Qué imprimiste?» · «Una pieza» · «Otra cosa» · «¿Para qué?» · «¿Cómo salió?» · «Bien» · «Falló» · «Cambiar rollo» · «Se carga a» · «Pérdida» · «Todavía sin pedido» · «Todo el dinero que sale del negocio» · «Salidas del periodo» · «Gastos de operación» · «Compra de material» · «Material» · «Es compra de material o equipo» · «Compra de filamento» · «Compra de insumos» · «Compra de equipo» · «Dinero que entró y salió» · «Cobrado» · «Salidas» · «Diferencia» y los de las maquetas.

## 6. Cómo se trabaja: medir, construir, medir

Mismas reglas que las rondas anteriores (`ronda-2.md §1`). Es una ronda grande, así que va en **siete fases cortas**, cada una con el mismo ciclo:

1. **Medir antes.** Corre las medidas de §6.1 y guárdalas en `docs/mejoras/medidas-ronda9/<fase>-antes.json` (y las capturas en `docs/mejoras/medidas-ronda9/capturas/<fase>-antes/`).
2. **Construir** solo lo de esa fase, con las pruebas primero.
3. **Medir después** lo mismo, en `<fase>-despues.json` y `capturas/<fase>-despues/`.
4. **Comparar.** Toda diferencia entre antes y después tiene que ser **una que esta fase pidió**. Una diferencia que no se pidió se arregla antes de pasar a la siguiente fase. No se avanza con una medida en rojo.
5. **Informe** `docs/mejoras/informe-ronda9-<fase>.md`: qué se construyó, la tabla de medidas antes → después, cada diferencia con su porqué, y lo decidido de lo marcado para revisión. Commit de la fase.

### 6.1 Qué se mide en cada fase

| Medida | Cómo | Debe quedar |
|---|---|---|
| Pruebas | `pnpm test` completo y e2e | Todas en verde; ninguna prueba existente cambiada para que pase |
| Golden y casos | Los casos numéricos de `docs/04` y el golden | Los mismos números (los casos nuevos 10.2–10.5 se suman en la fase E) |
| Números de pantalla | Con el seed y con `reference/mockup-backup-v7.json`: ventas, ganancia bruta, gastos, ganancia neta y margen de Reportes (7, 30, 90 días y Todo); cifras de Gastos; valor de Existencias y de Filamentos; costo de cada pieza; inversión recuperada de cada impresora; atenciones de Inicio | Iguales, salvo lo que pide la fase E (y ahí, solo con gastos de material) |
| Cuerpos de las operaciones | Captura de red en e2e de cada formulario que se mueve o se toca (agregar rollo, comprar insumo, Cuadrar ×5, terminar trabajo, registrar impresión por cada fila de §2.5, nuevo gasto) | Mismo método, misma ruta y **mismo cuerpo** que antes |
| Clics | `e2e/clicks/` contra `budget.ts`, más los flujos nuevos | Ningún flujo sube; los que esta ronda acorta, bajan |
| Capturas | Todas las pantallas del menú y los diálogos tocados, en 1440, 820 y 390, comparadas con su maqueta de `reference/ronda-9/` (o `ronda-3/` si no cambia) | Se parecen a la maqueta; **Productos, la página de una pieza, Ventas, Pedidos, Existencias y Clientes, idénticas a antes** (diferencia de píxeles 0, salvo el menú) |
| Diseño | Revisión del código de la fase | Sin componentes nuevos de pestañas: las secciones usan el `ui-seg` de siempre. Sin colores, tamaños ni espacios nuevos fuera de los tokens |
| Accesibilidad | `e2e/a11y.spec.ts` en las pantallas tocadas | Sin errores nuevos |
| Rendimiento | Tamaño del build de la interfaz y tiempo de abrir Materiales, Gastos y Reportes con `mockup-backup-v7.json` | No crece más de 5 % sin explicarlo en el informe |

### 6.2 Las fases

| Fase | Qué se construye | Qué tiene que mostrar la medida después |
|---|---|---|
| **0 · Línea base** | Nada. Solo medir todo §6.1 sobre el repositorio de hoy, y escribir las pruebas que faltan para medir (captura de cuerpos, capturas por pantalla, números de pantalla en JSON) | El punto de partida guardado; todo en verde |
| **A · Limpiar la ronda 8** | Si algo de la ronda 8 llegó al repositorio, quitarlo con su migración (sin tocar gastos, rollos, insumos ni impresoras). Si no llegó, solo anotarlo | Medidas iguales a la línea base (o iguales a la última ronda aplicada) |
| **B · Menú y Materiales** | Menú de 12; Materiales con el switch Filamentos · Insumos · Por comprar; rutas, redirecciones con parámetros, atajos, ⌘K e insignias; el cajón cerrado al entrar | Cambian solo el menú y las rutas. Las tres secciones se ven como las pantallas de antes con su encabezado nuevo; números y cuerpos iguales |
| **C · Cuadrar** | El menú «Cuadrar» con sus cinco entradas, el historial movido desde Ajustes y el componente «Por pedido» compartido | Cada entrada abre su diálogo de hoy con el mismo cuerpo; los clics para llegar a cada corrección no suben |
| **D · Producción y Registrar impresión** | La cola en Producción, Impresoras sin cola, Registrar impresión con dos preguntas | Cada fila de §2.5 guarda lo mismo; «Terminó este trabajo» hace lo mismo que antes; clics de registrar un fallo bajan o quedan igual |
| **E · Gastos y la ganancia** | §2.6 en `core` primero (casos 10.2–10.5), luego la columna y la migración de categorías, las operaciones, Gastos, Nuevo gasto, Reportes, inversión recuperada e Inicio | Con el seed y el respaldo v7 (sin gastos de material): **todos los números iguales**. Con un gasto de «Compra de filamento» agregado en una copia de prueba: Salidas sube, ganancia neta igual |
| **F · Cierre** | La atención de Inicio, textos en `es.ts` y `13`, documentos de §8, revisión final | Comparación de la línea base contra el final, en una sola tabla en `informe-ronda9-f.md` |

## 7. Pruebas obligatorias

- Todos los casos y el golden que ya existen, **sin cambiar ni uno** (no tienen categorías de material). Casos nuevos 10.2, 10.3, 10.4 y 10.5 en `core`.
- La migración crea o marca las tres categorías una sola vez por taller y no cambia ningún gasto.
- Cada ruta de antes redirige a su sección con sus parámetros (`/insumos?i=<id>&compra=1` abre Materiales › Insumos con el cajón y la compra del insumo).
- Agregar un rollo no crea ningún gasto ni cambia Salidas.
- Cada fila de la tabla de §2.5 guarda lo mismo que hoy; los casos de las rondas 4, 6 y 7 dan los mismos números.
- «Terminó este trabajo» en Producción hace lo mismo que «Terminar trabajo» de Impresoras (incluida la regla de marcar listo el pedido).
- Cada entrada de «Cuadrar» abre su diálogo de hoy; el historial lista y deshace como en Ajustes.
- El cajón de Filamentos e Insumos: cerrado al entrar, se abre al tocar una fila, se cierra con Esc, × y clic fuera.
- **Clics:** ningún flujo de `e2e/clicks/` sube su presupuesto; los flujos nuevos (terminar un trabajo, registrar un fallo, registrar una compra de material en Gastos) se miden.
- Accesibilidad: el switch de secciones con su rol y teclado, el menú «Cuadrar» con Esc y foco, las opciones con flechas (`e2e/a11y.spec.ts`).

## 8. Documentos que se actualizan

`04` (§10 Gastos con gastos de operación, compra de material, salidas, cobrado y los casos 10.2 a 10.5; §11 inversión recuperada con gastos de operación; §13 Reportes) · `05` (`catalog_item.is_material_purchase` y las categorías) · `06` (§1 menú; Filamentos, Insumos y Compras pasan a Materiales; Impresoras, Producción, Gastos, Reportes y Ajustes) · `07` (rutas) · `12` · `13` (textos) · `CLAUDE.md` (línea de rondas: la 8 descartada) · `decisiones.md` (la regla de §2.6, la ronda 8 descartada y lo marcado para revisión) · `progreso.md` · `prompts.md` y `README` (`docs/` y `reference/`).

## 9. La web

Sin cambios.

## 10. Qué debe revisar la persona al terminar y qué queda por decidir

**Al terminar:** entrar a cada entrada del menú nuevo y comprobar que lo de antes está donde dice el índice; abrir «Cuadrar»; terminar un trabajo desde Producción; registrar un fallo y elegir el pedido; agregar un rollo y ver que Gastos no cambia; registrar un gasto «Compra de filamento» y ver que **Salidas** sube y la **ganancia neta no cambia**; y ver que Productos se ve exactamente igual que antes.

**Marcado para revisión (decide Code con lo más simple y lo anota en `decisiones.md`):**

1. El orden de las secciones de Materiales y cuál abre por omisión (la primera, Filamentos).
2. Las letras de los atajos `g` (se conservan las de hoy).
3. «Se carga a» aparece en cualquier pérdida, no solo en «Pedido» (§2.5).
4. Cómo se ve el cajón en pantalla angosta: la maqueta lo deja debajo de la lista, como en la ronda 4, y se mueve hasta él al abrirlo; Code usa lo que ya hace la pantalla hoy.
5. De dónde sale cada cobro para «Cobrado» (§2.6), según cómo guarda hoy el sistema los pagos de ventas, abonos y pedidos; lo importante es no contar dos veces un anticipo.

**No se hace en esta ronda, porque cambia una regla o un estado; lo decide el dueño** (en cada uno va lo que recomiendo):

1. **«Cotizado» en Pedidos y las Cotizaciones de la ronda 7 son dos formas de dar un precio.** Recomendado: los pedidos nacen **Aceptados** y la única forma de cotizar es una cotización (C-n). Cambia los estados del pedido y hay que convertir los pedidos «Cotizado» que existan.
2. **«Poner en producción» pide cuatro cosas** (impresoras, lote del laminador, descontar filamento con rollo elegido, insumos del pedido), y el lote y los insumos ya se capturan al armar el pedido. Recomendado: que el diálogo solo asigne impresoras y muestre lo ya capturado, con el rollo sugerido y «Cambiar».
3. **Descontar el filamento al poner en producción es opcional** y por eso «Marcar listo» tiene dos caminos (con o sin registros de producción). Recomendado: descontarlo siempre.
4. **Una prueba con pieza no pierde y una prueba sin pieza sí** (ronda 7). Recomendado: que toda prueba sea una pérdida real. Cambiaría la ganancia que muestra Reportes.

**Lo que no se junta, y por qué:** Productos y Existencias (Productos no se toca); Ventas y Pedidos (un pedido pasa por estados, una venta ya terminó); Impresoras y Producción (máquinas contra trabajo); Filamentos e Insumos como datos (rollos con número y peso contra unidades), aunque ahora compartan pantalla; Clientes, Reportes y Ajustes. **Tampoco se juntan rollos y gastos:** agregar un rollo es inventario y costo; pagarlo es una salida en Gastos.
