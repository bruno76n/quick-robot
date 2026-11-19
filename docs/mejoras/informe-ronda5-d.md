# Informe de la ronda 5 · Fase D · Revisión

## Resumen
Se revisó lo que la fase C no había mirado (820 en todas las pantallas; Insumos, Nuevo insumo, Ajustar existencias, Nuevo gasto, Pedido y Poner en producción en 390), se agregó el **flujo H** de punta a punta y el flujo «cola loca», se reforzó la seguridad de lo nuevo y se pasó la puerta completa.

## Pasos
| # | Paso | Estado | Notas |
|---|---|---|---|
| D1 | Comparación visual pendiente | hecho | Capturas nuevas de la app (con el `dist` recompilado) y de `reference/ronda-5/` a 1440, 820 y 390. Una corrección: en Poner en producción el recuadro «Del laminador» va **debajo del artículo y antes de los rollos**, como la maqueta |
| D2 | Flujo H y flujo «cola loca» | hecho | `e2e/flow-h-batch-order.spec.ts`; `06 §17 › H` |
| D3 | Seguridad | hecho | `packages/server/test/security/ronda5.test.ts`; un `filamentId` que no es del negocio dentro de un lote ahora responde **404** (antes 422), como pide `ronda-5.md §7`; `docs/12` |
| D4 | Textos | hecho | `13 §9.5` sin segunda persona en lo nuevo (se revisó la diferencia de `es.ts`); `i18n.test` en verde |
| D5 | Documentos | hecho | `docs/README.md` y `prompts.md §10` mencionan la ronda 5 |
| D6 | Puerta completa | hecho | ver Pruebas |

## Pruebas
- `pnpm test` 71 archivos, **843 pruebas** en verde (7 omitidas, las de siempre); cobertura 93.8 % sentencias, 83.5 % ramas, 95.8 % líneas. `pnpm test:tz` 220 en verde.
- `pnpm lint` 0 errores, 46 avisos (los de la fase C); `pnpm typecheck` ok; `pnpm security` en verde (179 pruebas de seguridad); `pnpm size` **232.0 KB** de 350.
- `pnpm e2e`: **135 pasan, 5 omitidas** (las de escritorio). Flujos A–G siguen en verde; nuevos: H y «cola loca».
- **Flujo H** (con la semilla): 25 Servilleteros con lote de 6 h 21 min → el costo baja al escribir y el servidor guarda lote `n = 25`, 381 min y el mismo costo que la pantalla → Poner en producción corrigiendo a 6 h: el servidor recalcula (el costo baja, la cola suma 360 min) → terminar el trabajo en Impresoras: pedido listo, **la impresora suma 6 h (no 25 × lo de la pieza)**, los registros de producción son 25 piezas con 6 h en total y el filamento baja → entregar: la venta copia el costo del pedido ya corregido.
- **Cola loca:** Nuevo insumo con «Se usa en: Pedidos» → compra de 10 por $380 (existencia 10, $38 c/u) → el selector de insumos de una pieza no la ofrece (sí «Argolla de llavero») → un frasco en un pedido ($3,800 centavos de costo de insumos) → al marcarlo listo la existencia baja a 9 → ajuste a 7 («Conteo físico») y de 7 a 5 con «Se usó sin registrarlo en un pedido» → existencia 5 y costo $38 sin cambio.
- **Seguridad nueva:** insumo, filamento, pieza y artículo de otro negocio dentro de `supplies`, `printBatches` y `startProduction.batches` → 404 y el negocio B no cambia (el aviso de «pieza que no se imprime» devuelve 422 con el id que mandó la persona, sin datos de B); límites (minutos 100,000 pasa y 100,001 no; gramos igual; cantidad de insumo 100,000 pasa y 100,001, 0, tres decimales o repetido dan `ORDER_SUPPLY_INVALID`; 101 lotes; claves de más; razón inválida; `usedIn` inválido); cadenas de ataque en nombre, nota y nota de ajuste se guardan literalmente. El fallo a la mitad de las operaciones nuevas ya estaba en `failure-midway.test.ts` (fase B).

## Comparación con las maquetas
Las capturas de la fase C se tomaron con un `dist` anterior (se veían avisos ámbar y «Nuevo gasto» de una versión vieja); se recompiló y se volvió a capturar. Vistas: Insumos, Nuevo insumo y Ajustar existencias a 1440, 820 y 390 (capturas viejas, estructura igual); Nuevo gasto, Pedido y Poner en producción a 820 y 390; Nuevo pedido a 820 (parcial: la captura de página completa se corta en el scroll interno, se ven el lote abierto, el desglose, «Insumos del pedido» y la barra).

| Pantalla | Resultado |
|---|---|
| Insumos | igual en estructura (columna y filtro «Se usa en», nota al pie); aceptado: falta «Valor en inventario» del subtítulo de la maqueta y los chips son Piezas/Pedidos/Stock bajo en lugar de Normal/Stock bajo/Agotado |
| Nuevo insumo | igual; la maqueta tiene «Nota» y no «Mínimo»/«Existencia inicial» (el diálogo de la app conserva los suyos); en celular es hoja desde abajo (regla de la ronda 4) |
| Ajustar existencias | igual; la ayuda de diferencia es neutra en la app tras recompilar |
| Nuevo gasto | igual (ejemplo de la categoría seleccionada y «¿Es un insumo?»); la app conserva «Tipo» donde la maqueta pone «Se repite cada mes» |
| Pedido (detalle) | igual; 390 apila los datos como la maqueta |
| Poner en producción | **corregido** (lote antes de rollos); aceptado: la maqueta agrupa cada artículo en una tarjeta |
| Nuevo pedido | igual en lo visible |

## Decisiones tomadas
`docs/decisiones.md › 2026-11-19 · Ronda 5 · Fase D`.

## Bloqueado o dudoso
Nada bloqueado.

## Qué conviene que revise la persona (`ronda-5.md §10`)
- Armar un pedido de 25 piezas reales con el tiempo y los gramos de su laminador y comparar costo, ganancia y precio mínimo con y sin lote.
- Poner ese pedido en producción corrigiendo el tiempo y ver las horas de la impresora al marcarlo listo.
- Que una venta directa de una pieza de Existencias siga con el costo de la pieza.
- Agregar un frasco de cola loca a un pedido: la ganancia baja $38 y quedan 2 en Insumos al marcarlo listo.
- Crear «Cola loca» con uso Pedidos, registrar la caja de 10 y ver que no sale al armar una pieza; ajustar 7 → 5 con la razón.
- Mover a Insumos lo de producción que esté en Gastos (los gastos viejos se editan o borran a mano).
- **Para revisión:** faltan insumos al marcar listo: se avisa pero no se bloquea; el botón «Editar insumos» (producción y listo); la venta guarda el costo de insumos del pedido en una columna aparte.

## Resumen final de la ronda 5
- **A** reglas en `core` (lote, costo del artículo, tiempo y material, insumos del pedido) con los casos 2.1–2.4 y 7.3; **B** migración `0009` aditiva, operaciones y errores, respaldo v7 probado; **C** pantallas del armador, detalle, producción, Insumos, ajuste y Gastos; **D** esta revisión.
- Ningún número de los casos ni del golden anteriores cambió. No se reconstruyó el `.dmg` (la Mac sigue en 0.5.0 hasta que se decida una versión nueva).
