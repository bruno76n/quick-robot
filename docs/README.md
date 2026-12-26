# Quick Robot · Documentación

Sistema para negocios de impresión 3D. Un solo producto: web con suscripción; la aplicación de escritorio es una cáscara removible para uso personal.

## Qué hay y para qué sirve

| Documento | Para qué sirve |
|---|---|
| [01 · Visión y decisiones](01-vision-y-decisiones.md) | Qué es, alcance, decisiones tomadas (D1–D35) y abiertas |
| [02 · Arquitectura](02-arquitectura.md) | **El centro del plan**: un producto, dos modos; fronteras que no se cruzan |
| [03 · Estructura de carpetas](03-estructura-de-carpetas.md) | Monorepo, dependencias permitidas, glosario español ↔ inglés y valores internos |
| [04 · Reglas de negocio](04-reglas-de-negocio.md) | Fórmulas y estados, con casos de prueba numéricos |
| [05 · Modelo de datos](05-modelo-de-datos.md) | Tablas, columnas, vistas, aislamiento, importación del mockup |
| [06 · Pantallas y flujos](06-pantallas-y-flujos.md) | Cada pantalla, botón → caso de uso → destino; flujos de punta a punta |
| [07 · Frontend](07-frontend.md) | Stack, principios, sistema de diseño, estados de carga y de falla |
| [08 · Backend](08-backend.md) | Capas, casos de uso, interfaces inyectadas, migraciones |
| [09 · Hoja de ruta](09-hoja-de-ruta.md) | Las 5 fases y su criterio de terminado |
| [10 · Plan de construcción](10-plan-de-construccion.md) | **Qué se hace en cada fase, paso a paso, y qué archivos se crean** |
| [11 · Seguridad](11-seguridad.md) | OWASP Top 10:2025 aplicado, decisiones y el chequeo `pnpm security` |
| [12 · API](12-api.md) | **Cada operación con su entrada, salida y errores**; catálogo de códigos |
| [13 · Textos y errores](13-textos-y-errores.md) | Todos los mensajes en español: errores, avisos, campos, confirmaciones, estados |
| [14 · Convenciones y pruebas](14-convenciones-y-pruebas.md) | Cómo se nombra y se escribe el código, cómo se escribe una prueba, datos de prueba y cobertura mínima |
| [15 · Rendimiento y errores](15-rendimiento-y-errores.md) | Presupuestos de tiempo, límites, y qué ve la persona cuando algo falla |
| [prompts](prompts.md) | **Un prompt listo para pegar por cada fase**, plantilla de informe y qué hacer entre fases (incluye el de la ronda 2, §9) |
| [mejoras/ronda-11](mejoras/ronda-11.md) · [medidas](mejoras/medidas-ronda11/README.md) · [informe final](mejoras/informe-ronda11-f.md) | **Ronda 11, opciones que son productos** (fases 0 y A–F, maquetas en `reference/ronda-11/`): una opción usa un producto de Existencias (sale una vez, del filamento correcto, y no cuenta como venta: Reportes la muestra «usada en opciones»), grupos de «elige N» con repetidas y «Varios colores» en un renglón de la placa |
| [mejoras/ronda-12](mejoras/ronda-12.md) · [medidas](mejoras/medidas-ronda12/README.md) · [informe final](mejoras/informe-ronda12-f.md) | **Ronda 12, costo real de existencias** (fases 0 y A–F, maquetas en `reference/ronda-12/`): lo que entra a Existencias guarda su costo real y sale al costo promedio (valor = piezas × promedio); la pieza muestra «Costo real · de lo que ya imprimiste» y su ganancia, Productos e Inicio usan el costo de referencia; «Usar lo de la última placa» llena el lote de un pedido |
| [mejoras/ronda-10](mejoras/ronda-10.md) · medidas [de filamento](mejoras/medidas-ronda10/README.md) y [de producir y vender](mejoras/medidas-ronda10pv/README.md) | **Ronda 10, producir y vender con más flexibilidad** (ciclo `ronda10pv`, fases 0 y A–G, maquetas en `reference/ronda-10/`): placas con preparación por pieza y reparto, piezas en partes («En partes»), opciones al vender («Correa»), «Cambiar filamento» y «Guardar también como variante» en cada renglón de la placa. **Antes, la parte de otro filamento** (`ronda-10-filamento.md`): «Cambiar filamento» al imprimir, al armar un pedido y en su artículo, sin tocar la pieza (gramos por densidad del material, costo con ese filamento); Existencias por filamento con «¿Cuál?» al vender; variante de solo filamento en un paso y «Ya tienes la variante». Se construye midiendo antes y después de cada fase; sus maquetas (`reference/ronda-10/`) no llegaron al repositorio |
| [mejoras/ronda-9](mejoras/ronda-9.md) · [medidas](mejoras/medidas-ronda9/README.md) | **Ronda 9, simplificar pantallas y pasos:** menú de 12 con Materiales, «Cuadrar», la cola solo en Producción, Registrar impresión con dos preguntas y Gastos como todo el dinero que sale (la compra de material no se resta dos veces de la ganancia); se construye midiendo antes y después de cada fase |
| [mejoras/ronda-8](mejoras/ronda-8.md) | **Ronda 8, «Dinero del negocio»: DESCARTADA** (no se aplica; la sustituye `ronda-9.md §2.6`) |
| [mejoras/ronda-6](mejoras/ronda-6.md) | **Ronda 6, fallos de impresión:** costo real de cada fallo, ligado a un pedido o sin pedido, reserva por fallos que cubre primero y Reportes que dice si alcanza |
| [mejoras/ronda-7](mejoras/ronda-7.md) | **Ronda 7, corregir sin parches:** dividir un insumo, corregir lo gastado de un pedido, aviso al cambiar una receta, historial de correcciones, cancelar con anticipo, cotizaciones sin pedido y filamento sin pieza |
| [mejoras/ronda-5](mejoras/ronda-5.md) | **Ronda 5, tiempo y gramos del laminador por pedido:** lote por artículo, insumos del pedido, «Se usa en» y ajuste de existencias con razón |
| [mejoras/ronda-4](mejoras/ronda-4.md) | **Ronda 4, rollos de filamento:** número por rollo, rollos sin costo, costo por gramo de las últimas compras, elegir rollo al imprimir, pesar y terminar |
| [mejoras/ronda-3](mejoras/ronda-3.md) | **Ronda 3, diseño visual del sistema:** tokens, componentes, gráficas, vocabulario y las 16 pantallas, en cuatro fases autónomas |
| [mejoras/ronda-2](mejoras/ronda-2.md) | **Ronda 2 tras el uso real:** variantes agrupadas, Existencias, Inicio, panel neutro y menos clics, en cuatro fases autónomas |
| [bitácora](bitacora.md) · [decisiones](decisiones.md) · [progreso](progreso.md) | Bitácora de la construcción y cómo seguir en la Mac; registro de decisiones y estado de cada pantalla (los llena Claude Code) |

