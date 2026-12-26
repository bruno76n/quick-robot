# Progreso

Estados: `no iniciada` · `en curso` · `igual al mockup` · `verificada con datos reales`.

| Pantalla | Fase | Estado | Notas |
|---|---|---|---|
| Inicio | 3 | igual al mockup | Brief, imprimiendo ahora, atenciones con su botón |
| Productos (lista) | 2–3 | igual al mockup | Vendidas, existencias y Vender/Pedido ya con datos reales |
| Calculadora | 2 | igual al mockup | Desglose en vivo con `core`; "Registrar venta" se activa en la fase 3 |
| Colección | 2 | igual al mockup | Sets armables se llenan con Existencias (fase 3) |
| Ventas | 3 | igual al mockup | Lista, detalle con desglose, abono, devolver, editar, eliminar con Deshacer |
| Armador de venta o pedido | 3 | igual al mockup | Venta, pedido nuevo y editar pedido; reparto de existencias como `bAlloc` |
| Pedidos (tablero, lista y calendario) | 3 | igual al mockup | Calendario comparado en 1440 y 390 |
| Pedido (página) | 3 | igual al mockup | Cuatro pestañas y diálogos de pago, producción, entrega y cancelación |
| Filamentos | 1–2 | igual al mockup | Lista, cajón, agregar/editar/eliminar rollo con Deshacer y movimientos |
| Insumos | 2 | igual al mockup | Tarjetas, cajón, compra, uso/ajuste, editar/eliminar con Deshacer |
| Impresoras | 2–3 | igual al mockup | Cola con avance y "Terminó este trabajo"; inversión recuperada real |
| Producción | 3 | igual al mockup | Lista, registrar impresión, detalle y deshacer |
| Existencias | 3 | igual al mockup | Cubos, cajón, ajustar y llevar existencias |
| Compras | 3 | igual al mockup | Lista por proveedor, copiar, proveedores |
| Clientes (lista) | 3 | igual al mockup | |
| Ficha de cliente | 3 | igual al mockup | Totales, historial y logo |
| Gastos | 3 | igual al mockup | Más el filtro de periodo de `06` en "Todos los gastos" |
| Reportes | 3 | igual al mockup | Más el bloque "Inversión recuperada" de `06` |
| Ajustes | 2–4 | igual al mockup | Costos, canales, documentos, Copia de seguridad (descargar, restaurar, copias automáticas, vaciar) y Exportar a Excel |
| Documentos (cotización y nota) | 3 | igual al mockup | Columna "Total" (vocabulario de `13`) |
| Buscar y atajos | 3 | igual al mockup | ⌘K, "?", G + letra, ⌘Z |
| Estados de falla (`15 §5`) | 3–4 | igual al mockup | Web (`e2e/failure-states.spec.ts`) y escritorio: no responde, migración fallida, archivo ilegible (`e2e/desktop.spec.ts`) |
| Marca: ícono, logo, mascota | 4 | provisional | `assets/`; reemplazable con el arte final de R1 |

## Fases

| Fase | Estado | Informe |
|---|---|---|
| 1 | terminada | `docs/informe-fase-1.md` |
| 2 | terminada | `docs/informe-fase-2.md` |
| 3 | terminada | `docs/informe-fase-3.md` |
| 4 | terminada (`.dmg` 0.5.0 compilado en la Mac el 2026-11-14 con las rondas 2–4; falta una semana de uso con tus datos) | `docs/informe-fase-4.md` |
| 5 | planeación pendiente (`16`, `17`, `legal/`) | `docs/informe-fase-5.md` |

## Ronda 2 (`mejoras/ronda-2.md`)

Estados: `no iniciada` · `en curso` · `igual a la maqueta de la ronda 2` · `terminada`.

