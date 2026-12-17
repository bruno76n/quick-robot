# Maquetas de la ronda 10 · Producir y vender con más flexibilidad

Trece pantallas más `index.html`. Usan el diseño de la ronda 3 (`../ronda-3/ui.css`, `app.css`, `app.js`), `../ronda-4/rollos.css`, `../ronda-7/correc.css` y el menú y estilos de la ronda 9 (`../ronda-9/simplificar.css`), y suman `filamento.css` y `filamento.js`. El plan está en `docs/mejoras/ronda-10.md`.

| Archivo | Qué es |
|---|---|
| `index.html` | Antes y ahora |
| `placa.html` | **Registrar placa**: la placa negra de la noche (4 partes negras del Mono de nieve, 5 llaveros para un pedido y un servilletero). Preparación una vez, la suma de los renglones y el calculado (5 h 31 min · 106 g). Escribe 5 h 10 min y 100 g en «Del laminador» y todo se ajusta; «Algo falló» muestra «fallaron» en cada renglón |
| `produccion-partes.html` | Producción con **En partes**: lo que espera su otra parte |
| `pieza-partes.html` | El Mono de nieve: preparación, tiempo por pieza y el tiempo y los gramos de cada color |
| `pieza-opciones.html` | El Llavero con switch: preparación, su insumo y **Opciones al vender** › Correa (negra, roja, de piel +$20) |
| `vender-opciones.html` | Vender 6 con correa negra y 4 de piel; cambia la correa o la cantidad y se recalcula |
| `impresion.html` | Una placa de un solo renglón (como hoy) con «Cambiar filamento»: PETG Blanco en lugar de PLA Verde |
| `pedido.html`, `pedido-filamento.html` | Un artículo del pedido en otro filamento |
| `existencias.html` | El cocodrilo con una fila por filamento |
| `vender.html` | «¿Cuál?» cuando hay de dos filamentos |
| `variante.html` | Variante rápida: «Solo el filamento» |
| `productos.html` | Productos igual que hoy |
| `filamento.css`, `filamento.js` | Lo nuevo y los cálculos de la maqueta (en el sistema salen de `core`) |

Los números de la placa y de la venta con correas son los de los casos P2, P3 y O1 del plan. Los costos de pieza del cocodrilo ($28.40 y $30.86) suman el resto como fijo; el exacto sale de la fórmula de `docs/04`. Anchos que se comparan: 1440, 820 y 390.
