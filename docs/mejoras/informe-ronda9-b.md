# Informe · Ronda 9 · Fase B · Menú y Materiales

## Qué se construyó

- **Menú de 12 entradas** (`ronda-9.md §2.2`): Filamentos, Insumos y Compras pasan a **Materiales** (`/materiales`). La insignia gris de Compras ahora está en Materiales.
- **Materiales** = un solo encabezado («Materiales», «Filamentos, insumos y lo que hay que comprar», con los botones de la sección) y **el switch gris de siempre** (`seg`, la opción elegida en blanco) con el número de cada sección: *Filamentos · Insumos · Por comprar*. La sección va en la dirección (`?tab=`), no se guarda; la primera (Filamentos) abre por omisión.
- Las tres secciones son **las pantallas de antes**: reciben un `head(actions)` y lo dibujan donde estaba su encabezado. Filtros, franjas, listas, cajones, diálogos y botones no cambian. El cajón entra cerrado, se abre al tocar una fila y se cierra con Esc, la × o un clic fuera.
- **Rutas de antes** (`/filamentos`, `/insumos`, `/compras`) redirigen a su sección **conservando sus parámetros** (`f`, `r`, `a`, `i`, `compra=1`); un valor inválido se descarta como antes.
- Enlaces de Inicio, de Por comprar, del pedido, de Gastos y de ⌘K van directo a la dirección nueva; los atajos `g f`, `g n` y `g o` conservan sus letras y llevan a su sección.
- Los contadores de las otras secciones del switch se piden **después** de que carga la sección en pantalla, para que abrirla cueste lo que costaba.
- Documentos: `06` (menú, direcciones y secciones), `07` (rutas), `13` (textos).

## Medidas (antes = línea base `0-base.json`, después = `b-despues.json`)

| Medida | Antes | Después | Diferencia pedida por la fase |
|---|---|---|---|
| Pruebas | 1095 unidades · 231 e2e | **1118 unidades · 240 e2e** | +23 de unidad (`materials.test.tsx`) y +9 e2e (`ronda9-materials`) |
| Números de pantalla (seed y v7) | `numeros-base.json` | **idénticos** (la prueba pasa sin diferencias) | ninguna |
| Cuerpos de los 19 formularios | `cuerpos-base.json` | **idénticos** (14 pruebas) | ninguna |
| Identidad de píxeles (Productos, pieza, Ventas, Pedidos, Existencias, Clientes × 3 anchos, sin el menú) | — | **18 de 18 con 0 píxeles** | solo el menú |
| Clics y accesibilidad | 37 pruebas | **37 pruebas, 0 fallas**; ningún presupuesto sube | ninguna |
| JS inicial (gzip) | 258.9 KB | 259.5 KB (+0.2 %) | el switch y la página de Materiales |
| Abrir (v7, mínimo / mediana, ms): Filamentos | 106 / 118 | 93 / 95 | — |
| Insumos | 118 / 126 | 97 / 103 | — |
| Gastos (no cambió) | 47 / 88 | 26 / 35 | — |
| Reportes (no cambió) | 101 / 117 | 91 / 94 | — |

**Sobre los tiempos.** En una primera corrida con la máquina muy cargada (carga 6–14) Filamentos e Insumos salieron en ~200 ms; Gastos y Reportes, que no cambiaron, también se movieron. Se hizo una comparación A/B en la misma ventana de tiempo (la web de la fase A contra la nueva, el mismo servidor): medianas iguales (~200 ms las dos). Además la espera de `waitFor` se cuantiza en ~100/~200 ms, así que no resuelve diferencias pequeñas. Con la máquina tranquila los cuatro tiempos quedan por debajo de la línea base. Los contadores diferidos quedan porque es lo correcto (no pedir tres listas para pintar una).

## Diferencias que no eran de la fase y se arreglaron

- Un test de la fase (`⌘K` en `ronda9-materials`) pulsaba la tecla justo después de `goto`, antes de que la app la escuchara: intermitente. Ahora espera el encabezado de Inicio (6 de 6 en verde).
- Un test de unidad usaba un stub que devolvía `{ data: {} }` para todo; con el nuevo orden de carga rompía el cajón. El stub ahora responde 404 a lo que no conoce.

## Aserciones existentes que cambiaron (todas por la ruta nueva)

`toHaveURL` y listas de pantallas que apuntaban a `/filamentos`, `/insumos` y `/compras` (`home-attention`, `home-reports-expenses`, `flow-f-purchases`, `ronda2-shortcuts`, `clicks/workshop`, `smoke-all`, `no-purple`, `a11y`, `components.test`, `phase3.test`). Y una deliberada: `e2e/filaments.spec.ts` esperaba el encabezado «Filamentos» y la línea «N filamentos · M rollos»; ahora comprueba «Materiales», el número del switch y las filas de rollos (la maqueta tiene una línea fija).

## Decisiones (también en `decisiones.md`)

1. El switch navega con *reemplazo* (como Productos y Pedidos): «atrás» sale de Materiales.
2. `beforeLoad` vuelve a validar los parámetros (TanStack conserva los crudos junto a los validados).
3. La línea fija del encabezado sustituye los datos de cada sección («N filamentos · M rollos», «Valor en inventario»); el conteo vive en el switch y el valor en la franja de Filamentos y en el cajón del insumo.
4. A ≤ 480 px el relleno de los botones del switch baja de 16 a 10 px (el que usa la maqueta) para que las tres opciones con su número queden en una línea a 390 px; solo en `.toolbar.mat-tb`.
5. ⌘K también lista «Filamentos», «Insumos» y «Por comprar» como pantallas (segunda línea «Materiales»).
6. Textos muertos quitados de `es.ts` (`nav.filaments`, `nav.supplies`, `nav.purchases` y los títulos y subtítulos de las tres pantallas).
7. `?tab=` inválido cae en Filamentos.

## Para revisar

- A 360 px el switch pasa a dos filas (es `flex-wrap`, como el resto de la app); a 390 cabe.