| Parte | Fase | Estado | Notas |
|---|---|---|---|
| Medición del rediseño | A | terminada | `docs/mejoras/informe-ronda2-a.md`: inventario, morado y marca, datos, línea base de rendimiento y plan de la B (24 pasos) |
| Panel neutro (sin morado; la mascota se queda) | B | terminada | Tokens en un solo archivo, `--accent`, `--cost`; sin morado en pantalla (`e2e/no-purple.spec.ts`). La mascota volvió por decisión de la persona (2026-11-13, `086821c`) |
| Datos y API (familias, `variant_label`, `severity`) | B | terminada | Migración aditiva 0007; `GET /products` y `/stock` por familias, `/products/options`, `severity`, `PRODUCT_HAS_VARIANTS`; `pnpm perf` en verde (`informe-ronda2-b.md`) |
| Productos (fichas y lista con variantes agrupadas) | B | igual a la maqueta de la ronda 2 | 1440, 820 y 390; diferencias aceptadas en `informe-ronda2-b.md` |
| Existencias (lista y fichas simplificadas) | B | igual a la maqueta de la ronda 2 | Móvil: filas en tarjeta; 820: fichas en 3 columnas (aceptado) |
| Inicio (atención por prioridad, sin rollos) | B | igual a la maqueta de la ronda 2 | Fase B cerrada: `docs/mejoras/informe-ronda2-b.md`; sigue la fase C (medir clics) |
| Medición de clics | C | terminada | `docs/mejoras/informe-ronda2-c.md`: 35 flujos medidos en `e2e/clicks/` (presupuestos en `e2e/clicks/budget.ts`), 16 “hacer” ordenados (D1 = P1 en filas nuevas, primero); sigue la fase D |
| Mejoras de clics | D | terminada | `docs/mejoras/informe-ronda2-d.md`: las 16 “hacer” de C hechas (D1–D9, T1), selector accesible `components/Picker.tsx`; 35 flujos: 131 → 117 clics y 25 → 16 campos (`e2e/clicks/budget.ts`). **Ronda 2 terminada** (resumen final en ese informe); lo siguiente es la fase 5 |


## Ronda 3 (`mejoras/ronda-3.md`)

Estados: `no iniciada` · `en curso` · `igual a la maqueta de la ronda 3` · `terminada`.

| Parte | Fase | Estado | Notas |
|---|---|---|---|
| Inventario contra la maqueta | A | terminada | [`mejoras/informe-ronda3-a.md`](mejoras/informe-ronda3-a.md). Excepciones de la persona: interruptores y cajón de filamento como hoy; la mascota se queda (`decisiones.md`, 2026-11-14) |
| Tokens y componentes base | B | terminada | [`mejoras/informe-ronda3-b.md`](mejoras/informe-ronda3-b.md): tokens, CSS partido por pantalla (sin cambio visual), componentes base y compartidos, vocabulario §5, arreglo del doble % |
| Pantallas (17 pasos de §6) | C | terminada | [`mejoras/informe-ronda3-c.md`](mejoras/informe-ronda3-c.md): marco y 16 pantallas con el diseño nuevo; segmentados, cajón de filamento y mascota como antes (E1–E3); lo que la maqueta muestra y el sistema no tiene, en ese informe |
| Marco (barra lateral, menú ≤ 1099, encabezado) | C1 | igual a la maqueta de la ronda 3 | Mascota en lugar de «EZ» (E3) y «Nueva pieza» (D-11); comparado a 1440, 820 y 390 |
| Revisión visual, accesibilidad y textos | D | terminada | [`mejoras/informe-ronda3-d.md`](mejoras/informe-ronda3-d.md): 16 pantallas, cajón, pedido y diálogos revisados en 1440/820/390 con 12 correcciones; axe sin hallazgos serios (`e2e/a11y.spec.ts`); sin colores literales; limpieza de CSS y tokens. **Ronda 3 terminada** (resumen final en ese informe) |

## Ronda 4 (`mejoras/ronda-4.md`)

Estados: `no iniciada` · `en curso` · `igual a la maqueta de la ronda 4` · `terminada`.

