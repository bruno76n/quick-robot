# Medidas de la ronda 10 · Producir y vender con más flexibilidad

La ronda 10 ampliada (`../ronda-10.md`: placas, preparación, partes, opciones al vender; la parte de otro filamento ya se hizo con `../ronda-10-filamento.md`) se construye en fases **0, A–G** con el ciclo **medir antes → construir → medir después → comparar** (`../ronda-10.md §8`). Para no pisar las medidas e informes de la ronda 10 de filamento, este ciclo se llama **`ronda10pv`** («producir y vender»): informes `../informe-ronda10pv-<fase>.md`, etiquetas `antes-ronda10pv-<fase>`.

Usa las herramientas de la ronda 10 de filamento (`../medidas-ronda10/README.md`) con `MEASURE_SET` apuntando aquí, y agrega:

| Archivo | Qué es | Quién lo escribe |
|---|---|---|
| `numeros-base.json` | Con el seed y con `reference/mockup-backup-v7.json`: el detalle de cada pieza (desglose de costo, tiempo, filamentos, insumos), las impresoras (horas, inversión recuperada), cada filamento con sus rollos, cada insumo con su nivel, cada impresión y Reportes de todo el tiempo | `R10PV_WRITE_BASE=1` en `packages/server/test/ronda10pv-numbers.test.ts` |
| `cuerpos-base.json` | Guardar una pieza cambiando solo el nombre (sin preparación, tiempos por color ni opciones) | `R10PV_WRITE_BASE=1` en `e2e/ronda10pv-bodies.spec.ts` |
| `<fase>-<antes\|despues>.json` y su carpeta | Lo de `medidas-ronda10` (números r9 y r10, cuerpos de 9 formularios) más `numeros-pv.json` y `cuerpos-pv.json` | `pnpm measure:r10pv <fase> <antes\|despues>` |

Las líneas base de la ronda 10 de filamento (`../medidas-ronda10/numeros-base.json`, `cuerpos-base.json`) y la identidad de píxeles de la ronda 9 (`../medidas-ronda9/base-png/`) siguen valiendo: esta ronda no debe mover nada de eso, salvo lo que pide (`../ronda-10.md §2.3 y §8`): en la **fase C** se regeneraron `pieza-*.png` (Preparación y «Tiempo por pieza») y `existencias-*.png` (el botón «Registrar placa»), después de ver que la diferencia era solo esa; Productos, Ventas, Pedidos y Clientes siguen idénticas.

Solo se versionan las capturas `0-antes` y `g-despues`.
