# Informe de la ronda 6 · Fase C · Pantallas

## Resumen
Las pantallas de `ronda-6.md §5` están en `apps/web`: Producción con la pérdida de cada fallo, Registrar impresión fallida con «Costo del fallo» y el aviso de lo que pasa, el diálogo Ligar a un pedido, el pedido con «Fallos de impresión» y Reportes con el panel de fallos. El costo del fallo y su efecto se calculan en pantalla con `core` (`failureCost`, `failureExcess`); el servidor recalcula y guarda su número.

## Pasos
| # | Paso | Estado | Commit |
|---|---|---|---|
| C1 | Producción (columna Pérdida, cifra «pérdida $X», chip Fallidas con `?resultado=fallidas`, «Sin pedido · Ligar a un pedido»), Registrar impresión (motivo Pedido, lista de pedidos, Costo del fallo, aviso), Ligar a un pedido (también Cambiar y Desligar) y el detalle del registro | hecho | `897e159` |
| C2 | Pedido: filas «Fallos de impresión (n)» y «sin el fallo habría sido», panel de fallos con Cambiar de pedido y Desligar; Reportes: panel de fallos y «después de $X de fallos sin pedido» | hecho | `6c77b05` |
| C3 | Flujo I de punta a punta (`e2e/flow-i-failures.spec.ts`), docs `06` (§9, §5.1, §13, §17 I) y `13 §9.6` | hecho | `8eca252` |
| C4 | Correcciones de la comparación visual | hecho | ver abajo |

## Cómo se ve cada pantalla (comparación con `reference/ronda-6/`)
Capturas con la app compilada de nuevo (`apps/web/dist`) y datos de aspecto real (un fallo sin pedido, uno ligado a un pedido cotizado y uno de existencias), contra las maquetas, a 1440, 820 y 390. Se abrieron las imágenes de:

| Pantalla | 1440 | 820 | 390 |
|---|---|---|---|
| Producción | igual (columna, cifra, chip, enlace) | igual | igual |
| Registrar impresión fallida | igual salvo lo aceptado | igual salvo lo aceptado | hoja desde abajo, igual salvo lo aceptado |
| Ligar a un pedido | igual salvo lo aceptado | igual salvo lo aceptado | hoja desde abajo (se corrigió: era un diálogo centrado) |
| Pedido (Costo y ganancia y panel de fallos) | igual salvo lo aceptado | igual (vista del panel lateral) | igual (vista del panel lateral) |
| Reportes (panel de fallos y cifra neta) | igual salvo lo aceptado | panel visto; la página completa de la app no se abrió | panel y cifras vistos; la página completa de la app no se abrió |

Corregido en esta fase gracias a las capturas:
- Los nombres `.fcost` y `.pick` chocaban con reglas que ya existían (`products.css` alineaba a la derecha el bloque de costo; `base.css` limitaba la lista de pedidos a 262 px): se renombraron (`.flc`, `.opick`).
- La lista «Pedido al que se carga» va justo después de Resultado, como la maqueta, y no después de los gramos.
- Las ayudas del motivo («Las impresiones de pedidos aparecen solas…», «Si salió bien, se suman…») no tenían sentido con el motivo Pedido: ahora dice «Solo para fallos…».
- Con fallos, «Costo y ganancia» del pedido pasa a dos columnas para que el texto de la fila nueva no se aplaste.
- El diálogo Ligar a un pedido es hoja desde abajo en celular.
- El enlace «Ajustes» del aviso de Reportes duplicaba el texto «Ajustes › Costos del taller»: se quitó.

Diferencias aceptadas:
1. El diálogo compartido no tiene la × de la maqueta (se cierra con Cancelar o Esc), como en las rondas anteriores.
2. En Registrar impresión el Motivo y el Resultado siguen siendo los segmentados de siempre, a todo el ancho y arriba de la Pieza (excepción E1 de la ronda 4); la lista de pedidos no va en un recuadro con borde.
3. La lista de pedidos muestra todos los abiertos (cotizados, aceptados, en producción y listos) con el texto de sus artículos, no solo los de la maqueta; en celular esto alarga la hoja y el resumen del efecto queda debajo del desplazamiento.
4. En Reportes los dos renglones «Fallos sin pedido…» y «Fallos de pedidos» usan la lista del sistema (valor pegado al texto), no la rejilla de la maqueta.
5. «Costo y ganancia» del pedido sigue siendo la franja de tres cifras del sistema (Costo · Ganancia · Margen) con la fila nueva, no la tabla de la maqueta (como las rondas 3 y 5).

## Decisiones
Ver `docs/decisiones.md › 2026-11-20 · Ronda 6 · Fase C`.

## Pruebas
- `pnpm test`: 76 archivos (1 omitido), **881 pruebas** en verde (7 omitidas, las de siempre); cobertura 93.9 % sentencias, 83.8 % ramas, 95.8 % líneas. `pnpm test:tz` 228 en verde.
- Nuevas: `features/production/failures.test.ts` (casos 2.1a, 2.1b, 2.3a, 2.3b con sus números) y `e2e/flow-i-failures.spec.ts` (registrar el fallo sin pedido, el costo que cambia al escribir las horas, Producción con la pérdida y el filtro, crear el pedido, ligarlo, la ganancia baja lo que pasa de la reserva, Desligar, Reportes con «Faltó» y «después de $X de fallos sin pedido»).
- `pnpm lint` 0 errores y 48 avisos (47 antes: la función del formulario de Registrar impresión creció); fronteras sin violaciones. `pnpm typecheck` ok. `pnpm security` en verde (184 pruebas). `pnpm size` **236.0 KB** de 350. `pnpm e2e`: **136 pasan, 5 omitidas** (las de escritorio, como siempre).

## Bloqueado o dudoso
- Nada bloqueado.
- Para revisión: «Reportes lo dice desde la fecha de la actualización» (`ronda-6.md §2.6`): el servidor no guarda esa fecha, así que Reportes no escribe la línea de «fallos anteriores». Los fallos anteriores simplemente no cuentan.
- Para revisión: el texto de la maqueta «perdiste más de lo que cobras» pasa a «se perdió más de lo que se cobra» (`13 §1`, sin segunda persona).