| Parte | Fase | Estado | Notas |
|---|---|---|---|
| Reglas en `core`, `04 §1` y golden | A | terminada | [`mejoras/informe-ronda4-a.md`](mejoras/informe-ronda4-a.md): reglas de §2 en `core` con sus casos (1.1a–g, 1.4, 1.5a–c, 1.6 en `04 §1`); costo por gramo = últimas 3 compras con costo (decisión del dueño); golden: solo PLA Blanco 0.3784 → 0.38 y sus 5 piezas y 2 colecciones; servidor ya cuesta con la regla nueva. Plan de B y C en el informe |
| Migración y operaciones | B | terminada | [`mejoras/informe-ronda4-b.md`](mejoras/informe-ronda4-b.md): migración `0008` aditiva (número de rollo por negocio en orden de compra, sin costo, precio de referencia, tara por marca, compras para el promedio), probada con el respaldo v7; `addSpool` con cantidad, `updateSpool` + sin costo, `finishSpool`, `weighSpool`, elegir rollo en `logPrintRun` y `startProduction`, `GET /filaments` con rollos y origen del costo, Ajustes N; copias viejas numeradas como la migración. Lista de rutas y códigos para la fase C en el informe |
| Pantallas | C | terminada | [`mejoras/informe-ronda4-c.md`](mejoras/informe-ronda4-c.md): Filamentos con rollos numerados y el cajón del rollo (Pesar, Terminar rollo, Editar, movimientos; E2), Agregar rollo con cantidad, sin costo y costo antes → después, Registrar impresión y Poner en producción eligiendo rollo (y repartiendo), «i» del costo por gramo en la calculadora, Ajustes › compras para el promedio; hojas desde abajo en celular. Comparadas a 1440/820/390: iguales salvo E1/E2 y el diálogo compartido (sin ×) |
| Revisión y flujo nuevo | D | terminada | [`mejoras/informe-ronda4-d.md`](mejoras/informe-ronda4-d.md): una carga que falla muestra «No se pudieron cargar los datos…» con Reintentar, nunca una lista vacía (era lo de la primera carga en `pnpm dev`); «Se descontaron» = lo que bajan los rollos (con purga); `nextSpoolNumber` para la vista previa de Agregar rollo; flujo G (`e2e/flow-g-spools.spec.ts`) con gramos, disponible, valor y costo en cada paso; seguridad y textos de lo nuevo; «···» como la maqueta. **Resumen final de la ronda en el informe** |

**Ronda 4 terminada** (2026-11-14): A–D en verde; la rama `ronda4-d-revision` queda lista para fusionar.

## Ronda 5 (`mejoras/ronda-5.md`)

Estados: `no iniciada` · `en curso` · `igual a la maqueta de la ronda 5` · `terminada`.

| Parte | Fase | Estado | Notas |
|---|---|---|---|
| Reglas en `core`, `04 §2, §4, §7` | A | terminada | [`mejoras/informe-ronda5-a.md`](mejoras/informe-ronda5-a.md): lote del laminador (`batches.ts`), costo del artículo con Existencias y sets, tiempo y material con lote, descarte por `n`, insumos del pedido en `orderCost`; casos 2.1a–c, 2.3a–c, 2.4a–b y 7.3a–b con los números exactos |
| Migración `0009` y operaciones | B | terminada | [`mejoras/informe-ronda5-b.md`](mejoras/informe-ronda5-b.md): migración `0009` aditiva probada con el respaldo v7; `createOrder`/`updateOrder` con `printBatches` y `supplies`, `startProduction(batches)`, `markOrderReady` (insumos del pedido, horas y gramos del lote), `deliverOrder` (costo en la venta), `usedIn`, razón del ajuste, exportar/importar; casos 2.4a/2.4b, 7.3a/b, 2.8a, 2.9a en pruebas de servidor |
| Pantallas | C | terminada | [`mejoras/informe-ronda5-c.md`](mejoras/informe-ronda5-c.md): «Impresión de N piezas» en el armador (tiempo y gramos del laminador con el costo por pieza en vivo), «Insumos del pedido», detalle del pedido con marcas de lote y fila de insumos, Poner en producción con lote por artículo y línea de insumos, Editar insumos en producción/listo, Insumos con «Se usa en», Ajustar existencias con razón y aviso «¿Es un insumo?» en Gastos; comparadas a 1440/820/390 |
| Revisión y flujo nuevo | D | terminada | [`mejoras/informe-ronda6-d.md`](mejoras/informe-ronda6-d.md): comparación visual completa a 1440/820/390 con datos de aspecto real; flujo I ampliado (entrega y cifras de Reportes contra el servidor); seguridad de lo nuevo (`security/ronda6.test.ts`, 26 pruebas); textos y documentos. **Ronda 6 terminada** (resumen final en el informe) |

