# Maquetas de la ronda 7 · Corregir sin parches

Catorce pantallas que cambian con la ronda 7, más `index.html`. Usan el diseño de la ronda 3 (`../ronda-3/ui.css`, `app.css` y `app.js`), los diálogos de la ronda 4 (`../ronda-4/rollos.css`) y suman `correc.css` y `correc.js`. `reportes.html` parte de `../ronda-6/reportes.html` (el panel de fallos). El plan está en `docs/mejoras/ronda-7.md`.

| Archivo | Qué es |
|---|---|
| `insumos.html` | Insumos con el botón nuevo «Dividir un insumo» |
| `dividir-1.html` | Dividir, paso 1: las partes de la compra (cantidad y costo por unidad); la suma tiene que dar lo pagado y se comprueba al escribir |
| `dividir-2.html` | Paso 2: los pedidos que ya gastaron el insumo, con lo real de cada parte |
| `dividir-3.html` | Paso 3: existencias antes y después, costo y ganancia de los pedidos corregidos; se aplica todo junto |
| `pedido.html` | Pedido entregado con «Costo corregido» (y el de antes), «Insumos gastados» y el botón «Corregir lo gastado» |
| `pedido-corregir.html` | Corregir lo gastado de un artículo: en el sistema contra real; el costo y el cambio en la ganancia se recalculan al escribir |
| `receta-aviso.html` | Al guardar un producto con otros insumos: pedidos abiertos (se recalculan solos) y ya hechos (solo hacia adelante o también corregir) |
| `correcciones.html` | Historial de correcciones, cada una con «Deshacer» |
| `cotizaciones.html` | Pedidos › Cotizaciones: precios para un cliente sin crear un pedido (folio C-n, estado y vigencia) |
| `cotizacion.html` | Cotización: el color de un producto se cambia solo aquí, las horas se escriben y el costo, el total y la ganancia se recalculan; «Comparar colores» |
| `cotizacion-aceptar.html` | «Cliente aceptó»: crea el pedido; un color nuevo se guarda como variante del producto |
| `pedido-cancelar.html` | Cancelar un pedido: qué pasó con el anticipo (devuelto, retenido o en parte) y si lo ya gastado cuenta como pérdida; el efecto en la ganancia se recalcula |
| `impresion-sin-pieza.html` | Registrar impresión sin pieza (prueba, desperdicio o fallo): costo real, y el pedido al que se carga o «todavía sin pedido» |
| `reportes.html` | Reportes con «Anticipos retenidos» en la ganancia bruta y lo ya gastado de pedidos cancelados entre las pérdidas |
| `correc.css`, `correc.js` | Lo nuevo: pasos, partes, corrección, cotización, cancelar y los cálculos al escribir |

Los números salen de `docs/04 §2` y `§9` con las reglas de `ronda-7.md §2`; los casos con números exactos para las pruebas están en `ronda-7.md`. Datos de ejemplo (taller «Eje Z»). Anchos que se comparan: 1440, 820 y 390.
