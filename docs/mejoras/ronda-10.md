# Ronda 10 · Imprimir con otro filamento

Hoy, para imprimir una pieza en otro color o material (el Cocodrilo articulado que está en PLA Verde, impreso en PETG Blanco), hay que **crear una variante** en la calculadora o **cambiar la pieza**. Es mucho trabajo para algo que pasa seguido, y cambiar la pieza descompone su costo para las siguientes veces.

**Decisión del dueño (8 de diciembre de 2026):**

- El filamento se cambia **en el momento de imprimir**, sin crear variante ni tocar la pieza.
- **Las existencias se separan por filamento** (opción A): «Cocodrilo articulado: 5 libres (3 PLA Verde · 2 PETG Blanco)», y al vender o apartar se elige cuál.
- Las variantes siguen existiendo para lo que se repite; crear una de solo otro filamento debe ser **un paso**.

**Principio:** la pieza no cambia. Cambiar el filamento afecta solo a **esa impresión, ese artículo o esa venta**: sus gramos, su rollo, su costo y su ganancia. **Todo lo que ya existe da los mismos números**, porque todo lo guardado hoy está en el filamento de la pieza.

**Material:** este documento y `reference/ronda-10/` (8 pantallas con su `index.html`, `filamento.css`, `filamento.js` y `README.md`). Lee el CSS de `reference/ronda-3/`, `ronda-4/rollos.css`, `ronda-7/correc.css` y `ronda-9/simplificar.css`. Va **después de la ronda 9**.

**Qué manda si hay conflicto:** 1) este documento; 2) las maquetas de `reference/ronda-10/`; 3) `docs/04`, `05`, `06`, `12` y `13`.

---

## 1. Qué cambia, en corto

1. **«Cambiar filamento»** en Registrar impresión, en el artículo de un pedido o de una venta y en «Poner en producción». Muestra el filamento de la pieza en una línea; al cambiarlo dice «en lugar de PLA Verde».
2. **Los gramos se ajustan solos por material** (el PETG pesa un poco más que el PLA) y se pueden corregir.
3. **El costo, el rollo y la ganancia** salen con el filamento que de verdad se usó.
4. **Existencias por filamento:** cada pieza dice cuántas hay de cada filamento, con las mismas filas desplegables que una familia de variantes; al vender o apartar se elige cuál.
5. **Variante en un paso:** «Solo el filamento» en «+ Variante», y una casilla «Guardar también como variante» al registrar la impresión.

## 2. Reglas (`docs/04`)

### 2.1 Lo que no cambia (regla de oro)

Ningún caso numérico de `docs/04` ni número del golden cambia. Todo lo guardado (impresiones, pedidos, ventas, existencias) queda **en el filamento de la pieza**, y con el filamento de la pieza todo se calcula exactamente igual que hoy. La pieza, su costo, su precio, sus variantes y su calculadora no cambian. **Productos y la página de la pieza no se tocan** (salvo el diálogo de «+ Variante», §2.7).

> **Prueba obligatoria:** todos los casos y el golden que ya existen siguen iguales; registrar una impresión, un pedido o una venta **sin cambiar el filamento** manda el mismo cuerpo y guarda lo mismo que hoy.

**Diseño:** no se dibuja nada nuevo que ya exista. La línea de filamento es la de la ronda 9 (Registrar impresión) con la fila de filamento de la pieza (`ronda-3/pieza.html`: muestra, nombre, gramos, costo); la lista para elegir usa esas mismas filas; las existencias por filamento usan las filas de familia de Existencias; las opciones usan el switch `ui-seg` de siempre.

### 2.2 El filamento de una impresión, un artículo o una venta

