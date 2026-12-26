# 06 · Pantallas y flujos

Esto **no es un diseño nuevo**: es la descripción escrita de lo que ya hace el mockup (`Quick Robot mockup.html`). El mockup es la referencia de comportamiento; si este documento y el mockup difieren, se revisa cuál tiene razón antes de programar.

Para cada pantalla: qué muestra, qué botones tiene, qué hace cada uno (caso de uso del servidor, nombres en `packages/server/src/usecases`) y a dónde lleva.

**Documentos hermanos:** la entrada, salida y errores de cada caso de uso están en `12`; los textos exactos en `13` y en `reference/mockup-textos.md`; qué se ve cuando algo falla, en `15 §5`.

**Convenciones del mockup que se conservan**
- Solo modo claro. Solo tipografía Geist.
- Vocabulario fijo: Total, Costo, Ganancia, Ventas, Saldo, Pagado, Por cobrar, Disponible, Disponibles, Apartadas, Artículos.
- Botones y títulos sin segunda persona ("Registrar venta", no "Registra tu venta"); los mensajes que explican algo siguen la regla de `13 §1`. Los documentos para clientes sí pueden hablar directo.
- Las eliminaciones se pueden **deshacer** (en el producto: restaurar el borrado suave) y avisan con un aviso emergente que trae el botón "Deshacer".

---

## 1. Elementos globales

| Elemento | Qué hace |
|---|---|
| **Barra lateral** | Arriba: la **mascota** con el **nombre y el giro del negocio** (datos de Ajustes; el mockup los traía fijos como “Quick Robot · Impresión 3D”: ya no, el texto sale de Ajustes; la mascota se conserva por decisión de la persona del 2026-11-13, `mejoras/ronda-2.md §2`). Sin nombre ni giro, “Mi negocio” y “Giro del negocio” en gris. Después, **12 entradas** (ronda 9 · fase B): Inicio · *Vender*: Productos, Ventas, Pedidos · *Taller*: **Materiales**, Impresoras, Producción, Existencias · *Negocio*: Clientes, Gastos, Reportes, Ajustes. Materiales junta Filamentos, Insumos y Compras («Por comprar»); lleva la insignia gris que tenía Compras (artículos por comprar) y Pedidos conserva la suya. En pantallas pequeñas se oculta tras un botón de menú |
| **Buscar** (⌘/Ctrl + K) | Paleta de comandos: busca piezas, clientes, pedidos, ventas, filamentos, insumos y acciones; Enter abre el resultado. Un filamento o un insumo abre su cajón en su sección de Materiales; las tres secciones (Filamentos, Insumos, Por comprar) se encuentran también por su nombre |
| **Atajos** (`?`) | Muestra la lista. `g` + letra navega (ir a pantalla); `⌘/Ctrl+Z` deshace; `⇧⌘Z` rehace. Se conservan las letras de siempre: `g f` abre Materiales › Filamentos, `g n` Materiales › Insumos y `g o` Materiales › Por comprar (la lista los llama «Materiales · Filamentos», etc.) |
| **Cajón lateral** | Detalle de un elemento de una lista ancha (filamento, rollo, insumo, pieza de existencias) sin salir de la lista. La lista ocupa todo el ancho y **el cajón entra cerrado**: se abre al elegir una fila (con los datos de esa fila) y se cierra con Esc, con la × o con un clic fuera; nunca queda fijo a un lado (ronda 9 · §2.1) |
| **Materiales** (`/materiales`, ronda 9 · fase B) | Una pantalla con tres secciones bajo un solo encabezado: título «Materiales», la línea «Filamentos, insumos y lo que hay que comprar» y, a la derecha, los botones de la sección. Debajo, el **switch de siempre** (la barra gris con la opción elegida en blanco, como «Piezas · Colecciones» en Productos) con el número de cada sección: **Filamentos** · **Insumos** · **Por comprar**. La sección va en la dirección (`?tab=`) y no se guarda como preferencia; al cambiar de sección no viajan los parámetros de la otra. Cada sección es **la misma pantalla de antes** (§6, §7 y §11), sin cambiar filtros, cifras, cajones, diálogos ni botones |
| **Diálogos** | Formularios cortos de alta/edición y confirmaciones; se cierran con Esc. **Foco al abrir** (ronda 2 · T1): el campo marcado como el útil (`data-autofocus`); si no hay, el primer campo visible que no sea radio, casilla ni fecha. Marcados: “Cantidad impresa” cuando la pieza viene elegida (Registrar impresión), “Costo” del rollo cuando el filamento ya viene elegido, “Cantidad” en Usar o ajustar (insumo) y “Costo de piezas” en Mantenimiento hecho |
| **Selector con búsqueda** (`components/Picker.tsx`, ronda 2 · D1) | Lo usan las filas de filamentos e insumos de la calculadora y las piezas de una colección. Un botón con el valor elegido abre una lista (`role=listbox`) con un campo “Escribir para buscar…” arriba. Teclado: Enter, Espacio o ↓ abren (escribir una letra sobre el botón abre con esa letra buscada); ↑ ↓ Inicio Fin se mueven; Enter o clic eligen; Esc cierra y devuelve el foco al botón; Tab cierra sin elegir. Al elegir, el foco pasa al campo siguiente de la fila (gramos o cantidad). Una fila nueva creada con “Agregar …” nace con la lista abierta y el foco dentro |
| **Aviso emergente** | Confirma lo hecho; si fue una eliminación, trae "Deshacer" (devolver una venta y cancelar un pedido no se deshacen: mueven dinero y existencias, `D32`). Con un cuadro abierto se ve delante de él, arriba, sin tapar sus botones |

*Producto:* "Deshacer/Rehacer" por historial de estados no se porta tal cual. En el producto, toda eliminación es suave (`deleted_at`) y el aviso llama a `restore<Entidad>` (`12`). El rehacer general queda fuera de la primera versión. Las eliminaciones y cancelaciones piden **confirmación en dos toques** (el botón cambia a "Toca de nuevo para eliminar", `13 §7`), no un cuadro de diálogo.

**Direcciones de Materiales y las de antes** (las de antes siguen funcionando y redirigen **con sus parámetros**; un valor inválido se descarta como antes):

| Dirección | Sección | Parámetros |
|---|---|---|
| `/materiales?tab=filamentos` (la de por omisión, también sin `tab`) | Filamentos | `f` = filamento (abre su cajón), `r` = rollo (abre su cajón), `a` = `pesar` o `movimientos` (con `r`) |
| `/materiales?tab=insumos` | Insumos | `i` = insumo (abre su cajón), `compra=1` (con `i`: abre además «Registrar compra»), `cuadrar=historial` (abre el diálogo «Historial de correcciones» de «Cuadrar»; cualquier otro valor se descarta; se puede combinar con `i`) |
| `/materiales?tab=comprar` | Por comprar | — |
| `/filamentos`, `/insumos`, `/compras` | redirigen a la sección de arriba | `?f`, `?r`, `?a` · `?i`, `?compra=1`, `?cuadrar=historial` |
| `/ajustes#set-corrections` (la de «Correcciones», que salió de Ajustes: ronda 9 · fase C) | redirige a `/materiales?tab=insumos&cuadrar=historial` | — |

Los enlaces de Inicio, de «Registrar compra» (Por comprar), del pedido («Agregar rollo de …»), de Gastos («¿Es un insumo?») y de la búsqueda (⌘K) van directo a la dirección nueva. Pruebas: `e2e/ronda9-materials.spec.ts` y `features/materials/materials.test.tsx`.

---

## 2. Inicio

**Muestra:** resumen compacto del taller (el "brief"): cifras clave del periodo, qué se está imprimiendo ahora, y las **atenciones** agrupadas por prioridad, cada una con un botón que lleva al elemento. **Ronda 2:** “Atención” (“Alertas” desde la ronda 3) es la columna principal, las atenciones se agrupan en **Urgente · Esta semana · Para revisar** con chips de filtro, y **se quitó la cuadrícula de rollos de filamento** (`mejoras/ronda-2.md §5`, maqueta `reference/ronda-2/inicio.html`). **Ronda 3** (`mejoras/ronda-3.md §6`, maqueta `reference/ronda-3/inicio.html`): arriba, las ventas de los últimos 30 días en cifra grande (con el cambio contra el periodo anterior y el número de ventas), la franja Ganancia bruta · Gastos · Ganancia neta · Por cobrar y las ventas por semana (gris las ventas, verde la ganancia bruta); abajo, las Alertas y a su lado **En impresión** (avance y tiempo restante por impresora) y **Próximas entregas** (fecha, cliente, pedido y estado; abren el pedido). La frase del resumen, "De cada $100" y "Productos con más ganancia" quedan solo en Reportes. Las atenciones se generan con estas reglas:

- Pedido **aceptado** sin descontar filamento y con faltante → "falta tanto de tal filamento".
- Filamento con rollos y **150 g o menos** disponibles.
- Pedido activo con entrega en **2 días o menos** (o vencido).
- Venta con saldo por cobrar.
- Pieza o colección con precio fijo **por debajo del piso** (margen mínimo). **Ronda 12:** el piso de una pieza sale de su **costo de referencia** (`04`, costo de las existencias): el promedio en Existencias, si no la última placa, si no el de una sola.
- Mantenimiento pendiente ("Próximo" o "Vencido"), hasta 3.
- Insumo agotado o en su mínimo.
- **Ronda 9 · fase F:** insumos que **no cuadran con los pedidos ya hechos** (la misma vista previa de «Recalcular lo gastado»): «N insumos no cuadran con los pedidos ya hechos.», botón **Cuadrar** → Materiales › Insumos con «Recalcular lo gastado» abierto (`?tab=insumos&cuadrar=recalcular`). Va en **Para revisar** y no cambia ninguna otra atención ni su prioridad.
- Sin copia de seguridad descargada, o la última con más de **7 días**.

**Prioridad de cada atención** (`severity`, `core › classifyAttention`): **Urgente** = pedido aceptado con faltante de filamento; pedido activo con entrega vencida, hoy o mañana. **Esta semana** = entrega en 2 días; venta con saldo; filamento con 150 g o menos; insumo agotado o en su mínimo. **Para revisar** = mantenimiento pendiente; precio por debajo del piso; copia de seguridad.

**Cómo se ve la atención:** cada grupo lleva un punto de su color (rojo, ámbar, gris), su título y una nota (“Bloquea una impresión o vence hoy o mañana” · “Conviene resolverlo pronto” · “Sin prisa”). Arriba, chips con contador **Todas · Urgente · Esta semana · Para revisar**; el filtro no se guarda (al volver a Inicio está en “Todas”) y con un grupo elegido no se repite su título. Cada atención: ícono por tipo (filamento, pedido, cobro, mantenimiento, precio, insumo, copia) en el color de su grupo, el texto de siempre con lo importante en negrita y su botón de siempre. Dentro de un grupo se conserva el orden en que llegan. Si un grupo pasa de 5, se muestran 5 y “Ver las N restantes” agrega 50 más en el mismo lugar hasta acabar; abrir un grupo regresa los otros a 5 y la pantalla nunca pinta más de 200 atenciones (si un grupo pasa de ese número, se quedan a la vista las últimas que se abrieron). Sin atenciones: “Todo en orden”.