**Ronda 6 terminada** (2026-11-20): A–D en verde; la rama `ronda6-d-revision` queda fusionada en `main`.

## Ronda 6 (`mejoras/ronda-6.md`)

Estados: `no iniciada` · `en curso` · `igual a la maqueta de la ronda 6` · `terminada`.

| Parte | Fase | Estado | Notas |
|---|---|---|---|
| Reglas en `core`, `04 §2, §6, §7, §8, §13` | A | terminada | [`mejoras/informe-ronda6-a.md`](mejoras/informe-ronda6-a.md): `failures.ts` con costo real del fallo, reserva y exceso del pedido, pérdidas sin pedido y reserva cobrada; casos 2.1a–b, 7.4a–b, 13.1 |
| Migración `0010` y operaciones | B | terminada | [`mejoras/informe-ronda6-b.md`](mejoras/informe-ronda6-b.md): migración `0010` aditiva (`print_run.loss_cents`, columnas de fallos en la venta), `logPrintRun` con pedido y costo real, `linkPrintRun`, pedidos con fallos y exceso, la venta copia reserva y exceso, `GET /reports` › `failures`; respaldo v7 probado |
| Pantallas | C | igual a la maqueta de la ronda 6 | [`mejoras/informe-ronda6-c.md`](mejoras/informe-ronda6-c.md): Producción con Pérdida y «Ligar a un pedido», Registrar impresión fallida con Costo del fallo y su aviso, diálogo Ligar a un pedido (hoja en celular), pedido con «Fallos de impresión» y Reportes con el panel de fallos; comparadas a 1440/820/390 (diferencias aceptadas en el informe); flujo I en e2e |
| Revisión y flujo nuevo | D | terminada | [`mejoras/informe-ronda6-d.md`](mejoras/informe-ronda6-d.md): comparación visual completa a 1440/820/390 con datos de aspecto real; flujo I ampliado (entrega y cifras de Reportes contra el servidor); seguridad de lo nuevo (`security/ronda6.test.ts`, 26 pruebas); textos y documentos. **Ronda 6 terminada** (resumen final en el informe) |

**Ronda 6 terminada** (2026-11-20): A–D en verde; la rama `ronda6-d-revision` queda fusionada en `main`.

## Ronda 7 (`mejoras/ronda-7.md`)

Estados: `no iniciada` · `en curso` · `igual a la maqueta de la ronda 7` · `terminada`.

| Parte | Fase | Estado | Notas |
|---|---|---|---|
| Reglas en `core`, `04 §2, §7, §8, §9` | A | terminada | [`mejoras/informe-ronda7-a.md`](mejoras/informe-ronda7-a.md): `corrections.ts`, `cancellation.ts` y `quotes.ts`; casos 2.2a, 2.4a, 2.5a, 2.6a–b, 2.7a–b, 2.8a, 2.9a |
| Migración `0011` y operaciones de correcciones | B | terminada | [`mejoras/informe-ronda7-b.md`](mejoras/informe-ronda7-b.md): migración `0011` aditiva, `splitSupply`, `correctOrderConsumption`, `applyRecipeChange` (con `recipeImpact` en `saveProduct`), `undoCorrection` e historial; costo corregido en pedido, venta y Reportes; respaldo con las tablas nuevas; casos 2.2a, 2.4a, 2.5a |
| Cancelar con anticipo, cotizaciones, filamento sin pieza | C | terminada | [`mejoras/informe-ronda7-c.md`](mejoras/informe-ronda7-c.md): `cancelOrder` con anticipo y pérdida propuesta, cotizaciones (`/quotes`, aceptar en una transacción, variantes y productos nuevos), `logPrintRun` sin pieza, `GET /reports` con anticipos retenidos; casos 2.6a–b, 2.7a–b, 2.8a, 2.9a |
| Pantallas | D | igual a la maqueta de la ronda 7 | [`mejoras/informe-ronda7-d.md`](mejoras/informe-ronda7-d.md): dividir insumo, corregir lo gastado, aviso de receta, Correcciones, Cotizaciones (lista, editor, aceptar), cancelar con anticipo, impresión sin pieza y Reportes; comparadas a 1440/820/390 (diferencias aceptadas en el informe) |
| Revisión y flujos nuevos | E | terminada | [`mejoras/informe-ronda7-e.md`](mejoras/informe-ronda7-e.md): seguridad de lo nuevo (`security/ronda7.test.ts`), flujos de punta a punta de las fases D, textos y documentos. **Ronda 7 terminada** (resumen en el informe) |

