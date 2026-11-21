# Ronda 7 · Ajuste: cuadrar lo gastado y no mover el pasado

Después de construida la ronda 7, el dueño explicó cómo tiene sus datos de verdad. Antes tenía un solo insumo, «Llavero», con unas 230 piezas. Lo dejó en los productos que ya lo usaban (para que nada se descuadrara) y le cambió el nombre a **Aro**. Creó tres insumos nuevos, **Cadenita**, **Arito** y **Clavito**, con 120 cada uno (lo que traía el paquete), y repartió el precio entre ellos. Después cambió sus productos para que gasten Cadenita y Arito, y a un producto le agregó un Aro más. Pero **los pedidos que ya se habían producido no descontaron nada de los insumos nuevos** (siguen en 120 cuando deberían bajar lo que esos pedidos gastaron) **ni el Aro de más** (un pedido de 50 piezas descontó 50 y la receta de hoy pide 100). Además registró 360 piezas del paquete en lugar de 120.

Las dos funciones de la ronda 7 que parecían servir no le sirven para esto: «Dividir un insumo» supone que el insumo viejo se archiva (el suyo se quedó en los productos) y «Corregir lo gastado» es de un artículo a la vez.

**Decisión del dueño (21 de noviembre de 2026):** (1) una función en el sistema, no un parche en código, que **cuadre las existencias con los pedidos ya hechos, desde el primero**; (2) **lo ya vendido conserva su costo**: cambiar el precio de un insumo o una receta no mueve las ventas de otros meses, porque una venta es el costo de ese mes; (3) la corrección manual sigue siendo el camino para todo lo demás. Después de cuadrar, él mismo ajusta cada insumo a lo que tiene en la mano (el error de los 360).

**Material:** este documento y `reference/ronda-7/` (la carpeta completa **reemplaza** a la anterior: 4 pantallas nuevas, `dividir-3`, `pedido`, `correcciones` e `index` cambiadas; el resto igual). Va sobre la ronda 7 ya construida. *(Nota de Code: las maquetas nuevas no llegaron con este documento; las pantallas se hacen con los textos de §5 y las maquetas actuales.)*

**Qué manda si hay conflicto:** 1) este documento; 2) las maquetas de `reference/ronda-7/`; 3) `ronda-7.md` y `docs/04`, `05`, `06`, `12` y `13`. Donde este documento cambia algo de `ronda-7.md`, lo dice.

**Principio:** el historial no se sobrescribe y **el costo del pasado solo cambia cuando la persona lo pide**. Cuadrar existencias y corregir costos son dos decisiones distintas.

---

## 1. Qué cambia, en corto

1. **Recalcular lo gastado** (nuevo): compara, pedido por pedido, lo que la receta de hoy gasta con lo que se descontó entonces y mueve la diferencia de existencias. No toca costos ni ganancia. Se puede deshacer.
2. **El pasado no se mueve solo:** se revisa y se prueba que ningún cambio de precio, de receta ni de insumos mueva el costo de un pedido entregado ni de su venta. «Dividir un insumo» deja de corregir el costo por su cuenta: pasa a ser una casilla apagada.
3. **Corrección manual sin código:** se comprueba que el dueño pueda hacer desde la pantalla todo lo que necesita (ajustar existencias, corregir lo gastado, deshacer, recalcular) y se completa lo que falte.

## 2. Reglas (`docs/04 §2, §6, §7 y §9`)

### 2.1 Recalcular lo gastado

