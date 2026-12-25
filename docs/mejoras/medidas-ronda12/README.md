# Medidas de la ronda 12 · Costo real de existencias

La ronda 12 (`../ronda-12.md`: lo que entra a Existencias guarda su costo real y sale al costo promedio; la pieza muestra «Costo real»; «Usar lo de la última placa» en el pedido) se construye en fases **0, A–F** con el ciclo **medir antes → construir → medir después → comparar** (`../ronda-12.md §8`). Informes `../informe-ronda12-<fase>.md`, etiquetas `antes-ronda12-<fase>`.

Usa las herramientas de las rondas 9, 10 y 11 (`../medidas-ronda11/README.md`), con sus mismas líneas base, y agrega:

| Archivo | Qué es | Quién lo escribe |
|---|---|---|
| `numeros-base.json` | Lo que toca el costo de Existencias en tres juegos de datos: la semilla, un negocio restaurado de `reference/mockup-backup-v7.json` y la copia de datos de la ronda 10 con placas (`../medidas-ronda11/datos-r10-opciones.json`). En cada uno: cada repisa con sus piezas, su costo por pieza y su valor; el valor de Existencias de Reportes; cada venta y pedido con el costo de cada artículo; costo y ganancia de Productos; las atenciones de Inicio. Y el escenario «placa nueva» sobre la copia: una placa de 20 cuyo laminador da 3 h y 200 g, y una venta de existencias | `R12_WRITE_BASE=1` en `packages/server/test/ronda12-numbers.test.ts` |
| `<fase>-<antes\|despues>.json` y su carpeta | Lo de la ronda 11 (números r9, r10, r10pv y r11; cuerpos; capturas; clics y accesibilidad; tamaño) más `numeros-r12.json` | `pnpm measure:r12 <fase> <antes\|despues>` |
| `capturas/<fase>-<antes\|despues>/` | Las de las rondas 9, 10 y 11 y las de esta (`r12-*`: la pieza, Existencias con el cajón de la pieza, vender de existencias y el lote de un pedido de 20) en 1440, 820 y 390 | el recolector (`e2e/ronda12-shots.spec.ts`) |

Variables: `R12_WRITE_BASE=1` (línea base), `R12_OUT` (números), `R12_STRICT=1` (una llave nueva también falla), `R12_EXPECTED` (rutas, separadas por coma, cuyo cambio pidió la fase; también la lista `R12_EXPECTED` de la prueba).

Solo se versionan las capturas `0-antes` y `f-despues`.