## Ronda 7 · ajuste (`mejoras/ronda-7-ajuste.md`)

| Parte | Fase | Estado | Notas |
|---|---|---|---|
| Revisión, auditoría de costos y reglas | A | terminada | [`mejoras/informe-ronda7aj-a.md`](mejoras/informe-ronda7aj-a.md): `core/src/recalc.ts` (casos 2.1a–f), `frozen-costs.test.ts` (caso 2.2a) |
| Recalcular lo gastado y `correctCost` | B | terminada | [`mejoras/informe-ronda7aj-b.md`](mejoras/informe-ronda7aj-b.md): migración `0012`, `previewRecalcConsumption`, `recalcConsumption`, deshacer del tipo nuevo, `correctCost` en `splitSupply`; casos 2.1a–f |
| Pantallas | C | terminada | [`mejoras/informe-ronda7aj-c.md`](mejoras/informe-ronda7aj-c.md): «Recalcular lo gastado» (aviso, diálogo, «Todo cuadra»), casilla de costo al dividir, Correcciones; flujo e2e con los datos de §2.1. **Ajuste terminado** |
| Maquetas del ajuste y prueba intermitente | D | terminada | [`mejoras/informe-ronda7aj-d.md`](mejoras/informe-ronda7aj-d.md): pantallas comparadas con `recalcular*.html`; `flow-h-batch-order` era un error del producto (confirmar «Poner en producción» antes de saber el filamento) y se corrigió |

## Vista «Pedidos eliminados»

| Parte | Estado | Notas |
|---|---|---|
| `GET /orders/deleted`, pestaña «Eliminados» y «Restaurar» | terminada | `deletedOrderList`, `listDeletedOrders`; pruebas `sell.test.ts`, `tenancy-sell.test.ts`, `e2e/ronda7-deleted-orders.spec.ts`; `docs/06`, `12`, `13`, `decisiones.md` |

## Ronda 9 · Simplificar pantallas y pasos (`mejoras/ronda-9.md`)

| Parte | Fase | Estado | Notas |
|---|---|---|---|
| Línea base y herramientas de medida | 0 | terminada | [`mejoras/informe-ronda9-0.md`](mejoras/informe-ronda9-0.md): números con seed y v7, cuerpos de 19 formularios, capturas e identidad de píxeles, tiempos; `pnpm measure:r9` |
| Limpiar la ronda 8 | A | terminada | [`mejoras/informe-ronda9-a.md`](mejoras/informe-ronda9-a.md): no llegó nada al repositorio; sin migración |
| Menú de 12 y Materiales | B | terminada | [`mejoras/informe-ronda9-b.md`](mejoras/informe-ronda9-b.md): `/materiales`, switch `seg`, rutas de antes redirigen, cajones cerrados al entrar; números, cuerpos y píxeles iguales |
| Cuadrar | C | terminada | [`mejoras/informe-ronda9-c.md`](mejoras/informe-ronda9-c.md): menú «Cuadrar ▾» con cinco entradas, Historial fuera de Ajustes, «Por pedido» compartido; números, cuerpos y píxeles iguales; los clics por la cabecera suben 1 (anotado) |
| Producción y Registrar impresión | D | terminada | [`mejoras/informe-ronda9-d.md`](mejoras/informe-ronda9-d.md): la cola solo en Producción, Impresoras sin cola, Registrar impresión con las preguntas del plan; cuerpos, números y píxeles iguales; clics sin subir |
| Gastos y la ganancia | E | terminada | [`mejoras/informe-ronda9-e.md`](mejoras/informe-ronda9-e.md): casos 10.2–10.5 en `core`, migración `0013`, Salidas · Gastos de operación · Compra de material, «Dinero que entró y salió»; con el seed y v7 todos los números iguales |
| Cierre | F | terminada | [`mejoras/informe-ronda9-f.md`](mejoras/informe-ronda9-f.md): atención «N insumos no cuadran» en Inicio, textos y documentos; línea base contra final. No se corrió el e2e completo final ni el rendimiento de `/home` con 25 000 ventas |

