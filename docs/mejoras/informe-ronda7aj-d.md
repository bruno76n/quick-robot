# Informe del ajuste de la ronda 7 · Fase D · Maquetas del ajuste y prueba intermitente

## 1. Pantallas contra las maquetas
Se compararon con Playwright a 1440, 820 y 390 `insumos-recalcular`, `recalcular` (con las casillas), `recalcular-listo`, `recalcular-cuadra`, `dividir-3` (casilla apagada y encendida), `pedido` y `correcciones`, y se corrigió:
- **Insumos:** el aviso pasó de texto sobre los filtros a un cuadro de advertencia bajo la tabla, con los insumos en negritas y «Recalcular lo gastado» como enlace; la nota «Todo cuadra con los pedidos…» al aplicar es un cuadro verde con «Ver la corrección».
- **Recalcular:** párrafo de introducción; «Por pedido» pasó de agrupar por insumo a una tarjeta por pedido (con «N por pieza», Receta de hoy, Descontado y Falta); los insumos que ya cuadran muestran una casilla deshabilitada y «Cuadra» en verde; avisos en los cuadros verde y ámbar de la maqueta; al quitar una casilla se atenúan sus renglones en todas las tarjetas.
- **«Todo cuadra»:** título «Recalcular lo gastado», mensaje en negritas dentro de un cuadro verde y un solo botón «Cerrar» (`noCancel` en el `Dialog` compartido).
- **Dividir · 3:** subtítulo fijo, avisos con los cuadros de la maqueta y la nota «El sistema decía 290 pza; en realidad quedan 170…» cuando difieren.
- **Pedido y Correcciones:** la razón de «Corregir lo gastado» dice «La receta usa otra cantidad» (un cambio de receta real conserva «Cambio de receta»); «Insumos gastados» dice cuándo y cómo se corrigió, con «Ver la corrección»; la fila de recalcular dice los pedidos, la fecha y el cambio en existencias.

### Diferencias aceptadas
- «Por pedido» solo lista los insumos con diferencia (la API no devuelve los que cuadran).
- La línea del pedido dice «N piezas · fecha» y no «entregado fecha» (el día puede ser el de listo).
- «Insumos gastados» no tiene columna de costo ni la línea «Antes: 50 …» (los datos no están en la respuesta).
- El `Dialog` compartido no tiene × y los botones secundarios son fantasma; cambiarlo afecta a toda la aplicación.
- «Pedidos desde» es un campo de fecha vacío con una pista, no el texto «3 nov · el primer pedido».
- En el paso 3 de dividir a 390 el encabezado de la tabla queda justo al borde derecho.

## 2. `flow-h-batch-order`: **error del producto**
- **Síntoma:** en la corrida completa, a veces las horas de la impresora subían 0 en vez de 6 al terminar el trabajo de la cola.
- **Cómo se reprodujo:** sola pasó 6 de 6; corriendo en orden los 75 specs anteriores fallaba (dos veces en la corrida completa y una en la secuencia a–h cargada).
- **Causa:** el diálogo «Poner en producción» calcula el filamento que pide el pedido con consultas asíncronas (piezas, filamentos, ajustes). Hasta que llegan, el total es 0, la casilla «Descontar el filamento» sale deshabilitada y apagada y **confirmar mandaba `deductFilament: false`**. La producción empezaba sin descontar filamento y, al marcar listo, sin registrar impresiones ni sumar horas. Cualquier persona con la máquina o la red lentas podía hacerlo.
- **Corrección:** el botón de confirmar se deshabilita mientras esas consultas cargan (`usePieceFilaments` ahora expone `loading`), y la prueba espera la casilla marcada antes de confirmar.
- **Verificación:** ver «Pruebas» (10 corridas solas y 3 completas).

## Pruebas
- Unidades: 97 archivos, 1092 pruebas en verde; `pnpm lint` 0 errores; `pnpm typecheck` ok; `pnpm security` en verde; `pnpm size` 258.4 KB de 350.
- `flow-h-batch-order` sola, 10 de 10 (antes de la corrección fallaba al correr los specs anteriores en orden).
- Corrida completa de e2e, 3 veces: 145 de 145 en las corridas 2 y 3; en la 1 falló una sola prueba, `failure-states › a write in progress…`, por una carrera de la propia prueba (`release` se asignaba cuando corría el manejador de la ruta; si el botón «Guardando…» aparecía antes, no hacía nada). Corregida creando la compuerta antes del clic.
