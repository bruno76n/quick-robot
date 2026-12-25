# Maquetas de la ronda 12 · Costo real de existencias

Cuatro pantallas más `index.html`. Usan el CSS de la ronda 10 (`../ronda-10/filamento.css`) y lo de antes (`../ronda-3/`, `../ronda-4/rollos.css`, `../ronda-7/correc.css`, `../ronda-9/simplificar.css`), y suman `costo.css`. El plan está en `docs/mejoras/ronda-12.md`. El ejemplo: un llavero de 4 colores que cuesta $34 si se imprime solo y $5 por pieza en placa de 20; se vende en $30.

| Archivo | Qué es |
|---|---|
| `index.html` | Antes y ahora |
| `pieza.html` | El desglose de una sola ($34.00) y el bloque «Costo real»: en existencias $6.38, última placa $5.00, una sola $34.00. La ganancia ($23.62) y el precio mínimo ($9.11) usan el real |
| `existencias.html` | «Costo promedio $6.38 c/u · valor $134.00» y los movimientos con su costo (placa de 20 a $5.00, luego 1 sola a $34.00) |
| `vender.html` | Vender a $30: costo $6.38, ganancia $23.62 |
| `pedido-lote.html` | Pedido de 20: «Usar lo de la última placa» |
| `costo.css` | Lo nuevo |

Números de los casos R2, R6 y R7 del plan. Anchos: 1440, 820 y 390.