Además: `CLAUDE.md` en la raíz del proyecto resume las reglas para quien programe.

## Material de referencia (no son documentos)

| Carpeta o archivo | Qué es |
|---|---|
| `reference/Quick Robot mockup.html` | El comportamiento de referencia. Las pantallas y funciones ya están definidas ahí |
| `reference/mockup-backup-v7.json` | Copia de seguridad del mockup con datos de ejemplo (semilla y prueba del importador) |
| `reference/mockup-textos.md` | Texto visible de cada pantalla y diálogo del mockup (para llenar `es.ts`) |
| `packages/core/test/golden/mockup-values.json` | Costos y precios esperados de cada pieza y colección del mockup (±0.01) |
| `reference/ronda-6/` | Las 5 pantallas de la ronda 6 (fallos de impresión; usan el CSS de `ronda-3/` y `ronda-4/`); ver su README |
| [mejoras/ronda-7-ajuste](mejoras/ronda-7-ajuste.md) | **Ronda 7, ajuste:** «Recalcular lo gastado» (cuadra existencias con los pedidos ya hechos sin tocar costos), dividir sin corregir costos salvo que se pida, y la regla de que el pasado no se mueve solo |
| `reference/ronda-9/` | Las 9 pantallas de la ronda 9 con su `index.html`, `simplificar.css` y `simplificar.js` (Materiales, Producción, Impresoras, Registrar impresión, Gastos, Nuevo gasto y Reportes); ver su README |
| `reference/ronda-7/` | Las 14 pantallas de la ronda 7 (usan el CSS de `ronda-3/` y `ronda-4/`); ver su README |
| `reference/ronda-5/` | Las pantallas de la ronda 5 (lote del laminador, insumos del pedido, «Se usa en»); ver su README |
| `reference/ronda-4/` | Las 4 pantallas de la ronda 4 (usan el CSS de `ronda-3/`); ver su README |
| `reference/ronda-3/` | Las 16 pantallas del diseño de la ronda 3 (HTML); ver su README |
| `reference/ronda-2/` | Cinco maquetas HTML de la ronda 2 (Productos, Existencias, Inicio); ver su README |
| `assets/` | Ícono de la app, logo y mascota (provisionales; ver su README) |

## Por dónde empezar

- **Para entender el plan:** `01` → `02` → `09` y `10`.
- **Para construir:** abrir Claude Code en la carpeta del proyecto y pegar el prompt de la fase 1 de [prompts](prompts.md).
- **Para consultar un tema:** reglas → `04` · datos → `05` · pantallas → `06` · operaciones → `12` · textos → `13` · pruebas → `14` · seguridad → `11` · fallos y rendimiento → `15`.

## Lo que todavía no está planeado

Fase 5 (producto público): cuentas y negocios, planes y cobro, lanzamiento y aspectos legales. Se escribirán como `16-nube-cuentas-y-planes.md`, `17-lanzamiento.md` y la carpeta `legal/` antes de empezar esa fase.
