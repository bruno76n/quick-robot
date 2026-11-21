# Informe de la ronda 7 · Fase D · Pantallas

## Resumen
Las pantallas de `ronda-7.md §5` en `apps/web`, hechas en tres partes y comparadas con las maquetas de `reference/ronda-7/` en 1440, 820 y 390 con Playwright.

## Partes
| Parte | Qué | Dónde |
|---|---|---|
| 1 | Dividir un insumo (3 pasos), Corregir lo gastado, «Corregido» en pedido y venta, aviso de cambio de receta, Ajustes › Correcciones; `GET /supplies/:id/split-preview` | `features/corrections/` |
| 2 | Pedidos › Cotizaciones: lista, editor (color y horas solo para la cotización, «Comparar colores», texto y hoja para el cliente sin costo ni ganancia) y «Cliente aceptó» | `features/quotes/` |
| 3 | Cancelar con anticipo y pérdida propuesta, Registrar impresión sin pieza, Reportes con anticipos retenidos | `features/orders/CancelDialog.tsx`, `features/production/`, `features/reports/` |

## Diferencias aceptadas
- Dividir, paso 2: el servidor no sabe qué parte reemplaza a cuál; se rellena la primera parte con lo descontado y las demás con 0. Los «otros movimientos» pasan a la primera parte.
- Aviso de receta: las filas muestran «Pedido #n» (la API no trae producto ni estado); la fecha vacía = todos los hechos.
- «antes $X» del pedido sale de cantidad × costo unitario redondeado; puede diferir centavos del diálogo.
- Cotización: el color se cambia con un selector por filamento más «Usar este color» (no el interruptor de la maqueta); los artículos sin cambios son editables; falta la nota «Con el robot en blanco…».
- Cancelar: se conservan los renglones de siempre debajo del resumen. Registrar sin pieza: diálogo más largo (varios filamentos y elección de rollo). Importes negativos con «-» en lugar de «−». «Anticipos retenidos» muestra un total y el número de pedidos.

## Pruebas
Componentes y unidades en `apps/web` (suma de partes, textos sin costo, diálogo de cancelar con el caso 2.6a, carga útil sin pieza); e2e `ronda7-corrections`, `ronda7-quotes` y `ronda7-cancel-noPiece`.

## Bloqueado o dudoso
Nada bloqueado.
