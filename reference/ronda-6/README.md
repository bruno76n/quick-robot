# Maquetas de la ronda 6 · Fallos de impresión

Cinco pantallas que cambian con la ronda 6, más `index.html`. Usan el diseño de la ronda 3 (`../ronda-3/ui.css`, `app.css` y `app.js`), los diálogos de la ronda 4 (`../ronda-4/rollos.css`) y suman `fallos.css` y `fallos.js`. El plan está en `docs/mejoras/ronda-6.md`.

| Archivo | Qué es |
|---|---|
| `produccion.html` | Lista de Producción: una columna «Pérdida» en las impresiones fallidas, la cifra «Fallidas» con su pérdida y, en las que no tienen pedido, «Ligar a un pedido» |
| `impresion-fallo.html` | Registrar impresión con resultado «Fallida»: elegir el pedido (o «Todavía no hay pedido»), ver el costo real del fallo (filamento con purga, luz y máquina) y cómo afecta al pedido. Las horas y los gramos se pueden escribir y recalculan |
| `fallo-ligar.html` | Ligar un fallo ya registrado a un pedido: reserva por fallos del pedido, fallos con este y cuánto baja la ganancia |
| `pedido.html` | Detalle del pedido #10 (cotizado): «Costo y ganancia» con la fila «Fallos de impresión» y la lista de fallos del pedido |
| `reportes.html` | Reportes con «Fallos de impresión»: costo real contra reserva cobrada, y la ganancia neta que resta los fallos sin pedido |
| `fallos.css`, `fallos.js` | Lo nuevo: costo del fallo, lista de pedidos y el recálculo al escribir |

Los números salen de `docs/04 §2` con las reglas de `ronda-6.md §2`; los casos con números exactos para las pruebas están en `ronda-6.md`. Datos de ejemplo (taller «Eje Z»). Anchos que se comparan: 1440, 820 y 390.
