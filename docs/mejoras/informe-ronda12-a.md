# Informe · Ronda 12 (costo real de existencias) · Fase A · Reglas

**Qué se hizo:** solo `core`, con las pruebas primero (`packages/core/test/ronda12.test.ts`, 21 pruebas, una de propiedades con fast-check). Nada del servidor ni de la interfaz.

| Regla | Dónde | Casos |
|---|---|---|
| El promedio de una repisa sale de sumar su libro: entradas con costo lo mueven, entradas sin costo entran al promedio (o al costo de la pieza si no hay), salidas al promedio sin moverlo; valor = piezas × promedio; al llegar a cero la siguiente entrada con costo lo pone | `core/src/stock-cost.ts › stockCost`, `entryAverage` | R1, R2, R3, R4, propiedad «el valor siempre cuadra y una salida nunca mueve el promedio» |
| Costo con que regresa una venta cancelada o devuelta: el promedio con que salió (null si salió antes de la ronda: regresa al promedio) | `returnCost` | R5 |
| Costo de referencia: existencias → última placa → una sola; los reales al centavo | `referenceCost` | R6 |
| «Usar lo de la última placa»: lo que dio por pieza × piezas por imprimir, como lote de la ronda 5 | `batchFromLastPlate` (+ `costWithBatch` de siempre) | R7 ($5.00 con la fórmula del lote = lo que la placa dio a cada pieza) |
| Pieza completa de partes: partes + extras e insumos, con reserva de fallos | `assembledPieceCost` | — |

## Antes → después

| Medida | 0 · antes | A · después | Por qué |
|---|---|---|---|
| Unidades | 1431 | **1452** | +21 de esta fase |
| e2e | 376 | no corre | la fase solo agrega funciones de `core` que nadie llama todavía |
| Números r9, r10, r10pv, r11, r12 | iguales a sus líneas base | **iguales** | — |
| Cuerpos | 15 formularios | **iguales** | — |
| Capturas | 126, 18 identidades en 0 | **126, 18 en 0** | — |
| Clics y accesibilidad | 48, 0 fallas | **48, 0 fallas** | — |
| JS inicial (gzip) | 289.9 KB | **289.9 KB** | la interfaz no importa nada nuevo |

Ninguna diferencia fuera de las pruebas nuevas. Detalle en `medidas-ronda12/a-despues.json`.

## Decisiones

En `docs/decisiones.md › Ronda 12 · Fase 0 y A`: el promedio no se guarda en una tabla (no hay tabla de existencias: se suma el libro, cada movimiento nuevo guarda su costo); entradas sin costo = al promedio; el valor inicial de lo viejo se fija con la primera entrada con costo; orden de registro; costo de referencia al centavo (por eso R6 da $9.11 como el plan); «Llevar existencias de otra pieza» es un conteo inicial; piezas de partes.

`docs/04 §5 › Costo de las existencias` tiene la regla y los casos R1–R7; la nota del §4 dice que las piezas de Existencias de un artículo con lote usan el promedio.

## Para la siguiente fase

Fase B: migración (columna `unit_cost_cents` en `stock_movement` y el valor inicial por repisa), cada operación que mueve existencias con su costo en la misma transacción, exportar e importar. Con los datos que existen, todos los números iguales; en la copia, el escenario «placa nueva» cambia como el caso R2.
