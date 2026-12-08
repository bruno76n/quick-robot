# Informe · Ronda 10 · Fase 0 · Línea base

**Qué se hizo:** nada del producto. Herramientas para medir lo que toca esta ronda (`ronda-10.md §6`) y la línea base sobre el repositorio de hoy (commit `a311cb3`, la corrección de gramos de impresión publicada).

## Herramientas (se usan en cada fase)

| Qué | Dónde | Cómo se corre |
|---|---|---|
| Números de pedidos (lista y detalle: artículos, costo, ganancia, lo que sale de Existencias, lo libre), ventas (lista y detalle) y existencias de cada pieza (apartadas, para qué pedido, movimientos) con el seed **y** con `reference/mockup-backup-v7.json`, más los totales de Producción | `packages/server/test/ronda10-numbers.test.ts` | Corre con `pnpm test` y falla si un número cambia o desaparece frente a `medidas-ronda10/numeros-base.json` (`R10_STRICT=1` prohíbe también agregar) |
| Los números de la ronda 9 (Reportes, Gastos, Existencias, Filamentos, Insumos, costo de cada pieza, Inicio) | `packages/server/test/ronda9-numbers.test.ts` | Igual que en la ronda 9 |
| Cuerpos **sin cambiar el filamento**: Registrar impresión (Existencias bien y falló, Pedido falló), Nuevo pedido, Cliente aceptó, Poner en producción, Vender de existencias, Ajustar existencias (regalo y conteo) | `e2e/ronda10-bodies.spec.ts` + `e2e/support/ronda10-doors.ts` | Compara con `medidas-ronda10/cuerpos-base.json` |
| Capturas en 1440, 820 y 390 de las pantallas y diálogos de la ronda 9 (con su identidad de píxeles de Productos, la pieza, Ventas, Pedidos, Existencias y Clientes) y de los diálogos de esta ronda: vender, nuevo pedido, poner en producción, ajustar existencias de una pieza y el cajón de Existencias | `e2e/ronda9-shots.spec.ts` (con `MEASURE_DIR`) + `e2e/ronda10-shots.spec.ts` | Por el recolector |
| Todo junto + clics + accesibilidad + tamaño | `scripts/measure-ronda10.mjs` | `pnpm measure:r10 <fase> <antes\|despues> --units "<N> tests" --e2e "<N> passed"` |

`e2e/support/ronda9.ts` acepta `MEASURE_DIR` para escribir las capturas de la ronda 9 en la carpeta de esta ronda sin tocar las de la 9.

## Línea base

| Medida | Valor |
|---|---|
| Pruebas | **1244 unidades** en verde (7 omitidas) y **300 e2e** (5 omitidas, 10 min), lint 0 errores, typecheck y tamaño bien |
| Números (seed = v7) | 7 pedidos, 25 ventas, 6 piezas con existencias, 11 impresiones (25 piezas, 38.6 h, 570 g, 2 fallidas); el seed y el respaldo v7 dan lo mismo |
| Cuerpos | 9 formularios, 7 pruebas en verde |
| Capturas | 90, con 18 comprobaciones de identidad de píxeles en 0 |
| Clics y accesibilidad | 47 pruebas, 0 fallas |
| JS inicial (gzip) | 262.9 KB / 350 |

Detalle en `medidas-ronda10/0-antes.json`; capturas en `medidas-ronda10/capturas/0-antes/`.

## Decisiones y cosas marcadas

- **`reference/ronda-10/` no está en el repositorio** (el documento habla de 8 maquetas). La persona repitió la regla: la maqueta es referencia y **el estilo del sistema se queda** (switch `seg` gris, cajones, Dialog, Drawer, FilamentDrawer, SpoolDrawer, Pill). Se construye con el documento y los componentes de hoy.
- En esta Mac el e2e necesita un `pnpm` intermedio que llame a `node_modules/.bin` con la ruta del repositorio escrita igual siempre: si la carpeta llega como `~/projects` (minúsculas), Node carga `@playwright/test` dos veces y ningún spec arranca. Anotado en `decisiones.md`.
- Solo se versionan las capturas `0-antes` y `f-despues` (unos 12 MB cada juego).
