# Informe · Ronda 11 · Fase D · Vender, pedidos y Reportes

**Qué se construyó** (`reference/ronda-11/vender-muneco.html`, `vender-llavero.html`):

| Qué | Dónde |
|---|---|
| Vender con una opción que es producto: «Hay {n}» por opción, «agotada» en venta (en pedido no: lo que falte se imprime), aviso «Solo hay {n} …» al guardar | `features/builder/LineOptions.tsx`, `BuilderPage.tsx`, `calc.ts › allocateOptionPieces, linesOptionsProblem` |
| Grupos de varias: «Elige 3 · llevas 2» con − / + por opción (etiquetas «Una menos/más de {nombre}»), no deja guardar con menos («Falta 1 de Teclas: el llavero lleva 3.») | `LineOptions.tsx › ManyPicks`, `options-view.ts › pickCountText` |
| «Otra línea» en piezas con grupo de varias u opción de producto | `LineOptions.tsx` |
| Cuerpo: una opción elegida una vez va como id (igual que antes); repetida, `{ optionId, count }` | `calc.ts › optionsBody` |
| Pedido: las piezas de las opciones se apartan y, si faltan, se imprimen; el artículo de la opción dice «Para las opciones de {pieza}» | `OrderPage.tsx`, `StartFilaments.tsx`, `OrderDialogs.tsx` (filtran `optionOf`) |
| Ticket y documentos: «Teclas: 2 Letra negra, 1 Letra amarilla»; los artículos de opción no salen como renglón | `lib/options-text.ts`, `Breakdown.tsx`, `DocumentSheet.tsx` |
| Reportes: lo que salió como opción no es venta; «Base de muñeco: 7 usadas en opciones» | `server/reports.ts › usedInOptions`, `ReportsPage.tsx` |
| Pruebas | `calc-options-r11.test.ts` (M1, M2, L1, L2), `ronda11-b.test.ts` (Reportes en M1 y tras devolver), `e2e/ronda11-sell.spec.ts` (4) |

**Comparación visual:** las dos maquetas de vender contra el armador de la app en 1440, 820 y 390: misma estructura, textos y comportamiento; los controles son los de la app (regla de la persona: el diseño actual manda).

## Medidas (`c-despues` → `d-despues`)

| Medida | Antes | Después | Diferencia pedida |
|---|---|---|---|
| Pruebas | 1419 unidades · 358 e2e | **1423 unidades** (7 omitidas) · **362 e2e** (5 omitidas) | + 4 de vender y + 4 e2e |
| Números (r9, r10, r10pv, r11) | iguales | **iguales** | — |
| Cuerpos (15 formularios) | iguales | **iguales** (vender y pedir sin lo nuevo mandan lo mismo) | — |
| Capturas | 114, 18 identidades en 0 | 114, **18 en 0** (Productos idéntica) | — |
| Clics y accesibilidad | 48, 0 fallas | 48, 0 fallas | — |
| JS inicial | 286.2 KB | 288.2 KB | + 2.0 KB: − / + de las opciones y el texto de opciones en ticket y documentos |
| Lint · tipos | 0 errores, 75 avisos | 0 errores, 75 avisos | — |
| `pnpm security` | rojo solo por `pnpm audit` | igual (sin cambio de dependencias) | — |

**Decisiones** (`decisiones.md › Fase D`): en venta una opción de producto sin existencias está «agotada»; en pedido no, se imprime lo que falte; los artículos de opción del pedido van al final, con precio y costo 0 (el costo va en el artículo de la pieza).

**Qué conviene revisar:** vender el Muñeco con y sin base y ver las existencias de la base; vender el Llavero de teclas con 2 negras y 1 amarilla; un pedido con la base sin existencias (se imprime).