- Cada **ranura** de filamento de la pieza (una pieza puede llevar varios filamentos) se puede cambiar por **cualquier filamento** del taller (otro color, otro material o los dos). Si no se cambia, es el de la pieza.
- Se guarda **qué filamento se usó en cada ranura y cuántos gramos**. Lo que no se cambió no se guarda aparte (sigue siendo «el de la pieza»).
- El **rollo** que se descuenta es el del filamento elegido, con la misma sugerencia y «Cambiar rollo» de la ronda 4. Si el filamento elegido no tiene suficiente, el aviso de falta de hoy.
- **Cuándo se guarda la elección:** en la impresión, al registrarla; en el artículo de un pedido, al armarlo o después con «Cambiar filamento» mientras no esté entregado; en una venta, al elegir de qué filamento sale (§2.5).

### 2.3 Los gramos por material

- Cada **material** del catálogo tiene una **densidad** (g/cm³). Por omisión: PLA 1.24 · PETG 1.27 · ABS 1.04 · ASA 1.07 · TPU 1.21 · PC 1.20 · Nylon 1.14. Se edita donde se editan los materiales. Un material sin densidad usa los mismos gramos.
- Al cambiar de material: **gramos nuevos = gramos de la pieza × densidad nueva ÷ densidad de la pieza**, redondeado a 0.1 g. Mismo material, otro color: los mismos gramos.
- El aviso: «El PETG pesa un poco más que el PLA: 50 g de la pieza son 51.2 g. Si tu laminador dice otra cosa, corrígelo.» Los gramos se pueden escribir a mano. La purga de la ronda 4 se suma igual que hoy, sobre los gramos nuevos.

> **Caso 10.1** — Cocodrilo articulado, 50 g de PLA Verde. En PETG Blanco → **51.2 g** (50 × 1.27 ÷ 1.24 = 51.21). En PLA Blanco → **50 g**. En un material sin densidad → **50 g**.

### 2.4 El costo y la ganancia

- El costo de la pieza **en ese filamento** usa la misma fórmula de `04` con el material (M) calculado con los gramos y el costo por gramo del filamento elegido; luz, máquina, extras, insumos y la reserva por fallos son los de la pieza.
- La impresión, el artículo o la venta guardan ese costo, como hoy guardan el suyo (`CLAUDE.md` regla 10: lo entregado conserva su costo).
- El **precio** no cambia solo: el artículo de un pedido o venta lleva el precio de la pieza y se puede cambiar como hoy. El diálogo muestra el costo y la ganancia con el filamento elegido.

> **Caso 10.2** — Material del cocodrilo: PLA Verde $0.34/g × 50 g = **$17.00**. PETG Blanco $0.38/g × 51.2 g = **$19.46** (+$2.46). El resto del costo es el de la pieza. (La maqueta usa $28.40 y $30.86 como costo de la pieza; el número exacto sale de la fórmula de `04`.)

### 2.5 Existencias por filamento

- Las existencias de una pieza se cuentan **por combinación de filamentos**: la de la pieza y cada combinación distinta con que se haya impreso. Se crean **solas** al registrar una impresión con otro filamento y desaparecen de la vista cuando quedan en cero sin movimientos recientes (los movimientos se conservan).
- **Existencias** las muestra como una familia: la fila de la pieza con «N filamentos» y la suma; debajo, una fila por filamento con su muestra de color, «el de la pieza» en la suya, y sus existencias, apartadas, disponibles y estado. El estado de la pieza sigue la regla de familia (`04 §5`, caso 5.3). Una pieza con un solo filamento se ve como hoy. El cajón de movimientos se abre desde cada fila de filamento.
- **Apartar** (al aceptar un pedido): un artículo aparta solo de las existencias **de su mismo filamento**. Un artículo sin cambio aparta solo de las del filamento de la pieza (como hoy, porque hoy solo existen esas).
- **Vender de existencias:** si la pieza tiene existencias de más de un filamento, la venta pregunta **«¿Cuál?»** con el switch («PLA Verde · 3 · PETG Blanco · 2»); el costo de la venta es el de ese filamento. Con uno solo, no pregunta.
- **Ajustar existencias** y «Llevar existencias de otra pieza» piden el filamento cuando hay más de uno.
- **Sets armables** cuentan las existencias de la pieza en el filamento que pide el set (el de la pieza, si el set no dice otro).
- Las **variantes** siguen teniendo sus propias existencias, como hoy.

