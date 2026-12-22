# Informe · Ronda 11 · Fase C · La pieza y Existencias

**Qué se construyó** (`reference/ronda-11/pieza-muneco.html`, `pieza-llavero-teclas.html`, `grupo.html`, `existencias.html`):

| Qué | Dónde |
|---|---|
| Etiqueta del grupo «Obligatorio · elige 3 · se pueden repetir» / «Opcional · hasta 1»; columna **Usa** («Insumo · …», «Producto · Base de muñeco · 1», «Nada»); **Hay** = piezas libres del producto; nota «… sigue siendo su propio producto» | `features/products/PieceOptions.tsx` |
| Diálogo del grupo: **¿Cuántas se eligen?** (Una · Varias, 2 a 20), **Se pueden repetir**, «Al vender hay que elegir exactamente 3.»; por opción **¿Qué usa?** (Nada · Un insumo · Un producto), piezas por opción y sus filamentos con **Cambiar filamento** (control de la ronda 10) | `PieceOptions.tsx › GroupDialog, HowMany, OptionRow, OptionProduct` |
| Resultado: «Más el llavero ($3.00 a $5.00) y 3 teclas ($3.60).»; «Con base: costo $26.18 y se cobra $100.00.» y «con base: $73.82» bajo la ganancia; «según el llavero» cuando solo un grupo la cambia | `PieceResult.tsx`, `costing.ts › optionEnds, optionCost` |
| Cuerpo de guardar: `pickCount`, `allowRepeat`, `kind`/`productId`/`filKey`/`units` solo cuando se usan | `draft.ts › groupsInput` |
| Existencias: «Va como opción en Muñeco» bajo el nombre | `GET /stock › optionIn`, `StockPage.tsx` |
| Pruebas | `draft.test.ts` (+3: L1 $49.78–$51.78, M1 $62–$76, cuerpos), `e2e/ronda11-piece.spec.ts` (3), `e2e/ronda10pv-options.spec.ts` (etiqueta nueva) |

**Comparación visual:** las cuatro maquetas contra la app en 1440, 820 y 390. Igual en estructura, textos y comportamiento; el diálogo, el switch gris y los campos son los de la app (regla de la persona: el diseño actual manda). «¿Qué usa?» es una lista con grupos en lugar de tres botones (decisiones.md).

## Medidas (`b-despues` → `c-despues`)

| Medida | Antes | Después | Diferencia pedida |
|---|---|---|---|
| Pruebas | 1416 unidades · 355 e2e | **1419 unidades** (7 omitidas) · **358 e2e** (5 omitidas) | + 3 de la pieza y + 3 e2e |
| Números (r9, r10, r10pv, r11) | iguales | **iguales** | — |
| Cuerpos (15 formularios) | iguales | **iguales** | — |
| Capturas | 114, 18 identidades en 0 | 114, **18 en 0** (Productos idéntica) | La primera corrida dio 2 diferencias en la pieza de ronda 9 (820 y 390): una regla CSS movía la casilla «Existencias»; se corrigió (`op-rep`) y quedó en 0 |
| Clics y accesibilidad | 48, 0 fallas | 48, 0 fallas | — |
| JS inicial | 284.0 KB | 286.2 KB | + 2.2 KB: el editor de grupos y opciones de producto |
| Lint · tipos | 0 errores, 75 avisos | 0 errores, 75 avisos | — |
| `pnpm security` | rojo solo por `pnpm audit` | igual (sin cambio de dependencias) | — |
