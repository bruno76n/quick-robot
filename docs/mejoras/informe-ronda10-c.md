# Informe · Ronda 10 · Fase C · Imprimir en otro filamento

**Qué se hizo:** «Cambiar filamento» en Registrar impresión y en Poner en producción, y la muestra de color en la cola de Producción. Sin cambiar el filamento, los cuerpos y los números son los de antes.

## Pantallas

| Dónde | Qué |
|---|---|
| Registrar impresión | Bajo el nombre de cada filamento de la pieza, **Cambiar filamento** abre la lista (`Picker` de siempre, «Buscar material o color»; primero el de la pieza, «El de la pieza», luego el mismo material, luego el resto). Elegido otro: «en lugar de PLA Verde», los gramos por densidad con su aviso, y el rollo, la purga, el faltante y la pérdida son los del filamento elegido. Se manda `filamentOverrides` |
| Poner en producción | Cada artículo de pieza muestra el filamento de cada ranura con **Cambiar filamento**; el material, los rollos, el faltante y el plan siguen al elegido; los datos del laminador de ese artículo se quitan. Se manda `assignments[].filamentOverrides` solo si cambió aquí |
| Producción › En impresión | El trabajo que se imprime lleva antes de su texto la muestra de color de sus filamentos (`GET /printers › queue[].hexes`) |

Componentes de siempre: `Picker` (con un modo enlace nuevo, `trigger`), `SpoolUse` (con una línea opcional `swap`), `Swatch`. Archivos nuevos: `features/filament/swap.tsx`, `features/orders/StartFilaments.tsx`.

## Pruebas

| Qué | Resultado |
|---|---|
| `PrintRunSwap.test.tsx` | 6: sin cambio el cuerpo de antes; el orden de la lista; PETG Blanco = 51.2 g (caso R10.1), su rollo y la ranura en el cuerpo; mismo material = mismos gramos y gramos escritos ÷ piezas; volver al de la pieza; teclado (↓, Fin, Enter, Esc) |
| `ronda10-b.test.ts` | + los colores del trabajo en `GET /printers` y que la cola del pedido no cambia |
| `e2e/ronda10-printing.spec.ts` | 2: Hulk · puño × 2 en PETG Negro (82 g del rollo de PETG Negro, su filamento intacto, repisa propia con 2); Doctor Doom en PETG Negro desde Poner en producción (guardado en el artículo y el color en la cola) |
| `pnpm test` | **1288** (7 omitidas) |
| `pnpm e2e` | **302** (5 omitidas, 9.2 min) |
| `pnpm lint`, `pnpm typecheck` | 0 errores; un aviso nuevo de largo en un `describe` de prueba (como los demás de pruebas) |

## Medidas (`medidas-ronda10/c-despues.json`)

| Medida | B | C |
|---|---|---|
| Números (seed y v7) | iguales | **iguales** |
| Cuerpos sin cambiar el filamento (9) | iguales | **iguales** |
| Capturas / identidad de píxeles (Productos, la pieza, Ventas, Pedidos, Existencias, Clientes) | 18 en 0 | **18 en 0** |
| Clics y accesibilidad | 47 | 47, 0 fallas |
| JS inicial | 263 KB | 263 KB |

Cambian, como pide la fase: el diálogo Registrar impresión (enlace «Cambiar filamento»), Poner en producción (línea de filamento por artículo) y Producción (muestras de color del trabajo). Se revisaron las capturas en 1440 y 390.

## Decisiones (detalle en `decisiones.md`)

- La lista es el `Picker` de siempre abierto desde un enlace.
- Registrar impresión ofrece solo filamentos con rollos (y los de la pieza); Poner en producción, todos.
- Gramos por pieza del cambio = gramos de la fila ÷ cantidad, a 0.1 g.
- Cambiar el filamento en Poner en producción quita los datos del laminador de ese artículo.
- Los colores de la cola solo en `GET /printers`.
