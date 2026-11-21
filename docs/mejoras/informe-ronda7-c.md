# Informe de la ronda 7 · Fase C · Cancelar con anticipo, cotizaciones y filamento sin pieza

## Resumen
Las operaciones de `ronda-7.md §4` que faltaban, con los números exactos de los casos 2.6a–b, 2.7a–b, 2.8a y 2.9a. Las pantallas son de la fase D.

## Pasos
| # | Paso | Estado | Notas |
|---|---|---|---|
| C1 | `cancelOrder` con anticipo | hecho | `refundCents`, `lossCents`, `retainedCents`, `suggestedLossCents` (también en `GET /orders/:id`); `CANCEL_LOSS_NOT_APPLICABLE` |
| C2 | `GET /reports` | hecho | `retained`, `grossProfitCents`, `netProfitCents`, `netMarginPct`, `failures.cancelledOrdersCents`; la ganancia de todos los tiempos suma los anticipos retenidos |
| C3 | `logPrintRun` sin pieza | hecho | `kind` + `text`; pérdida completa; ligar, cambiar, desligar y deshacer como un fallo; `PRINT_RUN_NEEDS_PIECE_OR_LABEL` |
| C4 | Cotizaciones | hecho | crear, editar, estado, listar, «Comparar colores», aceptar (variantes y productos nuevos en la misma transacción), eliminar y restaurar; `QUOTE_*` |
| C5 | Respaldo | hecho | cotizaciones, artículos y `kind` se exportan e importan; referencias inválidas → `IMPORT_INVALID_FILE` |
| C6 | Documentos | hecho | `12`, `13`, `messages.ts`, `decisiones.md` |

## Pruebas
- `ronda7-c.test.ts` (19): pedido #11 con anticipo de $200 (devuelto $80 → retenido $120 y efecto $102.93; todo devuelto → −$17.07; me lo quedé → $182.93; Reportes suma el retenido a la ganancia bruta y no a ventas ni rankings), prueba sin pieza de $10.24 con y sin pedido, la cotización con el robot en negro ($60.00, costo $20.30, ganancia $39.70, 66.2 %; colores $11.4758 · $12.7168 · $11.8895 con mínimos $17 · $19 · $17), aceptarla (variante «Negro» con 1.8 h y pedido Aceptado), una pieza estimada que se vuelve producto, eliminar y deshacer, dos negocios, y el caso 2.9a ($3.14).
- `failure-midway.test.ts`: las seis rutas nuevas de cotizaciones y la impresión sin pieza ligada a un pedido, con fallo inyectado en cada escritura.
- `access-matrix.test.ts`: las rutas con id de cotizaciones y las referencias cruzadas de cotizaciones e impresiones sin pieza → 404.
- `tenancy-quotes.test.ts` (db) y `quotes-import.test.ts`.

## Bloqueado o dudoso
Nada bloqueado. Para revisión (ver `decisiones.md`): canal y entrega por omisión al aceptar; una cotización perdida todavía se puede aceptar; la pérdida propuesta al cancelar sale de lo descontado; el texto para el cliente se arma en la interfaz (fase D).