- **Artículos que entran:** los de pedidos que **ya gastaron insumos** (los que el sistema descuenta al marcar el pedido listo, y los entregados) y no están cancelados, de un producto que existe. Los pedidos que todavía no gastan insumos no entran: los descontarán con la receta de hoy cuando llegue el momento. Se puede limitar con **Pedidos desde** (fecha; por defecto, el primer pedido que entra), contada desde el día en que el pedido gastó sus insumos (si no hay, el de entrega).
- **Debería** = la receta de hoy del producto del artículo (con su variante, si tiene) × las piezas del artículo, por insumo. Es la **misma** función de `core` que usa el sistema al descontar; no se escribe otra.
- **Descontado** = Σ de los movimientos `use` activos (no reemplazados) con `ref` a ese pedido y artículo, por insumo.
- **Diferencia** = Debería − Descontado. Si es mayor que 0 se escribe un movimiento `use` por la diferencia; si es menor que 0 (la receta de hoy gasta menos de lo que se descontó), un movimiento `adjustment` positivo que lo devuelve. Con `ref` = el pedido y `correction_id` = la corrección, y la fecha del día en que el pedido gastó sus insumos. Con diferencia 0 no se escribe nada.
- **Insumos:** se eligen cuáles (por defecto todos los que tienen diferencia). Un insumo archivado no entra. Una existencia que quedaría **negativa** se avisa en la vista previa y se puede aplicar (el dueño ajusta después).
- **No toca:** `line_item.cost_cents`, el costo de las ventas, la ganancia, el precio de ningún insumo, las compras ni Gastos. **No crea `cost_revision`.**
- **Es una corrección** (`correction`, tipo `recalc_consumption`, §2.1 de la ronda 7): atómica, con `dryRun`, y se deshace desde Correcciones como las demás (`CORRECTION_NOT_LAST` si una posterior toca lo mismo).
- **Repetible:** después de aplicarla, la vista previa da 0 diferencias («Todo cuadra») y aplicar otra vez responde `RECALC_NOTHING_TO_DO`. Un pedido que se corrija después con «Corregir lo gastado» cuenta como ya descontado lo que esa corrección escribió.
- **Después de cuadrar,** el dueño ajusta cada insumo a lo que tiene con «Ajustar existencias» (razón «Conteo físico»). Ese ajuste no cambia costos ni ganancia (ronda 5, §2.9).

> Datos del caso (taller de ejemplo). Existencias hoy: **Aro 230 · Cadenita 120 · Arito 120 · Clavito 120**. Recetas de hoy, por pieza: «Llavero con nombre» 1 Aro + 1 Cadenita + 1 Arito; «Llavero de taza» **2 Aro** + 1 Cadenita + 1 Arito; ninguno usa Clavito. Pedidos entregados: **#5**, 20 «Llavero con nombre» (3 nov), y **#7**, 50 «Llavero de taza» (12 nov); los dos descontaron entonces solo Aro, 1 por pieza (20 y 50).
>
> **Caso 2.1a** — Debería: #5 → Aro 20, Cadenita 20, Arito 20; #7 → Aro 100, Cadenita 50, Arito 50. Diferencias: #5 → Aro **0**, Cadenita **+20**, Arito **+20**; #7 → Aro **+50**, Cadenita **+50**, Arito **+50**. Existencias: Aro 230 → **180** · Cadenita 120 → **50** · Arito 120 → **50** · Clavito **120** (sin cambio: ningún pedido lo gastó). Se escriben 5 movimientos. El costo de #5 y #7 y su ganancia no cambian (en el ejemplo, #7: costo $177.89, ganancia $572.11 antes y después).
>
> **Caso 2.1b** — Segunda vez, justo después: 0 diferencias; la vista previa dice «Todo cuadra»; aplicar → `RECALC_NOTHING_TO_DO`.
>
> **Caso 2.1c** — Con «Pedidos desde» 10 nov solo entra #7: Aro 230 → 180, Cadenita 120 → **70**, Arito 120 → **70**.
>
> **Caso 2.1d** — Con Arito sin marcar: Aro 180, Cadenita 50, Arito 120.
>
> **Caso 2.1e** — «Llavero de taza» pasó a 1 Aro por pieza (antes 2): #7 descontó 100 y debería 50 → diferencia **−50** → un `adjustment` de +50: Aro 230 → **280**. En la vista previa esa fila se marca «La receta de hoy gasta menos de lo que se descontó».
>
> **Caso 2.1f** — Deshacer la corrección del 2.1a devuelve Aro 230, Cadenita 120, Arito 120 y borra de la cuenta los 5 movimientos (quedan marcados como reemplazados, no se borran).

### 2.2 El pasado no se mueve solo

Cambia estas reglas de la ronda 7 y de `docs/04`:

1. **Ya era así, y ahora se prueba:** cambiar el costo de un insumo, de un filamento, de la máquina o de la luz **nunca** cambia el costo de un pedido entregado ni de su venta; una venta guarda el costo de ese mes (`CLAUDE.md`, regla 10). Tampoco cambia lo que un pedido ya gastó.
2. **Las operaciones que mueven muchos pedidos a la vez mueven existencias; el costo solo cambia si la persona lo pide:**
   - **Recalcular lo gastado:** nunca toca el costo (§2.1).
   - **Dividir un insumo** (cambia §2.4 de la ronda 7): el paso 3 trae la casilla **«Corregir también el costo de esos pedidos»**, **apagada** por defecto. Apagada, los usos se reemplazan y los pedidos y ventas conservan su costo y su ganancia. Encendida, se corrige como en la ronda 7 (§2.2 y casos 2.4a y 2.4b, que ahora son los de la casilla encendida). En la API: `correctCost` (boolean, por defecto `false`) en `splitSupply`.
   - **Cambio de receta:** sigue como en la ronda 7 (§2.5): «Solo hacia adelante» por defecto; «También corregir lo ya hecho» es la petición explícita.
   - **Corregir lo gastado** de un artículo: es explícito por definición; muestra y deja cambiar el costo por unidad de cada insumo (ya está en la ronda 7).