**Acciones**
| Botón | Caso de uso / efecto | Lleva a |
|---|---|---|
| Nueva pieza | — | Calculadora (pieza nueva) |
| Nuevo pedido | — | Armar venta o pedido (modo pedido) |
| Registrar venta | — | Armar venta o pedido (modo venta) |
| Cada atención | — | La pantalla o el elemento al que se refiere (pedido, impresora, filamento) |

---

## 3. Productos

**Muestra:** dos pestañas con contador, **Piezas** y **Colecciones**; buscador; forma de ver en **Fichas** o **Lista**; en Piezas, filtros **Todas · Técnicas · Con variantes**. Cada pieza muestra precio, costo, ganancia y disponibles en Existencias. **Ronda 2:** las variantes viven **dentro de su pieza original** (una familia): el botón “N variantes” de la ficha despliega un panel debajo de su fila, y en la lista una flecha despliega sus filas. “Piezas N” cuenta familias. Detalle en `mejoras/ronda-2.md §3`; maquetas `productos-fichas.html` y `productos-lista.html`. **Ronda 12 (`mejoras/ronda-12.md §11.3`):** el costo de una pieza es su **costo de referencia** (promedio en Existencias, si no la última placa, si no el de una sola); cuando no es el de una sola, la columna dice debajo «con el costo real» (en las fichas, «Costo real») y la ganancia, la barra y las veces el costo salen de él.

| Botón | Efecto | Lleva a |
|---|---|---|
| Nueva pieza | — | Calculadora |
| Nueva colección | — | Colección (nueva). Pide que existan piezas |
| Fichas / Lista | Preferencia de vista | — |
| Vender (en una pieza con disponibles) | — | Armar venta con esa pieza |
| Variante · Nueva variante · Agregar variante de … (en una pieza) | **Ronda 10 §2.7:** abre el diálogo «Variante de {pieza}» con **¿Qué cambia?** (el switch de siempre): **Solo el filamento** (elegido) · **Más cosas**. *Solo el filamento:* cada filamento de la pieza con «Cambiar filamento» (con uno solo, su lista viene abierta) y su aviso de gramos por densidad; **Nombre de la variante** se llena con los filamentos elegidos («PETG Negro»; escrito a mano ya no se toca); Precio (el de la pieza, por la regla de la pieza: con margen se recalcula con el nuevo costo) · Costo · Ganancia; **Guardar variante** (no se activa hasta cambiar un filamento) crea la variante con `saveProductAsVariant` copiando todo lo demás (impresora, tiempo, insumos, foto, ajustes de impresión) y vuelve a Productos con su panel abierto. Si la familia ya tiene una variante con esos filamentos: «Ya tienes la variante «PETG Negro».» con **Usarla** (abre esa variante) y no se guarda. *Más cosas:* lo de siempre: la calculadora (`/productos/pieza?variante=<id>`) con una **copia** de la original, título “Nueva variante de {pieza}” y el campo **Nombre de la variante** vacío y enfocado (sin etiqueta no se guarda); al Guardar se crea con `saveProductAsVariant` (`parentId` = la original raíz) y se vuelve a Productos con su panel abierto (`?abierta=<id>`) | Diálogo · Calculadora |
| N variantes (en una ficha) · flecha (en la lista) | Despliega o cierra las variantes de la pieza; un solo panel abierto a la vez en Fichas | — |
| Abrir pieza / colección | — | Calculadora / Colección |

### 3.1 Calculadora (pieza)
**Muestra:** formulario de la pieza (nombre, etiquetas, impresora, horas, filamentos con gramos, insumos con cantidad, extras, "piezas por placa", ficha técnica, nota, "llevar existencias"), y a la derecha el **desglose en vivo**: M, L, Q, E, reserva de fallos, **Costo**, **Precio** (sugerido, piso, de lista) y **Ganancia** por canal.

**Ronda 10 · fase C** (`reference/ronda-10/pieza-partes.html`, `mejoras/ronda-10.md §2.1–2.2`): en Impresión, **Tiempo por pieza** (horas y minutos, como antes) · **Preparación** (minutos, una vez por placa) · Piezas por placa, en una fila; con preparación, la línea «La preparación (calentar, calibrar, primera capa) se cuenta una vez por placa; el tiempo por pieza, una vez por cada pieza.». Con **dos o más filamentos** cada fila lleva su **tiempo** (min) antes de los gramos; si todos lo tienen, el tiempo por pieza es su suma, se llena solo y no se edita («Tiempo por pieza = la suma de sus colores (35 min + 12 min). Una pieza sola tarda 8 min + 47 min = 55 min.»), y abajo «**Se puede imprimir en 2 partes, una por color.** Al registrar una placa se elige «Completa» o una de sus partes. Sin el tiempo de cada color, se reparte por gramos.». El costo de lista es el de una pieza sola (preparación + tiempo por pieza); el encabezado del resultado dice «8 min + 47 min»; «Por cantidad» suma la preparación una vez. Se manda `prepMinutes` solo si hay preparación o la pieza la tenía (0 la quita) y `filaments[].minutes` solo en los colores con tiempo escrito: una pieza que no usa nada de esto manda el cuerpo de siempre.

**Ronda 10 · fase D** (`reference/ronda-10/pieza-opciones.html`, `mejoras/ronda-10.md §3.1`): panel **Opciones al vender** después de Insumos («Se eligen al vender o en el pedido; no cambian lo que se imprime»). Cada grupo muestra su nombre, la etiqueta «Obligatoria · una por llavero» (u «Opcional · …»; la palabra es la primera del nombre de la pieza), **Editar grupo** y una tabla Opción · Insumo que se usa · Costo · Precio extra · Hay. **Agregar grupo de opciones** y **Editar grupo** abren un diálogo: nombre, ¿Se tiene que elegir? (Obligatoria | Opcional, el switch de siempre) y un renglón por opción (nombre, insumo de Piezas o «Sin insumo», el costo —el del insumo, o escrito si no tiene— y el precio extra), con **Agregar opción**, **Quitar grupo** y **Listo**; se guarda con la pieza. El resultado muestra el **costo sin opciones** y debajo «Más la correa: de $4.00 a $12.00. Con correa de piel se cobra $140.00.» (con más de un grupo, «las opciones»); la ganancia es la del extremo con menos ganancia con «a $114.17 según la correa» debajo, y Margen y Veces el costo como rangos («82–85%», «5.4–6.7×»). Productos no cambia (su costo es con la opción más barata, como ya lo da el servidor). Se manda `optionGroups` solo si la pieza tiene grupos o los tenía (`[]` los quita): una pieza sin opciones manda el cuerpo de siempre.

**Ronda 11 · fase C** (`reference/ronda-11/pieza-muneco.html`, `pieza-llavero-teclas.html`, `grupo.html`, `existencias.html`; `mejoras/ronda-11.md §2–§3`): la etiqueta del grupo dice cuántas se eligen: «Obligatorio · elige 1», «Opcional · hasta 1», «Obligatorio · elige 3 · se pueden repetir». La columna **Usa** dice «Insumo · Colgante de color», «Producto · Base de muñeco · 1» o «Nada»; **Hay** es lo que hay del insumo o las piezas libres del producto en esa repisa. Un grupo con una opción de producto dice debajo ««Base de muñeco» sigue siendo su propio producto: …». En el diálogo, bajo ¿Hay que elegir? (Obligatorio | Opcional), **¿Cuántas se eligen?** (Una | Varias, el switch de siempre); con Varias, «Cuántas se eligen por llavero» (2 a 20) y la casilla **Se pueden repetir**; debajo «Al vender hay que elegir exactamente 3.» (opcional: «hasta 3»). Cada opción tiene **¿Qué usa?** en una sola lista (Nada · Un insumo · Un producto); con un producto, en lugar del costo van sus **piezas** por opción y debajo sus filamentos con **Cambiar filamento** (el control de la ronda 10) y «Sale de las existencias de Tecla: hay 20. Costo por pieza $1.20. …». El resultado: con varios grupos o varias elecciones, «Más el llavero ($3.00 a $5.00) y 3 teclas ($3.60).»; con una sola opción opcional, «Con base: costo $24.00 y se cobra $100.00.» y bajo la ganancia «con base: $76.00»; con un grupo de una elección, la frase de la ronda 10. La ganancia dice «según el llavero» cuando solo un grupo la cambia. Se manda `pickCount` solo si es más de 1 (y `allowRepeat` solo si es sí), y `kind: 'product'`, `productId`, `filKey` (si cambia) y `units` (si es más de 1) solo en opciones de producto: un grupo de «Una» con insumos manda el cuerpo de siempre. **Existencias:** bajo el nombre de un producto que es opción, «Va como opción en Muñeco».

**Ronda 12 · fase D** (`reference/ronda-12/pieza.html`, `mejoras/ronda-12.md §3`): debajo del desglose (que sigue siendo el de **una sola**) y de lo que agregan las opciones, el bloque **«Costo real · de lo que ya imprimiste»**, solo si la pieza guardada tiene una impresión con su costo real o piezas en Existencias que valen otro costo que el de la pieza (con lo de antes la pantalla queda igual): **En existencias** «{n} piezas · promedio» (si hay), **Última placa** «{fecha} · {n} piezas · {g} y {min} c/u» (la última placa o impresión buena en que entró la pieza completa, de su filamento; si no hay, la última de cualquiera) y **Una sola** «lo de arriba, si se imprime sola» (el costo en vivo del formulario); abajo, «La ganancia y los avisos usan el costo de existencias…». La **ganancia, el margen, las veces el costo, la ganancia por canal, el rango con opciones y el aviso del precio mínimo** usan el costo de referencia (el primero de los tres); cuando no es el de una sola, la ganancia dice «con el costo real ($6.38)» y el aviso «(margen 30% sobre el costo real)». Los **atajos de precio**, «Por cantidad» y «En otra impresora» siguen con el de una sola (no se sugiere el precio con el costo real, `ronda-12.md` fuera de la ronda). Cuando la pieza usa el costo real, el atajo se llama **«Precio mínimo · una sola»** para que no se confunda con el del aviso (ajuste de la ronda 12). Una pieza que nunca se ha impreso, o cuyas piezas valen su costo (las de antes), se ve como siempre.