## Ronda 10 · Imprimir con otro filamento (`mejoras/ronda-10.md`)

| Parte | Fase | Estado | Notas |
|---|---|---|---|
| Línea base y herramientas de medida | 0 | terminada | [`mejoras/informe-ronda10-0.md`](mejoras/informe-ronda10-0.md): números de pedidos, ventas y existencias con seed y v7, cuerpos de 9 formularios, capturas; `pnpm measure:r10` |
| Reglas | A | terminada | [`mejoras/informe-ronda10-a.md`](mejoras/informe-ronda10-a.md): `core/src/fil-swap.ts`, repisas por filamento en `stock.ts` y `orders.ts`; casos R10.1–R10.5 |
| Datos y operaciones | B | terminada | [`mejoras/informe-ronda10-b.md`](mejoras/informe-ronda10-b.md): migración `0014`, `filamentOverrides` en impresión, artículos y «Poner en producción», repisas en Existencias, densidad por material, `variant-by-filaments`, respaldo; sin cambio de filamento los números y cuerpos son los de antes |
| Registrar impresión y Poner en producción | C | terminada | [`mejoras/informe-ronda10-c.md`](mejoras/informe-ronda10-c.md): «Cambiar filamento» con la lista de siempre, gramos por densidad, rollo y faltante del elegido; color del trabajo en la cola; cuerpos, números y píxeles de las 6 pantallas iguales |
| Pedidos, ventas y Existencias | D | terminada | [`mejoras/informe-ronda10-d.md`](mejoras/informe-ronda10-d.md): «Cambiar filamento» en el artículo (armar y página del pedido, con precio), Existencias por filamento con cajón propio, «¿Cuál?» al vender, ajustar por filamento, densidad en el cajón del filamento; casos 10.3–10.5 en pantalla; cuerpos, números y píxeles de las 6 pantallas iguales |
| Variantes rápidas | E | terminada | [`mejoras/informe-ronda10-e.md`](mejoras/informe-ronda10-e.md): «+ Variante» con «¿Qué cambia?» (Solo el filamento · Más cosas), la casilla «Guardar también como variante» en Registrar impresión, «Ya tienes la variante» con Usarla; variante de solo filamento en 3 toques sin escribir; cuerpos, números y píxeles de las 6 pantallas iguales |
| Cierre | F | terminada | [`mejoras/informe-ronda10-f.md`](mejoras/informe-ronda10-f.md): documentos de §8, tabla línea base → final (números, cuerpos y píxeles de las 6 pantallas iguales; 1299 unidades, 314 e2e, 48 de clics, 270 KB), «Ya tienes la variante» solo para Existencias al registrar; `pnpm audit` en rojo esperando decisión |

## Ronda 10 · Producir y vender con más flexibilidad (`mejoras/ronda-10.md`, ciclo `ronda10pv`)

