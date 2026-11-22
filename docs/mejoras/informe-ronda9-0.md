# Informe · Ronda 9 · Fase 0 · Línea base

**Qué se hizo:** nada del producto. Solo herramientas para medir (`ronda-9.md §6`) y la línea base sobre el repositorio de hoy (commit `cebc881`, ronda 7 y «Pedidos eliminados»).

## Herramientas (se usan en cada fase)

| Qué | Dónde | Cómo se corre |
|---|---|---|
| Números de pantalla con el seed **y** con `reference/mockup-backup-v7.json` (Reportes 7/30/90/todo, Gastos, Existencias, Filamentos, Insumos, costo de cada pieza, inversión recuperada, atenciones de Inicio) | `packages/server/test/ronda9-numbers.test.ts` | Corre con `pnpm test` y **falla si un número cambia** frente a `docs/mejoras/medidas-ronda9/numeros-base.json` (desde la fase E deja agregar campos, no cambiar ni quitar; `R9_STRICT=1` prohíbe también agregar) |
| Cuerpos que se mandan al servidor (19 formularios) | `e2e/ronda9-bodies.spec.ts` + `e2e/support/ronda9-doors.ts` (una función por «puerta») | `pnpm e2e e2e/ronda9-bodies.spec.ts`; compara con `cuerpos-base.json` |
| Capturas en 1440, 820 y 390 (16 pantallas y 7 diálogos) y **identidad de píxeles 0** de Productos, una pieza, Ventas, Pedidos, Existencias y Clientes (sin el menú) | `e2e/ronda9-shots.spec.ts` | `pnpm e2e e2e/ronda9-shots.spec.ts`; líneas base en `base-png/` |
| Tiempos de abrir Filamentos, Insumos, Gastos y Reportes con el respaldo v7 | `e2e/ronda9-load.spec.ts` | `pnpm e2e e2e/ronda9-load.spec.ts` |
| Todo junto + clics + accesibilidad + tamaño | `scripts/measure-ronda9.mjs` | `pnpm measure:r9 <fase> <antes\|despues> --units "<N> tests" --e2e "<N> passed"` |

Un cambio a `playwright.config.ts`: `expect.toHaveScreenshot.pathTemplate` apunta a `docs/mejoras/medidas-ronda9/base-png/` (Playwright no deja elegir la carpeta por llamada; ninguna otra prueba usa capturas).

## Línea base

| Medida | Valor |
|---|---|
| Pruebas | **1095 unidades** (7 omitidas) y **231 e2e** (147 de antes + 84 de medición), todo en verde; lint 0 errores, typecheck, `pnpm security` y tamaño bien |
| Reportes 7 días | ventas $1,500.00 · bruta $1,260.28 · gastos $367.97 · neta $892.31 · margen 59.5 % |
| Reportes 30 días | ventas $6,270.00 · bruta $5,077.24 · gastos $2,707.00 · neta $2,370.24 · margen 37.8 % |
| Reportes 90 días = Todo | ventas $13,170.00 · bruta $10,575.23 · gastos $5,125.07 · neta $5,450.16 · margen 41.4 % |
| Existencias | $546.99 a costo · $3,358 a precio de lista |
| Filamentos | valor $2,043.55 |
| Impresoras | equipo $15,800 · 440 h · 34.5 % recuperado (la P1S sola, 32.2 %) |
| JS inicial (gzip) | 258.9 KB / 350 |
| Tiempo de abrir (v7, mínimo / mediana, ms) | Filamentos 106 / 118 · Insumos 118 / 126 · Gastos 47 / 88 · Reportes 101 / 117 |
| Clics y accesibilidad | 37 pruebas, 0 fallas |

El seed y el respaldo v7 dan **los mismos números** (el seed es el negocio de v7).

## Decisiones y cosas marcadas

- **«Una pieza · Pedido · Bien» no existe hoy:** con motivo Pedido el resultado queda forzado a «Falló» (lo bueno de un pedido se registra al producirlo). `ronda-9.md §2.5` lista esa fila como «bien». Como la regla de oro es «guarda lo mismo que hoy», **la fase D conserva el comportamiento**: con «Pedido», «¿Cómo salió?» queda en «Falló» y «Bien» deshabilitado. Anotado en `decisiones.md` para revisión.
- **«Una pieza · Prueba» hoy** es la prueba de material (texto, filamento y gramos, sin pieza de catálogo); se midió con «Bien» y con «Falló».
- **Capturas:** cada juego pesa unos 10 MB. Solo se versionan `capturas/0-antes/` y `capturas/f-despues/`; los intermedios quedan en el disco (`.gitignore`).
- Los tiempos de carga varían 30–60 % en una máquina ocupada; la regla del 5 % se aplica al **mínimo** de varias corridas.
- Las líneas base de píxeles son del render de macOS.
