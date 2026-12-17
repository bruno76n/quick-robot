# Ronda 10 · Producir y vender con más flexibilidad

Cuatro cambios que el dueño pidió el 8 y el 16 de diciembre de 2026, para que el sistema sirva a cualquier taller (no solo a este) sin tener que inventar variantes ni hacer cuentas a mano:

1. **Registrar placas, con preparación y piezas en partes.** Hoy se registra una pieza a la vez, y para saber cuánto tardó cada una hay que separar el archivo del laminador. Las piezas de varios colores se imprimen en placas distintas (lo blanco con otras cosas blancas toda la noche, lo negro con otras negras) y no hay cómo registrarlo. Y al imprimir varias, el tiempo de la pieza se multiplica completo aunque la impresora calibre una sola vez.
2. **Opciones al vender.** Un llavero con switch se vende en un puesto con la correa que elija el cliente: se imprimen 10, pero no se sabe cuántos de cada correa hasta la venta, y cada correa cuesta distinto.
3. **Imprimir con otro filamento** sin crear variante (el Cocodrilo articulado de PLA Verde impreso en PETG Blanco), con **existencias separadas por filamento**.
4. **Variante en un paso** cuando sí se va a repetir.

**Decisiones del dueño:**

- La **preparación va en cada pieza** (no en la impresora). En una placa se cuenta **una sola vez**: la mayor de lo que lleva.
- **Una pieza de varios colores es un solo producto.** Sus partes salen solas de sus filamentos; no se crean productos ni variantes por color. Las partes se combinan con cualquier otra pieza del mismo color en una placa.
- El tiempo de una placa se calcula **igual que el laminador**: preparación una vez + la suma de cada pieza × su cantidad. Si se escribe el total real del laminador, todo se ajusta en proporción.
- Los **gramos por pieza no se pueden predecir mejor**: se quedan como están en la pieza, y se corrigen con los del laminador si se escriben.
- Las opciones (la correa) **no se deciden al producir ni separan existencias**: se eligen al vender, y descuentan su insumo.
- Las existencias **sí se separan por filamento** (opción A).

**Principio:** **todo lo que ya existe da los mismos números.** Las piezas que hoy existen quedan con preparación 0, sin tiempo por color, sin opciones y en el filamento de la pieza; con eso cada cálculo es el de hoy. **El diseño no cambia:** todo usa los componentes de siempre (paneles, filas de filamento, el switch `ui-seg`, filas de familia, diálogos); Productos no cambia y la página de la pieza solo suma campos con esos mismos componentes.

**Material:** este documento y `reference/ronda-10/` (13 pantallas con su `index.html`, `filamento.css`, `filamento.js` y `README.md`). Lee el CSS de `reference/ronda-3/`, `ronda-4/rollos.css`, `ronda-7/correc.css` y `ronda-9/simplificar.css`. Va **después de la ronda 9**.

**Qué manda si hay conflicto:** 1) este documento; 2) las maquetas de `reference/ronda-10/`; 3) `docs/04`, `05`, `06`, `12` y `13`.

---

## 1. Regla de oro

Ningún caso numérico de `docs/04` ni número del golden cambia. Registrar una placa de una sola pieza, una venta sin opciones o un pedido sin cambiar el filamento manda el mismo cuerpo y guarda lo mismo que hoy. Productos no cambia; la página de la pieza solo suma «Preparación», el tiempo de cada color y «Opciones al vender».

> **Prueba obligatoria:** todos los casos y el golden que ya existen siguen iguales; los datos que existen (seed y `reference/mockup-backup-v7.json`) dan los mismos números en todas las pantallas después de migrar.

## 2. Placas, preparación y partes

### 2.1 Preparación y tiempo por pieza

