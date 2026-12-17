# Informe · Ronda 10 (producir y vender) · Fase D · Opciones

**Qué se construyó** (`mejoras/ronda-10.md §3`, maquetas `pieza-opciones` y `vender-opciones`):

| Parte | Dónde |
|---|---|
| La pieza: panel **Opciones al vender** (grupos con «Obligatoria · una por llavero», tabla Opción · Insumo · Costo · Precio extra · Hay, **Agregar grupo de opciones**, **Editar grupo** en un diálogo); el borrador manda `optionGroups` solo si la pieza tiene o tenía grupos | `features/products/PieceOptions.tsx`, `costing.ts` (`draftGroups`, `optionCost`, `optionEnds`), `draft.ts`, `ProductEditor.tsx`, `products.css` |
| El resultado de la pieza: costo **sin opciones**, «Más la correa: de $4.00 a $12.00. Con correa de piel se cobra $140.00.», ganancia «$102.17 a $114.17 según la correa», Margen y Veces el costo como rango | `PieceResult.tsx` |
| Vender y pedir con opciones: un switch por grupo con lo que hay de cada opción («agotada» deshabilitada), **Otra correa**, precio de la línea + precio extra, costo + costo de la opción, «Salen de Insumos: …», «Falta elegir la correa.» y «Solo hay 3 de «Roja».» antes de guardar; `items[].options` solo en las líneas con opciones | `features/builder/calc.ts` (`chooseOption`, `linesOptionsProblem`), `LineOptions.tsx`, `BuilderPage.tsx`, `Parts.tsx`, `builder.css` |
| La venta y el pedido muestran «Correa: Negra» bajo el artículo; editar un pedido conserva lo elegido | `sales/Breakdown.tsx` (`ItemOptions`), `orders/OrderPage.tsx`, `sales/api.ts`, `orders/api.ts`, `builder/api.ts` |
| `GET /products/options` dice qué piezas tienen opciones (`hasOptions`, solo cuando las tienen) | `contract/schemas/products.ts`, `server/views/costing.ts`, `docs/12` |

Pruebas nuevas: `apps/web/src/features/builder/calc-options.test.ts` (3: **O1** $1,280.00 · costo $210.30 · ganancia $1,069.70 · 10 de existencias; **O2** «Roja» con 3; una pieza sin opciones igual que antes), `apps/web/src/features/products/draft.test.ts` (+3: el rango de la maqueta $102.17–$114.17 y 85–82 %, un grupo opcional, `optionGroups` solo cuando hay o hubo grupos), `packages/server/test/usecases/ronda10pv-b.test.ts` (+1 comprobación: `hasOptions`), `e2e/ronda10pv-options.spec.ts` (4: la pieza con el rango, agregar y quitar un grupo, **O2** en pantalla, **O1** en pantalla y guardado: correas 8 → 2 y 5 → 1, existencias 10 → 0, «Correa: Negra» en la venta).

## Medidas (`c-despues` → `d-despues`)

| Medida | Antes | Después | Diferencia pedida |
|---|---|---|---|
| Pruebas | 1362 unidades · 318 e2e | **1368 unidades** (7 omitidas) · **322 e2e** (5 omitidas) | + 6 de web y + 4 e2e de opciones |
| Casos de `04` y golden | en verde | en verde, sin cambiar ninguno | — |
| Números (r9, r10, nuevos; seed y v7) | líneas base | **iguales** | — |
| Cuerpos (10 formularios, incluidas la venta y el pedido) | líneas base | **iguales** | Una venta sin opciones manda el mismo cuerpo que antes |
| Capturas | 90, 18 identidades en 0 | 90, 18 en 0 | Líneas base de **la pieza** a 820 y 390 regeneradas tras ver que la diferencia era solo el panel «Opciones al vender» (lo de abajo se recorre); a 1440 queda igual. Productos, Ventas, Pedidos, Existencias y Clientes **idénticas** |
| Clics y accesibilidad | 48, 0 fallas | 48, 0 fallas | — |
| JS inicial | 277.6 KB | 282.1 KB (límite 350) | El panel de opciones y el switch por línea |
| Lint · tipos | 0 errores, 75 avisos | 0 errores, 75 avisos | — |
| `pnpm security` | rojo solo en `pnpm audit` (herramientas, ya conocido) | igual; los 243 de seguridad en verde | — |

## Decisiones

En `decisiones.md` («Fase D · Opciones»): se vende con opciones en el armado (no en un diálogo aparte de Existencias); ninguna opción viene elegida; el precio de la línea se mueve con el precio extra; el insumo se revisa en la venta y no al crear un pedido; `hasOptions` en la lista; el texto del rango y «Otra correa» con una regla simple de artículo; el diálogo de un grupo; «Correa: Negra» en la venta y el pedido.

## Para revisar

- La maqueta pone la venta con opciones en un diálogo «Vender de existencias»; aquí es el armado de siempre (Productos › Vender y Existencias › Vender ya llevan ahí). Si se quiere el diálogo, es una pantalla nueva.
- «la correa» / «el grabado» salen de una regla simple (termina en -a o -ión). Un grupo como «Mano» diría «la mano» (bien) pero «Llave» diría «el llave».
- La barra de abajo del armado redondea a pesos («$1,144»); el resumen de la derecha trae los centavos («$1,144.10»).
- El «Cambiar» del filamento de cada renglón de la placa llega en la fase E.
