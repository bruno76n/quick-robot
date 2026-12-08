# Informe · Ronda 10 · Fase B · Datos y operaciones

**Qué se hizo:** la base y el servidor para imprimir, vender y apartar en otro filamento, con las reglas de la fase A. Ninguna pantalla cambió: sin cambio de filamento, cada respuesta y cada cuerpo son los de antes.

## Datos (migración `0014_filament_overrides`)

| Dónde | Qué |
|---|---|
| `catalog_item.density` | g/cm³ del material (0.5–3, nulo = sin densidad). La migración pone la de omisión a PLA, PETG, ABS, ASA, TPU, PC, Nylon y a los que empiezan con ellos («PLA Silk», «PLA+»); «PCTG», «Resina», «PLAtino» quedan sin densidad |
| `print_run.filament_overrides`, `line_item.filament_overrides` | `[{ slot, filamentId, grams }]` por pieza; nulo = el de la pieza |
| `stock_movement.fil_key` | `''` = la repisa de la pieza; «ranura:filamento,…» = otra |
| vista `stock_levels` | por pieza **y** `fil_key`, con la fecha del último movimiento |

Prueba de la migración con `reference/mockup-backup-v7.json` (`packages/db/test/migration-filament-overrides.test.ts`, 4 pruebas): mismo libro, mismas existencias, todo en `''`, densidades bien puestas y una densidad imposible rechazada.

## Operaciones

| Operación | Qué cambia |
|---|---|
| `logPrintRun` | `filamentOverrides` (costo, pérdida y repisa con el filamento elegido); `saveAsVariant { label }` crea la variante y la impresión es de ella, en la misma transacción |
| `createSale`, `createOrder`, `updateOrder` | `filamentOverrides` por artículo de pieza: el servidor calcula gramos (por densidad si no vienen), costo y repisa; precio de lista = el de la pieza. «Cambiar filamento» de un pedido es `updateOrder` |
| `acceptOrder`, `markOrderReady`, `deliverOrder`, `deleteSale`, `returnSale` | Apartan, suman y sacan de la repisa del filamento de cada artículo (casos R10.4 y R10.5) |
| `startProduction` | `assignments[].filamentOverrides` cambia el filamento de un artículo antes del plan; recalcula costo, quita lotes y vuelve a apartar |
| `GET /stock`, `GET /stock/:id?filKey=`, `enableStockTracking`, `adjustStock` | `shelves[]` cuando una pieza tiene más de una repisa a la vista; detalle, ajuste y alta por repisa |
| `GET /products/:id/variant-by-filaments?filKey=` | «Ya tienes la variante» |
| `PUT /settings/material-density` | Editar la densidad de un material |
| Reportes › inventario | Cada repisa a su costo con su filamento |
| Exportar / importar | Columnas nuevas; los ids dentro de las llaves de repisa se cambian como los demás; un archivo viejo entra todo en el filamento de la pieza |

Detalle de entradas, salidas y errores en `docs/12` (§3, §4, §5, §6, §7 y §8) y columnas en `docs/05`. Sin códigos de error nuevos.

## Pruebas

| Qué | Resultado |
|---|---|
| `packages/server/test/usecases/ronda10-b.test.ts` | **15 pruebas**: densidad; 3 en PLA Verde y 2 en PETG Blanco (rollo, repisa, costo); gramos a mano; vender de la repisa PETG; `INSUFFICIENT_STOCK` de una repisa con 3 en la otra; un set no cambia; pedido que aparta 1 de PETG y produce 1; un artículo sin cambio nunca toma PETG; «Poner en producción» con cambio; «Cambiar filamento» en un pedido abierto; ajuste por repisa; «Ya tienes la variante»; «Guardar también como variante» con fallo a la mitad en cada escritura; respaldo a otro negocio, archivo viejo y archivo malo |
| `pnpm test` | **1282 pasan**, 7 omitidas (antes 1244) |
| `pnpm test:tz` | 286 |
| `pnpm e2e` | **300 pasan**, 5 omitidas (10.4 min), igual que la línea base |
| `pnpm typecheck`, `pnpm lint` | bien; lint 0 errores (avisos de largo de archivo ya existentes) |
| `pnpm security` | lint, secretos y **241 pruebas** de seguridad (matriz de acceso con las rutas nuevas, fallo a la mitad de `setMaterialDensity`) en verde. **`pnpm audit` en rojo**, igual que `main` desde el 2026-12-03: avisos altos nuevos en `cross-env › cross-spawn`, `jsdom › ws` y `electron-builder › tar` (herramientas, no la app). Queda para la persona (abajo) |

## Medidas (`medidas-ronda10/b-despues.json`)

| Medida | 0 · antes | B · después |
|---|---|---|
| Números (seed y v7, también en estricto) | 7 pedidos, 25 ventas, 6 piezas | **iguales**, sin campos nuevos |
| Números de la ronda 9 | — | iguales |
| Cuerpos (9 formularios) | base | **iguales** |
| Capturas | 90, 18 identidades | 90, **18 identidades en 0** |
| Clics y accesibilidad | 47 | 47, 0 fallas |
| JS inicial | 262.9 KB | 263 KB |

## Decisiones (detalle en `decisiones.md`)

- «Cambiar filamento» en un pedido es editarlo, y solo en Cotizado o Aceptado (más «Poner en producción»). *Para revisión*: el documento dice «mientras no esté entregado».
- El precio de lista de un artículo en otro filamento es el de la pieza. *Para revisión*.
- Un material con densidad vacía = sin densidad; uno que no está en la lista toma la de omisión por nombre.
- Sin cambio de filamento, las respuestas no traen ningún campo nuevo.

## Qué debe revisar la persona

- **`pnpm audit`:** decidir qué hacer con los avisos altos de herramientas. `ws` 8.23.0 ya tiene dos semanas publicada; `cross-spawn` 7.1.1 cumple dos semanas el 2026-12-12 (el aviso es solo de Windows); `tar` necesita la 8 y ninguna versión de `electron-builder` la usa todavía (solo se usa al empaquetar el `.dmg`). Agregar excepciones en `pnpm-workspace.yaml` no se hizo sin la decisión de la persona.
- Las dos decisiones *para revisión* de arriba.
