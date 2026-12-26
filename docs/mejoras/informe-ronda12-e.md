# Informe · Ronda 12 (costo real de existencias) · Fase E · «Usar lo de la última placa»

**Qué se hizo:** al armar un pedido o al ponerlo en producción, el lote de un artículo que se imprime ofrece **«Usar lo de la última placa»** con lo que dio por pieza; un toque llena el lote de la ronda 5 con esos números × las piezas por imprimir, y se puede corregir. Sin pasos nuevos: va dentro del cuadro «Impresión de N piezas» de siempre.

| Parte | Dónde |
|---|---|
| La última placa de una pieza, por ranura (con los gramos de un filamento repartidos entre las ranuras que lo usan); una pieza por partes suma la última de cada parte; sin una parte, nada | `server/views/real-cost.ts › lastPrintOf, withLastPrint`; `GET /products/:id › lastPrint` |
| Leerla en los filamentos con que se imprime el artículo y llenar el lote (core `batchFromLastPlate`, caso R7) | `builder/batch.ts › lastPlateHint, draftFromLastPlate` |
| La sugerencia («30 oct · 20 piezas · 3 h · 200 g → 9 min y 10 g c/u» · **Usar**) y la columna «De la última placa» | `builder/BatchBox.tsx › LastPlate`, `batch.css › .lote-sg` |
| En el armador del pedido y en «Poner en producción» | `BuilderPage.tsx › pieceDef`, `orders/OrderDialogs.tsx`, `StartSpools.tsx › usePieceFilaments().lastPrint` |
| Textos | `es.ts › screens.builder.batch.useLast`, `use`, `lastMeta`, `lastMetaParts`, `lastEach`, `fromLast` (`docs/13 §9.25`) |

**Pruebas nuevas:** `server/test/usecases/ronda12-e.test.ts` (R7: 20 piezas, 3 h, 130 g + 70 g; por partes 10 min, 9 g + 5 g por pieza; sin una parte o nunca impresa, nada; el pedido de 20 con el lote lleno cuesta por pieza lo que dio la placa, ±1 centavo), `apps/web/.../batch-r12.test.ts` (ranuras a filamentos, otro filamento, dos ranuras del mismo; R7: 3 h y 200 g; 7 piezas: 1 h 3 min, 45.5 g y 24.5 g), `e2e/ronda12-order.spec.ts` (R7 en el armador: «Usar» llena 3 h, 130 g y 70 g, «De la última placa» y el costo por pieza es el de la placa, se puede corregir; también al poner en producción), `e2e/clicks/orders.spec.ts › lote de un pedido` (dos flujos medidos, abajo).

## Antes → después

«Antes» es la medida `d-despues`.

| Medida | D · después | E · después | Por qué |
|---|---|---|---|
| Unidades | 1483 | **1490** (7 omitidas) | +3 (servidor) +4 (web) de esta fase |
| e2e | 381 | **385** (5 omitidas) | +2 de esta fase y los 2 flujos de clics |
| Números r9–r12 | iguales | **iguales** (0 diferencias) | la pieza solo agrega `lastPrint` |
| Cuerpos | 15 | **iguales** | |
| Capturas | 126 (18 de identidad) | **126, las 18 de identidad iguales**. Cambian solo por desplazamiento del mismo contenido (`cajon-existencias` ×3, `ajustar-existencias-pieza` ×2 que lo tiene detrás, `r12-pedido-lote-1440`, que no llega al cuadro) o ruido (`vender-820`). El cuadro con la sugerencia se revisó con la captura de la e2e (igual a la maqueta `pedido-lote.html`) | |
| Clics y accesibilidad | 48, 0 fallas | **50, 0 fallas** | +2 flujos: pedido de 50 de una pieza con placa, **escribir el lote = 2 toques + 4 campos** (cantidad, horas, minutos, gramos); **con «Usar» = 2 toques + 1 campo** (la cantidad): 3 campos y lo que se escribe, menos |
| JS inicial (gzip) | 291.3 KB | **291.8 KB** | |

Después de medir, la prueba de tokens pidió el radio de la sugerencia con `--r-in` (no `10px`): se cambió en `batch.css` y se repitieron la prueba de tokens y `ronda12-order.spec.ts` en verde (solo CSS: no cambia el JS ni las capturas medidas).
| Lint | 0 errores, 77 avisos | **0 errores, 76 avisos** | |
| `pnpm security` | rojo solo en audit | **igual** (rojo solo en `pnpm audit`, 47 avisos; 243 pruebas de seguridad verdes) | ninguna dependencia nueva |

Detalle en `medidas-ronda12/e-despues.json`.

## Decisiones

En `docs/decisiones.md › Ronda 12 · Fase E`: qué placa (la de la fase D) y cómo se leen sus gramos por ranura en los filamentos del artículo; piezas por partes; dónde va la sugerencia y por qué se reutiliza la tabla del cuadro en vez del diálogo de la maqueta; el armador solo sin «Cambiar filamento», como desde la ronda 10; la medida de clics.

Documentos: `06` (§4.2 «Impresión de N piezas», §5.1 Poner en producción), `12` (`GET /products/:id › lastPrint`), `13` (§9.25).

## Para la siguiente fase

Fase F: textos, documentos (04, 05, 06, 12, 13, prompts, README), revisión y la tabla final línea base → resultado.
