# Maquetas de la ronda 5 · Tiempo y gramos del laminador, insumos del pedido e insumos con «Se usa en»

Siete pantallas que cambian con la ronda 5, más `index.html`. Usan el diseño de la ronda 3 (`../ronda-3/ui.css`, `app.css` y `app.js`), los diálogos de la ronda 4 (`../ronda-4/rollos.css`) y suman `lote.css`, `lote.js`, `insumos.css` e `insumos.js`. El plan está en `docs/mejoras/ronda-5.md`.

| Archivo | Qué es |
|---|---|
| `pedido-nuevo.html` | Armado del pedido. Cada artículo con piezas por imprimir lleva «Impresión»: cerrado dice el tiempo y los gramos calculados con la pieza; «Poner los del laminador» abre los campos (horas, minutos y gramos de cada filamento) junto a lo calculado, y debajo el costo de una pieza de los dos lados: filamento, luz, máquina, extras e insumos, reserva por fallos y costo por pieza. El costo, la ganancia, el precio mínimo, el tiempo y el material del resumen se recalculan al escribir. Cambiar la cantidad que se imprime quita lo del laminador con un aviso. Debajo de Artículos, «Insumos del pedido»: un insumo (cola loca) con su cantidad, que se suma entero al costo y baja la ganancia |
| `pedido.html` | Detalle del pedido: una fila «Insumos del pedido» en el desglose; el desglose dice qué artículo usa lo del laminador; la pestaña Producción muestra el tiempo y el material con esos números |
| `produccion-pedido.html` | Diálogo Poner en producción: cada artículo con su tiempo (el del laminador si se puso) y la misma «Impresión» para ponerlo o corregirlo ahí; el tiempo va a la cola de la impresora y los gramos a los rollos |
| `insumos.html` | Insumos con la columna y el filtro «Se usa en» (Piezas o Pedidos): argollas e imanes son de Piezas; cola loca y cinta, de Pedidos |
| `insumo-nuevo.html` | Diálogo Nuevo insumo con «Se usa en» y su ayuda |
| `insumo-ajuste.html` | Diálogo Ajustar existencias: cuántos hay ahora, la diferencia al escribir y la razón (se usó sin registrarlo en un pedido, conteo físico, se perdió o se dañó, otra) |
| `gasto-nuevo.html` | Diálogo Nuevo gasto con el ejemplo de cada categoría y el aviso «¿Es un insumo?» |
| `insumos.css`, `insumos.js` | «Se usa en», razones y la diferencia del ajuste |
| `lote.css` | Lo nuevo: campos, artículo con «Impresión», resumen, pestañas del pedido |
| `lote.js` | Abrir y cerrar «Impresión» y recalcular (la misma fórmula que el generador); pestañas del pedido |

Los números salen de `docs/04 §2` con las reglas de `ronda-5.md §2`, calculados por el generador y por `lote.js` al escribir; los casos con números exactos para las pruebas están en `ronda-5.md`. Los datos son de ejemplo (taller «Eje Z»). Anchos que se comparan: 1440, 820 y 390.