> **Caso 10.3** — Cocodrilo: 3 en PLA Verde (de la pieza) y 2 en PETG Blanco, nada apartado → pieza: 5 existencias, 5 disponibles; PETG Blanco tiene 2 libres → la pieza queda en **«Pocas»** por la regla de familia.
>
> **Caso 10.4** — Vender 1 de PETG Blanco: PETG Blanco 2 → 1; PLA Verde sigue en 3; costo de la venta = el del cocodrilo en PETG Blanco.
>
> **Caso 10.5** — Pedido con «2 × Cocodrilo articulado» en PETG Blanco, aceptado con PETG Blanco 2 libres y PLA Verde 3 libres → aparta **2 de PETG Blanco**; PLA Verde no se toca; no queda nada por imprimir. Si PETG Blanco tuviera 1 libre → aparta 1 y **1 por imprimir en PETG Blanco**.

### 2.6 Poner en producción y lo que se imprime para un pedido

- «Poner en producción» muestra el filamento de cada artículo (el cambiado, si lo tiene) y descuenta de ese filamento.
- Registrar impresión con «¿Para qué? Pedido» toma el filamento del artículo; se puede cambiar ahí mismo.
- La cola de Producción muestra la muestra de color del filamento de cada trabajo.

### 2.7 Variante en un paso

- **«+ Variante»** (Productos y la pieza) abre un diálogo con **«¿Qué cambia?»**: **Solo el filamento** (por omisión) o **Más cosas** (la calculadora de hoy, sin cambios). Con «Solo el filamento»: la línea de filamento con «Cambiar filamento», el **Nombre de la variante** que se llena solo con el filamento («PETG Blanco»; si se escribe a mano, ya no se toca), el precio (el de la pieza), costo y ganancia. «Guardar variante» crea la variante con `saveProductAsVariant`, copiando todo lo demás de la pieza (impresora, tiempo, insumos, foto y ajustes de impresión). No se activa hasta cambiar el filamento.
- En **Registrar impresión**, con el filamento cambiado aparece la casilla **«Guardar también como variante «PETG Blanco»»** (sin marcar). Marcada: crea la variante y **lo impreso entra a las existencias de la variante**, no a las de la pieza en ese filamento.
- **Si ya hay una variante con esos filamentos**, al elegirlos el sistema avisa «Ya tienes la variante «PETG Blanco»» con «Usarla»: lo impreso o vendido va a esa variante. Así no se duplican.
- Las variantes de color que ya existen (por ejemplo, el Dragón articulado Blanco, Negro mate y Silk morado) **no se convierten**: siguen como están.

## 3. Datos (`docs/05`)

| Dónde | Cambio |
|---|---|
| Catálogo de materiales | + `density` (g/cm³, opcional) con los valores por omisión de §2.3 |
| Impresión (`print_run`), artículo de pedido, artículo de venta | + `filament_overrides` (jsonb, nulo = el de la pieza): `[{ slot, filamentId, grams }]` y el costo calculado, como ya guardan el suyo |
| Existencias (movimientos de pieza) | + `fil_key` (texto, `''` = el de la pieza): la combinación de filamentos, ordenada por ranura. Lo libre, apartado y existente se cuenta por pieza y `fil_key` |
| Variantes | Sin cambios de tabla; la variante rápida usa `saveProductAsVariant` |

**Migración:** agrega las columnas con su valor por omisión (`''` y nulo) y las densidades a los materiales que existan con esos nombres. **Ningún movimiento ni número cambia.** Copia de seguridad antes; prueba con `reference/mockup-backup-v7.json`. Exportar e importar incluyen lo nuevo; un respaldo viejo entra con todo en el filamento de la pieza.

