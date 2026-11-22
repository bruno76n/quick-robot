# Informe · Ronda 9 · Fase E · Gastos y la ganancia

**La única regla que cambia a propósito** (`ronda-9.md §2.6`): los gastos se parten en **de operación** (los que resta la ganancia) y **compra de material** (dinero que salió, pero su costo ya va en cada pieza). Con el seed y el respaldo v7 —que no tienen gastos de material— **todos los números quedan iguales**.

## Qué se construyó

- **`core`** (primero, con sus pruebas): `splitExpenses` (operación · material · salidas), `operatingOnly`, `collectedInRange` y `cashDifference`; casos **10.2, 10.3, 10.4 y 10.5** en `packages/core/test/expenses-cash.test.ts`. Las tres categorías de material por omisión (`MATERIAL_EXPENSE_CATEGORIES`).
- **Datos:** `catalog_item.is_material_purchase` y la **migración `0013`** (aditiva): crea o marca «Compra de filamento», «Compra de insumos» y «Compra de equipo» una vez por negocio; ningún gasto cambia de categoría. Probada con los gastos de `reference/mockup-backup-v7.json` (`migration-material-purchase.test.ts`). Una copia de antes de la ronda se normaliza al importarla.
- **Servidor** (sin rutas nuevas): `GET /expenses` y `GET /reports` devuelven además `operatingExpensesCents`, `materialPurchasesCents`, `outflowsCents` (y `collectedCents`, `cashDiffCents` en Reportes); `periodTotalCents`, `fixedPerMonthCents`, `expensesCents` y `previousExpensesCents` pasan a ser de operación (el mismo número de antes sin gastos de material). La inversión recuperada de Impresoras y el neto de Inicio también usan operación. «Cobrado» se calcula en SQL por día (`cashEventsByDay`) y `core` suma el rango.
- **Pantallas:** **Gastos** («Salidas del periodo · Gastos de operación · Compra de material», filas «Material» en Tipo, panel de operación y panel de compra de material); **Nuevo gasto** (aviso según la categoría y «los rollos se agregan en Materiales; agregarlos no es un gasto»); **Reportes** («Gastos de operación» y el bloque «Dinero que entró y salió» con Cobrado · Salidas · Diferencia; «Copiar resumen» suma esas tres cifras).

## Medidas (antes = fase D, después = `e-despues.json`; línea base = `0-base.json`)

| Medida | Antes | Después | Diferencia pedida por la fase |
|---|---|---|---|
| Pruebas | 1201 unidades · 272 e2e | **1240 unidades · 276 e2e** | casos 10.2–10.5, migración, servidor, importación, pantallas |
| Números de pantalla (seed y v7) | base | **idénticos** (solo campos nuevos en Reportes y Gastos) | los campos nuevos de §4 |
| Cuerpos de los 19 formularios (incluido nuevo gasto) | base | **idénticos** | ninguna |
| Identidad de píxeles (6 pantallas × 3 anchos, sin el menú) | 18 de 18 | **18 de 18 con 0 píxeles** | ninguna |
| Clics y accesibilidad | 46 | **47 pruebas, 0 fallas** | `newMaterialExpense` = 4 clics + 1 campo, igual que `newExpense` |
| JS inicial (gzip) | 261.5 KB | 262.4 KB (+0.3 %) | el bloque de Reportes y el diálogo |
| Abrir (mín. / mediana, ms): Filamentos · Insumos · Gastos · Reportes | 115/119 · 113/128 · 38/78 · 108/117 | **93/95 · 93/96 · 26/36 · 89/95** | máquina tranquila; todas por debajo de la línea base (106/118 · 118/126 · 47/88 · 101/117) |

**Con un gasto de «Compra de filamento» agregado a una copia de prueba:** Salidas sube y la ganancia neta no se mueve (`ronda9-e.test.ts` y `e2e/ronda9-expenses.spec.ts`). **Agregar un rollo** no crea ningún gasto ni cambia Salidas (ambas pruebas).

## Cobrado: de dónde sale cada cobro (§10-5 de la ronda)

Pagos de un pedido o de una venta con fecha en el periodo (anticipo, abonos, saldo al entregar; los reembolsos son pagos negativos); una venta **sin lista de pagos y que no viene de un pedido** cuenta cobrada completa en su fecha; lo que devuelve una venta devuelta se resta en la fecha de la devolución. El anticipo es un pago **del pedido** y la venta que nace al entregar no lo repite: **no se cuenta dos veces**. Prueba: S1 $3,000 + S2 $3,000 + S3 ($1,000 − $200) + pedido ($200 + $100 − $120) = **$6,980**.

## Decisiones (también en `decisiones.md`)

1. **No hay editor de categorías** (hoy no existe uno): la marca viene en las tres por omisión.
2. «Total del periodo» de la tabla de Gastos muestra **todas las salidas**, para que sume lo que se ve en la tabla; «Fijos al mes» sigue siendo de operación y se lee en la cifra de operación.
3. El panel «Compra de material» solo se dibuja cuando el periodo tiene compras de material; sin ellas la pantalla se ve como antes.
4. Los ejemplos de las tres categorías nuevos los escribí yo (la maqueta no trae): «Compra de filamento: rollos de PLA, PETG o el material que se compra para imprimir»; «Compra de insumos: argollas, imanes, bolsas, cajas de envío»; «Compra de equipo: impresoras, secadores, básculas y otro equipo que dura».
5. «Copiar resumen» agrega siempre la línea «Cobrado · Salidas · Diferencia», aun sin gastos.
6. Dos reglas de CSS con alcance en `reports.css` (separación del bloque y 2 + 1 a ≤ 760 px, como Gastos); sin tokens nuevos.
7. Las categorías se listan: las de siempre, las de material y «Otros» al final.

## Aserciones existentes cambiadas

Una: `home-reports-expenses`, `'Gastos · últimos 30 días'` → `'Gastos de operación'` (cambió la etiqueta de la franja). El `$2,707` no se tocó.

## Pendiente (fase F)

- El texto vacío de Gastos («El filamento, la luz y la máquina no se capturan aquí…») contradice ahora «Compra de filamento»: se revisa en la pasada de textos.
- La exportación CSV de Gastos no tiene columna «Material» (no estaba en el plan).
