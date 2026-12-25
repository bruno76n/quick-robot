# Informe · Ronda 12 (costo real de existencias) · Fase 0 · Línea base

**Qué se hizo:** nada del producto. La planeación (`docs: ronda 12 planning`: `docs/mejoras/ronda-12.md`, las maquetas de `reference/ronda-12/`, la línea de `CLAUDE.md`), las herramientas para medir lo que toca esta ronda y la línea base sobre `main` (ronda 11 y el arreglo de «Varios colores» con una pieza, 0.11.0). Las maquetas `pieza.html`, `existencias.html`, `vender.html` y `pedido-lote.html` se abrieron en 1440, 820 y 390 antes de empezar.

## Herramientas

| Qué | Dónde |
|---|---|
| Recolector de la ronda | `scripts/measure-ronda12.mjs`; `pnpm measure:r12 <fase> <antes\|despues>` escribe en `medidas-ronda12/` |
| **Valor de Existencias y costo de cada venta en JSON** (lo que faltaba para medir) en la semilla, el respaldo v7 y la copia con placas de la ronda 10: cada repisa (piezas, costo por pieza, valor), el valor de Reportes, cada venta y pedido con el costo de cada artículo, Productos y las atenciones de Inicio | `packages/server/test/ronda12-numbers.test.ts` → `medidas-ronda12/numeros-base.json`. Comprueba además que el valor que suman los cajones es el de Reportes |
| **Escenario «placa nueva»** sobre la copia: «Llavero sin opciones (r10)» (7 en existencias a $7.33) recibe una placa de 20 con 3 h y 200 g del laminador y se vende 1 a $90. Hoy: la venta toma $7.33 (el costo de una sola) aunque la placa salió más barata | el mismo, `newPlate` |
| Capturas de lo que toca esta ronda: la pieza, Existencias con el cajón, vender de existencias, el lote de un pedido de 20 (×1440, 820, 390), con un llavero de 4 colores impreso en placa de 20 y luego uno solo | `e2e/ronda12-shots.spec.ts` → `capturas/<fase>-<cuándo>/r12-*.png` |
| Lo de antes (números r9, r10, r10pv y r11; cuerpos; capturas con identidades de píxeles; clics; accesibilidad; tamaño) | igual que en la ronda 11, comparado con sus mismas líneas base |

## Línea base (`0-antes`)

| Medida | Valor |
|---|---|
| Pruebas | **1431 unidades** (7 omitidas) y **376 e2e** (5 omitidas, 13.7 min) |
| Números (r9, r10, r10pv, r11 y los nuevos de r12) | iguales a sus líneas base |
| Valor de Existencias (cajones / Reportes) | semilla **$546.94 / $546.99** · v7 **$546.94 / $546.99** · copia con placas **$616.25 / $616.27** (los cajones redondean el costo de cada repisa al centavo) |
| Ventas medidas | semilla 25, v7 25, copia 29 |
| Placa nueva (hoy) | antes 7 × $7.33; tras la placa 27 × $7.33; la venta de 1 a $90 cuesta **$7.33** |
| Cuerpos | 15 formularios (12 pruebas) |
| Capturas | 126 (114 de antes y 12 nuevas), con 18 identidades de píxeles en 0 |
| Clics y accesibilidad | 48 pruebas, 0 fallas |
| JS inicial (gzip) | 289.9 KB / 350 |

Detalle en `medidas-ronda12/0-antes.json`; capturas en `medidas-ronda12/capturas/0-antes/`.

## Lo que se vio en las capturas de hoy

- La pieza: el llavero de 4 colores de la prueba cuesta $39.63 de una sola y con precio $30 la tarjeta marca **«Ganancia −$9.63»** y «Con este precio hay una pérdida de $9.63 por pieza», aunque las 21 piezas en existencias salieron casi todas de una placa barata: es el problema de la ronda.
- Existencias: el cajón dice «Costo $39.64» y «costo $832» de valor; los movimientos no tienen costo.
- Pedido de 20: con las 21 en existencias el armador saca todo de existencias y no muestra el lote; para la captura se pide imprimir las 20.

## Decisiones

- **Nombre del ciclo: `ronda12`** (fases 0 y A–F, etiquetas `antes-ronda12-<fase>`).
- **La copia «con placas de la ronda 10» es la de la ronda 11** (`medidas-ronda11/datos-r10-opciones.json`, exportación con una placa de dos renglones a existencias, ventas y pedidos): ya está versionada, se generó sin datos reales y es la forma en que esos datos llegan a una versión nueva.
- **El escenario «placa nueva» es lo único que esta ronda debe cambiar** (§8): su número de hoy queda en la línea base para que el informe de la fase B muestre el antes → después.

## Para la siguiente fase

Fase A: en `core`, con las pruebas primero, el promedio con cada entrada y salida (R1, R2, R3, R5), lo de pedido sin promedio (R4), el costo de referencia (R6) y la sugerencia (R7).
