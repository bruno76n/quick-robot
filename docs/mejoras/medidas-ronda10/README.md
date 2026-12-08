# Medidas de la ronda 10

La ronda 10 (imprimir con otro filamento) se construye en fases con el ciclo **medir antes → construir → medir después → comparar** (`../ronda-10.md §6`).
Usa las herramientas de la ronda 9 (`../medidas-ronda9/README.md`) y agrega las que faltaban para lo que esta ronda toca.

## Qué hay aquí

| Archivo o carpeta | Qué es | Quién lo escribe |
|---|---|---|
| `numeros-base.json` | Cada pedido (lista y detalle: artículos, costo, ganancia, lo que sale de Existencias, lo que queda libre), cada venta (lista y detalle) y cada pieza con existencias (existencias, apartadas, para qué pedido, movimientos), con el seed y con `reference/mockup-backup-v7.json` | `R10_WRITE_BASE=1` en `packages/server/test/ronda10-numbers.test.ts` |
| `cuerpos-base.json` | Método, ruta y cuerpo de: Registrar impresión (Existencias bien y falló, Pedido falló), Nuevo pedido, Cliente aceptó, Poner en producción, Vender de existencias y Ajustar existencias (regalo y conteo), **sin cambiar el filamento** | `R10_WRITE_BASE=1` en `e2e/ronda10-bodies.spec.ts` |
| `<fase>-<antes\|despues>.json` | Resumen de una corrida del recolector | `pnpm measure:r10 <fase> <antes\|despues>` |
| `<fase>-<antes\|despues>/numeros.json`, `numeros-r9.json`, `cuerpos.json` | Lo medido en esa corrida (los números de la ronda 10 y los de la ronda 9) | el recolector |
| `capturas/<fase>-<antes\|despues>/` | Las pantallas del menú y los diálogos de la ronda 9, y los de esta ronda (vender, nuevo pedido, poner en producción, ajustar existencias de una pieza, cajón de Existencias), en 1440, 820 y 390 | el recolector |

Los números de pantalla de la ronda 9 (Reportes, Gastos, Existencias, Filamentos, Insumos, costo de cada pieza, inversión recuperada, Inicio) se siguen comparando con `../medidas-ronda9/numeros-base.json`; la identidad de píxeles de Productos, la pieza, Ventas, Pedidos, Existencias y Clientes, con `../medidas-ronda9/base-png/`.

## El recolector

```
pnpm measure:r10 <fase> <antes|despues> [--units "<N> pruebas"] [--e2e "<N> pasaron"]
```

Corre: números (ronda 9 y ronda 10) · cuerpos · capturas (`e2e/ronda9-shots.spec.ts` con `MEASURE_DIR` apuntando aquí, más `e2e/ronda10-shots.spec.ts`) · clics y accesibilidad · tamaño. No corre `pnpm test` ni todo el e2e: su resultado se anota con `--units` y `--e2e`.

Variables: `R10_WRITE_BASE=1` (escribe las líneas base), `R10_OUT` (números), `R10_PHASE` + `R10_WHEN` (cuerpos y capturas), `R10_STRICT=1` (una llave nueva en los números también falla; por omisión solo fallan las que cambian o desaparecen).

Las puertas de los formularios de esta ronda están en `e2e/support/ronda10-doors.ts` (Registrar impresión sigue en `e2e/support/ronda9-doors.ts`).

Solo se versionan los juegos de capturas `0-antes` y `f-despues`.