| Parte | Fase | Estado | Notas |
|---|---|---|---|
| Línea base y herramientas de medida | 0 | terminada | [`mejoras/informe-ronda10pv-0.md`](mejoras/informe-ronda10pv-0.md): números de piezas, impresoras, filamentos, insumos, impresiones y Reportes (seed y v7), cuerpo de guardar pieza; `pnpm measure:r10pv`; 1300 unidades, 315 e2e |
| Reglas | A | terminada | [`mejoras/informe-ronda10pv-a.md`](mejoras/informe-ronda10pv-a.md): `core/src/plates.ts` (preparación, partes, reparto de la placa, partes que se juntan) y `core/src/options.ts`; casos P1–P5 y O1–O2; F1–F5 = R10.1–R10.5 |
| Datos y operaciones | B | terminada | [`mejoras/informe-ronda10pv-b.md`](mejoras/informe-ronda10pv-b.md): migración `0015`, `logPlate`, `listPartStock`, `discardParts`, opciones en ventas y pedidos, preparación compartida en pedidos, exportar e importar; números y cuerpos iguales; 1351 unidades, 315 e2e |
| Placas | C | terminada | [`mejoras/informe-ronda10pv-c.md`](mejoras/informe-ronda10pv-c.md): la pieza con preparación y tiempo por color, «Registrar placa» (P2 y P3 en pantalla), «Agregar otra pieza a la placa», «En partes» con P4; números y cuerpos iguales; 1362 unidades, 318 e2e |
| Opciones | D | terminada | [`mejoras/informe-ronda10pv-d.md`](mejoras/informe-ronda10pv-d.md): la pieza con «Opciones al vender» y su rango, vender y pedir con opciones por línea («Otra correa»), O1 y O2 en pantalla, «Correa: Negra» en la venta y el pedido; números y cuerpos iguales; 1368 unidades, 322 e2e |
| Filamento en placas | E | terminada | [`mejoras/informe-ronda10pv-e.md`](mejoras/informe-ronda10pv-e.md): «Cambiar filamento» en cada renglón de la placa (gramos por densidad, su rollo, su repisa), el renglón de pedido en el filamento de su artículo; F3–F5 en pantalla siguen en verde; números y cuerpos iguales; 1372 unidades, 324 e2e |
| Variantes en placas | F | terminada | [`mejoras/informe-ronda10pv-f.md`](mejoras/informe-ronda10pv-f.md): «Guardar también como variante» y «Ya tienes la variante» con «Usarla» en cada renglón de la placa; la variante rápida (3 toques) ya estaba; números y cuerpos iguales; 1374 unidades, 326 e2e |
| Cierre | G | terminada | [`mejoras/informe-ronda10pv-g.md`](mejoras/informe-ronda10pv-g.md): documentos de §10, revisión del código (un arreglo: el renglón de parte manda solo su filamento), tabla línea base → final (números, cuerpos y capturas iguales; 1375 unidades, 326 e2e, 48 de clics, 282.9 KB); `pnpm audit` en rojo esperando decisión |

## Ronda 11 · Opciones que son productos (`mejoras/ronda-11.md`)

| Parte | Fase | Estado | Notas |
|---|---|---|---|
| Línea base y herramientas de medida | 0 | terminada | [`mejoras/informe-ronda11-0.md`](mejoras/informe-ronda11-0.md): copia de datos con opciones de la ronda 10, números, 15 cuerpos, 114 capturas; `pnpm measure:r11`; 1377 unidades, 354 e2e |
| Reglas | A | terminada | [`mejoras/informe-ronda11-a.md`](mejoras/informe-ronda11-a.md): `core/src/options.ts` (qué usa una opción, grupos de varias, agotada, rango, ciclos) y `plates.ts › colourRows`; casos M1, M2, L1, L2, C1; números, cuerpos y capturas iguales; 1399 unidades |
| Datos y operaciones | B | terminada | [`mejoras/informe-ronda11-b.md`](mejoras/informe-ronda11-b.md): migración `0016`, opciones de producto y grupos de varias en guardar pieza, vender y pedir (piezas de las opciones como artículos del pedido), `PRODUCT_USED_AS_OPTION`, exportar e importar; números (más `count: 1`), cuerpos y capturas iguales; 1416 unidades, 355 e2e |
| La pieza y el grupo | C | terminada | [`mejoras/informe-ronda11-c.md`](mejoras/informe-ronda11-c.md): grupo con «¿Cuántas se eligen?» y «Se pueden repetir», opción «¿Qué usa?» con producto y filamento, rango «Más el llavero (…) y 3 teclas (…)», Existencias «Va como opción en …»; números, cuerpos y capturas iguales; 1419 unidades, 358 e2e |
| Vender, pedir y Reportes | D | terminada | [`mejoras/informe-ronda11-d.md`](mejoras/informe-ronda11-d.md): producto como opción (Hay, agotada, se aparta o se imprime en pedidos), − / + con «Elige N · llevas M», «Para las opciones de …» en el pedido, opciones en ticket y documentos, Reportes «usada en opciones»; números, cuerpos y capturas iguales; 1423 unidades, 362 e2e |
| Varios colores en la placa | E | terminada | [`mejoras/informe-ronda11-e.md`](mejoras/informe-ronda11-e.md): switch «Un color · Varios colores» en el renglón de la placa, «Cambia», una línea por color y «Otro color»; se guarda como un renglón por color (`logPlate` igual); caso C1 846 min; números, cuerpos y capturas iguales; 1425 unidades, 363 e2e |
| Cierre | F | terminada | [`mejoras/informe-ronda11-f.md`](mejoras/informe-ronda11-f.md): documentos de §10, revisión del código (4 defectos y un hueco corregidos con prueba), tabla línea base → resultado: 1377 → 1430 unidades, 354 → 363 e2e, números, cuerpos y capturas iguales, JS 283.2 → 289.7 KB |