| Botón | Caso de uso | Lleva a |
|---|---|---|
| Modo (valor / fórmula) | Cambia cómo se fija el precio | — |
| Agregar otro filamento | Crea la fila con su lista de filamentos **ya abierta y el foco dentro** (selector con búsqueda, §1); arriba van los filamentos que ya usa la pieza (o su original, si es variante), después “Los demás”. Al elegir, el foco pasa a los gramos | — |
| Agregar rollo de otro filamento | Si no existe el filamento → "Agregar rollo"; el nuevo queda elegido en la fila vacía (o en una fila nueva) | Diálogo de rollo |
| Agregar insumo | Crea la fila con la lista de insumos abierta y el foco dentro; al elegir, el foco pasa a la cantidad | — |
| Copiar ficha | Copia la ficha técnica como texto | — |
| Quitar foto | Quita la imagen de la ficha | — |
| Cotizar | Diálogo de cotización rápida (cantidad → total y tiempo) | — |
| Vender | — | Armar venta |
| Guardar | `saveProduct` | Productos |
| Guardar como variante nueva | **Ronda 10 §2.7:** abre el mismo diálogo «¿Qué cambia?» de la pieza guardada; **Más cosas** pasa al flujo de “Nueva variante” con lo que hay en el formulario (título, campo de etiqueta vacío y enfocado); Guardar llama `saveProductAsVariant` (copia con `parent_id` = la original raíz y `variant_label`) | Productos con su panel abierto |
| Eliminar | `deleteProduct` (soft) + Deshacer | Productos |
| Cancelar | Descarta cambios | Productos |

*Foco al abrir:* una pieza nueva abre con el foco en su nombre; una variante nueva, en “Nombre de la variante” (ronda 2 · D2).

*Variante:* al editar una variante se ve “Variante de {pieza}” y su campo **Nombre de la variante** en lugar del nombre (el nombre que se muestra es `<original> · <etiqueta>`).

*Cálculo en vivo:* el navegador usa `core` para la vista previa. Al guardar, el servidor recalcula; nunca confía en el costo enviado.

*Costo por gramo (ronda 4):* junto al «Disponible: … · $0.38 por gramo» de cada filamento hay una **i**; al tocarla dice de dónde sale (`04 §1`): «Promedio de las últimas compras con costo: #1 y #8. Los rollos sin costo no cuentan.», el promedio del material, el precio de referencia o «Sin costo de referencia para {filamento}.». Si un filamento de la pieza no tiene ninguna forma de costearse (cuenta a $0), el resultado lo avisa debajo del costo con ese mismo texto.

### 3.2 Colección
Nombre, piezas con cantidad, extras, precio del set (vacío = suma de sueltas), etiquetas, nota. Muestra costo, precio, ganancia, y cuántos **sets se pueden armar hoy** con los disponibles. Una colección nueva abre con el foco en su nombre. Acciones: Agregar pieza (crea la fila con la lista de piezas abierta y el foco dentro, con búsqueda; al elegir, el foco pasa a la cantidad), Guardar (`saveCollection`), Eliminar, Vender, Cancelar.

---

## 4. Ventas

**Muestra:** franja de cifras de los últimos 60 días (Ventas con su número, Ganancia bruta, Comisiones y Saldo por cobrar con el número de ventas que deben; ronda 3) y lista de **5 columnas**: Fecha · Artículos (con cliente, pedido y nota) · Canal (en celular va debajo de los artículos) · Total (con chips Saldo / Devuelta) · Ganancia. Filtro por canal (las cifras siguen el filtro).

| Botón | Caso de uso | Lleva a |
|---|---|---|
| Registrar venta | — | Armar venta |
| Abrir venta | — | Diálogo de la venta |
| Chip “Saldo $X” (botón) | Abre la venta **con el diálogo “Registrar abono” ya abierto** (monto = saldo; `/ventas?v=<id>&abono=1`). Cancelar vuelve al diálogo de la venta; la confirmación con el monto se queda (ronda 2 · D5). “Registrar abono” de la Atención de Inicio usa la misma dirección. Una venta sin saldo o devuelta abre la venta normal | Diálogo del abono |

### 4.1 Diálogo de la venta
Desglose por pieza (con dónde está cada una), cobro (pagos), nota de venta.
| Botón | Caso de uso |
|---|---|
| Registrar abono | `recordSalePayment` |
| Quitar pago | `deleteSalePayment` |
| Nota de venta | Abre el documento (ver §14) |
| Devolver venta | `returnSale` (con o sin regresar a existencias; reembolso y nota) |
| Editar | `updateSale` (fecha, canal, cliente, nota). Sin cliente elegido, el enlace “Nuevo cliente” bajo el selector crea uno y lo deja elegido (como en Armar venta) |
| Eliminar | `deleteSale` + Deshacer (devuelve las piezas a existencias si salieron) |
| Cliente / Pedido | Abre la ficha del cliente / el pedido |

### 4.2 Armar venta o pedido
**Una sola pantalla para ambos.** Se agregan artículos (piezas y sets) con cantidad y precio; muestra **Total, Costo, Ganancia** y avisos de precio bajo el piso. **Ronda 12:** lo que sale de Existencias cuesta el promedio de su repisa (en una venta, todo; en un pedido, lo que toma de la repisa; también las partes de un set y una opción que es producto); una venta de un solo renglón con piezas a otro costo que el suyo dice bajo Costo «promedio de las 21 en existencias». Campos: canal, fecha, cliente, nota; si es pedido: entrega, aceptado o cotización, anticipo; si es venta: "Cobrado ahora" (si es menos que el total se crea un pago parcial).

| Botón | Caso de uso | Lleva a |
|---|---|---|
| Agregar pieza / set | — | — |
| Precio de lista / separar / descuento / piso | Ajustan el precio unitario | — |
| Convertir en pedido | Cambia el modo; lo que hay en existencias se aparta y el resto se imprime | — |
| Nuevo cliente (enlace bajo el selector de cliente, sin cliente elegido) | Abre el diálogo de cliente nuevo; al guardar queda elegido. La opción “＋ Cliente nuevo…” al final del selector se conserva (ronda 2 · D6) | — |
| «Impresión de N piezas» (por artículo de **pedido** con piezas por imprimir; ronda 5) | — | Cerrado dice el tiempo y los gramos calculados con la pieza (× N); **Poner los del laminador** abre la tabla «Con la pieza» / «Del laminador» con horas, minutos y gramos por filamento (vienen llenos con lo calculado) y, por pieza, filamento, luz, máquina, extras e insumos, reserva por fallos y **Costo por pieza** (`core › costWithBatch`). **Cambiar** reabre; **Usar los de la pieza** lo quita. Cambiar la cantidad o las piezas de Existencias lo quita con el aviso `BATCH_DISCARDED`. Un tiempo en cero se marca y se calcula con el de la pieza. El resumen (costo, ganancia, precio mínimo, «Para imprimir») y la barra del celular se recalculan al escribir **Ronda 12 (`mejoras/ronda-12.md §4`, maqueta `pedido-lote.html`):** si la pieza ya tiene una placa registrada, abajo aparece **«Usar lo de la última placa»** con lo que dio («30 oct · 20 piezas · 3 h · 200 g → 9 min y 10 g c/u»; una pieza impresa por partes, «De la última placa de cada parte → …», y si falta una parte no aparece); **Usar** llena el lote con esos números × las piezas por imprimir (core `batchFromLastPlate`), lo abre para corregirlo y la columna dice «De la última placa». Es lo mismo que escribirlo. |
| Insumos del pedido (panel bajo Artículos; solo pedidos; ronda 5) | — | Insumos de uso **Pedidos** con cantidad (decimales), «hay N · quedan M» (si falta: «faltan», sin bloquear), costo entero al pedido; el resumen dice «Incluye insumos del pedido». Se guardan con `createOrder` / `updateOrder` (`supplies`) |
| Cambiar filamento (bajo cada artículo de pieza de un **pedido**; ronda 10 §2.2) | — | Cada filamento de la pieza con «Cambiar filamento» (la lista de Registrar impresión). Elegido otro: «en lugar de PLA Verde», el aviso de los gramos por densidad, el costo y el material de ese filamento; lo que viene de Existencias sale solo de la repisa de ese filamento y lo que falta se imprime en él. Los datos del laminador de ese artículo se quitan (eran para el otro filamento). Se guarda con `filamentOverrides` en el artículo. Si la familia ya tiene una variante con esos filamentos: «Ya tienes la variante «PETG Negro».» con **Usarla**, que pone la variante en el artículo (su filamento, su costo y sus existencias; §2.7) |
| Opciones (bajo el artículo de una pieza con «Opciones al vender», en venta y en pedido; ronda 10 §3.2, `reference/ronda-10/vender-opciones.html`) | — | Un switch por grupo (el de siempre) con lo que hay del insumo de cada opción («Negra · 8», «De piel +$20 · 5»; «Roja · agotada» deshabilitada; un grupo opcional empieza con «Ninguna»). Al elegir, el precio c/u se mueve lo que cambia el precio extra (se puede seguir cambiando a mano) y el costo suma el de la opción. **Otra correa** agrega otra línea de la misma pieza para otra elección («6 · Negra», «4 · De piel»). Bajo las líneas: «Salen de Insumos: 6 Correa negra y 4 Correa de piel.» (en un pedido, «… al terminar el pedido»). Al guardar, un grupo obligatorio sin elegir dice «Falta elegir la correa.» y en una venta un insumo que no alcanza, «Solo hay 3 de «Roja».» (caso O2); el servidor lo vuelve a revisar. Se manda `items[].options` solo en las líneas con opciones: una venta sin opciones manda el cuerpo de siempre. La venta y el pedido muestran bajo el artículo «Correa: Negra». **Ronda 11 · fase D** (`reference/ronda-11/vender-*.html`): una opción que usa un producto dice cuántas piezas libres hay («Con base +$20 · 3»), con el punto de color de su filamento; al vender, con 0 sale «agotada» y no se elige; en un pedido sí (lo que falte se imprime). Un grupo de «Varias» se elige con **−** y **+** por opción («Letra negra hay 20 − 2 +», teclado y nombre accesible «Una más de Letra negra») y «Elige 3 · llevas 2» (en rojo mientras falte); el + se apaga al llegar a N o, sin «Se pueden repetir», en una ya elegida. Bajo las líneas, «Salen de Existencias para las opciones: 7 Base de muñeco.» (pedido: «Para las opciones: 100 Base de muñeco; lo que no hay se imprime.»). Al guardar, «Falta 1 de Teclas: el llavero lleva 3.» (caso L2) y «Solo hay 3 de «Con base».» (caso M2, contando las bases que la venta vende sueltas). En un pedido, el resumen cuenta las piezas de las opciones en lo que se aparta y se imprime. El botón de otra línea dice «Otra línea» en una pieza con opciones de la ronda 11. Se manda un id por opción elegida una vez y `{ optionId, count }` si se eligió más veces: una venta de la ronda 10 manda el cuerpo de siempre. Bajo el artículo: «Teclas: 2 Letra negra, 1 Letra amarilla» |
| ¿Cuál? (bajo el artículo de una **venta** cuando la pieza tiene existencias de más de un filamento; ronda 10 §2.5) | — | El switch de siempre con una opción por filamento («PLA Verde · 3», «PETG Blanco · 2», con su muestra de color). Viene elegido el de la pieza; si no tiene disponibles, el primero que sí. La venta sale de ese filamento y cuesta ese filamento. Desde Existencias (`?fil=`) viene elegido el de la fila. Con un solo filamento no pregunta |
| Guardar venta | `createSale` (descuenta existencias de las piezas con `tracks_stock`) | Ventas |
| Guardar pedido | `createOrder` (+ `acceptOrder` si ya está aceptado; + pago de anticipo) | Pedido |
| Cancelar | — | Ventas / Pedidos |

