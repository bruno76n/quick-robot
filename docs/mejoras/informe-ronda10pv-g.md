# Informe · Ronda 10 (producir y vender) · Fase G · Cierre

Cierre del ciclo `ronda10pv` (fases 0 y A–G, `mejoras/ronda-10.md §8`): textos, documentos de §10, revisión y la tabla de la línea base al resultado.

## Qué se hizo en esta fase

- **Documentos de §10:** `04` (casos P1–P5, O1–O2; F1–F5 = R10.1–R10.5), `05` (tablas y columnas de la migración `0015`), `06`, `12` y `13` se actualizaron en cada fase; aquí se completaron `docs/README.md` (la fila de la ronda 10 con sus dos ciclos de medidas), `prompts.md §13` (el prompt de este ciclo) y la línea de rondas de `CLAUDE.md`. `decisiones.md` y `progreso.md` al día.
- **Lo marcado para revisión (§11):** los siete puntos se decidieron en la fase A con lo más simple (`decisiones.md`, «Fase A · Reglas»; 4–6 ya venían de la parte de otro filamento): impresiones viejas con `plate_id` nulo; reparto a 0.01 min y 0.1 g con el residuo al renglón más grande; una placa es de una impresora; repisa en cero oculta a los 30 días; «PLA+» como PLA; orden de la lista de filamentos; un insumo de opción que se acaba no bloquea el pedido.
- **Revisión del código de C–F** (un revisor aparte, sin ver estas conclusiones): un hallazgo real, **corregido**: un renglón de parte para un artículo en otro filamento mandaba el filamento de todas sus ranuras (`production/plate.ts`, con prueba). Dos quedan anotados para revisar (abajo). Uno resultó falso (una opción que ya no existe sí llega al servidor, que responde con su error).
- **«Al terminar» de §11, cada paso con su prueba en pantalla:** preparación y tiempo por color (`ronda10pv-plates › the piece editor…`); parte blanca y negra en placas distintas que entran completas (`… caso P4`); placa con el tiempo del laminador (`… caso P3`); el grupo «Correa» y vender 6 y 4 (`ronda10pv-options › caso O1`); imprimir y vender en otro filamento eligiendo cuál (`ronda10-orders-stock › case 10.4/10.5`); Productos y los números de siempre iguales (medidas).

## Tabla final: línea base (`0-antes`) → resultado (`g-despues`)

| Medida | Línea base | Resultado | Diferencia pedida |
|---|---|---|---|
| Pruebas | 1300 unidades · 315 e2e | **1375 unidades** (7 omitidas) · **326 e2e** (5 omitidas) | + 75 de reglas, operaciones y pantallas; + 11 e2e (placas, opciones, filamento y variantes en la placa) |
| Casos de `04` y golden | en verde | en verde, **ninguno cambió** | Casos nuevos P1–P5 y O1–O2 en verde |
| Números (r9, r10, nuevos; seed y v7) | líneas base | **iguales** | Las piezas de siempre: preparación 0, sin tiempos por color, sin opciones, su filamento |
| Cuerpos (10 formularios) | líneas base | **iguales** | Las pantallas de siempre mandan el mismo cuerpo |
| Capturas | 90, 18 identidades en 0 | 90, 18 en 0 | Productos idéntico. En la fase D se rehicieron dos líneas base de la página de la pieza (820 y 390) porque el panel nuevo «Opciones al vender» baja lo de abajo |
| Clics y accesibilidad | 48, 0 fallas | 48, 0 fallas | Variante de solo filamento: 3 toques y nada escrito (antes de la ronda, 4 y el nombre) |
| JS inicial | 270.3 KB | 282.9 KB (límite 350) | + 12.6 KB por placas, partes y opciones |
| Lint · tipos | 0 errores, 75 avisos | 0 errores, 75 avisos | — |
| `pnpm security` | 243 pruebas en verde; rojo solo en `pnpm audit` | igual (46 avisos de herramientas de desarrollo: 2 críticos, 25 altos) | Sin excepciones nuevas: esperan la decisión de Bruno |
| Migración | — | `0015` solo agrega, con valores por omisión; probada con `reference/mockup-backup-v7.json` sin cambiar ninguna fila | No se corrió nada contra la base real |

## Fases

| Fase | Informe |
|---|---|
| 0 · Línea base | [`informe-ronda10pv-0.md`](informe-ronda10pv-0.md) |
| A · Reglas | [`informe-ronda10pv-a.md`](informe-ronda10pv-a.md) |
| B · Datos y operaciones | [`informe-ronda10pv-b.md`](informe-ronda10pv-b.md) |
| C · Placas | [`informe-ronda10pv-c.md`](informe-ronda10pv-c.md) |
| D · Opciones | [`informe-ronda10pv-d.md`](informe-ronda10pv-d.md) |
| E · Filamento | [`informe-ronda10pv-e.md`](informe-ronda10pv-e.md) |
| F · Variantes | [`informe-ronda10pv-f.md`](informe-ronda10pv-f.md) |

## Para revisar

- **`pnpm audit`** sigue en rojo por dependencias de herramientas de desarrollo; no se agregaron excepciones (hace falta tu visto bueno).
- **Vender/Pedido con opciones:** si los grupos de una pieza no han cargado, «Guardar» no hace nada hasta que cargan; si la carga falla, no hay aviso.
- **Elegir una opción** mueve el precio escrito en la línea por la diferencia; con el precio vacío queda solo la diferencia.
- **Una prueba inestable:** `failure-states › «Guardando…»` (Gastos) falló una vez en la corrida completa de la fase F con otra corrida de Playwright de otro proyecto en la máquina; aislada y en las corridas completas de E y G pasó.
- En el teléfono, «PETG Negro en lugar de PLA Blanco · Cambiar filamento» ocupa dos o tres líneas en el renglón de la placa.
- Probar a mano lo de «Al terminar» de §11 con tus piezas (en una copia, no en la base real).
