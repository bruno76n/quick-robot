# Informe del ajuste de la ronda 7 · Fase B · Operaciones

## Resumen
Migración `0012` mínima, `previewRecalcConsumption`, `recalcConsumption`, deshacer del tipo nuevo y `correctCost` en `splitSupply`, con los números exactos de los casos 2.1a–2.1f del ajuste.

## Pasos
| # | Paso | Estado | Notas |
|---|---|---|---|
| B1 | Migración `0012` | hecho | Solo ensancha la comprobación de `correction.kind` |
| B2 | Vista previa y recalcular | hecho | `GET`/`POST /supplies/recalc-consumption`; `matching` para el aviso de Insumos |
| B3 | Deshacer y bloqueos | hecho | Una recalculación o una división bloquea a las posteriores que tocan los mismos insumos |
| B4 | `correctCost` | hecho | Apagado por omisión: solo existencias; las pruebas de la ronda 7 lo piden con `true` |
| B5 | Respaldo y documentos | hecho | `05`, `12`, `13`, `decisiones.md`, texto `RECALC_NOTHING_TO_DO` |

## Pruebas
- `recalc.test.ts` (13): 2.1a (Aro 180 · Cadenita 50 · Arito 50 · Clavito 120, cinco movimientos, costos, ventas y Reportes iguales), 2.1b (`RECALC_NOTHING_TO_DO`), 2.1c (desde el 10 nov), 2.1d (sin Arito), 2.1e (diferencia negativa: `adjustment` +50), 2.1f (deshacer exacto y volver a aplicar), bloqueo con «Corregir lo gastado» y sin contar dos veces, pedidos sin gastar y cancelados fuera, 404 de otro negocio, insumo archivado, existencia negativa, y dividir sin `correctCost`.
- `failure-midway.test.ts`: la ruta nueva, con fallo inyectado en cada escritura.
- `migration-corrections.test.ts`: el tipo nuevo se admite y uno desconocido se rechaza.

## Bloqueado o dudoso
Nada bloqueado. Para revisión: ver `decisiones.md`.
