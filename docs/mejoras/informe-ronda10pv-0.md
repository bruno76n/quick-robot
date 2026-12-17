# Informe · Ronda 10 (producir y vender) · Fase 0 · Línea base

**Qué se hizo:** nada del producto. La planeación (`docs: ronda 10 planning`: el nuevo `ronda-10.md`, sus 13 maquetas en `reference/ronda-10/`, el plan anterior de solo filamento guardado como `ronda-10-filamento.md`), las herramientas que faltaban para medir lo que toca esta ronda y la línea base sobre `main` (después de la ronda 10 de filamento, 0.9.0).

## Qué hay de nuevo en el plan y qué ya estaba

El `ronda-10.md` nuevo junta cuatro cosas. **§4 (imprimir con otro filamento) y §4.6 (variante en un paso) ya están construidas**: son la ronda 10 de filamento (fases 0, A–F, `informe-ronda10-f.md`); los casos F1–F5 son los R10.1–R10.5 de `docs/04` con otro nombre. Lo nuevo es **§2 (placas, preparación y partes)** y **§3 (opciones al vender)**, y lo que §4 dice de las placas de varios renglones (filamento por renglón, la casilla de variante por renglón). Las fases A–G se hacen igual, pero en A, E y F solo se construye lo que falta.

## Herramientas

| Qué | Dónde |
|---|---|
| Recolector con otra carpeta | `scripts/measure-ronda10.mjs` acepta `MEASURE_SET`; `pnpm measure:r10pv <fase> <antes\|despues>` escribe en `medidas-ronda10pv/` |
| Números nuevos: detalle de cada pieza, impresoras (horas e inversión), filamentos con rollos, insumos, impresiones, Reportes (seed y v7) | `packages/server/test/ronda10pv-numbers.test.ts` → `medidas-ronda10pv/numeros-base.json` |
| Cuerpo de guardar una pieza sin lo nuevo | `e2e/ronda10pv-bodies.spec.ts` → `medidas-ronda10pv/cuerpos-base.json` |
| Lo de antes (números r9 y r10, 9 cuerpos, 90 capturas con 18 identidades de píxeles, clics, accesibilidad, tamaño) | igual que en la ronda 10 de filamento, comparado con sus mismas líneas base |

## Línea base (`0-antes`)

| Medida | Valor |
|---|---|
| Pruebas | **1300 unidades** (7 omitidas) y **315 e2e** (5 omitidas, 11.6 min) |
| Números (r9, r10 y los nuevos, seed y v7) | iguales a sus líneas base |
| Cuerpos | 10 formularios (9 de la ronda 10 + guardar pieza) |
| Capturas | 90, con 18 identidades de píxeles en 0 |
| Clics y accesibilidad | 48 pruebas, 0 fallas |
| JS inicial (gzip) | 270.3 KB / 350 |

Detalle en `medidas-ronda10pv/0-antes.json`; capturas en `medidas-ronda10pv/capturas/0-antes/`.

## Decisiones

- **Nombre del ciclo: `ronda10pv`.** Las fases 0 y A–F de la ronda 10 de filamento ya tienen informes, medidas y etiquetas `antes-ronda10-<fase>`; este ciclo no las pisa (como la ronda 7 y su ajuste, `ronda7aj`).
- **`ronda-10-filamento.md`** guarda el plan anterior (ya construido) para que las referencias de `docs/04` y `13` a sus secciones sigan siendo ciertas.
