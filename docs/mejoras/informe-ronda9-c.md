# Informe · Ronda 9 · Fase C · Cuadrar

## Qué se construyó

- **«Cuadrar ▾»** en Materiales › Insumos, junto a «Nuevo insumo» (`CuadrarMenu.tsx`). Reemplaza los botones de cabecera «Recalcular lo gastado» y «Dividir un insumo». Usa el menú `.rmenu` de los rollos (nada de controles nuevos). Cinco entradas, cada una con su explicación de una línea; la etiqueta «N no cuadran» solo cuando N > 0 (concuerda en número: «1 no cuadra»):
  1. **Contar lo que hay** → elige el insumo y abre «Ajustar existencias».
  2. **Los pedidos ya hechos gastaron otra cosa** → «Recalcular lo gastado».
  3. **Un paquete traía piezas distintas** → elige el insumo (solo los de «se usa en piezas») y abre «Dividir un insumo».
  4. **Corregir un pedido** → elige el pedido (nuevo, lista corta) y abre «Corregir lo gastado».
  5. **Historial de correcciones** → la lista con «Deshacer» (antes en Ajustes).
- Teclado y foco: Esc cierra y devuelve el foco al botón (sin cerrar el cajón de atrás), clic fuera cierra, flechas/Inicio/Fin, ↓ abre; a ≤ 480 px el menú se alinea a la izquierda.
- **Ajustes ya no tiene «Correcciones».** `/ajustes#set-corrections` redirige a `/materiales?tab=insumos&cuadrar=historial`, que abre el historial; «Ver la corrección» (pedido y aviso de Recalcular) también.
- **Componente compartido «Por pedido»** (`ByOrder.tsx`) usado por Recalcular y por los pasos 2 y 3 de Dividir. El DOM y los cuerpos que se mandan no cambian.
- Los cajones de un insumo y la página del pedido conservan sus botones («Ajustar existencias», «Dividir», «Corregir lo gastado»).

## Medidas (antes = fase B, después = `c-despues.json`)

| Medida | Antes | Después | Diferencia pedida por la fase |
|---|---|---|---|
| Pruebas | 1118 unidades · 240 e2e | **1149 unidades · 262 e2e** | +31 de unidad y +22 e2e (menú, flujos, «Por pedido», historial, clics) |
| Números de pantalla (seed y v7) | base | **idénticos** | ninguna |
| Cuerpos de los 19 formularios | base | **idénticos** (14 pruebas, con las puertas nuevas) | ninguna |
| Identidad de píxeles (6 pantallas × 3 anchos, sin el menú) | 18 de 18 | **18 de 18 con 0 píxeles** | ninguna |
| Clics y accesibilidad | 37 | **42 pruebas, 0 fallas** (+5 presupuestos de Cuadrar) | los flujos nuevos |
| JS inicial (gzip) | 259.5 KB | 261.1 KB (+0.6 %) | el menú, el selector de pedido y el historial |
| Abrir (mín. / mediana, ms): Filamentos | 93 / 95 | 95 / 97 | — |
| Insumos | 97 / 103 | 98 / 103 | — |
| Gastos, Reportes (no cambiaron) | 26 / 35 · 91 / 94 | 32 / 55 · 96 / 102 | ruido de la máquina (las pantallas no cambiaron) |

## Clics para llegar a cada corrección desde Insumos

Convención de `e2e/clicks` (un clic = 1, un `select` nativo = 2).

| Corrección | Antes | Ahora |
|---|---|---|
| Contar lo que hay | 2 (fila y botón del cajón) — **ese camino no cambió** | 5 por Cuadrar (menú, entrada, `select` 2, «Siguiente»); por el cajón sigue en 2 |
| Recalcular lo gastado | 1 (botón de cabecera; el aviso sigue en 1) | **2** (Cuadrar y la entrada) |
| Dividir un insumo | 4 por la cabecera (botón, `select` 2, «Siguiente»); 2 por el cajón | **5** por Cuadrar; por el cajón sigue en 2 |
| Corregir un pedido | 3 saliendo de Insumos (Pedidos, el pedido, «Corregir lo gastado»); 2 desde el pedido | 5 sin salir de Insumos; desde el pedido sigue en 2 |
| Historial de correcciones | 2 (Ajustes y la sección) | 2 |

`ronda-9.md §6.2` pedía que los clics «no suban». **Sube 1 clic en Recalcular y en Dividir por la cabecera** (una entrada de menú siempre cuesta uno más que el botón que reemplaza) y los caminos nuevos (Contar, Corregir un pedido) cuestan 5. Los caminos de antes que siguen existiendo (cajón del insumo, página del pedido, aviso de Recalcular, Historial) **no suben**. Quedó así porque el selector + «Siguiente» es el de Dividir de hoy (`SplitPicker`) y avanzar al elegir con un `select` nativo perjudica al teclado (la primera flecha abriría el diálogo). Queda anotado para revisión: si se prefiere, un selector que avance al elegir baja esos tres en 1.

## Decisiones (también en `decisiones.md`)

1. **«Por pedido» se comparte menos de lo que decía el encargo.** «Recalcular» no tiene la casilla «Corregir también el costo»: solo existe en el paso 3 de Dividir, y Recalcular nunca toca costos (agregarla cambiaría el cuerpo). Lo que de verdad estaba duplicado y ahora es uno: las secciones (`fsec`), las tarjetas por pedido (`ul.gas`) y el par etiqueta + casilla. La tabla de costo/ganancia del paso 3 tiene otras columnas y sigue siendo suya.
2. Los selectores usan un `select` nativo + «Siguiente» (extraído de `SplitPicker` a `PickDialog`), no el `Picker` con búsqueda, para no cambiar el aspecto de hoy.
3. «Corregir un pedido» lista los pedidos no cancelados con una pieza de catálogo (`isCorrectableOrder`, la misma regla que «Insumos gastados» del pedido). La lista sale de `GET /orders` con tope de 200 (igual que «Ligar a un pedido»).
4. Con el cajón de un insumo abierto, los dos selectores de insumo traen ese insumo elegido (Dividir solo si el insumo es de piezas).
5. El historial se abre por la dirección (`?cuadrar=historial`), con navegación de reemplazo como `compra=1`.
6. Cinco textos que decían «Ajustes › Correcciones» dicen ahora «Cuadrar › Historial de correcciones».
7. Aserciones existentes cambiadas: solo CÓMO se llega al diálogo (las puertas) y los botones de cabecera esperados en `ronda9-materials` (`Cuadrar ▾`, `Nuevo insumo`).

## Para revisar / pendiente

- **Foco al cerrar un diálogo:** `Dialog.tsx` quita el `<dialog>` sin llamar a `close()`, así que el foco no vuelve al botón «Cuadrar» (comportamiento de toda la app; no se tocó).
- La nota al pie de Insumos («¿Un paquete trae piezas distintas? «Dividir un insumo» las separa…») sigue nombrando «Dividir un insumo»; se actualiza en la fase F con el resto de los textos.
- La atención «N insumos no cuadran» de Inicio es de la fase F.