## 4. Operaciones (`docs/12`)

- `logPrintRun`, crear y editar artículos de pedido y venta, `startProduction` y aceptar pedido aceptan `filamentOverrides` (opcional). El servidor valida que cada filamento sea del taller y calcula gramos y costo con `core`; nunca usa lo que manda el cliente para el costo.
- Existencias, apartar, vender, ajustar y llevar existencias reciben y devuelven `filKey` y, para mostrar, los filamentos de cada `filKey`.
- `logPrintRun` acepta `saveAsVariant: { label }`: crea la variante y registra lo impreso en ella, todo en una sola transacción.
- Nuevo: `findVariantByFilaments(productId, overrides)` para el aviso «Ya tienes la variante».

## 5. Pantallas (`docs/06`)

| Pantalla | Maqueta | Qué trae |
|---|---|---|
| Índice | `index.html` | Antes y ahora |
| Registrar impresión | `impresion.html` | La línea de filamento con «Cambiar filamento»; la lista para elegir; gramos, aviso por material, rollo, costo y ganancia; la casilla «Guardar también como variante» |
| Pedido | `pedido.html` | El artículo «2 × Cocodrilo articulado» con «PETG Blanco · en lugar de PLA Verde · 51.2 g por pieza» y «Cambiar filamento»; costo y ganancia del pedido con ese filamento |
| Filamento de un artículo | `pedido-filamento.html` | El mismo control para un artículo, con su precio editable |
| Existencias | `existencias.html` | El cocodrilo con sus dos filas de filamento |
| Vender de existencias | `vender.html` | «¿Cuál?» con el switch y la muestra de color |
| Variante rápida | `variante.html` | «Solo el filamento · Más cosas» |
| Productos | `productos.html` | Igual que hoy (solo para abrir el diálogo) |

**Textos** (van en `es.ts` y en `13`): «Cambiar filamento» · «en lugar de {filamento}» · «El de la pieza» · «Buscar material o color» · «El {material} pesa un poco más / menos que el {material}: {g} de la pieza son {g}. Si tu laminador dice otra cosa, corrígelo.» · «Mismo material: los mismos {g}. Solo cambia el costo por gramo.» · «{n} filamentos» · «¿Cuál?» · «Hay de dos filamentos» · «Guardar también como variante «{filamento}»» · «Solo si lo vas a repetir…» · «¿Qué cambia?» · «Solo el filamento» · «Más cosas» · «Ya tienes la variante «{etiqueta}»» · «Usarla» y los de las maquetas.

## 6. Cómo se trabaja: medir, construir, medir

Igual que la ronda 9 (`ronda-9.md §6`): cada fase **mide antes, construye, mide después y compara**; toda diferencia tiene que ser una que la fase pidió, y no se avanza con una medida en rojo. Medidas en `docs/mejoras/medidas-ronda10/<fase>-antes.json` y `-despues.json`, con sus capturas; informe por fase en `docs/mejoras/informe-ronda10-<fase>.md`.

**Qué se mide en cada fase:** pruebas completas y e2e; los casos de `04` y el golden; los números de pantalla con el seed y con `mockup-backup-v7.json` (costo de cada pieza, existencias y su valor, apartadas, Reportes, ganancia de pedidos y ventas); los **cuerpos** de registrar impresión, armar pedido, aceptar, poner en producción, vender y ajustar **sin cambiar el filamento** (deben ser iguales a antes); clics contra `e2e/clicks/budget.ts`; capturas de todas las pantallas en 1440, 820 y 390 (**Productos y la página de la pieza idénticas**); accesibilidad; tamaño del build.

