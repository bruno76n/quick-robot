# Informe · Ronda 10 · Fase D · Pedidos, ventas y existencias

**Qué se hizo:** «Cambiar filamento» en el artículo de un pedido (al armarlo y en la página del pedido, con su precio), Existencias por filamento, «¿Cuál?» al vender, ajustar existencias por filamento y la densidad del material en el cajón del filamento. Sin cambiar el filamento, los cuerpos, los números y las seis pantallas de identidad son los de antes.

## Pantallas

| Dónde | Qué |
|---|---|
| Armar pedido | Bajo cada artículo de pieza, el filamento de cada ranura con **Cambiar filamento** (la lista de la fase C) y el aviso de gramos. El costo, la ganancia, el material y «Dónde están las piezas» siguen al elegido; lo que sale de Existencias, solo de su repisa (caso 10.5). Se quitan los datos del laminador de ese artículo |
| Armar venta | Si la pieza tiene existencias de más de un filamento: **¿Cuál?** con el `seg` de siempre («PLA Blanco · 3», «PETG Negro · 2», con su color). Viene elegido el de la pieza o, sin disponibles, el primero que sí; desde Existencias, el de la fila. La venta sale de ese filamento y cuesta ese filamento (caso 10.4) |
| Pedido › Piezas | Bajo un artículo en otro filamento: «PETG Negro · en lugar de PLA Blanco · 51.2 g por pieza». Con el pedido cotizado o aceptado, **Cambiar filamento** abre «Filamento de {artículo}» con la misma línea y **Precio c/u** (`updateOrder`) |
| Existencias | Una pieza con más de un filamento se ve como familia: «2 filamentos», la suma y el estado de familia (caso 10.3); una fila por filamento con su color, existencias, apartadas, disponibles, estado, **Vender** y su cajón. Las variantes en varios filamentos llevan sus filas debajo. En Fichas, un botón por filamento |
| Cajón de un filamento | El filamento bajo el nombre, sus números, pedidos y movimientos (`?p=…&fil=…`). **Ajustar** dice el filamento en el título y ajusta solo ese |
| Materiales › cajón del filamento | «Densidad del PETG: 1.27 g/cm³ · Cambiar» (`setMaterialDensity`) |

Servidor: `GET /products/options` trae `shelves[]` de las piezas con más de un filamento a la vista (para «¿Cuál?»). Ninguna otra operación cambió.

Componentes de siempre: `seg`, `Dialog`, `Drawer`, `Picker`, `UnitInput`, `Swatch`. Archivos nuevos: `features/orders/ItemFilament.tsx`, `features/builder/shelves.ts`, `features/stock/shelf.ts`.

## Pruebas

| Qué | Resultado |
|---|---|
| `builder/calc-filament.test.ts` | 6: R10.4 (de qué repisa sale y su costo), faltante con 3 en PLA, sin cambio nunca toma PETG, R10.5 (aparta 2 / aparta 1 e imprime 1 en PETG), dos líneas de la misma pieza en sus repisas, sin lotes del laminador |
| `ronda10-b.test.ts` | + `GET /products/options › shelves` solo en la pieza con dos filamentos |
| `e2e/ronda10-orders-stock.spec.ts` | 5: caso 10.3 en Existencias (familia, «Stock bajo», filas y cajón); 10.4 con «¿Cuál?»; 10.5 armado en PETG y aceptado; «Cambiar filamento» del artículo con su precio; Ajustar desde el cajón de PETG |
| `pnpm test` | **1294** (7 omitidas) |
| `pnpm e2e` | **307** (5 omitidas, 9.9 min) |
| `pnpm lint`, `pnpm typecheck` | 0 errores; 75 avisos, los mismos de antes |
| `pnpm security` | lint, secretos y **241 pruebas** de seguridad en verde. **`pnpm audit` en rojo**, igual que en las fases B y C (`cross-spawn`, `ws`, `tar` de herramientas); sin cambios de dependencias en esta fase. Sigue esperando la decisión de la persona |

## Medidas (`medidas-ronda10/d-despues.json`; «antes» = `c-despues`, mismo commit)

| Medida | C | D |
|---|---|---|
| Números (seed y v7) | iguales | **iguales** |
| Cuerpos sin cambiar el filamento (9) | iguales | **iguales** |
| Capturas / identidad de píxeles (Productos, la pieza, Ventas, Pedidos, Existencias, Clientes) | 18 en 0 | **18 en 0** |
| Clics y accesibilidad | 47, 0 fallas | 47, 0 fallas |
| JS inicial | 263 KB | 268 KB (límite 350) |

Cambia, como pide la fase: Armar pedido (línea de filamento por artículo de pieza) y la página del pedido («Cambiar filamento» bajo los artículos de pieza de un pedido cotizado o aceptado). Existencias, ventas y el cajón solo cambian con una pieza en más de un filamento (no hay en el seed). Se revisaron en 1440 y 390 capturas propias de esos estados (Existencias en Lista y Fichas, cajón de un filamento, «¿Cuál?», armar pedido en PETG, el pedido y su diálogo, la densidad); se quitó una etiqueta repetida («el de la pieza» junto a «El de la pieza») y la muestra de color de la línea sigue al filamento elegido.

## Decisiones (detalle en `decisiones.md`)

- «¿Cuál?» es el `seg` de siempre; el armador sabe las repisas por `GET /products/options`.
- Al vender viene elegido el filamento de la pieza o, sin disponibles, el primero que sí.
- «Cambiar filamento» en la página del pedido solo cotizado o aceptado (lo que acepta `updateOrder`; marcado para revisión desde la fase B).
- Ajustar desde el cajón de un filamento es ajustar ese filamento; «Llevar existencias de otra pieza» no pregunta (una pieza sin existencias tiene un solo filamento).
- La densidad se edita en el cajón del filamento.

## Para revisar

- Si «Cambiar filamento» también debe estar en un pedido en producción (hoy se cambia en Poner en producción, antes de empezar).
- `pnpm audit` (de la fase B): sigue igual.
