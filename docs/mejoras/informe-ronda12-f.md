# Informe · Ronda 12 (costo real de existencias) · Fase F · Cierre

**Qué se hizo en esta fase:** textos y documentos al día, una revisión independiente del código de la ronda (y sus arreglos), la medida final y esta tabla.

## La ronda en una línea

Lo que entra a Existencias guarda su **costo real** y sale al **costo promedio** de su repisa (valor = piezas × promedio), como el costo por gramo de un filamento, sin pasos nuevos. Lo impreso para un pedido conserva su costo. La pieza muestra **«Costo real · de lo que ya imprimiste»** y su ganancia, Productos e Inicio usan el costo de referencia. En el pedido, **«Usar lo de la última placa»** llena el lote con un toque. Con los datos que existen **ningún número cambia hasta registrar una placa nueva**.

## Línea base → resultado

| Medida | Línea base (`0-antes`) | Resultado (`f-despues`) | Por qué |
|---|---|---|---|
| Pruebas de unidad | 1431 (7 omitidas) | **1492** (7 omitidas) | casos R1–R7 en `core` (A) y las pruebas de cada fase |
| e2e | 376 (5 omitidas) | **385** (5 omitidas) | R1, R2, R5 (C), R6 (D), R7 (E) en la interfaz y 2 flujos de clics |
| Números r9, r10, r10pv, r11 | iguales a sus bases | **iguales** | con los datos que existen nada cambia |
| Números r12 · semilla, v7, copia con placas | valor de Existencias semilla $546.94 / $546.99 · v7 $546.94 / $546.99 · copia $616.25 / $616.27; 25 / 25 / 29 ventas | **iguales** | el promedio inicial es el costo con que hoy se vende |
| **Placa nueva** (copia: 7 llaveros a $7.33 + placa de 20 con 3 h y 200 g, vender 1 a $90) | tras la placa 27 × $7.33 (valor $197.91); la venta cuesta **$7.33**, ganancia $82.67 | promedio **$5.88**, valor de Existencias **$158.78**; la venta cuesta **$5.88**, ganancia **$84.12** | **la única diferencia que pide la ronda** (`R12_EXPECTED = ['$.newPlate.sale']`): lo que entra desde una placa nueva vale su costo real |
| Cuerpos de las operaciones | 15 formularios | **iguales** | lo de siempre manda lo mismo |
| Capturas | 126, 18 identidades | **126, las 18 identidades iguales** | cambian solo las pantallas que la ronda toca: el cajón y la lista de Existencias (promedio, valor, movimientos con costo), vender al promedio, la pieza con «Costo real», el lote con «Usar»; y las de la ronda 11 cuyo llavero entró por una placa con costo real. Las demás diferencias son la fecha del día, desplazamiento o ruido |
| Clics y accesibilidad | 48 pruebas, 0 fallas | **50, 0 fallas** | lote de un pedido: escrito = 2 toques + 4 campos; **con «Usar» = 2 toques + 1 campo** |
| JS inicial (gzip) | 289.9 KB | **291.8 KB** / 350 | |
| Lint | 0 errores | **0 errores** (76 avisos, uno menos) | |
| `pnpm security` | rojo solo en `pnpm audit` | **igual** | ninguna dependencia nueva; 243 pruebas de seguridad verdes |
| Migraciones | 0016 | **0017** (`stock_movement.unit_cost_cents`, `stock_opening`) y **0018** (`print_run.real_cost_cents`) | solo agregan; probadas con el respaldo v7 y las placas de la ronda 10 |

Detalle: `medidas-ronda12/0-antes.json` y `f-despues.json`, capturas en `medidas-ronda12/capturas/`.

## Las fases

| Fase | Qué | Informe |
|---|---|---|
| 0 | Línea base y herramientas (`pnpm measure:r12`) | `informe-ronda12-0.md` |
| A | Reglas en `core` (`stock-cost.ts`): promedio, regreso, referencia, lote de la última placa; R1–R7 | `informe-ronda12-a.md` |
| B | Migración 0017, cada movimiento con su costo en su transacción, vender al promedio, devolver al costo con que salió, exportar e importar | `informe-ronda12-b.md` |
| C | Existencias con promedio y valor, movimientos con costo; el armador vende al promedio | `informe-ronda12-c.md` |
| D | «Costo real» en la pieza; ganancia, Productos e Inicio con el costo de referencia | `informe-ronda12-d.md` |
| E | «Usar lo de la última placa» en el pedido y al poner en producción | `informe-ronda12-e.md` |
| F | Cierre y revisión | este |

## Revisión (esta fase)

Una revisión independiente del diff de la ronda encontró y se arregló (`decisiones.md › Ronda 12 · Fase F`):

1. **Las placas costeaban sin insumos** (venía de la ronda 10; desde la fase B ese es el costo con que entran a Existencias). Ahora `logPlate` y `logPrintRun` cargan los insumos de sus piezas. Prueba: la misma pieza con una argolla de $2.00 entra y sale como «Última placa» exactamente lo que cuesta de más sola.
2. **Las placas de antes cambiaban la ganancia de la pieza sin placa nueva** (la fase D leía el costo que ya guardaban las placas de la ronda 10). Ahora «Última placa» solo lee `print_run.real_cost_cents` (migración 0018), escrito desde la ronda 12; las de antes quedan nulas. Probado en la migración con una placa de la ronda 10.
3. **Una impresión de prueba no es «Última placa».**

No se cambió, y conviene que la persona lo vea: el atajo «Precio mínimo» de la pieza sigue calculándose con el costo de una sola mientras el aviso de abajo usa el costo real (sugerir el precio con el costo real está fuera de la ronda).

## Documentos

`04` (costo de las existencias, referencia, «Usar», R1–R7; nota del lote de la ronda 5) · `05` (0017 y 0018) · `06` (Inicio, Productos, la pieza, armar venta y pedido, poner en producción, Existencias) · `12` (`GET /stock`, `/stock/:id`, `/products`, `/products/:id`, `/products/options`, `createSale`) · `13` (§9.23–9.25) · `decisiones.md` (una entrada por fase) · `progreso.md` · `prompts.md` (§15) · `docs/README.md` · `CLAUDE.md` (línea de rondas) · `bitacora.md`.

## Qué revisar (§11 de la ronda)

- Abrir el llavero de 4 colores y ver «Costo real»; registrar una placa de 20 con lo del laminador y ver que el promedio de Existencias baja; venderlo a $30 y ver la ganancia real; armar un pedido de 20 y tocar «Usar lo de la última placa».
- **Hacer una copia de seguridad desde Ajustes antes de abrir la versión nueva** (migraciones 0017 y 0018). Con los datos reales no cambia ningún número hasta la primera placa nueva.
- Lo marcado para revisión está en `decisiones.md` (fases B–F): el pedido toma el promedio al armarse (no al entregarse), qué es «Última placa», cuándo aparece el bloque, el atajo de precio mínimo.