---

## 5. Pedidos

**Muestra:** franja de resumen (pedidos en curso, por cobrar, entregas próximas, ganancia si se entregan todos) y tres vistas, que se cambian con un selector:

- **Tablero** (la que abre por defecto): cuatro columnas — **Pendientes** (cotizados y aceptados, con su conteo), **En producción**, **Listos para entregar**, **Entregados** (solo los 3 más recientes y el enlace "Ver los N entregados"). Cada tarjeta trae cliente, folio, artículos, dónde está cada pieza (existencias / por imprimir), avance de impresión, fecha de entrega, Total · Saldo o Pagado · Ganancia, y el botón del siguiente paso.
- **Lista**: **5 columnas** — Pedido · Estado · Fecha de entrega · Total · Saldo; filtros **Todos · Pendientes · En producción · Listos · Entregados · Cancelados**, cada uno con su conteo.
- **Calendario**: por mes, con los pedidos en su fecha de entrega; botón "Hoy".

Tras guardar un pedido nuevo se vuelve al Tablero.

| Botón | Lleva a |
|---|---|
| Nuevo pedido | Armar pedido |
| Tablero / Lista / Calendario | Cambia la vista |
| Abrir pedido | Pedido |

### 5.1 Pedido
**Muestra:** encabezado con cliente y siguiente paso; avance (cotizado → aceptado → producción → listo → entregado) o estado Cancelado; tres cifras (Total, Pagado, Saldo) y, plegado, **Costo y ganancia**; y **pestañas**: Piezas · Cobro · Producción (si aplica) · Datos.

| Botón | Caso de uso | Detalle |
|---|---|---|
| Siguiente paso (texto cambia) | `acceptOrder` / `startProduction` / `markOrderReady` / `deliverOrder` | Ver `04 §7`. Poner en producción abre diálogo de impresoras |
| Poner en producción | `startProduction` | Diálogo: asignar impresora por artículo, ver plan y fecha de término, opción de descontar filamento, aviso de faltante. Con «Descontar filamento», por artículo y filamento: lo que necesita con purga, **Empezar con el rollo** (viene el sugerido, `04 §1`) y, bajo el último artículo que usa ese filamento, **el reparto que resulta**: cada rollo con «antes → después», lo que se le toma y si «se termina» o «sigue con este», y «Al terminarse el #4 sigue el #13. PLA Negro: 1,410 g → 465 g.» (`reference/ronda-4/produccion-pedido.html`, caso 1.5c). Solo se mandan los rollos que la persona cambió (`startSpools`). **Ronda 5:** una línea dice qué insumos del pedido se descuentan al marcar listo; cada artículo con piezas por imprimir muestra «Del laminador: … · …» con **Cambiar**, o **Poner los del laminador**; lo que se escribe recalcula el tiempo de la cola, el plan, el material y el reparto por rollos y se manda en `batches`. **Ronda 10 §2.6:** cada artículo de pieza muestra el filamento de cada ranura (el que eligió el pedido, si cambió) con **Cambiar filamento**; elegir otro recalcula el material, los rollos y el faltante, quita los datos del laminador de ese artículo (eran de otro filamento) y manda `assignments[].filamentOverrides` (`[]` = volver al de la pieza); sin cambio, el cuerpo de siempre **Ronda 12:** el lote de cada artículo ofrece también «Usar lo de la última placa» (con los filamentos con que se imprime). |
| Fallos de impresión (ronda 6) | `linkPrintRun` | En «Costo y ganancia», la fila «Fallos de impresión (n)» («$17.07 reales − $0.90 de la reserva») y bajo Ganancia «sin el fallo habría sido»; panel **Fallos de impresión** con cada fallo, «Cambiar de pedido» y «Desligar» mientras el pedido siga abierto. Sin fallos, ni la fila ni el panel |
| Desglose por pieza (ronda 5) | — | Una fila «Insumos del pedido» (costo entero, total $0) si los hay; los artículos con lote dicen «{tiempo} y {gramos} del laminador»; «Costo y ganancia» incluye insumos y nombra los artículos con lote. En Producción, el tiempo y el material son los del lote («Con el tiempo de la pieza serían …») |
| Reasignar impresoras | `reassignPrinters` | Quita de las colas y vuelve a asignar |
| Registrar pago | `recordOrderPayment` | Diálogo con monto máximo = saldo. Está en la pestaña Cobro y, mientras el pedido está activo y tiene saldo, también **bajo la cifra “Saldo”** del encabezado en las demás pestañas (no se repite en Cobro; ronda 2 · D7) |
| Quitar pago | `deleteOrderPayment` | |
| Entregar y cobrar | `deliverOrder` | Diálogo con saldo a cobrar; crea la venta |
| Cambiar filamento (bajo el nombre de un artículo de pieza, en Piezas, con el pedido cotizado o aceptado; ronda 10 §2.2) | `updateOrder` | Diálogo «Filamento de {artículo}»: el filamento de cada ranura con «Cambiar filamento» y su aviso de gramos, y **Precio c/u** editable («Precio de lista: $120.»). Se manda el pedido como está con ese artículo cambiado: el servidor recalcula su costo, quita sus lotes y aparta de la repisa del nuevo filamento. Un artículo en otro filamento dice debajo «PETG Blanco · en lugar de PLA Verde · 51.2 g por pieza» en cualquier estado |
| Editar | `updateOrder` | Abre el armador con el pedido (cotizado o aceptado). En producción o listo, **Editar insumos** abre un diálogo solo con «Insumos del pedido» (ronda 5; `updateOrder` aplica solo `supplies` y nota) |
| Cotización / Nota de venta | Documento (ver §14) | |
| Copiar | Resumen del pedido como texto | |
| Cancelar pedido (pestaña Datos) | `cancelOrder` | Motivo y reembolso; efectos listados en el diálogo |
| Eliminar (pestaña Datos) | `deleteOrder` + Deshacer | |
| Cliente | | Ficha del cliente |

---

## 6. Filamentos

**Ronda 9 · fase B:** es la sección **Filamentos** de Materiales (`/materiales?tab=filamentos`; `/filamentos` redirige con `?f`, `?r` y `?a`). El encabezado es el de Materiales, con «Agregar rollo» a la derecha y el switch debajo; el resto es lo de siempre y el cajón entra cerrado (§1).