## Ronda 12 · Costo real de existencias (`mejoras/ronda-12.md`)

| Parte | Fase | Estado | Notas |
|---|---|---|---|
| Línea base y herramientas de medida | 0 | terminada | [`mejoras/informe-ronda12-0.md`](mejoras/informe-ronda12-0.md): valor de Existencias y costo de cada venta en JSON (semilla, v7 y copia con placas), escenario «placa nueva», 126 capturas; `pnpm measure:r12`; 1431 unidades, 376 e2e |
| Reglas | A | terminada | [`mejoras/informe-ronda12-a.md`](mejoras/informe-ronda12-a.md): `core/src/stock-cost.ts` (promedio sumando el libro, costo de regreso, costo de referencia, lote de la última placa, piezas de partes); casos R1–R7; números, cuerpos y capturas iguales; 1452 unidades |
| Datos y operaciones | B | terminada | [`mejoras/informe-ronda12-b.md`](mejoras/informe-ronda12-b.md): migración 0017 (`unit_cost_cents`, `stock_opening`), cada movimiento con su costo en su transacción (`writeStock`), vender de Existencias al promedio, devolver al costo con que salió, promedio y valor en la API y Reportes; con los datos que existen todo igual; «placa nueva» $7.33 → $5.88 (R2); 1466 unidades |
| Existencias y ventas | C | terminada | [`mejoras/informe-ronda12-c.md`](mejoras/informe-ronda12-c.md): «Costo promedio $X c/u · valor $Y» en la lista y el cajón, movimientos con Costo c/u · Hay · Promedio, el armador vende al promedio («promedio de las {n} en existencias»), opción que es producto al promedio; R1, R2, R5 en e2e; 1474 unidades, 379 e2e |
| La pieza, Productos e Inicio | D | terminada | [`mejoras/informe-ronda12-d.md`](mejoras/informe-ronda12-d.md): bloque «Costo real · de lo que ya imprimiste» en la pieza, ganancia, margen y mínimo con el costo de referencia (R6), Productos «con el costo real», Inicio con el piso real; con lo de antes la pieza queda idéntica; 1483 unidades, 381 e2e |
| Pedido | E | terminada | [`mejoras/informe-ronda12-e.md`](mejoras/informe-ronda12-e.md): «Usar lo de la última placa» en el lote del pedido y al poner en producción (R7: 3 h y 200 g, costo por pieza de la placa); piezas por partes; 2 toques + 1 campo en vez de 2 + 4; 1490 unidades, 385 e2e |
| Cierre | F | terminada | [`mejoras/informe-ronda12-f.md`](mejoras/informe-ronda12-f.md): documentos de §10, revisión del código (placas sin insumos y placas de antes en «Última placa»: corregidos con migración 0018 y pruebas), tabla línea base → resultado: 1431 → 1492 unidades, 376 → 385 e2e, números iguales salvo la placa nueva ($7.33 → $5.88), JS 289.9 → 291.8 KB |

## Correcciones tras el uso real

| Parte | Estado | Notas |
|---|---|---|
| Registrar impresión rechazaba gramos con dos decimales; el aviso quedaba detrás del cuadro | terminada | 2026-12-03, `.dmg` 0.8.1. `docs/decisiones.md`; pruebas en `PrintRunDialog.test.tsx`, `helpers.test.tsx`, `e2e/ronda9-production.spec.ts`. Falta la confirmación con el registro real |
