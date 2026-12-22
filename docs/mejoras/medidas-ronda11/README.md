# Medidas de la ronda 11 · Opciones que son productos

La ronda 11 (`../ronda-11.md`: una opción usa un producto de Existencias, grupos de «elige N», «Varios colores» en un renglón de la placa) se construye en fases **0, A–F** con el ciclo **medir antes → construir → medir después → comparar** (`../ronda-11.md §8`). Informes `../informe-ronda11-<fase>.md`, etiquetas `antes-ronda11-<fase>`.

Usa las herramientas de las rondas 9 y 10 (`../medidas-ronda10/README.md`, `../medidas-ronda10pv/README.md`), con sus mismas líneas base, y agrega:

| Archivo | Qué es | Quién lo escribe |
|---|---|---|
| `datos-r10-opciones.json` | La copia de los datos de la ronda 10 con opciones: sobre el seed, un llavero con «Correa» (obligatoria, de insumos) y «Grabado» (opcional, costo escrito), una placa de dos renglones, ventas con opciones (una devuelta con reingreso y una eliminada) y pedidos con opciones (entregado, aceptado y cancelado). Es una exportación del negocio, como la deja la ronda 10 | `R11_WRITE_BASE=1` en `packages/server/test/ronda11-numbers.test.ts` |
| `numeros-base.json` | Con esos datos, y con su copia restaurada en otro negocio: la pieza, sus existencias, cada venta y pedido con opciones, los insumos de las correas, los totales de Ventas y Existencias y Reportes | el mismo, con `R11_WRITE_BASE=1` |
| `cuerpos-base.json` | Guardar la pieza con grupos de la ronda 10 (solo el nombre), venderla con correa y grabado, un pedido nuevo con correa y aceptarlo, y Registrar placa con dos renglones | `R11_WRITE_BASE=1` en `e2e/ronda11-bodies.spec.ts` |
| `<fase>-<antes\|despues>.json` y su carpeta | Lo de la ronda 10 (números r9, r10 y r10pv; cuerpos de 10 formularios) más `numeros-r11.json` y `cuerpos-r11.json` | `pnpm measure:r11 <fase> <antes\|despues>` |
| `capturas/<fase>-<antes\|despues>/` | Las del menú (ronda 9, con la identidad de píxeles de Productos y las demás), los diálogos de la ronda 10 y las de esta ronda (`r11-*`: la pieza con opciones, el grupo, vender, pedido nuevo, el pedido, la placa, Existencias y Reportes) en 1440, 820 y 390 | el recolector |

Variables: `R11_WRITE_BASE=1` (líneas base), `R11_OUT` (números), `R11_STRICT=1` (una llave nueva también falla).

Solo se versionan las capturas `0-antes` y `f-despues`.
