# Informe · Ronda 10 · Fase F · Cierre

## Qué se construyó en la ronda

Imprimir, apartar y vender una pieza en otro filamento **sin tocar la pieza** (`ronda-10.md`):

| Fase | Qué | Informe |
|---|---|---|
| 0 · Línea base | `pnpm measure:r10`: números de pedidos, ventas y existencias (seed y v7), cuerpos de 9 formularios sin cambiar el filamento, 90 capturas con 18 identidades de píxeles | `informe-ronda10-0.md` |
| A · Reglas | `core/src/fil-swap.ts`: gramos por densidad (R10.1), costo con otro filamento (R10.2), repisas por filamento con la regla de familia (R10.3), vender y apartar por filamento (R10.4, R10.5) | `informe-ronda10-a.md` |
| B · Datos y operaciones | Migración `0014`, `filamentOverrides` en impresión, artículos de pedido y venta y Poner en producción; repisas en Existencias; densidad por material; `variant-by-filaments`; `saveAsVariant`; respaldo | `informe-ronda10-b.md` |
| C · Imprimir | «Cambiar filamento» en Registrar impresión y Poner en producción (la lista de siempre, gramos por densidad, rollo y faltante del elegido); color del trabajo en la cola | `informe-ronda10-c.md` |
| D · Pedidos, ventas y existencias | «Cambiar filamento» en el artículo (al armar y en el pedido, con su precio); Existencias por filamento con cajón propio; «¿Cuál?» al vender; ajustar por filamento; densidad en el cajón del filamento | `informe-ronda10-d.md` |
| E · Variantes | «+ Variante» con «¿Qué cambia?» (Solo el filamento · Más cosas); «Guardar también como variante» al registrar; «Ya tienes la variante» con Usarla | `informe-ronda10-e.md` |
| F · Cierre | Documentos de §8 y esta tabla | este |

**Documentos** (`ronda-10.md §8`): `04` (§2 con R10.1–R10.2, §3 artículo en otro filamento, §5 existencias por filamento con R10.3–R10.5), `05` (migración 0014: `filament_overrides`, `fil_key`, densidad por material), `06` (Registrar impresión, Poner en producción, Armar pedido y venta, Pedido, Existencias, cajón del filamento, Productos › Variante), `12` (las operaciones con `filamentOverrides`, `shelves`, `variant-by-filaments`, `saveAsVariant`, `setMaterialDensity`), `13` (§9.16), `CLAUDE.md` (línea de rondas y la excepción de fusión), `decisiones.md` (una entrada por fase), `progreso.md`, `prompts.md` (§12) y el `README` de `docs/`. **`reference/` no se toca** (regla de `CLAUDE.md`) y `reference/ronda-10/` no llegó, así que no hay `README` de maquetas que actualizar.

## Línea base contra final

| Medida | Línea base (fase 0) | Final (`f-despues`) | Diferencia pedida por la ronda |
|---|---|---|---|
| Pruebas | 1244 unidades · 300 e2e | **1299 unidades · 314 e2e** (7 y 5 omitidas, como antes); `pnpm test:tz` 286 | las de cada fase (reglas R10, operaciones, pantallas, variantes) |
| Números de pantalla (seed y respaldo v7): 7 pedidos, 25 ventas, 6 piezas con existencias, y los de la ronda 9 | `numeros-base.json` | **iguales** | ninguna (sin cambiar el filamento nada cambia) |
| Cuerpos de los 9 formularios sin cambiar el filamento | `cuerpos-base.json` | **idénticos** | ninguna |
| Identidad de píxeles (Productos, la pieza, Ventas, Pedidos, Existencias, Clientes × 3 anchos) | 18 de 18 en 0 | **18 de 18 en 0** | ninguna |
| Capturas (1440, 820, 390) | 90 | 90 (`capturas/f-despues/`) | — |
| Clics y accesibilidad | 47 pruebas, 0 fallas | **48, 0 fallas** | + `newVariantFilament` (3 toques); `newVariant` de la calculadora 2 → 3 (pasa por «¿Qué cambia?») |
| JS inicial (gzip) | 262.9 KB | 270.3 KB (+2.8 %, límite 350) | las líneas de filamento, «¿Cuál?», las filas de Existencias y el diálogo de variante |
| Lint · tipos | 0 errores, 75 avisos | 0 errores, 75 avisos | — |
| `pnpm security` | — | lint, secretos y 241 pruebas en verde; **`pnpm audit` en rojo** (herramientas, desde la fase B) | ninguna: esperando decisión (abajo) |

Cada fase midió contra la anterior (`<fase>-despues.json`) y ninguna medida quedó en rojo. Las capturas versionadas son `0-antes` y `f-despues`.

**Revisión de cierre:** en Registrar impresión, «Ya tienes la variante» ahora solo aparece con motivo Existencias: para un pedido, «Usarla» habría cambiado la pieza de una impresión cuyo artículo es la original (prueba nueva en `PrintRunSwap.test.tsx`; `06` y `decisiones.md` al día).

## Lo que pide §10 «al terminar»

| Qué | Dónde se comprueba |
|---|---|
| Una impresión del cocodrilo en PETG descuenta del rollo de PETG y Existencias la muestra aparte | `e2e/ronda10-printing.spec.ts` (Hulk en PETG Negro: rollo de PETG, repisa propia) y `e2e/ronda10-orders-stock.spec.ts` (caso 10.3) |
| Venderlo eligiendo «PETG» | `e2e/ronda10-orders-stock.spec.ts` (caso 10.4 con «¿Cuál?») |
| Armar un pedido con un artículo en otro filamento y aceptarlo | `e2e/ronda10-orders-stock.spec.ts` (caso 10.5) |
| Crear una variante con «Solo el filamento» | `e2e/ronda10-variants.spec.ts` y `e2e/clicks` (`newVariantFilament`: 3 toques, nada escrito) |
| Productos y la pieza se ven igual | identidad de píxeles en 0 en las 18 comprobaciones de cada fase |

## Para revisar

Lo marcado por la ronda (§10), decidido con lo más simple en la fase A (`decisiones.md`): una fila de otro filamento en cero deja de verse a los 30 días sin movimientos; «PLA+» y «PLA Silk» toman la densidad del PLA; la lista para elegir va el de la pieza, los del mismo material y el resto por nombre; una pieza con existencias en cualquier filamento no se elimina, como hoy.

Lo que decidió Code y conviene que vea la persona:

1. **«Cambiar filamento» en la página del pedido solo con el pedido cotizado o aceptado** (`updateOrder`); en producción se cambia en Poner en producción antes de empezar. La ronda dice «mientras no esté entregado».
2. **Precio de lista** de un artículo en otro filamento = el de la pieza (también en modo fórmula); el precio c/u se puede editar.
3. **Un set** usa siempre los filamentos de sus piezas.
4. **«Ya tienes la variante»** está en «+ Variante», Registrar impresión (para Existencias) y los artículos del armador; no en la venta, Poner en producción ni el diálogo del artículo del pedido.
5. **Clics de la calculadora de variantes:** 2 → 3, porque «+ Variante» pregunta primero; la variante de solo filamento quedó en 3 toques sin escribir.
6. **`pnpm audit` en rojo desde la fase B**, de herramientas (no de la app): `cross-env › cross-spawn` (solo Windows), `jsdom › ws` (pruebas) y `electron-builder › tar` (empaquetar). No se agregaron excepciones sin visto bueno: hace falta decidir entre subir versiones, esperar o anotar excepciones.