- La pieza guarda **Preparación** (minutos, entero ≥ 0, por omisión 0) y **Tiempo por pieza** (lo que hoy es su tiempo). La migración pone preparación 0 y deja el tiempo como está.
- **Una pieza sola** tarda preparación + tiempo por pieza. Ese es el tiempo de su costo de lista (el de la página de la pieza y de Productos).
- **N piezas de lo mismo** tardan preparación + N × tiempo por pieza. Lo usan el armado del pedido, «Poner en producción», la cola y la placa. El «lote» de la ronda 5 (escribir el tiempo y los gramos del laminador) sigue igual y, si se escribe, manda.

> **Caso P1** — Tacita llavero: preparación 8 min, 43 min por pieza. Una sola: 51 min. 25 en un pedido: 8 + 25 × 43 = **1,083 min (18 h 3 min)**, 43.32 min por pieza (antes 25 × 51 = 1,275 min). Una pieza con preparación 0 da lo mismo que hoy.

### 2.2 El tiempo de cada color y las partes

- En la lista de filamentos de la pieza, cada filamento puede llevar su **tiempo** (minutos), además de sus gramos: lo que da el laminador para ese color. Es opcional.
- Si todos los colores tienen tiempo, el **tiempo por pieza es la suma** (el campo se llena solo y no se edita). Si no, el tiempo por pieza se escribe y el de cada color se reparte **por gramos**.
- **Una pieza con dos o más filamentos se puede imprimir en partes**, una por filamento: «Parte blanca», «Parte negra». Las partes no son productos: solo existen al registrar una placa y en «En partes». En Productos, Existencias, Ventas y Pedidos la pieza es una sola.
- La preparación es de la pieza, la misma para cualquiera de sus partes.

> **Caso P5** — Mono de nieve: blanco 22 g y 35 min, negro 4 g y 12 min, preparación 8 → tiempo por pieza 47 min; una pieza sola 55 min. Si no tuviera los tiempos por color y el tiempo por pieza fuera 47: blanca 47 × 22 ÷ 26 = **39.8 min**, negra **7.2 min**.

### 2.3 Registrar placa

«Registrar impresión» pasa a llamarse **«Registrar placa»** (Producción, Existencias, el pedido y las atenciones que hoy lo abren). Una placa con un solo renglón se ve y se guarda como la impresión de hoy (`impresion.html`).

