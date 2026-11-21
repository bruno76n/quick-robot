# Informe de la ronda 7 · Fase B · Migración y operaciones de correcciones

## Resumen
Migración `0011` y las operaciones de correcciones de `ronda-7.md §4` con los números exactos de los casos 2.2a, 2.4a y 2.5a. Las cotizaciones, la cancelación con anticipo y el filamento sin pieza son de la fase C; las pantallas, de la D.

## Pasos
| # | Paso | Estado | Notas |
|---|---|---|---|
| B1 | Esquema y migración `0011` | hecho | Tablas nuevas, columnas nulas, costos a `numeric`, vista de existencias; `migration-corrections.test.ts` con datos del respaldo v7 |
| B2 | Repositorio y aislamiento | hecho | `correction-repo.ts`; `tenancy-corrections.test.ts`; `tenancy.test.ts` cubre las tablas nuevas |
| B3 | `splitSupply` | hecho | Compras y usos reemplazados (nunca borrados), partes con proveedor/mínimo/uso heredados, insumo viejo archivado, `dryRun` |
| B4 | `correctOrderConsumption` | hecho | También en pedidos entregados (cambia la venta); antes de gastar solo cambia el costo |
| B5 | Cambio de receta | hecho | `saveProduct` trae `recipeImpact`; abiertos se recalculan; `applyRecipeChange` corrige lo hecho |
| B6 | `undoCorrection`, historial, `GET /corrections` | hecho | `CORRECTION_NOT_LAST` y `CORRECTION_ALREADY_UNDONE` |
| B7 | Pedido, venta y Reportes | hecho | `costRevised`, `costBeforeCents`, `spentSupplies`, `corrected` |
| B8 | Respaldo | hecho | Exporta e importa las tablas nuevas; referencias inválidas → `IMPORT_INVALID_FILE` |
| B9 | Documentos | hecho | `05`, `12`, `13`, textos en `messages.ts`, `decisiones.md` |

## Pruebas
- `corrections.test.ts` (19): el escenario de `ronda-7.md` con los números de los casos (3.5579 → 3.7895, $177.89 → $189.47, ganancia $572.11 → $560.53, existencias 0 / 50 / 120, +$5.79 en el pedido abierto), `SPLIT_TOTAL_MISMATCH` con $4.40, cancelado, cantidades inválidas, deshacer en orden inverso, dos negocios y Reportes.
- `failure-midway.test.ts`: las cuatro rutas de escritura nuevas, con fallo inyectado en cada escritura: no queda nada a medias.
- `access-matrix.test.ts`: las cinco rutas con id devuelven 404 con ids de otro negocio.
- `corrections-import.test.ts` (4) y `migration-corrections.test.ts`.

## Bloqueado o dudoso
Nada bloqueado. Para revisión (ver `decisiones.md`): el total pagado de una compra se confirma al dividir; la receta de hoy como base antes de que el pedido gaste insumos; los sets no se pueden corregir todavía.
