# Maquetas de la ronda 9 · Simplificar pantallas y pasos

Nueve pantallas más `index.html`. Usan el diseño de la ronda 3 (`../ronda-3/ui.css`, `app.css` y `app.js`), las filas y el cajón de rollos de la ronda 4 (`../ronda-4/rollos.css`) y lo de Insumos de la ronda 7 (`../ronda-7/correc.css`), y suman `simplificar.css` y `simplificar.js`. El plan está en `docs/mejoras/ronda-9.md`. El menú es el nuevo, de 12 entradas. Las pantallas que no cambian (Inicio, **Productos**, Ventas, Pedidos, Existencias, Clientes y Ajustes) se ven en `../ronda-3/` con el menú de antes. **La ronda 8 se descartó: aquí no hay nada de ella.**

| Archivo | Qué es |
|---|---|
| `index.html` | La tabla «antes y ahora», la regla que cambia y lo que queda para decidir |
| `materiales.html` | Materiales › Filamentos: la pantalla de rollos de la ronda 4 con «Agregar rollo» y el switch Filamentos · Insumos · Por comprar. Entra con la lista a todo el ancho; **toca un rollo y se abre su cajón** a un lado (Esc, la × o un clic fuera lo cierran) |
| `materiales-insumos.html` | Materiales › Insumos: el botón «Cuadrar ▾» abierto, con sus cinco entradas (se abre y se cierra al tocarlo) |
| `materiales-comprar.html` | Materiales › Por comprar: la lista de compras sugeridas por proveedor |
| `produccion.html` | Producción: «En impresión» con la cola, «Sigue:» y «Terminó este trabajo» por impresora |
| `impresoras.html` | Impresoras sin la cola: mantenimiento, horas e inversión recuperada |
| `impresion.html` | Registrar impresión con dos preguntas: «Falló» u «Otra cosa» muestran la pérdida y «Se carga a» con su efecto |
| `gastos.html` | Gastos como todo el dinero que sale: Salidas · Gastos de operación · Compra de material, filas «Material» y los dos paneles por categoría |
| `gasto-nuevo.html` | Nuevo gasto: cambia la categoría y el aviso cambia (material contra operación) |
| `reportes.html` | Reportes con «Gastos de operación» y el bloque «Dinero que entró y salió» |
| `simplificar.css`, `simplificar.js` | Lo nuevo: el switch de secciones, el menú «Cuadrar», el cajón que se abre al tocar, los formularios que cambian al tocar |

**El switch de secciones es el `ui-seg` de siempre** (el de «Piezas · Colecciones» en Productos), no un control nuevo.

Los números: Gastos y Reportes usan el periodo de la ronda 3 ($2,707 de operación, ganancia neta $2,370) más $1,500 de compra de material (casos 10.2 y 10.3 del plan); Registrar impresión usa las pérdidas de las rondas 6 y 7 ($17.07 y $10.24). Datos de ejemplo (taller «Eje Z»). Los enlaces a diálogos de la ronda 7 (Recalcular, Dividir, Corregir un pedido, Historial) llevan a sus maquetas con el menú de entonces. Anchos que se comparan: 1440, 820 y 390.
