# Informe del ajuste de la ronda 7 · Fase C · Pantallas

## Resumen
Las pantallas de `ronda-7-ajuste.md §5` en `apps/web/src/features/corrections/` y `features/supplies/`. Las maquetas nuevas (`recalcular*.html`) no llegaron: se construyó con los textos de §5 y el lenguaje visual de las pantallas de corrección de la ronda 7 (`dividir-3.html`, `correcciones.html`), comparado a 1440, 820 y 390 con Playwright.

## Qué hay
- **Insumos:** botón «Recalcular lo gastado» y aviso cuando la vista previa trae diferencias; nota «Todo cuadra con los pedidos…» al aplicar.
- **Recalcular lo gastado:** «Pedidos desde», tabla Existencias con casilla por insumo (Hoy · Cambio · Quedaría; «Cuadra» sin casilla), lista Por pedido (Receta de hoy · Descontado · Falta), avisos de que costo y ganancia no cambian y de que se aplica junto y se deshace, «Aplicar a N insumos»; «Todo cuadra» cuando no hay diferencias.
- **Dividir · 3 Revisar:** casilla «Corregir también el costo de esos pedidos», apagada por omisión; apagada dice que costo y ganancia no cambian y solo cambian las existencias; encendida, la tabla de costo y ganancia.
- **Ajustes › Correcciones:** «Recalcular lo gastado» con insumos y pedidos, y «Sin efecto en la ganancia».

## Diferencias aceptadas
- Sin las maquetas nuevas, el diseño sigue las de la ronda 7. No se capturó el paso 3 de dividir con la casilla ni el pie del diálogo de recalcular; conviene que la persona los vea.
- La semilla de desarrollo trae insumos que no cuadran con sus pedidos: el aviso de Insumos aparece en una instalación con la semilla.

## Pruebas
vitest de la cuenta y el atenuado de casillas, el botón deshabilitado, los dos estados del diálogo y la carga útil de dividir; e2e `ronda7-recalc` (datos de §2.1: sin marcar Arito → 180/50/120/120, fila en Correcciones, deshacer, costo y Reportes iguales) y `ronda7-corrections` con la casilla encendida y apagada.

## Resumen del ajuste
- **Regla (decisión del dueño):** «Recalcular lo gastado» cuadra existencias con los pedidos ya hechos sin tocar costos; dividir ya no corrige costos salvo que se pida; el costo del pasado solo cambia por una corrección explícita.
- **Datos:** migración `0012` mínima. **Fases:** A `9977626`, B `11b8318`, C este merge; etiquetas `antes-ronda7aj-a`…`b`.

## Qué debe revisar la persona (`ajuste §10`)
Con sus datos reales: el aviso en Insumos, la vista previa pedido por pedido, aplicar y ver que costo y ganancia no cambian, deshacer y volver a aplicar, y luego ajustar cada insumo a lo que tiene con «Ajustar existencias».

## Bloqueado o dudoso
Nada bloqueado. En la corrida completa de e2e (10 min) `flow-h-batch-order` falló dos veces (horas de la impresora 0 en vez de 6) y pasa sola, junto a `flow-d` y en la secuencia `flow-a`…`flow-h`; no toca nada de la ronda 7 ni del ajuste. Queda como prueba intermitente por tiempo para revisar.