| Fase | Qué se construye | Qué tiene que mostrar la medida después |
|---|---|---|
| **0 · Línea base** | Nada: medir y escribir las pruebas que falten para medir | Todo guardado y en verde |
| **A · Reglas** | En `core`: densidad y gramos (10.1), costo con otro filamento (10.2), existencias por `filKey` con la regla de familia (10.3), vender y apartar por filamento (10.4, 10.5). Primero las pruebas | Casos nuevos en verde; todos los demás iguales |
| **B · Datos y operaciones** | Migración, columnas, operaciones de §4 y exportar e importar | Con el seed y el respaldo v7, **todos los números iguales**; los cuerpos sin cambio de filamento, iguales |
| **C · Imprimir** | La línea de filamento y la lista en Registrar impresión y Poner en producción; rollo y aviso de falta; la muestra en la cola | Registrar una impresión en PETG Blanco descuenta del rollo de PETG Blanco y crea su fila en Existencias; sin cambio, todo igual |
| **D · Pedidos, ventas y existencias** | «Cambiar filamento» en el artículo; Existencias por filamento; «¿Cuál?» al vender; ajustar y llevar existencias con filamento | Casos 10.3–10.5 en la interfaz; pedidos y ventas sin cambio, iguales |
| **E · Variantes** | «+ Variante» con «Solo el filamento»; la casilla al registrar; el aviso «Ya tienes la variante» | Una variante de solo filamento en un paso; los clics para crearla bajan contra hoy |
| **F · Cierre** | Textos, documentos de §8, revisión | Tabla final línea base → resultado en `informe-ronda10-f.md` |

## 7. Pruebas obligatorias

- Casos 10.1 a 10.5 en `core`; todos los que ya existen y el golden, sin cambiar ni uno.
- Sin cambiar el filamento, cada operación manda y guarda lo mismo que hoy.
- Una impresión en otro filamento descuenta del rollo de ese filamento y nunca del de la pieza.
- Apartar no toma piezas de otro filamento; vender pregunta cuál cuando hay más de uno.
- La casilla «Guardar también como variante» crea la variante y lo impreso entra a sus existencias, en una transacción (si falla, no queda nada a medias).
- Elegir filamentos que ya tiene una variante muestra «Ya tienes la variante».
- La migración con `mockup-backup-v7.json`: ninguna fila cambia de número; exportar e importar conservan `filKey` y los filamentos cambiados.
- Accesibilidad: la lista para elegir filamento con flechas, Enter y Esc; el switch «¿Cuál?».

## 8. Documentos que se actualizan

`04` (filamento de una impresión, gramos por densidad, costo, existencias por filamento, apartar y vender, con los casos 10.1–10.5) · `05` · `06` (Registrar impresión, Poner en producción, Pedido, Venta, Existencias, Productos › Variante) · `12` · `13` · `CLAUDE.md` (línea de rondas) · `decisiones.md` · `progreso.md` · `prompts.md` y `README` (`docs/` y `reference/`).

## 9. La web

Sin cambios.

## 10. Qué revisar al terminar y lo marcado para revisión

**Al terminar:** registrar una impresión del cocodrilo en PETG Blanco y ver que descuenta del rollo de PETG y que Existencias lo muestra aparte; venderlo eligiendo «PETG Blanco»; armar un pedido con un artículo en otro filamento y aceptarlo; crear una variante con «Solo el filamento»; ver que Productos y la pieza se ven igual.

**Marcado para revisión (decide Code con lo más simple y lo anota en `decisiones.md`):**

1. Cuándo deja de verse una fila de filamento en cero (la maqueta propone: en cero y sin movimientos en 30 días).
2. Las densidades por omisión de materiales que el taller haya nombrado distinto («PLA+», «PLA Silk»): se toman como PLA si empiezan con «PLA».
3. El orden de la lista para elegir filamento: primero el de la pieza, luego los del mismo material, luego el resto por nombre.
4. Si una pieza con existencias en varios filamentos se elimina, se bloquea como hoy cuando tiene existencias.

**Fuera de esta ronda:** convertir las variantes de color que ya existen en filas de filamento; ajustes de impresión (temperaturas) por material; precio distinto por filamento guardado en la pieza.
