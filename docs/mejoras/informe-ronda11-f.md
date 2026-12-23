# Informe · Ronda 11 · Fase F · Cierre

Cierre de la ronda 11, «Opciones que son productos» (fases 0 y A–F, `mejoras/ronda-11.md §8`): textos, documentos de §10, revisión y la tabla de la línea base al resultado.

## Qué se hizo en esta fase

- **Documentos de §10:** `04` (casos M1, M2, L1, L2 y C1), `05` (migración `0016`), `06`, `12` y `13` se actualizaron en cada fase. Aquí se completaron:
  - `docs/README.md`: la fila de la ronda 11.
  - `prompts.md §14`: el prompt de la ronda.
  - La línea de rondas de `CLAUDE.md`.
  - `decisiones.md` y `progreso.md` al día.
  - El `README` de `reference/ronda-11/` es el de las maquetas y no se toca (regla de `CLAUDE.md`: nada en `reference/`).
- **Lo marcado para revisión (§11):** los cuatro puntos se decidieron en la fase A con lo más simple (`decisiones.md › Fase A`):
  - El costo de una opción de producto es el costo de Existencias.
  - Si el producto se acaba entre aceptar y entregar, se imprime lo que falte.
  - Un producto que no separa por filamento no pregunta.
  - N va hasta 20.
- **Revisión del código de B–E:** la hizo un revisor aparte, sin ver estas conclusiones. Encontró cuatro defectos reales y un hueco; todo quedó **corregido y con prueba** (`decisiones.md › Fase F`):
  1. «Cambiar filamento / precio» de un artículo del pedido perdía las opciones y mandaba la base como artículo propio. Perder las opciones ya pasaba con las opciones de insumo de la ronda 10.
  2. «Guardar también como variante» perdía los grupos de varias y las opciones de producto.
  3. «Poner en producción» dejaba escribir los números del laminador en las piezas de las opciones, y el servidor negaba todo el arranque.
  4. Restaurar una pieza dejaba su opción apuntando a un producto eliminado. Ahora lo regresa con ella.
  5. Un grupo obligatorio «elige 3» sin repetir y con 2 opciones nunca se podía llenar. Ahora se niega y el diálogo avisa.

## Tabla final: línea base (`0-antes`) → resultado (`f-despues`)

| Medida | Línea base | Resultado | Diferencia pedida |
|---|---|---|---|
| Pruebas | 1377 unidades · 354 e2e | **1430 unidades** (7 omitidas) · **363 e2e** (5 omitidas) | Unidades: + 53 de reglas, operaciones, pantallas y revisión. E2E: + 9 (pieza, vender, pedido, placa) |
| Casos de `04` y golden | en verde | en verde, **ninguno cambió** | Casos nuevos M1, M2, L1, L2 y C1 en verde en `core`, el servidor y la interfaz |
| Números (r9, r10, r10pv, r11; seed, v7 y copia con opciones de la ronda 10) | líneas base | **iguales** | Las opciones de la ronda 10 se comportan igual (`count: 1`) |
| Cuerpos (15 formularios) | líneas base | **iguales** | Vender, armar pedido, aceptar y registrar placa sin lo nuevo mandan lo mismo |
| Capturas | 114, 18 identidades en 0 | 114, **18 en 0** | Productos idéntica |
| Clics y accesibilidad | 48, 0 fallas | 48, 0 fallas | − / + y el switch «Varios colores» con teclado y etiqueta (e2e con axe) |
| JS inicial | 283.2 KB | 289.7 KB (límite 350) | + 6.5 KB: editor de grupos y opciones de producto, − / +, el texto de opciones y «Varios colores» |
| Lint · tipos | 0 errores, 75 avisos | 0 errores, 75 avisos | — |
| `pnpm security` | 243 pruebas en verde; rojo solo en `pnpm audit` | 243 en verde; rojo solo en `pnpm audit`, 48 avisos de herramientas de desarrollo: 2 críticos, 27 altos | Ninguna dependencia cambió en la ronda. Los 2 avisos de más son publicaciones nuevas. No se agregaron excepciones: esperan la decisión de Bruno |
| Migración | — | `0016` solo agrega, con valores por omisión; probada con `reference/mockup-backup-v7.json` y la copia de la ronda 10 sin cambiar ninguna fila | No se corrió nada contra la base real |

## Fases

| Fase | Informe |
|---|---|
| 0 · Línea base | [`informe-ronda11-0.md`](informe-ronda11-0.md) |
| A · Reglas | [`informe-ronda11-a.md`](informe-ronda11-a.md) |
| B · Datos y operaciones | [`informe-ronda11-b.md`](informe-ronda11-b.md) |
| C · La pieza y Existencias | [`informe-ronda11-c.md`](informe-ronda11-c.md) |
| D · Vender, pedidos y Reportes | [`informe-ronda11-d.md`](informe-ronda11-d.md) |
| E · Varios colores en la placa | [`informe-ronda11-e.md`](informe-ronda11-e.md) |

## Para revisar

- **«Al terminar» de §11, en la app con tus datos:**
  - **Muñeco:**
    1. Precio $80.
    2. Grupo «Base» con «Con base», que usa «Base de muñeco» (+$20).
    3. Vende unos con base y otros sin ella, y revisa las existencias de los dos.
  - **Llavero de teclas:**
    1. Precio $79.
    2. Los switches en «Lleva».
    3. El grupo de llaveros como «elige 1».
    4. «Teclas» como «elige 3, se pueden repetir».
    5. Véndelo.
  - **Placa:** registra una placa de teclas con «Varios colores».
- **Para correrlo con tus datos hace falta una versión nueva de la app de escritorio.** En esta ronda no se generó ningún `.dmg`.
- **`pnpm audit`** sigue en rojo por dependencias de herramientas de desarrollo (cross-spawn, Vite, ws, tar, plist, parse5). Para agregar excepciones o actualizar hace falta tu visto bueno.

## Después del cierre: recorrido de §11 con los datos de la persona (copia)

Con la 0.11.0 y una copia de los datos reales (no los reales): «dummy 13» con el grupo «Base» (opción «Con base» = producto «base dummy 13», +$20) muestra «Con base: costo $20.88 y se cobra $100.00.» ($17.24 + $3.65, ±0.01); la venta con base saca 1 dummy y 1 base (movimiento `option`) y Reportes dice «Usadas en opciones (no cuentan como venta suya): 1 base dummy 13.»; el pedido con una con base y otra sin ella aparta 1 base. En «molde clicker 3 espacios» el grupo «Teclas» elige 3 con repetidas avisa «Falta 1 de Teclas» con 2 y el pedido guarda argolla, 2 Negra y 1 Blanca. La placa en «Varios colores» (10 Amarillo, 10 Negro, 10 Blanco) se guarda como 3 corridas de 10 con 7 + 30 × 33 min repartidos.

Hueco encontrado: con una sola pieza «Registrar placa» no mostraba «Varios colores». Corregido (rama `fix-r11-single-colours`, decisión en `decisiones.md`); la venta del clicker sin existencias se negó, como siempre (una venta solo saca piezas impresas).

