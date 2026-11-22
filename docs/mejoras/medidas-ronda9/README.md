# Medidas de la ronda 9

La ronda 9 se construye en fases cortas con el ciclo **medir antes → construir → medir después → comparar** (`../ronda-9.md §6`).
Esta carpeta guarda las medidas. La fase 0 no cambió nada del producto: solo agregó lo necesario para medir.

## Qué hay aquí

| Archivo o carpeta | Qué es | Quién lo escribe |
|---|---|---|
| `numeros-base.json` | Los números de pantalla de la línea base (seed y `reference/mockup-backup-v7.json`) | `R9_WRITE_BASE=1` en la prueba de números |
| `cuerpos-base.json` | Método, ruta y cuerpo de cada formulario que se mueve o se toca (ids como `<id1>`, `<id2>`) | `R9_WRITE_BASE=1` en el spec de cuerpos |
| `base-png/` | Capturas de píxel de las pantallas que **nunca** deben cambiar (Productos, una pieza, Ventas, Pedidos, Existencias, Clientes; 3 anchos) | `--update-snapshots` en el spec de capturas |
| `0-base.json` | Resumen de la corrida de la fase 0 (`0 antes`): fecha, commit, resultado de cada paso, cifras | el recolector |
| `<fase>-<antes\|despues>.json` | Resumen de una corrida (mismos campos que `0-base.json`) | el recolector |
| `<fase>-<antes\|despues>/numeros.json` | Los números medidos en esa corrida (misma forma que `numeros-base.json`) | el recolector |
| `<fase>-<antes\|despues>/cuerpos.json` | Los cuerpos medidos en esa corrida (misma forma que `cuerpos-base.json`) | el recolector |
| `<fase>-<antes\|despues>/tiempos.json` | Tiempo de abrir Filamentos, Insumos, Gastos y Reportes con el respaldo v7 restaurado (mediana y mínimo de 9, en ms) | el recolector |
| `capturas/<fase>-<antes\|despues>/<pantalla>-<ancho>.png` | Todas las pantallas del menú y los diálogos tocados, en 1440, 820 y 390 | el recolector |

## Las pruebas que miden

Todas viven en el repositorio y corren solas; las tres primeras **comparan con la línea base y fallan** si algo se movió.

| Prueba | Qué mide | Comando |
|---|---|---|
| `packages/server/test/ronda9-numbers.test.ts` | Por API, con el seed y con el respaldo v7: Reportes (7, 30, 90 días y Todo: ventas, ganancia bruta, gastos, ganancia neta, margen y el resto del resumen), cifras de Gastos, Existencias, valor y costo por gramo de Filamentos, Insumos, costo de cada pieza, inversión recuperada de cada impresora y atenciones de Inicio | `pnpm exec vitest run --project server packages/server/test/ronda9-numbers.test.ts` |
| `e2e/ronda9-bodies.spec.ts` | Maneja por la interfaz los formularios (agregar rollo, comprar insumo, Ajustar existencias, Recalcular, Dividir, Corregir lo gastado, Deshacer, Terminó este trabajo, Registrar impresión en cada combinación, Nuevo gasto) y compara lo que mandan | `pnpm e2e e2e/ronda9-bodies.spec.ts` |
| `e2e/ronda9-shots.spec.ts` | Captura todas las pantallas y diálogos; las seis que no deben cambiar se comparan píxel por píxel (0 de diferencia; solo se tapan el menú y la barra superior) | `pnpm e2e e2e/ronda9-shots.spec.ts` |
| `e2e/ronda9-load.spec.ts` | Tiempo de abrir Filamentos, Insumos, Gastos y Reportes con el respaldo v7 restaurado | `pnpm e2e e2e/ronda9-load.spec.ts` |

Variables de entorno:

- `R9_WRITE_BASE=1` escribe la línea base en lugar de comparar (números y cuerpos). Las capturas de píxel se crean con `--update-snapshots`.
- `R9_OUT=<ruta>` (números) escribe además la medida en esa ruta.
- `R9_PHASE=<fase> R9_WHEN=<antes|despues>` hacen que cuerpos, capturas y tiempos se guarden en las carpetas de arriba.
- Los números permiten llaves nuevas (la fase E agregó campos a Reportes y Gastos); una llave que cambia o desaparece falla. `R9_STRICT=1` prohíbe también agregar.

Las **puertas** (dónde se abre cada formulario hoy) están en `e2e/support/ronda9-doors.ts`; una fase que mueve un formulario cambia la puerta, no el cuerpo que se espera. Las pantallas están en la lista `SCREENS` de `e2e/ronda9-shots.spec.ts` (desde la fase B, Filamentos, Insumos y Compras son `/materiales?tab=filamentos|insumos|comprar`; las capturas conservan sus nombres para poder comparar fases).

## El recolector

```
pnpm measure:r9 <fase> <antes|despues> [--units "<N> pruebas"] [--e2e "<N> pasaron"]
```

Corre, en este orden: números · cuerpos · capturas · tiempos · clics y accesibilidad (`e2e/clicks`, `e2e/a11y.spec.ts`) · tamaño (`pnpm size`). Escribe `<fase>-<when>.json` y su carpeta, y termina con código 1 si algún paso falló (el JSON se escribe igual, con los nombres de lo que falló).

**No** corre `pnpm test` ni todo el e2e: es la puerta de quien cierra la fase. Su resultado se anota con `--units` y `--e2e` (`units` y `e2eFull` quedan en `null` si no se pasan).

La línea base de la fase 0 es `node scripts/measure-ronda9.mjs 0 antes`; su resumen se guardó como `0-base.json` (carpeta `0-antes/`, capturas en `capturas/0-antes/`).

## Cómo se compara una fase

1. Antes de construir: `pnpm measure:r9 <fase> antes`. Después de construir: `pnpm measure:r9 <fase> despues`.
2. Los números y los cuerpos ya se comparan solos con la línea base en esa corrida; si fallan, el paso lo dice con la llave, lo esperado y lo obtenido.
3. Capturas: `diff` visual de `capturas/<fase>-antes/` contra `capturas/<fase>-despues/` y contra las maquetas de `reference/ronda-9/`. Las seis pantallas de píxel se comprueban solas.
4. Tamaño y tiempos: comparar `steps.size.initialJsKb` y `steps.load.minMs` de los dos resúmenes (no deben crecer más de 5 % sin explicarlo en el informe). Los tiempos son de unos 100 a 250 ms y se mueven con la carga de la máquina: el mínimo es la cifra más firme; si hay duda, repetir la corrida.
5. Si una fase **pide** un cambio medido (por ejemplo, la fase E agrega campos), se regenera la línea base correspondiente en el mismo commit y el informe lo explica.

## Lo que se sabe de la línea base

- El seed de desarrollo y `mockup-backup-v7.json` son el mismo negocio: sus dos medidas salen idénticas (es una comprobación más: restaurar v7 reproduce el seed).
- Los ids no se guardan (cambian en cada corrida); las filas se identifican por nombre.
- Los cuerpos con `dryRun: true` (vistas previas que no escriben) no se registran: su cantidad depende del tiempo.
- «Una pieza · Pedido · Bien» no se puede manejar hoy: con motivo «Pedido» el resultado queda en «Fallida» y «Correcta» está desactivada. Se mide «Pedido · Falló».
- Las capturas de píxel son del renderizado de macOS; otra plataforma dibuja distinto.