3. **Una corrección de costo guarda siempre el original** (`cost_revision`) y se muestra «Corregido» con el costo de antes (ya está).
4. **Auditoría (fase A):** se recorre todo lo que puede cambiar el costo de un pedido o una venta ya existente (precio de un insumo, de un filamento, de la máquina, la luz o las horas de una pieza; receta de un producto; dividir; corregir; importar un respaldo) contra cada estado del pedido (cotizado, aceptado, en producción, listo, entregado, cancelado) y se escribe en el informe una tabla de **qué cambia hoy y qué no**. Un caso donde el costo de un pedido **entregado**, o de su venta, cambie sin una corrección explícita es un error: se corrige con una prueba. Lo que hoy pasa con pedidos **no entregados** (aceptado, en producción, listo recalculan o no con el precio de hoy) **no se cambia**: se deja en el informe y en lo marcado para revisión.

> **Caso 2.2a** — Con el pedido #7 entregado (costo $177.89), el Aro pasa de $0.22 a $0.30: el costo del pedido, el de su venta y la ganancia de Reportes siguen igual. Un pedido nuevo con ese producto sí usa $0.30.

### 2.3 Corrección manual sin código

El dueño debe poder hacer **desde la pantalla**, sin pedirle nada a Code: (a) **Ajustar existencias** de un insumo con razón y nota (ronda 5); (b) **Corregir lo gastado** de un artículo de pedido, también entregado (ronda 7); (c) **Recalcular lo gastado** (este ajuste); (d) **Dividir un insumo** (ronda 7); (e) **Deshacer** cualquiera de esas correcciones, menos el ajuste de existencias, que se corrige con otro ajuste. En la fase A se comprueba cada una contra la pantalla real; lo que falte o no funcione con los casos de este documento se arregla. No se agrega nada que ya exista.

## 3. Datos (`docs/05`) y migración

`correction.kind` admite el valor nuevo `recalc_consumption`. Si es un enum o tiene una comprobación, una migración mínima (la siguiente en la numeración) agrega el valor; si es texto libre, no hay migración. Sin tablas ni columnas nuevas, sin relleno. `summary` (`jsonb`) guarda lo que se mostró al confirmar: desde cuándo, insumos elegidos y, por insumo, existencia antes y después y los pedidos tocados. Exportar e importar: un respaldo con una corrección de este tipo se exporta e importa igual; uno anterior se importa sin cambios. Copia de seguridad antes de migrar, como siempre.

## 4. Operaciones (`docs/12`)

| Operación | Cambio |
|---|---|
| `previewRecalcConsumption` · `GET /supplies/recalc-consumption?since=&supplyIds=` (nueva) | No cambia nada. Devuelve `{ since, supplies[{ supplyId, name, unit, stockBefore, stockAfter, deltaQty, negative, rows[{ orderId, orderNumber, lineItemId, product, pieces, should, deducted, diff, spentOn }] }], ordersTouched, costChangedCents: 0 }`. Sin diferencias → `supplies: []`. El mismo cálculo se usa para el aviso de Insumos («no cuadran con los pedidos ya hechos») |
| `recalcConsumption` · `POST /supplies/recalc-consumption` (nueva) | `{ since?: date, supplyIds?: [], note?, dryRun?: boolean }`. Sin `supplyIds`, todos los que tienen diferencia. Crea la corrección `recalc_consumption` con los movimientos de §2.1, en una transacción. Responde lo mismo que la vista previa más `correctionId`. Errores: `RECALC_NOTHING_TO_DO` (409) · `SUPPLY_NOT_FOUND` (404, también de otro negocio) · `SUPPLY_ARCHIVED` (409) |
| `splitSupply` | + `correctCost` (boolean, por defecto `false`, §2.2). Con `false` no se escriben `cost_revision` ni se cambian `cost_cents` de pedidos ni ventas; `dryRun` responde `costChanged: false` y sin costos antes y después |
| `undoCorrection` | Entiende el tipo nuevo: devuelve existencias y marca los movimientos como reemplazados |
| `GET /corrections` | El tipo nuevo se lista como «Recalcular lo gastado» con los insumos y pedidos tocados |

Textos nuevos en `13`: `RECALC_NOTHING_TO_DO` «No hay diferencias que corregir: todo cuadra con los pedidos.» · textos de §5.

