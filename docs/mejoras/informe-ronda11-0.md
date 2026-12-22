# Informe · Ronda 11 (opciones que son productos) · Fase 0 · Línea base

**Qué se hizo:** nada del producto. La planeación (`docs: ronda 11 planning`: `docs/mejoras/ronda-11.md`, las maquetas de `reference/ronda-11/`, la línea de `CLAUDE.md`), las herramientas para medir lo que toca esta ronda y la línea base sobre `main` (después de los arreglos de la placa, 0.10.1).

## Herramientas

| Qué | Dónde |
|---|---|
| Recolector de la ronda | `scripts/measure-ronda11.mjs`; `pnpm measure:r11 <fase> <antes\|despues>` escribe en `medidas-ronda11/` |
| **Copia de datos con opciones de la ronda 10** (pedido por el plan): tres insumos de correa, «Llavero con correa (r10)» con un grupo obligatorio con insumos y uno opcional con costo escrito, ventas con opciones (O1, una con pago parcial, una devuelta con reingreso, una eliminada), pedidos entregado, aceptado y cancelado, y una placa de dos renglones | `packages/server/test/ronda11-numbers.test.ts` (los arma por la API sobre la semilla) → `medidas-ronda11/datos-r10-opciones.json` (exportación) y `medidas-ronda11/numeros-base.json` (piezas, existencias, ventas, pedidos, insumos, totales y Reportes, con nombres en lugar de ids). Si la copia existe, la importa en otro negocio y exige que lo importado mida lo mismo que lo armado |
| Cuerpos de lo que toca esta ronda sin lo nuevo: guardar pieza con opciones, vender y pedir con opciones, aceptar el pedido, placa de dos renglones | `e2e/ronda11-bodies.spec.ts` → `medidas-ronda11/cuerpos-base.json` |
| Capturas de las pantallas de esta ronda: pieza con opciones, grupo, vender, pedido nuevo y pedido con opciones, placa, Existencias, Reportes (×1440, 820, 390) | `e2e/ronda11-shots.spec.ts` → `capturas/<fase>-<cuándo>/r11-*.png` |
| Lo de antes (números r9, r10 y r10pv, cuerpos, capturas con identidades de píxeles, clics, accesibilidad, tamaño) | igual que en la ronda 10, comparado con sus mismas líneas base |

## Línea base (`0-antes`)

| Medida | Valor |
|---|---|
| Pruebas | **1377 unidades** (7 omitidas) y **354 e2e** (5 omitidas, 15 min); `failure-states › «Guardando…»` falló una vez en la corrida completa y pasó aislada (la misma prueba inestable de `informe-ronda10pv-g.md`) |
| Números (r9, r10, r10pv y los nuevos de r11, seed, v7 y la copia con opciones) | iguales a sus líneas base |
| Cuerpos | 15 formularios (12 pruebas) |
| Capturas | 114, con 18 identidades de píxeles en 0 |
| Clics y accesibilidad | 48 pruebas, 0 fallas |
| JS inicial (gzip) | 283.2 KB / 350 |

Detalle en `medidas-ronda11/0-antes.json`; capturas en `medidas-ronda11/capturas/0-antes/`.

## Decisiones

- **Nombre del ciclo: `ronda11`** (fases 0 y A–F, etiquetas `antes-ronda11-<fase>`).
- **La copia de datos de la ronda 10 se genera, no se toma de los datos reales:** el plan pide «una copia de datos de la ronda 10 que tenga grupos y ventas con opciones»; los datos reales son intocables, así que se arma con la API sobre la semilla de desarrollo y se guarda exportada. Las fases siguientes la importan (con la migración nueva) y comparan.