**Muestra** (ronda 4, `reference/ronda-4/filamentos.html`): franja de cuatro cifras — **Disponible** (kg), **Valor del inventario** («lo que costó cada rollo», `04 §1` caso 1.4), **Stock bajo o crítico** (filamentos en Stock bajo, Crítico o Agotado) y **Rollos sin costo** («no entran al promedio») — y cada filamento (material + color) como un bloque con su encabezado y **sus rollos abajo**:
- *Encabezado:* color, nombre, «N rollos · marcas», gramos disponibles, **costo por gramo** con tres decimales (`$0.250/g`) y de dónde sale («promedio de #3, #5 y #9», «promedio de PLA», «precio de referencia» o «sin costo de referencia», `04 §1`), y el estado (Sin rollos · Agotado · Crítico · Stock bajo · Nuevo · Normal).
- *Rollo:* número (`#7`, la etiqueta del contenedor), marca, fecha de compra, lo que costó o «Sin costo», barra, «x g de y g», estado del rollo (En uso · Nuevo · Vacío) y su menú **···** (Pesar, Terminar rollo, Editar, Movimientos). Los rollos vacíos se ocultan: «N rollo(s) vacío(s) oculto(s)» los muestra al tocarlo.
- Tocar el **encabezado** abre el cajón del filamento (cifras, todos sus rollos con su número, todos sus movimientos, Registrar movimiento, Agregar rollo de …). Bajo las cifras, **«Densidad del PETG: 1.27 g/cm³ · Cambiar»** (ronda 10 §2.3; un material sin densidad: «Sin densidad del {material}: al cambiar a otro material se usan los mismos gramos.»): **Cambiar** abre «Densidad del {material}» con un campo en g/cm³ (0.5 a 3, dos decimales; vacío = sin densidad) y guarda con `setMaterialDensity`. Es la densidad del material, para todos sus colores. Tocar un **rollo** abre el **cajón del rollo** (ronda 3 · excepción 2: no la columna fija de la maqueta): Quedan · Del rollo · Costo, la nota de qué costo usan las piezas («Para calcular piezas, PLA Gris usa $0.250/g (promedio de #3, #5 y #9)»; un rollo sin costo dice que no entra al promedio), **Pesar en báscula** (peso en la báscula y carrete vacío, propuesto con el último de esa marca; «Quedan» se calcula al escribir: «sin cambio», «ajuste de −18 g» o el rango válido), **Guardar peso**, **Terminar rollo** (con confirmación), **Editar** y sus movimientos con **Registrar movimiento**.

| Botón | Caso de uso |
|---|---|
| Agregar rollo | `addSpool` (ver «Agregar rollo» abajo). Si el material y color ya existen (o el diálogo se abre desde el filamento), la **marca** propone la de su último rollo (el de fecha de compra más reciente) hasta que la persona elige otra; sigue editable (ronda 2 · D3) |
| Editar rollo / Eliminar rollo | `updateSpool` / `deleteSpool` |
| Pesar · Guardar peso | `weighSpool` (`WEIGHT_OUT_OF_RANGE` si el peso no cuadra; la vista previa ya lo avisa) |
| Terminar rollo | `finishSpool` tras confirmar («Lo que queda (x g) se registra como merma y el rollo pasa a Vacío»); no se ofrece en un rollo vacío |
| Movimientos (menú del rollo) | Abre el cajón del rollo en sus movimientos |
| Registrar movimiento (en el cajón) | `recordSpoolMovement` (consumo, fallo, merma, ajuste) con nota |
| Ver filamento / Ver rollo | Abre el cajón |

**Agregar rollo** (`reference/ronda-4/rollo-nuevo.html`): un rollo = una compra; **nunca suma gramos a un rollo que existe**. Campos: Material, Color, Marca (de las listas, «Otro…» agrega uno); Gramos por rollo, **Cantidad** (1–20: crea esa cantidad de rollos iguales con números consecutivos), Fecha; Precio por rollo, **Envío del pedido** (se reparte entre los rollos), Proveedor (propone el del último rollo); el interruptor **Sin costo (regalo o incluido con la impresora)**. Si el filamento ya existe lo dice en verde («PLA Blanco ya existe: el rollo se agrega como uno nuevo, no se suma a los que ya hay.»); si no, «Filamento nuevo: …». Abajo, **Resultado**: los números que se crean («#17 Rollo nuevo de PLA Blanco · Bambu Lab · 1,000 g · $250»), los rollos del filamento con lo que les queda (los sin costo lo dicen) y el **costo para piezas antes → después** con de qué compras sale y qué rollos sin costo no cuentan (vista previa con `core`; el servidor recalcula). El número de la vista previa es `nextSpoolNumber` de `GET /filaments` (cuenta los rollos borrados). Con Sin costo y sin forma de calcular el costo (`04 §1`: sin compras con costo del filamento ni de su material ni precio de referencia) aparece **Precio de referencia por kilo**; si el servidor responde `REFERENCE_COST_REQUIRED`, el campo aparece con el foco. El botón dice el número («Agregar rollo #17», «Agregar 2 rollos») y el aviso lo repite («Rollo #17 agregado a …»). **Editar rollo** usa el mismo diálogo sin Cantidad ni Precio de referencia (el número no cambia).

## 7. Insumos

**Ronda 9 · fase B:** es la sección **Insumos** de Materiales (`/materiales?tab=insumos`; `/insumos` redirige con `?i` y `?compra=1`). El encabezado es el de Materiales, con **«Cuadrar ▾»** y «Nuevo insumo» (el botón principal) a la derecha (ronda 9 · fase C; los botones «Recalcular lo gastado» y «Dividir un insumo» ya no están en el encabezado); la línea de cifras que traía el encabezado se quitó (el valor de cada insumo sigue en su cajón). El cajón entra cerrado (§1).

**Muestra:** lista ancha con columna y filtro **Se usa en** (Piezas · Pedidos), existencia, mínimo, proveedor y estado; nota al pie «Renta, servicios, herramientas que duran y mantenimiento … van en Gastos.». Cajón con movimientos (los ajustes dicen su razón). En la pieza, el selector de insumos solo lista los de uso Piezas (ronda 5).
| Botón | Caso de uso |
|---|---|
| Nuevo insumo | `createSupply` (con "inventario inicial"); campo **Se usa en** (Piezas · Pedidos, ronda 5) |
| Editar / Eliminar | `updateSupply` / `deleteSupply` |
| Registrar compra | `recordSupplyPurchase` |
| Registrar uso / merma | `recordSupplyMovement` |
| Ajustar existencias | `recordSupplyMovement` (`adjustment`, `mode: count`): «Cuántos hay ahora», la diferencia al escribir, **Razón** (obligatoria: se usó sin registrarlo en un pedido · conteo físico · se perdió o se dañó · otra) y nota; con diferencia 0 el botón queda deshabilitado (ronda 5) |

**Cuadrar ▾ (ronda 9 · fase C, `mejoras/ronda-9.md §2.3`, maqueta `reference/ronda-9/materiales-insumos.html`).** Un botón que se abre en un menú (el de un rollo, `.rmenu`: clic abre y cierra, Esc cierra y devuelve el foco al botón sin cerrar el cajón de atrás, un clic fuera cierra, las flechas, Inicio y Fin mueven entre entradas, Tab sale; a 480 px o menos se abre alineado a la izquierda del botón). Cada entrada lleva su título en negrita y una línea de ayuda, en este orden; **nada de lo que hace cada corrección cambia** (`mejoras/ronda-7.md §2.1 a §2.6` y su ajuste): se juntan las puertas, no las reglas, y cada una manda la misma petición de antes.

| Entrada | Lleva a | Caso de uso |
|---|---|---|
| Contar lo que hay | Pregunta qué insumo (lista de todos) y abre «Ajustar existencias» de ese insumo | `recordSupplyMovement` (`adjustment`, `count`) |
| Los pedidos ya hechos gastaron otra cosa | «Recalcular lo gastado»; lleva la etiqueta **«N no cuadran»** solo si N > 0 (N = insumos de la vista previa, la misma del aviso bajo la tabla) | `recalcConsumption` |
| Un paquete traía piezas distintas | Pregunta el insumo (solo los de uso Piezas) y abre «Dividir un insumo» | `splitSupply` |
| Corregir un pedido | Pregunta el pedido («#folio · cliente · estado»; solo los que no están cancelados y tienen una pieza con producto, el más reciente primero) y abre «Corregir lo gastado», que ya pregunta por el artículo; también se abre desde el pedido, como siempre | `correctOrderConsumption` |
| Historial de correcciones (separada por una línea) | Diálogo con la lista y «Deshacer» (la que estaba en Ajustes); es la dirección `?cuadrar=historial` | `undoCorrection` |

Si hay un insumo abierto en el cajón, las preguntas por insumo (la 1.ª y la 3.ª) vienen con él elegido cuando se puede usar. El cajón de cada insumo conserva sus botones «Ajustar existencias» y «Dividir un insumo». «Recalcular lo gastado» y los pasos 2 y 3 de «Dividir» comparten las piezas «Por pedido» (tarjetas por pedido, sección con título y casilla; `features/corrections/ByOrder.tsx`).

---

## 8. Impresoras

**Muestra:** solo las máquinas (ronda 9 · fase D): por impresora, estado (imprimiendo/disponible), horas de uso, mantenimiento (Al día / Próximo / Vencido), **recuperación de la inversión** y costo por hora. **Ya no muestra el trabajo ni la cola:** donde estaban, una línea dice «Su trabajo y su cola están en **Producción**.» y la palabra Producción lleva a `/produccion`.
| Botón | Caso de uso |
|---|---|
| Nueva / Editar impresora | `createPrinter` / `updatePrinter` (nueva trae las 3 tareas base) |
| Producción (enlace de la línea de cada impresora) | Lleva a Producción, donde se termina cada trabajo (`finishQueueEntry`, §9) |
| Nueva tarea / Editar tarea | `createMaintenanceTask` / `updateMaintenanceTask` |
| Hecho (tarea) | `completeMaintenance`: fija `last_hours` a las horas actuales y crea un **gasto** (si lleva costo) |
| Eliminar tarea / impresora | `delete…` |

---

## 9. Producción

**Muestra:** bloque **En impresión** (ronda 9 · fase D: la cola vive solo aquí; ronda 10: el trabajo que se imprime lleva antes de su texto la muestra de color de sus filamentos, los cambiados incluidos; va arriba, a la izquierda de la franja de cifras, como antes) y la lista de **registros**: todo lo que se imprimió (para existencias, pedidos y pruebas), con filtros **Todo · Existencias · Pedidos · Pruebas · Fallidas** (cada uno con su conteo) y totales de piezas, horas, filamento. **Ronda 6:** columna **Pérdida** (solo en las fallidas, el costo real guardado), la cifra Fallidas con «pérdida $X» y, en las fallidas de motivo Pedido sin pedido, «Sin pedido · **Ligar a un pedido**».
| Botón | Caso de uso |
|---|---|
| Terminó este trabajo (por impresora, en «En impresión») | `finishQueueEntry`: saca el trabajo de la cola, empieza el siguiente; **si ya no queda nada del pedido en ninguna impresora, ejecuta `markOrderReady`** (`04 §7`); mismos avisos de siempre |
| Registrar placa (antes «Registrar impresión»; ronda 10 · C) | `logPrintRun` con una pieza (el diálogo de siempre); con varias, `logPlate` (abajo) |
| En partes › Registrar placa · Descartar (ronda 10 · C) | Abre la placa con la parte que falta ya puesta · `discardParts` (parte y cantidad; pérdida con su costo) |
| Abrir registro | Diálogo con detalle (en una fallida: la pérdida, su pedido y «Ligar a un pedido» / «Cambiar de pedido») |
| Ligar a un pedido (ronda 6) | `linkPrintRun`: diálogo con los pedidos abiertos, la reserva por fallos del pedido, los fallos con este y cuánto baja la ganancia; «Desligar» lo deja sin pedido |
| Eliminar registro | `deletePrintRun` (con las condiciones de `04 §8`) |
| Abrir pedido | Pedido |
| Filtros | Cambian la lista |

*Registrar impresión* (`reference/ronda-4/impresion.html`, rondas 6 y 7, **ronda 9 · fase D** `reference/ronda-9/impresion.html`): **dos preguntas** con los segmentados de siempre (`seg wide`, excepción 1; las flechas los recorren) y lo demás aparece cuando hace falta. Es la misma operación (`logPrintRun`) con el mismo cuerpo de siempre para cada combinación (`mejoras/ronda-9.md §2.5`).

- **«¿Qué imprimiste?»** · *Una pieza* · *Otra cosa*. «Otra cosa» es la impresión sin pieza de la ronda 7: Nombre, **Tipo** (Prueba · Desperdicio · Fallo), Impresora · Tiempo real (horas y minutos), el filamento y los gramos (se pueden agregar más filamentos) y la **Pérdida**; siempre es una pérdida.
- Para una pieza, **«¿Para qué?»** · *Existencias* · *Pedido* · *Prueba* (el Motivo de antes) y **«¿Cómo salió?»** · *Bien* · *Falló* (el Resultado de antes). Por omisión Existencias y Bien. *Pedido* es solo para fallos: elegirlo marca «Falló» y deshabilita «Bien» (hoy lo que sale bien de un pedido aparece solo al marcarlo listo). *Prueba* es la prueba de material de siempre (texto, un filamento, gramos, sin pieza del catálogo). Después: Pieza, Cantidad · Impresora · Tiempo real (en **horas y minutos**, como el laminador; viene escrito con la preparación una vez + cantidad × el tiempo de la pieza, `core › runMinutes`) y, **por cada filamento**, sus gramos (editables) con lo que necesita con purga («+ 5% de purga = 6.3 g»).
- **El rollo, en una línea:** «Sale del rollo #4 (el sugerido: el que ya está abierto)» con el botón **Cambiar rollo**, que abre la elección de la ronda 4 (`04 §1`): la lista de **rollos con material** con el **sugerido** marcado («Sugerido · abierto») y «antes → después» de cada uno, la barra del elegido, «se gastan 50 g de la pieza y 2.5 g de purga», lo que falte y de qué rollo sale, y **Repartir entre dos rollos**. Sin tocar nada se manda sin rollos (orden automático = el sugerido primero); al elegir se manda `filaments[].spools`. Abajo, «PLA Gris: 1,740 g → 1,687.5 g. El costo de la pieza no cambia con el rollo: $0.250/g.».
- **Otro filamento (ronda 10 §2.2–§2.3):** bajo el nombre de cada filamento de la pieza, **Cambiar filamento** abre la lista para elegir (el `Picker` de siempre con «Buscar material o color»; primero el de la pieza, marcado «El de la pieza», luego los del mismo material y el resto por nombre; flechas, Enter y Esc). Elegido otro, la fila dice «en lugar de PLA Verde», sus gramos pasan al nuevo material por densidad (aviso «El PETG pesa un poco más que el PLA: 50 g de la pieza son 51.2 g. Si tu laminador dice otra cosa, corrígelo.» o «Mismo material: los mismos 50 g. Solo cambia el costo por gramo.») y el rollo, la purga, el faltante y la pérdida son los del filamento elegido. Se manda `filamentOverrides` (ranura, filamento y gramos de una pieza); sin cambio, el cuerpo de siempre. Lo impreso para existencias entra a la repisa de ese filamento. Solo se ofrecen los filamentos con rollos (y los de la pieza).
- **Variante desde la impresión (ronda 10 §2.7):** con un filamento cambiado, motivo Existencias y «Bien», aparece la casilla **«Guardar también como variante «PETG Negro»»** (sin marcar; «Solo si lo vas a repetir: queda en Productos con su costo y lo impreso entra a sus existencias.»). Marcada se manda `saveAsVariant: { label }`: el servidor crea la variante y lo impreso entra a sus existencias, en la misma transacción; el aviso lo dice («Se guardó la variante «PETG Negro».»). Con motivo Existencias, si la familia ya tiene una variante con esos filamentos no hay casilla: «Ya tienes la variante «PETG Negro».» con **Usarla**, que elige esa pieza (con su filamento, sin «en lugar de»).
- **Lo que hace la impresión** (aviso verde): «Suma 1 pieza a Existencias.» con Existencias y Bien; «Es una prueba: no suma a Existencias ni baja la ganancia.» con Prueba y Bien.
- **Pérdida** y **Se carga a** aparecen **solo cuando la impresión es una pérdida**: una pieza que «Falló» u «Otra cosa» (ronda 6, `reference/ronda-6/impresion-fallo.html`; ronda 7, `reference/ronda-7/impresion-sin-pieza.html`). *Pérdida* es el costo del fallo (filamento con purga, luz y máquina, recalculado con `core › failureCost` al escribir horas o gramos) y el aviso de lo que pasa: «Va al pedido #10: su reserva por fallos ($0.90) cubre los primeros fallos; el resto baja su ganancia ($16.17).» o «Sin pedido: la pérdida de $17.07 resta a la ganancia neta en Reportes hasta que se ligue a un pedido.». *Se carga a* lista **Todavía sin pedido** y los pedidos abiertos (cotizados, aceptados, en producción y listos); con *Pedido* viene elegido el que lleva la pieza. **Elegir un pedido ahí, con Existencias o Prueba, es «Ligar a un pedido»:** se manda lo mismo que «Pedido · Falló» con ese pedido (`reason: order` y `orderId`; una prueba de material que falla y se carga a un pedido se manda como fallo sin pieza de tipo Prueba, la forma que la API admite para eso). Con «Todavía sin pedido» se manda lo de siempre. El servidor recalcula y guarda `loss_cents`.

**Registrar placa (ronda 10 · fase C**, `reference/ronda-10/placa.html`, `impresion.html`, `produccion-partes.html`; `mejoras/ronda-10.md §2.3–2.5`). El botón se llama **Registrar placa** en Producción y Existencias. Con una pieza es el diálogo de arriba (mismo cuerpo, `logPrintRun`) con el botón **Agregar otra pieza a la placa**, que lo convierte en la placa con esa pieza, su cantidad y la impresora ya puestas y un renglón vacío. La placa (`logPlate`, `POST /print-plates`):

- **Impresora · Fecha.**
- **Qué iba en la placa** (Pieza, parte, cantidad y para qué): por renglón la pieza (el selector de siempre), la **parte** («Completa» o «Parte blanca», solo si la pieza tiene dos o más filamentos; el color en femenino cuando es una palabra terminada en -o, con el material si dos partes comparten color), el filamento en gris, la cantidad (pza), **¿Para qué?** (Existencias · Pedido #N de los pedidos abiertos que llevan la pieza · Prueba) y lo calculado («4 × 12 min · 4 g»); con «Algo falló», cuántas **fallaron**. **Agregar pieza** agrega un renglón; × lo quita (queda al menos uno).
- **El filamento de cada renglón (ronda 10 · fase E, §4 y §4.5):** junto a la pieza, el filamento de cada ranura que imprime el renglón (todas, o la de su parte) con **Cambiar filamento** (la lista de siempre, «El de la pieza» primero). Cambiado: «PETG Negro en lugar de PLA Blanco», la nota de los gramos por densidad («… 40 g de la pieza son 41 g …»), lo calculado y el material de la placa con esos gramos, y el rollo de ese filamento. Un renglón para un artículo de pedido que está en otro filamento ya viene en ese filamento (no se manda nada: el servidor toma el del artículo); se puede cambiar ahí mismo. Solo un renglón cuyo filamento se tocó manda `filamentOverrides` (`[]` = el de la pieza a propósito, en un renglón de pedido cuyo artículo está en otro); la placa que no cambia nada manda el cuerpo de siempre. Lo impreso en otro filamento entra a la repisa de ese filamento.
- **Variante desde un renglón (ronda 10 · fase F, §4.6):** un renglón de pieza completa, para Existencias y con el filamento cambiado muestra **«Guardar también como variante «PETG Negro»»** (sin marcar; la misma casilla del diálogo de una pieza). Marcada, «Lo que va a pasar» dice «Hulk · puño · PETG Negro (variante nueva)», se manda `saveAsVariant` en ese renglón, lo impreso entra a las existencias de la variante y el aviso dice «Se guardó la variante «PETG Negro».». Si la familia ya tiene una variante con esos filamentos, en lugar de la casilla: «Ya tienes la variante «PETG Negro».» con **Usarla**, que pone la variante en el renglón (su filamento, sin «en lugar de»). En un renglón de pedido, de prueba o de una parte no aparece.
- **Tiempo y material de la placa:** Preparación (una vez, la mayor de la placa) · Impresión (suma de los renglones) · **Calculado** («5 h 31 min · 106 g»), con `core › splitPlate`, la misma del servidor. **Del laminador** (opcional): horas y minutos. **Gramos usados:** una tarjeta por filamento de la placa, como en Registrar impresión de una pieza, con su campo de gramos ya escrito con lo calculado y editable, y el rollo en una línea con **Cambiar rollo** (se manda el rollo con el que empieza). Si se escribe el tiempo o los gramos, «Cada renglón tardó 6% menos y usó 6% menos filamento.» y cada renglón dice lo que tocó a una pieza («10 × 30 min · 10 g» con 100 g para 10 llaveros de 45 g).
- **¿Cómo salió?** · Todo bien · Algo falló («En cada renglón se escribe cuántas fallaron; cuentan como pérdida con las reglas de siempre.»).
- **Lo que va a pasar** (aviso verde, una línea por renglón): «+5 × Llavero con switch a Existencias.», «5 × Llavero para el pedido #12.», «4 × Mono de nieve, parte negra: falta parte blanca.», «+4 × Mono de nieve completos a Existencias.» (con lo que ya espera en «En partes»), «1 de Mono de nieve falló: pérdida.».
- Al guardar: «Placa registrada.» y, si se juntaron, «Se juntaron 4 piezas completas.». En la lista, un renglón de una parte dice «· Parte de PLA Negro».

**En partes** (arriba de «En impresión», solo si algo espera): «4 × Mono de nieve» (con «· Pedido #12» si es de un pedido) y «Lista: parte blanca (15 dic) · Falta: parte negra» (si una parte tiene menos: «2 de parte negra (15 dic)»), con **Descartar** (diálogo: parte, cantidad, «Las partes descartadas son pérdida con su costo y dejan de esperar.») y **Registrar placa** (la placa con la parte que falta y la cantidad que falta).

*Nota:* las impresiones de pedidos **aparecen solas** al marcar listo un pedido cuyo filamento se descontó al iniciar.

---

## 10. Existencias

**Muestra:** piezas con existencias en **Lista** (por defecto) o **Fichas** (selector, se recuerda): Estado, Disponibles, Apartadas, Total y precio de lista, y sets armables; filtros por estado (Todas · Stock bajo · Apartado · Disponible · Agotado) y buscador. Orden: menos disponibles primero. **Ronda 2:** una pieza con variantes es **una fila o ficha** con sus miembros desplegables y la suma de sus existencias; las fichas ya no dibujan un cuadrito por unidad (un número grande de disponibles y una barra de disponibles contra apartadas). El cajón con movimientos se abre desde la pieza o el miembro que tiene movimientos propios. Detalle en `mejoras/ronda-2.md §4`; maquetas `existencias-lista.html` y `existencias-fichas.html`. La vista se recuerda así: `?vista=fichas|lista` en la dirección y, sin ella, la última elegida en este navegador (`view.stock`); si no hay ninguna, Lista. En Lista, “Disponibles” en el encabezado alterna menos/más disponibles primero; la fila de una familia solo despliega sus variantes (la original primero, “Original”), y cada pieza simple o variante abre el cajón con “›” o tocando la fila. En Fichas, tocar la ficha abre la original (o la primera variante con existencias) y cada línea de variante abre la suya.

**Ronda 12 (costo real de existencias, maqueta `reference/ronda-12/existencias.html`):** una pieza (o variante) cuyas piezas en Existencias valen distinto de su costo (entraron con su costo real) dice bajo el nombre «Costo promedio $6.38 c/u · valor $134.00»; las demás se ven como antes. El cajón dice esa línea siempre bajo «Precio de lista · Costo», y «costo» bajo el valor de lista es el valor de la repisa (piezas × promedio). Sus movimientos traen **Costo c/u** (con lo que entró o salió), **Hay** (las piezas después, según las fechas que se ven: la de arriba es lo que hay hoy) y **Promedio** (el promedio después); la nota del movimiento va bajo su nombre; abajo, «Cada pieza que entra suma su costo real; …».
| Botón | Caso de uso |
|---|---|
| Llevar existencias (en una pieza) | `enableStockTracking` (con conteo inicial) |
| Ajustar | `adjustStock` (conteo real o corrección con nota). Los cuatro motivos (Regalo o muestra · Dañada o defectuosa · Piezas sin registrar · Conteo: total real) se ven como botones segmentados de dos en dos, como “Motivo” de Registrar impresión (un toque; las flechas los recorren); el foco empieza en la cantidad (ronda 2 · D8) |
| Registrar placa (antes «Registrar impresión») | Abre el diálogo de una pieza (suma a existencias); con «Agregar otra pieza a la placa», la placa |
| Fichas / Lista | Preferencia de vista de Existencias (`view.stock`) | — |
| Seleccionar pieza (o un miembro de una familia) | Abre el cajón | — |
| Flecha de una familia | Despliega o cierra sus variantes | — |
| Flecha de una pieza en varios filamentos (ronda 10 §2.5) | Una pieza con existencias de más de un filamento se ve como familia: su fila dice «N filamentos» con la suma y el estado por la regla de familia (caso 10.3); debajo, una fila por filamento con su muestra de color, «El de la pieza» o los filamentos cambiados («PETG Blanco»), sus existencias, apartadas, disponibles y estado, **Vender** (lleva al armador con ese filamento elegido) y su cajón. Una variante en varios filamentos lleva sus filas debajo de la suya. En Fichas, cada filamento es un botón como los de las variantes. Con un solo filamento se ve como siempre | — |
| Cajón de un filamento (ronda 10) | `GET /stock/:id?filKey=` | Bajo el nombre, el filamento; existencias, apartadas, pedidos y movimientos de ese filamento; **Ajustar** («Ajustar existencias · Cocodrilo articulado · PETG Blanco») ajusta solo ese filamento. La dirección lleva `?p=` y `?fil=`. «Llevar existencias de otra pieza» no pregunta el filamento: una pieza sin existencias tiene uno solo | — |
| Vender (en la fila de una pieza simple o de una variante con disponibles; en Fichas, en la ficha de una pieza simple con disponibles) | Lleva a Armar venta con esa pieza, como “Vender” del cajón (ronda 2 · D4). Sin disponibles no aparece: el cajón ofrece “Hacer pedido”. La fila de una familia solo despliega | Armar venta |

---

## 11. Compras

**Ronda 9 · fase B:** es la sección **Por comprar** de Materiales (`/materiales?tab=comprar`; `/compras` redirige). El encabezado es el de Materiales, con «Nuevo proveedor» a la derecha; su número en el switch y en la insignia del menú es el de artículos sugeridos.

**Muestra:** lista calculada de lo que conviene comprar (filamento e insumos), agrupada por proveedor, con cantidad y costo estimado; proveedores con teléfono.
| Botón | Caso de uso |
|---|---|
| Copiar lista | Texto para mandar por mensaje (por proveedor) |
| Registrar compra (en una línea) | De un **insumo**: abre Materiales › Insumos con su cajón y el diálogo de la compra **ya abierto** (`/materiales?tab=insumos&i=<id>&compra=1`); al guardar o cancelar queda el cajón (ronda 2 · D9). De un **filamento**: abre su cajón en Materiales › Filamentos (`/materiales?tab=filamentos&f=<id>`) |
| Nuevo / Editar proveedor | `createSupplier` / `updateSupplier` |
| Eliminar proveedor | `deleteSupplier` |

---

## 12. Clientes

**Lista:** 4 columnas — Cliente · Contacto · Compras · Saldo. Nuevo cliente abre su ficha.
**Ficha del cliente (página):** datos, logo, nota, totales (pedidos, ventas, ingreso, ganancia, por cobrar), historial combinado de pedidos y ventas.
| Botón | Caso de uso |
|---|---|
| Nuevo cliente | `createCustomer` |
| Editar | `updateCustomer` |
| Copiar | Datos como texto |
| Nuevo pedido / Nueva venta | Armador con el cliente ya elegido |
| Eliminar | `deleteCustomer` + Deshacer |
| Quitar logo | Quita el archivo |

---

## 13. Gastos y Reportes

**Gastos (ronda 9 · fase E, `mejoras/ronda-9.md §2.6`, maquetas `reference/ronda-9/gastos.html` y `gasto-nuevo.html`):** es **todo el dinero que sale del negocio**; el subtítulo dice «Todo el dinero que sale del negocio · {rango}» (los 30 días de la franja). Franja de tres cifras de los últimos 30 días: **Salidas del periodo** («todo el dinero que salió») · **Gastos de operación** («se restan de la ganancia · fijos $X al mes») · **Compra de material** («ya va en el costo de cada pieza»); la de ronda 3 (gastos, fijos al mes, ganancia neta) se reemplaza. Tabla con filtro de periodo (Fecha · Concepto con su categoría · Tipo: **Material**, Fijo mensual o Variable · Monto) y total del periodo, que es la suma de las filas que lista (todo lo que salió); a su lado, **Gastos de operación por categoría** del periodo (barras de un color) y, debajo y solo si hay, **Compra de material por categoría** con la línea que explica por qué no se resta otra vez, y el punto de equilibrio (con los gastos de operación). Sin gastos de material todo se ve y dice lo de antes, salvo los rótulos nuevos. Acciones: Nuevo / Editar / Eliminar gasto (`createExpense`, `updateExpense`, `deleteExpense`). Recurrente = se prorratea. **Nuevo gasto (ronda 9 · fase E):** los mismos campos de siempre (Concepto, Categoría, Monto, Fecha, «Hasta», «Se repite cada mes»); al elegir una categoría marcada como compra de material (`catalogs.expenseCategories[].isMaterialPurchase`: «Compra de filamento», «Compra de insumos», «Compra de equipo») aparece el aviso «Compra de material. Cuenta como dinero que salió. No se resta otra vez de la ganancia: el costo del filamento ya va en cada pieza que vendes.»; con cualquier otra, «Se resta de la ganancia del periodo.»; debajo, siempre, «Los rollos se siguen agregando en Materiales para saber el costo por gramo; agregarlos no es un gasto.». El cuerpo que se manda no cambia. Las tres categorías nuevas traen su ejemplo, como Herramientas. **Ronda 5:** el diálogo muestra el ejemplo de la categoría (Herramientas: «se compran una vez y duran»; Mantenimiento y refacciones: «aceite, lubricante, boquillas, refacciones») y, si el concepto se parece al nombre de un insumo (sin mayúsculas ni acentos, uno contiene al otro), el aviso «¿Es un insumo? … Ir a Insumos»; solo avisa, no bloquea.

**Reportes (ronda 6):** panel **Fallos de impresión** (costo real contra reserva cobrada, «Faltó» o «Sobró», lo que resta a la ganancia neta y lo de pedidos; no se dibuja si el periodo no tiene fallos con costo) y la Ganancia neta dice «después de $X de fallos sin pedido». **Reportes:** periodo (7 días, 30 días, 90 días, Todo); cinco cifras (Ventas, Ganancia bruta, **Gastos de operación**, **Ganancia neta** y Margen neto, con el cambio contra el periodo anterior), debajo el bloque **«Dinero que entró y salió»** (ronda 9 · fase E, `mejoras/ronda-9.md §2.6`, `reference/ronda-9/reportes.html`: la misma franja de cifras con **Cobrado** («ventas y abonos cobrados») · **Salidas** («$X de operación · $Y de material») · **Diferencia**, con signo, verde si es cero o más y roja si es negativa, y la línea «No es la ganancia: aquí cuenta lo que compraste de material aunque todavía no lo uses, y solo lo que ya te pagaron.»; siempre se dibuja), ventas por semana (o día o mes; gris las ventas, verde la ganancia bruta, con “Ver como tabla”), distribución de cada $100 vendidos, productos con más ganancia, por canal (tabla con total), clientes, colecciones, impresoras, filamento, estado actual e inversión recuperada (ronda 3). Acciones: cambiar periodo, **Copiar** (resumen como texto; suma la línea «Cobrado · Salidas · Diferencia»), Registrar venta. «De cada $100 vendidos» y la Ganancia neta restan solo los gastos de operación; Inicio (Gastos, Ganancia neta) e Impresoras (inversión recuperada) reciben esa misma cifra del servidor.

---

## 14. Documentos (cotización y nota de venta)

Se arman en la interfaz con los datos del pedido o la venta y los **datos del negocio** de Ajustes (nombre, giro, teléfono, correo, ciudad, vigencia, pie de página). **Nada de eso va escrito en el código.** El encabezado de la hoja muestra el nombre y el giro como texto; el logo con texto de `assets/` no se usa aquí.
| Botón | Efecto |
|---|---|
| Copiar texto | Versión en texto plano |
| Imprimir / PDF | Imprime la hoja (en la app de escritorio y en navegador normal; dentro de visores restringidos puede no estar disponible) |

---

## 15. Ajustes

**Ronda 9 · fase C:** «Correcciones» salió de Ajustes (su panel y su entrada del índice): ahora es «Historial de correcciones» en «Cuadrar ▾» de Materiales › Insumos (§7). `/ajustes#set-corrections` redirige allí.

| Sección | Qué contiene | Caso de uso |
|---|---|---|
| Costos del taller | kWh, fallos, purga, margen mínimo, margen de fórmula y **Compras para el promedio del filamento** (1–10, por omisión 3; ronda 4, `04 §1`: cambia el costo por gramo de los filamentos y el de las piezas al guardar) | `updateSettings` |
| Canales de venta | Lista editable de canales con su comisión | `addChannel` / `removeChannel` |
| Documentos | Datos del negocio que salen en cotizaciones y notas (nombre, giro, teléfono, correo, ciudad, vigencia, pie de página) | `updateSettings` |
| Copia de seguridad | Estado ("Aún no hay una copia descargada" / "Última copia hace N días"), descargar copia (archivo), restaurar desde archivo, lista de **copias automáticas** (una por día, las últimas 7) con "Restaurar", y en escritorio "Mostrar archivo de registro". Aviso fijo: *"Esta copia contiene todos los datos del negocio. Guárdala en un lugar seguro."* (`11 › S3`) | `exportWorkspace` / `importWorkspace` / `createBackup` / `restoreBackup` |
| Exportar a Excel (CSV) | Siete tablas: ventas, pedidos, clientes, piezas y costos, filamentos y rollos, insumos, gastos; descargar o copiar | Solo interfaz (`lib/csv.ts`) |
| Datos de ejemplo (mockup) | "Volver al ejemplo" / "Vaciar" (antes guarda una copia) | En el producto: **Vaciar negocio** con copia previa; la carga de ejemplo es solo de desarrollo |

Los catálogos (materiales, colores con su tono, marcas) **no tienen pantalla propia**: crecen solos cuando se escribe un valor nuevo en un formulario (`catalog_item`).

---

## 16. Mapa de acciones del mockup → casos de uso

Cada acción del mockup (`ACT` en `init.js`) y dónde cae. Las acciones de **navegación o presentación** no tocan el servidor.

| Acción del mockup | Tipo | Caso de uso del producto |
|---|---|---|
| go, nav-toggle, nav-close, dlg-close, drw-close, buscar, atajos, pal-pick, vista, filtro, cat, cat-col, canal-filtro, ped-vista, ped-filtro, ped-tab, prod-filtro, cal-mes, rep-per, fl-sel, ins-sel, ex-sel, fil-ver, tag | presentación | (solo interfaz) |
| nueva-pieza, variante, open-prod, save-prod, save-var, del-prod, cancel-edit, modo, fil-add, fil-del, ins-add, foto-quitar, ficha-copy, set-precio | productos | `saveProduct`, `saveProductAsVariant`, `deleteProduct` |
| nueva-coleccion, open-col, cparte-add, cparte-del, c-precio, save-col, del-col, cancel-col | colecciones | `saveCollection`, `deleteCollection` |
| cotizar | cotización rápida | (solo cálculo) |
| venta-new, ped-new, b-to-ped, b-add, b-del, b-lista, b-sep, b-desc, b-piso, b-save, b-cancel | armador | `createSale`, `createOrder` |
| venta-open, venta-edit, venta-del, venta-abono, vpago-del, venta-devolver | ventas | `updateSale`, `deleteSale`, `recordSalePayment`, `deleteSalePayment`, `returnSale` |
| ped-open, ped-next, ped-asignar, ped-pago, pago-del, ped-edit, ped-copy, ped-del, ped-cancelar, ped-lista, cli-ped | pedidos | `acceptOrder`, `startProduction`, `reassignPrinters`, `markOrderReady`, `deliverOrder`, `recordOrderPayment`, `deleteOrderPayment`, `updateOrder`, `deleteOrder`, `cancelOrder` |
| rollo-new, rollo-edit, rollo-del, mov-new | filamento | `addSpool`, `updateSpool`, `deleteSpool`, `recordSpoolMovement` |
| ins-new, ins-edit, ins-del, ins-compra, ins-uso, ins-ir | insumos | `createSupply`, `updateSupply`, `deleteSupply`, `recordSupplyPurchase`, `recordSupplyMovement` |
| imp-new, imp-edit, imp-del, imp-fin, mant-new, mant-edit, mant-hecho, mant-del | impresoras | `createPrinter`, `updatePrinter`, `deletePrinter`, `finishQueueEntry`, `createMaintenanceTask`, `updateMaintenanceTask`, `completeMaintenance`, `deleteMaintenanceTask` |
| print-new, prod-open, prod-del | producción | `logPrintRun`, `deletePrintRun` |
| ex-on, ex-ajuste | existencias | `enableStockTracking`, `adjustStock` |
| cli-new, cli-edit, cli-edit-b, cli-open, cli-copy, cli-venta, cli-del, cl-logo-quitar | clientes | `createCustomer`, `updateCustomer`, `deleteCustomer`, `removeCustomerLogo` |
| gasto-new, gasto-edit, gasto-del | gastos | `createExpense`, `updateExpense`, `deleteExpense` |
| prov-new, prov-edit, prov-del, compra-copy | compras | `createSupplier`, `updateSupplier`, `deleteSupplier` |
| doc-open, doc-copy, doc-print | documentos | (solo interfaz) |
| canal-add, canal-del, (renombrar o cambiar comisión: evento de cambio del campo, sin acción propia) | ajustes | `addChannel`, `removeChannel`, `updateChannel` |
| bak-dl, auto-rest, restaurar, export, exp-csv, exp-copy, rep-copy | datos / exportar | `exportWorkspace`, `importWorkspace`, `createBackup`, `restoreBackup`; CSV y copiar son de interfaz. "Copiar respaldo como texto" y "Restaurar pegando texto" eran de la maqueta y no pasan al producto |
| undo, redo | historial | `restoreProduct`, `restoreCollection`, `restoreSale`, `restoreOrder`, `restoreCustomer`, `restoreExpense`, `restoreSpool`, `restoreSupply`, `restoreSupplier`, `restorePrinter` (deshacer); rehacer queda fuera |
| demo-reset, demo-clear | datos de ejemplo | `clearWorkspace`; la carga de ejemplo es solo para desarrollo |

---

## 17. Flujos principales de punta a punta

**A. Venta rápida de una pieza en existencias**
Productos → Vender → Armar venta (1 pieza, precio, canal, "Cobrado ahora" = total) → Guardar → `createSale`: crea venta + artículo con foto del momento + pago; movimiento `sale` (−1) en existencias.

**B. Pedido con piezas por imprimir (el flujo largo)**
1. Armar pedido (cliente, entrega, artículos, anticipo) → `createOrder` (estado Cotizado o Aceptado).
2. *Cliente aceptó* → `acceptOrder`: aparta lo planeado de existencias; avisa si faltó.
3. *Poner en producción* → `startProduction`: asigna impresoras, crea la cola, descuenta filamento si se eligió.
4. Las impresoras trabajan; en Producción, *Terminó este trabajo* en cada impresora. Al terminar el último → `markOrderReady`: libera colas, crea registros de producción (si se descontó filamento), aparta piezas.
5. *Entregar y cobrar* → `deliverOrder`: registra el cobro, **crea la venta**, saca las piezas de existencias.

**C. Pedido todo de existencias**
Aceptado → "Marcar listo" directo (no hay nada que imprimir) → Entregar.

**D. Cancelar un pedido**
Pedido → Datos → Cancelar → motivo y reembolso → `cancelOrder`: sale de colas, libera piezas, pago negativo; no cuenta como venta.

**E. Devolver una venta**
Ventas → abrir → Devolver → ¿regresa a existencias? ¿reembolso? → `returnSale`: ingreso 0; si regresa, movimiento `return` (+n) y costo 0; si no, se pierde el costo.

**F. Comprar lo que falta**
Compras muestra la lista calculada → Copiar por proveedor → (compra real) → Filamentos "Agregar rollo" / Insumos "Registrar compra".

**G. Rollos (ronda 4)**
Filamentos → *Agregar rollo* con cantidad 2 (`addSpool`: números consecutivos, envío repartido) → Producción → *Registrar impresión* eligiendo un rollo que no es el sugerido (`logPrintRun` con `spools`) → otra repartida entre dos rollos (el primero se termina) → en el cajón del rollo, *Pesar* (`weighSpool`: ajuste por la diferencia) → *Terminar rollo* (`finishSpool`: merma por lo que queda). En cada paso cuadran los gramos de cada rollo, el disponible del filamento, el valor del inventario (cada rollo a lo que costó) y el costo por gramo para piezas, que no cambia con el rollo elegido. Prueba: `e2e/flow-g-spools.spec.ts`.

**H. Pedido con el tiempo y los gramos del laminador, e insumos del pedido (ronda 5)**
Armar pedido de 25 piezas → en el artículo, «Poner los del laminador» con 6 h 21 min y los gramos → el costo, la ganancia y el precio mínimo bajan al escribir → Crear pedido (`createOrder` con `printBatches`) → Poner en producción corrigiendo el tiempo a 6 h (`startProduction` con `batches`: recalcula costo, cola y plan) → Terminó este trabajo en Producción (`markOrderReady`: registros con 6 h, horas de la impresora y filamento del lote) → Entregar y cobrar (`deliverOrder`: la venta copia el costo con lote) → Reportes. Variante «cola loca»: Insumos › Nuevo insumo con «Se usa en» Pedidos → Registrar compra de 10 por $380 ($38 c/u) → no sale al agregar insumos a una pieza → un frasco en un pedido (`suppliesCostCents` 3,800; baja al marcar listo) → Ajustar existencias 7 → 5 con la razón «Se usó sin registrarlo en un pedido» (`e2e/flow-h-batch-order.spec.ts`).

**I. Fallo de impresión sin pedido, ligado después (ronda 6)**
Producción → *Registrar impresión* con «Pedido» y «Todavía sin pedido» (`logPrintRun` con resultado Falló; el servidor guarda `loss_cents`) → la fila dice «Sin pedido · Ligar a un pedido» y Reportes resta la pérdida a la ganancia neta («después de $X de fallos sin pedido») → se arma el pedido → *Ligar a un pedido* (`linkPrintRun`): la reserva por fallos del pedido cubre primero y solo lo que pase baja su ganancia → el pedido muestra «Fallos de impresión (1)» y su panel, con «Desligar» → al entregar, la venta copia la reserva y el exceso y Reportes compara el costo real contra la reserva cobrada. Prueba: `e2e/flow-i-failures.spec.ts` (el segundo caso entrega el pedido y compara las cifras del panel de Reportes con las del servidor: costo real, reserva cobrada, Faltó/Sobró y ganancia neta).


## 18. Ronda 7 · Corregir sin parches (`mejoras/ronda-7.md §5`, maquetas en `reference/ronda-7/`)

- **Insumos:** «Dividir un insumo» (3 pasos: Partes, Lo ya gastado, Revisar; Siguiente solo si la suma cuadra con lo pagado; se aplica todo junto).
- **Pedido y venta:** «Corregido» con el costo y la ganancia de antes; panel «Insumos gastados» y «Corregir lo gastado» (también en entregados, nunca en cancelados).
- **Producto:** al guardar con otros insumos, aviso de cambio de receta («Solo hacia adelante» o «También corregir lo ya hecho», con fecha).
- **Historial de correcciones** (antes Ajustes › Correcciones; ronda 9 · fase C: es la última entrada de «Cuadrar ▾», §7): historial con «Deshacer» (solo la más reciente que toca lo mismo).
- **Pedidos › Cotizaciones** (`/pedidos/cotizaciones`, `/pedidos/cotizacion`): lista con folio C-n y vigencia; editor con color y horas solo para la cotización, «Comparar colores», texto y hoja para el cliente (sin costo ni ganancia) y «Cliente aceptó» → crea el pedido.
- **Pedidos › Eliminados** (`/pedidos/eliminados`, tercera pestaña junto a Pedidos y Cotizaciones): los pedidos borrados, el más reciente primero, con folio, cliente, artículos, estado, total y el día en que se borraron. «Restaurar» lo devuelve a Pedidos tal como estaba (borrar solo lo oculta: su filamento, horas y costos no se movieron) y avisa «Pedido #n restaurado.». Sin pedidos borrados: «No hay pedidos eliminados.».
- **Cancelar pedido:** qué pasó con el anticipo (devuelto, retenido o en parte) y si lo ya gastado cuenta como pérdida; el efecto en la ganancia se ve al elegir.
- **Registrar impresión › Otra cosa** (antes «Sin pieza»): prueba, desperdicio o fallo, con costo real y pedido o «todavía sin pedido».
- **Reportes:** «Anticipos retenidos» en la ganancia bruta, «Pedidos cancelados, lo ya gastado» entre los fallos.

- **Ajuste de la ronda 7 (`mejoras/ronda-7-ajuste.md §5`):** Insumos › «Recalcular lo gastado» (aviso cuando los pedidos ya hechos no cuadran; diálogo con «Pedidos desde», existencias con casilla por insumo, lista por pedido; «Aplicar a N insumos»; «Todo cuadra» cuando no hay nada); Dividir · 3 Revisar con la casilla «Corregir también el costo de esos pedidos» (apagada por omisión); Correcciones con «Recalcular lo gastado» y «Sin efecto en la ganancia».

**Ronda 11 · fase D · pedido, documentos y Reportes** (`mejoras/ronda-11.md §2`): en la página del pedido, las piezas de las opciones de producto salen como artículos con «Para las opciones de Muñeco» (sin «Cambiar filamento»: su filamento es el de la opción); se apartan, se imprimen y se entregan como cualquiera. Editar el pedido no las muestra como líneas (el servidor las vuelve a armar). La cotización y las notas no las listan y muestran lo elegido bajo la pieza. Reportes, bajo «Productos con más ganancia»: «Usadas en opciones (no cuentan como venta suya): 7 Base de muñeco.» (caso M1).

**Ronda 11 · fase E · «Varios colores» en Registrar placa** (`reference/ronda-11/placa-colores.html`, `mejoras/ronda-11.md §4`): un renglón de pieza completa tiene el switch **Un color · Varios colores**. Con Varios: **Cambia** (qué filamento de la pieza cambia, solo si tiene más de uno; por omisión el último) y una línea por color con su filamento (la lista de «Cambiar filamento»), «el de la pieza» en el suyo, sus **pza** y, si algo falló, cuántas fallaron; **Otro color** agrega una. El renglón muestra la suma («60 pza») y «60 × 14 min · …». Se calcula y se guarda como un renglón por color (`core › colourRows`): el mismo cuerpo, el mismo cálculo y lo mismo en «Lo que va a pasar» («+20 × Tecla en PLA Amarillo a Existencias.») que varios renglones (caso C1: 6 + 60 × 14 = 846 min). Volver a Un color deja la suma en el primer color. Elegir una parte o cambiar de pieza lo quita. `logPlate` no cambia. Con una sola pieza (la forma corta de «Registrar placa») el switch está junto a «Agregar otra pieza a la placa»: **Varios colores** abre los renglones con esa pieza ya en varios colores, el primero en el filamento elegido y con la cantidad escrita (como en `placa-colores.html`, que muestra una sola pieza).