## 5. Pantallas (`docs/06`)

| Pantalla | Maqueta | Qué cambia |
|---|---|---|
| Insumos | `insumos-recalcular.html` (y `insumos.html`) | Botón **«Recalcular lo gastado»** junto a «Dividir un insumo». Cuando la vista previa trae diferencias, un aviso: «Aro, Cadenita y Arito no cuadran con los pedidos ya hechos: la receta de hoy gasta más de lo que se descontó en 2 pedidos. Recalcular lo gastado los cuadra sin cambiar costos.» |
| Recalcular lo gastado | `recalcular.html` | Diálogo: **Pedidos desde** (fecha, por defecto el primer pedido); tabla **Existencias** con una casilla por insumo (Insumo · Hoy · Cambio · Quedaría; un insumo sin diferencia sale «Cuadra» y sin casilla); lista **Por pedido** con, por insumo, Receta de hoy · Descontado · Falta; el aviso de que el costo y la ganancia no cambian (con el camino a «Corregir lo gastado») y el de que se aplica todo junto y se puede deshacer. «Aplicar a N insumos»: al quitar una casilla, la fila de insumo y sus renglones por pedido se atenúan, «Quedaría» vuelve a «Hoy» y el botón cuenta los elegidos; sin ninguno, el botón se deshabilita |
| Después de recalcular | `recalcular-listo.html` | Insumos con las existencias nuevas y el aviso «Todo cuadra con los pedidos. Falta ajustar cada insumo a lo que tienes en la mano con «Ajustar existencias» (razón «Conteo físico»); ese ajuste no cambia costos ni ganancia.» |
| Cuando ya cuadra | `recalcular-cuadra.html` | Diálogo con «Todo cuadra. Lo que gastaron los pedidos ya hechos coincide con la receta de hoy. No hay nada que recalcular.» y «Cerrar» |
| Dividir · 3 Revisar | `dividir-3.html` | En «Pedidos ya hechos», la casilla «Corregir también el costo de esos pedidos» (apagada: «El costo y la ganancia de los pedidos #5 y #7 no cambian. Solo cambian las existencias.»; encendida: la tabla de costo y ganancia de antes y después) |
| Pedido | `pedido.html` | La razón del «Corregido» ahora es «La receta usa otra cantidad» (viene de «Corregir lo gastado», no de dividir) |
| Correcciones | `correcciones.html` | Fila «Recalcular lo gastado» con los insumos, los pedidos y «Sin efecto en la ganancia»; la de dividir también dice «Sin efecto en la ganancia» (casilla apagada) |

En estas pantallas los insumos se llaman como en el taller (Aro, Cadenita, Arito, Clavito); en las otras de la ronda 7, Argolla, Cadena y Pieza de encaje. Son datos de ejemplo.

**Textos** (van en `es.ts` y en `13`): «Recalcular lo gastado» · «Pedidos desde» · «Existencias» · «Elige los insumos que quieres cuadrar» · «Hoy» · «Cambio» · «Quedaría» · «Cuadra» · «Por pedido» · «Solo pedidos que ya gastaron insumos» · «Receta de hoy» · «Descontado» · «Falta» · «El costo y la ganancia de esos pedidos no cambian.» · «Siguen con el costo de cuando se hicieron. Si quieres corregir el costo de uno, abre el pedido y usa «Corregir lo gastado».» · «Se aplica todo junto y se puede deshacer desde Ajustes › Correcciones. Después, ajusta cada insumo a lo que tienes con «Ajustar existencias».» · «Aplicar a {n} insumos» · «Todo cuadra.» · «Corregir también el costo de esos pedidos» · «Usa el costo de hoy de cada parte. Apagado, el costo y la ganancia de los pedidos no cambian.» · «Sin efecto en la ganancia» · «La receta de hoy gasta menos de lo que se descontó».

## 6. Cómo se trabaja

Mismas reglas que las rondas anteriores (`ronda-2.md §1`). Es un ajuste: tres fases.

| Fase | Qué es |
|---|---|
| **A** | **Revisar lo construido:** qué de la ronda 7 está en el repositorio y qué no (correcciones, dividir con partes que ya existen y `purchaseMode`, corregir lo gastado con costo por unidad, aviso de receta, cancelar con anticipo, cotizaciones, filamento sin pieza); lo que falte de lo que este ajuste necesita (§2.3) se completa o se anota. **Auditoría de costos** (§2.2, punto 4) con su tabla. Reglas en `core` con los casos 2.1a–2.1f y 2.2a (primero las pruebas) |
| **B** | Migración mínima si hace falta, `previewRecalcConsumption`, `recalcConsumption`, deshacer del tipo nuevo, `correctCost` en `splitSupply`, con sus pruebas (camino feliz, cada error, fallo a la mitad, `dryRun`) |
| **C** | Pantallas (§5) comparadas con las maquetas en 1440, 820 y 390; flujo de revisión con los datos de ejemplo de §2.1 y con `reference/mockup-backup-v7.json`; seguridad y textos |

## 7. Pruebas obligatorias

- Los casos 2.1a a 2.1f y 2.2a en `core`, con los números exactos de arriba. Sin recalcular, todos los casos y el golden actuales siguen en verde sin cambiarlos.
- `recalcConsumption`: atómica (si falla a la mitad no queda ningún movimiento); un movimiento nunca se borra; `stock = Σ` sin los reemplazados; `dryRun` no cambia nada; **ningún `cost_cents` de pedido o venta cambia y no se crea `cost_revision`**; la ganancia y Reportes quedan iguales; los pedidos que todavía no gastan insumos y los cancelados no entran; un artículo ya corregido con «Corregir lo gastado» no se cuenta dos veces; un insumo archivado → `SUPPLY_ARCHIVED`; sin diferencias → `RECALC_NOTHING_TO_DO`; existencia negativa se avisa y se aplica; dos negocios: un `supplyId` de otro negocio responde 404.
- `splitSupply` con `correctCost: false` (por defecto) y con `true` (los números de la ronda 7, casos 2.4a y 2.4b).
- `undoCorrection` del tipo nuevo: existencias exactas, en orden inverso, `CORRECTION_NOT_LAST`, `CORRECTION_ALREADY_UNDONE`.
- Costos congelados: cambiar el precio de un insumo y de un filamento, cambiar una receta, recalcular y dividir (con la casilla apagada) no cambian el costo de ningún pedido entregado ni de su venta; una corrección explícita sí, y guarda el original.
- La migración (si la hay) con `mockup-backup-v7.json`: ninguna fila cambia; exportar e importar una corrección de este tipo la conserva.

## 8. Documentos que se actualizan

`04 §6 y §7` (recalcular lo gastado, con sus casos; la casilla de dividir) y la regla de costos congelados · `05` (§3: `correction.kind`) · `06` (Insumos, Dividir) · `12` (§4) · `13` (textos y `RECALC_NOTHING_TO_DO`) · `CLAUDE.md` (la línea de rondas: «ronda 7 y su ajuste») · `decisiones.md` (la regla, por decisión del dueño, y lo marcado para revisión) · `progreso.md` · `prompts.md` y `README` (`docs/` y `reference/`). En `docs/mejoras/ronda-7.md` se agrega una línea al inicio: «Ajustada por `ronda-7-ajuste.md` (cuadrar lo gastado; dividir no corrige costos salvo que se pida)».

## 9. La web

Sin cambios.

## 10. Qué debe revisar la persona al terminar

- **Con sus datos reales,** en Insumos: ver el aviso de que Aro, Cadenita y Arito no cuadran; abrir «Recalcular lo gastado» y comparar pedido por pedido con lo que recuerda (el pedido al que le agregó un Aro más debe mostrar la diferencia).
- Aplicar, ver las existencias nuevas y la fila en Correcciones; ver que el costo y la ganancia de esos pedidos **no** cambiaron en Pedidos ni en Reportes. Probar «Deshacer» y volver a aplicar.
- Después, **ajustar a mano** cada insumo a lo que tiene (el error de los 360) con «Ajustar existencias».
- Cambiar el precio de un insumo y comprobar que ningún pedido entregado cambia de costo.

**Marcado para revisión (decide Code con lo más simple y lo anota en `decisiones.md`):**

1. Un pedido **listo o en producción** que todavía no se entrega: hoy puede recalcular su costo con el precio de hoy; ¿se congela desde que gasta insumos? Por ahora no se cambia (§2.2, punto 4).
2. «Pedidos desde» cuenta desde el día en que el pedido gastó sus insumos; si no hay ese dato, desde la entrega.
3. La existencia negativa se permite al recalcular; si el sistema ya la impide en otro lado, se mantiene el aviso y se permite solo aquí.
4. Una diferencia negativa (la receta de hoy gasta menos) devuelve existencias; el dueño puede quitar el insumo de la lista si no la quiere.
5. El costo de los pedidos cuadrados sigue siendo el de cuando se hicieron (con el «Llavero» de antes, por ejemplo); si el dueño quiere corregir alguno, usa «Corregir lo gastado» en ese pedido. Una opción de corregir el costo al recalcular no se agrega.