- **Arriba:** impresora y fecha.
- **Renglones** (con «Agregar pieza»): pieza; **parte** («Completa» o una de sus partes, solo si tiene varios filamentos); cantidad; **¿para qué?** (Existencias · Pedido · Prueba, como en la ronda 9, por renglón); el filamento de la parte con «Cambiar» (§4); y en gris lo calculado del renglón («4 × 12 min · 16 g»).
- **Tiempo y material de la placa:** Preparación (una vez: **la mayor** de las piezas con cantidad > 0) · Impresión (suma de cantidad × tiempo de cada renglón) · **Calculado**.
- **Del laminador (opcional):** horas, minutos y gramos (un campo de gramos por filamento de la placa). Si se escriben, todo se ajusta en proporción (§2.4) y una línea dice cuánto («cada renglón tardó 7 % menos y usó 6 % menos filamento»).
- **Rollos:** uno por filamento de la placa, el sugerido con «Cambiar rollo» (ronda 4).
- **¿Cómo salió?:** «Todo bien» o «Algo falló»; con «Algo falló» cada renglón muestra «fallaron», y esas piezas son pérdida con las reglas de la ronda 6 (su costo sale del reparto de §2.4).
- **Lo que va a pasar:** una línea por renglón («+1 servilletero a Existencias», «5 llaveros para el pedido #12», «+4 monos de nieve completos a Existencias», «3 cocodrilos en partes: faltan blanco y rojo»).

### 2.4 El reparto de una placa

Para cada renglón *i* con cantidad *qᵢ* y tiempo por pieza (o de su parte) *tᵢ*:

```
esperadoᵢ   = qᵢ × tᵢ
prep        = la mayor preparación de las piezas con qᵢ > 0
impresión   = Σ esperadoᵢ
calculado   = prep + impresión
k           = 1, o si se escribió el real R:  (R − prep) ÷ impresión   (si R ≤ prep:  k = R ÷ calculado y prep × k)
minutosᵢ    = esperadoᵢ × k + prep × esperadoᵢ ÷ impresión
gramosᵢ     = qᵢ × gᵢ × (real del filamento ÷ calculado del filamento, si se escribió)
```

Cada pieza del renglón tiene minutosᵢ ÷ qᵢ y gramosᵢ ÷ qᵢ, con la fórmula de costo de `04 §2` (purga, luz, máquina, extras, insumos, reserva). El costo se guarda en el registro del renglón, como hoy.

> **Caso P2** — Placa negra en la Bambu Lab P1S: 4 × Mono de nieve (parte negra: 12 min, 4 g, prep 8), 5 × Llavero con switch (25 min, 9 g, prep 6), 1 × Servilletero con logo (150 min, 45 g, prep 0). Impresión 48 + 125 + 150 = **323 min**; prep **8**; calculado **331 min (5 h 31 min) · 106 g**. Cada mono (parte negra): 12 + 8 × 48 ÷ 323 ÷ 4 = **12.30 min**; cada llavero **25.62 min**; el servilletero **153.72 min**.
>
> **Caso P3** — La misma placa con el laminador en 5 h 10 min (310) y 100 g: k = 302 ÷ 323 = 0.935; cada mono **11.52 min** y 4 × 100 ÷ 106 = **3.77 g**.

### 2.5 Piezas en partes

- Un renglón de una parte no suma piezas: suma **partes impresas**, con su costo, al destino del renglón (Existencias o el pedido).
- Cuando, para un mismo destino, ya hay de **todas** las partes, se juntan: **las piezas completas = el mínimo** de lo impreso de cada parte. Entran a Existencias (o cuentan como impresas en el pedido) con **el costo sumado de sus partes** (las más viejas primero). Lo que sobra de una parte se queda esperando.
- **Producción › En partes** lista lo que espera: «4 × Mono de nieve · Lista: parte blanca (15 dic) · Falta: parte negra», con «Registrar placa», que abre la placa con ese renglón ya puesto.
- Una parte que falla es pérdida y no suma. Las partes que esperan se pueden descartar (pérdida) desde «En partes».
- Con filamento cambiado (§4), cada parte puede ir en otro filamento; la pieza completa entra a las existencias de su combinación.

> **Caso P4** — 4 partes blancas del mono (15 dic) + la placa negra del caso P2 (4 partes negras) → **4 monos completos a Existencias**, cada uno con el costo de su parte blanca + el de su parte negra. Con 6 blancas y 4 negras: 4 completos y **2 blancas esperando**.

## 3. Opciones al vender

### 3.1 En la pieza

- Panel **«Opciones al vender»**: grupos (Correa, Grabado, Empaque…). Cada grupo: nombre, **obligatorio u opcional**, y **una opción por pieza**.
- Cada opción: nombre, color de muestra (opcional), **el insumo que se usa** (opcional, de Insumos con «Se usa en: Piezas»), su **costo** (el del insumo, o escrito si no lleva insumo) y su **precio extra** (+$0 o más).
- La página de la pieza muestra el costo y la ganancia **sin opciones** y abajo «Más la correa: de $4.00 a $12.00»; la ganancia como «$102.17 a $114.17 según la correa». Productos muestra el costo y la ganancia con la opción más barata (lo de siempre, en una pieza sin opciones).
- Las opciones **no cambian lo que se imprime ni las existencias**: hay 10 llaveros, y las correas están en Insumos.

### 3.2 Al vender y en pedidos

- Al vender una pieza con opciones (de existencias o en el armado de una venta), cada **línea** lleva su elección y su cantidad («6 · Negra», «4 · De piel»), con **«Otra correa»** para agregar líneas. Las opciones son el switch de siempre, grande para usarse en el puesto, con lo que hay de cada una.
- Precio de la línea = precio de la pieza + extras de sus opciones (se puede cambiar como hoy). Costo de la línea = costo de la pieza + costo de sus opciones. Se guardan en la venta (regla 10).
- **Se descuenta:** la pieza de Existencias (como hoy) y el insumo de cada opción **al registrar la venta**. En un pedido, la opción va en el artículo; el insumo se descuenta **al marcar el pedido listo**, como los insumos de la pieza.
- Una opción cuyo insumo no alcanza sale «agotada» y no se puede elegir; un grupo obligatorio sin opción elegida no deja guardar.
- Reportes, Inicio y la ganancia del pedido usan el costo guardado.

> **Caso O1** — Llavero con switch: costo $13.83, precio $120. Correa negra $4 (+$0), de piel $12 (+$20). Vender 6 negras y 4 de piel: total **$1,280.00**, costo 10 × 13.83 + 6 × 4 + 4 × 12 = **$210.30**, ganancia **$1,069.70**. Existencias del llavero 10 → 0; correas negras 8 → 2; de piel 5 → 1.
>
> **Caso O2** — Hay 3 correas rojas: una línea de 4 rojas no se puede guardar («Solo hay 3 correas rojas»).

## 4. Imprimir con otro filamento

La pieza no cambia: cambiar el filamento afecta solo a **esa placa (o renglón), ese artículo o esa venta**: sus gramos, su rollo, su costo y su ganancia. En la placa, cada renglón tiene «Cambiar» junto a su filamento; con un solo renglón se ve como en `impresion.html`.

### 4.1 El filamento de una impresión, un artículo o una venta

- Cada **ranura** de filamento de la pieza (una pieza puede llevar varios filamentos) se puede cambiar por **cualquier filamento** del taller (otro color, otro material o los dos). Si no se cambia, es el de la pieza.
- Se guarda **qué filamento se usó en cada ranura y cuántos gramos**. Lo que no se cambió no se guarda aparte (sigue siendo «el de la pieza»).
- El **rollo** que se descuenta es el del filamento elegido, con la misma sugerencia y «Cambiar rollo» de la ronda 4. Si el filamento elegido no tiene suficiente, el aviso de falta de hoy.
- **Cuándo se guarda la elección:** en la impresión, al registrarla; en el artículo de un pedido, al armarlo o después con «Cambiar filamento» mientras no esté entregado; en una venta, al elegir de qué filamento sale (§4.4).

### 4.2 Los gramos por material

- Cada **material** del catálogo tiene una **densidad** (g/cm³). Por omisión: PLA 1.24 · PETG 1.27 · ABS 1.04 · ASA 1.07 · TPU 1.21 · PC 1.20 · Nylon 1.14. Se edita donde se editan los materiales. Un material sin densidad usa los mismos gramos.
- Al cambiar de material: **gramos nuevos = gramos de la pieza × densidad nueva ÷ densidad de la pieza**, redondeado a 0.1 g. Mismo material, otro color: los mismos gramos.
- El aviso: «El PETG pesa un poco más que el PLA: 50 g de la pieza son 51.2 g. Si tu laminador dice otra cosa, corrígelo.» Los gramos se pueden escribir a mano. La purga de la ronda 4 se suma igual que hoy, sobre los gramos nuevos.

> **Caso F1** — Cocodrilo articulado, 50 g de PLA Verde. En PETG Blanco → **51.2 g** (50 × 1.27 ÷ 1.24 = 51.21). En PLA Blanco → **50 g**. En un material sin densidad → **50 g**.

### 4.3 El costo y la ganancia

- El costo de la pieza **en ese filamento** usa la misma fórmula de `04` con el material (M) calculado con los gramos y el costo por gramo del filamento elegido; luz, máquina, extras, insumos y la reserva por fallos son los de la pieza.
- La impresión, el artículo o la venta guardan ese costo, como hoy guardan el suyo (`CLAUDE.md` regla 10: lo entregado conserva su costo).
- El **precio** no cambia solo: el artículo de un pedido o venta lleva el precio de la pieza y se puede cambiar como hoy. El diálogo muestra el costo y la ganancia con el filamento elegido.

> **Caso F2** — Material del cocodrilo: PLA Verde $0.34/g × 50 g = **$17.00**. PETG Blanco $0.38/g × 51.2 g = **$19.46** (+$2.46). El resto del costo es el de la pieza. (La maqueta usa $28.40 y $30.86 como costo de la pieza; el número exacto sale de la fórmula de `04`.)

### 4.4 Existencias por filamento

- Las existencias de una pieza se cuentan **por combinación de filamentos**: la de la pieza y cada combinación distinta con que se haya impreso. Se crean **solas** al registrar una impresión con otro filamento y desaparecen de la vista cuando quedan en cero sin movimientos recientes (los movimientos se conservan).
- **Existencias** las muestra como una familia: la fila de la pieza con «N filamentos» y la suma; debajo, una fila por filamento con su muestra de color, «el de la pieza» en la suya, y sus existencias, apartadas, disponibles y estado. El estado de la pieza sigue la regla de familia (`04 §5`, caso 5.3). Una pieza con un solo filamento se ve como hoy. El cajón de movimientos se abre desde cada fila de filamento.
- **Apartar** (al aceptar un pedido): un artículo aparta solo de las existencias **de su mismo filamento**. Un artículo sin cambio aparta solo de las del filamento de la pieza (como hoy, porque hoy solo existen esas).
- **Vender de existencias:** si la pieza tiene existencias de más de un filamento, la venta pregunta **«¿Cuál?»** con el switch («PLA Verde · 3 · PETG Blanco · 2»); el costo de la venta es el de ese filamento. Con uno solo, no pregunta.
- **Ajustar existencias** y «Llevar existencias de otra pieza» piden el filamento cuando hay más de uno.
- **Sets armables** cuentan las existencias de la pieza en el filamento que pide el set (el de la pieza, si el set no dice otro).
- Las **variantes** siguen teniendo sus propias existencias, como hoy.

> **Caso F3** — Cocodrilo: 3 en PLA Verde (de la pieza) y 2 en PETG Blanco, nada apartado → pieza: 5 existencias, 5 disponibles; PETG Blanco tiene 2 libres → la pieza queda en **«Pocas»** por la regla de familia.
>
> **Caso F4** — Vender 1 de PETG Blanco: PETG Blanco 2 → 1; PLA Verde sigue en 3; costo de la venta = el del cocodrilo en PETG Blanco.
>
> **Caso F5** — Pedido con «2 × Cocodrilo articulado» en PETG Blanco, aceptado con PETG Blanco 2 libres y PLA Verde 3 libres → aparta **2 de PETG Blanco**; PLA Verde no se toca; no queda nada por imprimir. Si PETG Blanco tuviera 1 libre → aparta 1 y **1 por imprimir en PETG Blanco**.

### 4.5 Poner en producción y lo que se imprime para un pedido

- «Poner en producción» muestra el filamento de cada artículo (el cambiado, si lo tiene) y descuenta de ese filamento.
- En «Registrar placa», un renglón con «¿Para qué? Pedido» toma el filamento del artículo; se puede cambiar ahí mismo.
- La cola de Producción muestra la muestra de color del filamento de cada trabajo.

### 4.6 Variante en un paso

- **«+ Variante»** (Productos y la pieza) abre un diálogo con **«¿Qué cambia?»**: **Solo el filamento** (por omisión) o **Más cosas** (la calculadora de hoy, sin cambios). Con «Solo el filamento»: la línea de filamento con «Cambiar filamento», el **Nombre de la variante** que se llena solo con el filamento («PETG Blanco»; si se escribe a mano, ya no se toca), el precio (el de la pieza), costo y ganancia. «Guardar variante» crea la variante con `saveProductAsVariant`, copiando todo lo demás de la pieza (impresora, tiempo, insumos, foto y ajustes de impresión). No se activa hasta cambiar el filamento.
- En **Registrar placa**, en un renglón con el filamento cambiado aparece la casilla **«Guardar también como variante «PETG Blanco»»** (sin marcar). Marcada: crea la variante y **lo impreso entra a las existencias de la variante**, no a las de la pieza en ese filamento.
- **Si ya hay una variante con esos filamentos**, al elegirlos el sistema avisa «Ya tienes la variante «PETG Blanco»» con «Usarla»: lo impreso o vendido va a esa variante. Así no se duplican.
- Las variantes de color que ya existen (por ejemplo, el Dragón articulado Blanco, Negro mate y Silk morado) **no se convierten**: siguen como están.

## 5. Datos (`docs/05`)

| Dónde | Cambio |
|---|---|
| `product` | + `prep_minutes` (entero ≥ 0, por omisión 0). El tiempo que ya tiene es el **tiempo por pieza** |
| `product_filament` | + `minutes?` (tiempo de ese color) |
| Catálogo de materiales | + `density` (g/cm³, opcional) con los valores por omisión de §4.2 |
| `print_plate` (nueva) | `workspace_id`, `printer_id`, `on`, `real_minutes?`, `real_grams?` (por filamento), `result`, `created_at` |
| Registro de impresión (`print_run`) | + `plate_id?`, `part_slot?` (nulo = completa), `filament_overrides?`, `failed_qty` y el costo calculado del reparto. Un registro sin placa es una placa de un renglón (migración: cada registro existente queda como su propia placa o con `plate_id` nulo, lo más simple) |
| `part_stock` (nueva) | Partes impresas que esperan: `product_id`, `part_slot`, `fil_key`, destino (existencias o artículo de pedido), cantidad, costo, fecha |
| `option_group`, `option` (nuevas) | Grupo: `product_id`, nombre, `required`, orden. Opción: grupo, nombre, `hex?`, `supply_id?`, `cost_cents?`, `price_delta_cents`, orden |
| Artículo de venta y de pedido | + `options` (las elegidas, con su costo y extra del momento), `filament_overrides?`, `fil_key` |
| Existencias (movimientos de pieza) | + `fil_key` (texto, `''` = el de la pieza) |

**Migración:** solo agrega columnas y tablas con valores por omisión que dan los números de hoy. Copia de seguridad antes; prueba con `reference/mockup-backup-v7.json`. Exportar e importar incluyen lo nuevo; un respaldo viejo entra con todo por omisión.

## 6. Operaciones (`docs/12`)

- **`logPlate`** (nuevo; reemplaza a `logPrintRun`, que queda como una placa de un renglón): `{ printerId, on, rows: [{ productId, partSlot?, qty, purpose, orderItemId?, filamentOverrides?, failedQty? }], real?: { minutes?, grams?: {filamentId: g} }, spools?, saveAsVariant? }`. El servidor calcula el reparto, los costos, las partes y las piezas completas con `core`, en una sola transacción.
- **`listPartStock`**, **`discardParts`**.
- Pieza: guardar acepta `prepMinutes`, `minutes` por filamento y los grupos de opciones (`saveProduct`).
- Venta y pedido: los artículos aceptan `options` y `filamentOverrides`; el servidor valida que las opciones sean de esa pieza, que el grupo obligatorio tenga una y que alcance el insumo (`OPTION_OUT_OF_STOCK`, `OPTION_REQUIRED`).
- Existencias, apartar, vender, ajustar y llevar existencias reciben y devuelven `filKey`. `findVariantByFilaments` para el aviso de §4.6.

## 7. Pantallas (`docs/06`)

| Pantalla | Maqueta | Qué trae |
|---|---|---|
| Índice | `index.html` | Antes y ahora |
| Registrar placa | `placa.html` | Tres renglones (una parte de una pieza de dos colores, una pieza para un pedido, una para existencias); el cálculo; «Del laminador» (escribe 5 h 10 min y 100 g); «Algo falló»; lo que va a pasar |
| Producción | `produccion-partes.html` | «Registrar placa» y el bloque **En partes** |
| Pieza de varios colores | `pieza-partes.html` | Preparación, tiempo por pieza y el tiempo de cada color; el aviso de las partes |
| Pieza con opciones | `pieza-opciones.html` | El llavero con preparación, su insumo (switch) y **Opciones al vender** › Correa; la ganancia «según la correa» |
| Vender con opciones | `vender-opciones.html` | Dos líneas (6 negras, 4 de piel), «Otra correa», total, costo y ganancia; cambia la correa de una línea |
| Placa de un renglón | `impresion.html` | Como la de hoy, con «Cambiar filamento» (§4) y «Agregar otra pieza a la placa» |
| Pedido | `pedido.html` | Un artículo en PETG Blanco «en lugar de PLA Verde» |
| Filamento de un artículo | `pedido-filamento.html` | El control para un artículo, con su precio |
| Existencias | `existencias.html` | El cocodrilo con una fila por filamento |
| Vender de existencias | `vender.html` | «¿Cuál?» cuando hay de dos filamentos |
| Variante rápida | `variante.html` | «Solo el filamento · Más cosas» |
| Productos | `productos.html` | Igual que hoy |

**Textos** (van en `es.ts` y en `13`): los de las maquetas, entre ellos «Registrar placa» · «Qué iba en la placa» · «Agregar pieza» · «Completa» · «Parte {color}» · «Tiempo y material de la placa» · «Preparación» · «una vez, la mayor de la placa» · «Impresión» · «Calculado» · «Del laminador» · «Todo bien» · «Algo falló» · «fallaron» · «En partes» · «Lista: … · Falta: …» · «Tiempo por pieza» · «Se puede imprimir en {n} partes, una por color.» · «Opciones al vender» · «Agregar grupo de opciones» · «Obligatoria · una por {pieza}» · «Precio extra» · «Otra correa» (el nombre del grupo) · «agotada» · «Cambiar filamento» · «en lugar de {filamento}» · «¿Cuál?» · «Solo el filamento» · «Más cosas».

## 8. Cómo se trabaja: medir, construir, medir

Igual que la ronda 9 (`ronda-9.md §6`): cada fase **mide antes, construye, mide después y compara**; toda diferencia tiene que ser una que la fase pidió y no se avanza con una medida en rojo. Medidas en `docs/mejoras/medidas-ronda10/<fase>-antes.json` y `-despues.json` con sus capturas; informe por fase en `docs/mejoras/informe-ronda10-<fase>.md`.

**Qué se mide en cada fase:** pruebas completas y e2e; los casos de `04` y el golden; los números de pantalla con el seed y con `mockup-backup-v7.json` (costo de cada pieza, existencias y su valor, apartadas, Reportes, ganancia de pedidos y ventas, horas de impresoras, filamento descontado); los **cuerpos** de las operaciones de siempre sin usar lo nuevo (iguales a antes); clics contra `e2e/clicks/budget.ts`; capturas de todas las pantallas en 1440, 820 y 390 (Productos idéntica; la pieza igual salvo los campos nuevos); accesibilidad; tamaño del build.

| Fase | Qué se construye | Qué tiene que mostrar la medida después |
|---|---|---|
| **0 · Línea base** | Nada: medir y escribir las pruebas que falten para medir | Todo guardado y en verde |
| **A · Reglas** | En `core`, con las pruebas primero: preparación (P1), partes y reparto por gramos (P5), reparto de la placa (P2, P3), piezas en partes (P4), opciones (O1, O2), filamento (F1–F5) | Casos nuevos en verde; todos los demás iguales |
| **B · Datos y operaciones** | Migración, tablas y columnas, operaciones de §6, exportar e importar | Con el seed y el respaldo v7, **todos los números iguales**; cuerpos sin lo nuevo, iguales |
| **C · Placas** | Pieza (preparación y tiempo por color), «Registrar placa», «En partes», la cola y las horas de impresora | La placa del caso P2 da sus números; una placa de un renglón guarda lo mismo que la impresión de hoy |
| **D · Opciones** | Pieza (opciones), vender con opciones, artículo de venta y de pedido con opciones, descuento de insumos | Caso O1 en la interfaz; una venta sin opciones, igual que antes |
| **E · Filamento** | «Cambiar filamento» en la placa, pedido y venta; existencias por filamento; «¿Cuál?» | Casos F3–F5 en la interfaz |
| **F · Variantes** | Variante rápida, la casilla en la placa y «Ya tienes la variante» | Una variante de solo filamento en un paso; menos clics que hoy |
| **G · Cierre** | Textos, documentos de §10, revisión | Tabla final línea base → resultado en `informe-ronda10-g.md` |

## 9. Pruebas obligatorias

- Casos P1–P5, O1–O2 y F1–F5 en `core`; todos los que ya existen y el golden, sin cambiar ni uno.
- Una placa: la suma de los minutos y gramos repartidos es exactamente el total (calculado o real), sin perder centavos ni décimas.
- Las partes de un destino solo se juntan con las de ese destino; una parte fallida no suma.
- Opciones: grupo obligatorio, insumo que no alcanza, venta y pedido descuentan cada uno en su momento y una sola vez.
- Filamento: descuenta del rollo de ese filamento; apartar no toma otro filamento; vender pregunta cuál.
- Todo lo nuevo en una transacción: si algo falla a la mitad, no queda nada a medias.
- La migración con `mockup-backup-v7.json`: ninguna fila cambia de número; exportar e importar conservan todo lo nuevo.
- Accesibilidad: renglones de la placa (agregar, quitar, cantidad), la lista de filamentos y el switch de opciones con teclado.

## 10. Documentos que se actualizan

`04` (preparación, partes, placa y reparto, opciones, filamento, con sus casos) · `05` · `06` (Producción, Registrar placa, pieza, venta, pedido, Existencias, Productos › Variante) · `12` · `13` · `CLAUDE.md` (línea de rondas) · `decisiones.md` · `progreso.md` · `prompts.md` y `README` (`docs/` y `reference/`).

## 11. Qué revisar al terminar y lo marcado para revisión

**Al terminar:** poner preparación y tiempo por color a una pieza de dos colores; registrar su parte blanca en una placa con otras cosas blancas y la negra en otra, y ver que entra completa a Existencias; registrar una placa escribiendo el tiempo del laminador; crear el grupo «Correa» en un llavero y vender 6 y 4; imprimir el cocodrilo en PETG Blanco y venderlo eligiendo «PETG Blanco»; ver que Productos y los números de siempre no cambiaron.

**Marcado para revisión (decide Code con lo más simple y lo anota en `decisiones.md`):**

1. Cómo quedan los registros de impresión que ya existen respecto a `print_plate` (con `plate_id` nulo o una placa cada uno).
2. Redondeo del reparto: a 0.01 min y 0.1 g, y el residuo al renglón más grande para que la suma cuadre.
3. Si una placa mezcla impresoras distintas: no se permite (una placa es de una impresora).
4. Cuándo deja de verse una fila de filamento en cero en Existencias (propuesta: en cero y sin movimientos en 30 días).
5. Densidades de materiales con otro nombre («PLA+», «PLA Silk»): como PLA si empiezan con «PLA».
6. Orden de la lista de filamentos: el de la pieza, los del mismo material, el resto por nombre.
7. Si el insumo de una opción se acaba entre que se acepta un pedido y se marca listo: aviso en el pedido y en Inicio, sin bloquear.

**Fuera de esta ronda:** convertir las variantes de color que ya existen en filas de filamento; ajustes de impresión por material; precio distinto por filamento guardado en la pieza; opciones que cambian lo que se imprime (eso es una variante); varias opciones del mismo grupo en una pieza.
