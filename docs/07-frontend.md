# 07 · Frontend

`apps/web`: la única interfaz del producto. Corre igual dentro de Electron y en un navegador.

## Stack

| Necesidad | Elección | Razón |
|---|---|---|
| Lenguaje | TypeScript estricto | Los contratos con el servidor se verifican al compilar |
| Framework | React 18+ con Vite | Estándar, rápido en desarrollo |
| Estilos | Tailwind CSS con los tokens de diseño del mockup | Los valores del mockup se vuelven variables del tema |
| Componentes base | shadcn/ui (Radix debajo) | Accesibilidad resuelta (diálogos, cajones, menús) y el código es nuestro, se adapta |
| Rutas | TanStack Router | Rutas tipadas; una pantalla = una ruta |
| Datos del servidor | TanStack Query | Caché, recarga e invalidación después de cada operación |
| Estado de interfaz | Zustand (poco) | Solo lo que no es dato: borrador del armador, filtros, vista de lista/cuadrícula |
| Formularios | react-hook-form + Zod | Los mismos esquemas de `packages/contract` validan en cliente y servidor |
| Íconos | Un solo juego (los del mockup se redibujan o se reemplazan por uno equivalente) | Coherencia |
| Pruebas | Vitest + Testing Library; Playwright para flujos | Ver `14` |

## Principios

1. **El cliente muestra; el servidor decide.** La interfaz usa `core` para vistas previas (calculadora, armador) pero guarda lo que devuelve el servidor.
2. **Una operación = una llamada.** "Marcar listo" es un POST; la interfaz no encadena escrituras sueltas.
3. **Después de una operación se invalida lo que tocó.** Cada caso de uso declara qué consultas afecta (`orders`, `stock`, `printers`, …) y la interfaz las recarga.
4. **Los textos viven en `i18n/es.ts`.** Nada de strings sueltos en componentes (facilita revisar el vocabulario y, si hace falta, traducir).
5. **Sin funciones nativas obligatorias.** Descargas, elegir archivo e imprimir pasan por `lib/platform.ts`, que usa `window.desktop` si existe y el navegador si no.
6. **Atajos y paleta de comandos** son parte del producto, no un extra: ⌘/Ctrl+K, `?`, `g`+letra.

## Estructura

Ver `03`. Cada carpeta de `features/` contiene:

```
features/orders/
  routes.tsx          rutas de la pantalla (lista, detalle)
  OrdersList.tsx
  OrderPage.tsx
  components/         piezas propias (OrderStepper, PaymentsTab, …)
  api.ts              hooks de TanStack Query para esta área
  schemas.ts          reexporta lo de contract que usa
```

## Rutas

Una pantalla = una ruta, con direcciones en español (`/productos`, `/pedidos/pedido?id=…`). Los parámetros de la dirección se validan en el borde con `lib/search.ts` (`idSearch`: solo un id con forma de id; `flag`: `?compra=1`); un valor inválido se descarta.

**Materiales** (ronda 9 · fase B, `06 §1`): `/materiales?tab=filamentos|insumos|comprar` (sin `tab`, Filamentos). Una sola ruta (`features/materials/MaterialsPage.tsx`) pone el encabezado y el switch de siempre (`.seg`, el de Productos) y dibuja la sección de la dirección; cada sección (`FilamentList`, `SuppliesPage`, `PurchasesPage`) recibe `head` y lo llama donde antes dibujaba su `PageHead`. Los parámetros de cada sección y sus direcciones están en `lib/materials.ts` (`materialsHref(tab, params)`); todo enlace interno a una sección pasa por ahí. Las rutas de antes (`/filamentos`, `/insumos`, `/compras`) siguen registradas y **redirigen con sus parámetros válidos** en `beforeLoad`; ya no están en el menú (`NAV` tiene 12 entradas). Las teclas `g` + letra aceptan una dirección con parámetros (`GOTO` de `components/Shortcuts.tsx`). **Cuadrar** (ronda 9 · fase C): `cuadrar=historial` es un parámetro más de Insumos (`lib/materials.ts`, `materialsHref('insumos', { cuadrar: 'historial' })`; otro valor se descarta) y abre el diálogo «Historial de correcciones» al llegar; el cierre lo quita de la dirección (conserva `i`). La ruta `/ajustes` redirige `#set-corrections` (hash que traía «Correcciones» en Ajustes) a esa dirección en su `beforeLoad`. El menú («Cuadrar ▾», `features/corrections/CuadrarMenu.tsx`) reutiliza `.rmenu` del menú de un rollo; sus preguntas son `PickDialog` (un `select` y «Siguiente», como siempre pidió «Dividir un insumo»).

## Sistema de diseño (tomado del mockup)

**Una sola apariencia: modo claro. Una sola tipografía: Geist.** Se conservan los valores del mockup como tokens de Tailwind/CSS:

| Token | Valor | Uso |
|---|---|---|
| `--bg` | `#ffffff` | Fondo de paneles, campos y botones blancos |
| `--soft`, `--soft-2`, `--soft-3` | `#f6f6f8`, `#e9e9ef`, `#dedee5` | Fondo de la app y bloques internos; pastillas neutras y contadores; ventas en columnas |
| `--col`, `--track` | `#ececf0`, `#ebebf0` | Columnas del tablero; fondo de toda barra |
| `--ink`, `--ink-2`, `--ink-3`, `--ink-3t` | `#121214`, `#6a6a73`, `#9b9ba5`, `#777782` | Texto principal y secundario; `--ink-3` solo para lo que no es texto (pasos pendientes, deshabilitado); texto gris claro con `--ink-3t` (contraste, D-3) |
| `--line`, `--line-soft`, `--line-2` | `#e9e9ee`, `#f0f0f3`, `#d2d2da` | Bordes de panel y tabla; separador entre filas; borde de campo |
| `--accent` | `#121214` (igual a `--ink`) | Acción principal, selección y anillo de foco. **Neutro a propósito**: el panel no lleva color de marca (`mejoras/ronda-2.md §2`) |
| `--cost` | `#4a4a53` | **Costo**, barras de avance |
| `--green`, `--green-d`, `--green-ink`, `--green-l` | `#00ae42`, `#00873a`, `#067a30`, `#e3f5e9` | **Solo ganancia** y estado correcto; `--green-d` cifras sobre blanco, `--green-ink` texto sobre `--green-l` (D-4) |
| `--amber`, `--amber-d`, `--amber-l` | `#b4740a`, `#8a5a06`, `#fdf3e1` | Stock bajo, próximo, fecha de entrega cercana |
| `--red`, `--red-l` | `#c8302a`, `#fbeaea` | Crítico, vencido, fallida, saldo, urgente |
| `--tg-sale`, `--tg-queue`, `--tg-todo`, `--tg-done`, `--no-color` | grises y ámbar | Etiquetas de origen de cada pieza de un pedido (vendida, en cola, por imprimir, hecha); pieza sin color de filamento |
| `--sh-up` | sombra neutra | Solo lo que flota (globo, cajón, diálogo); los paneles van sin sombra |
| Radio | `--r-btn` 7, `--r-field` 8, `--r-panel` 12, `--r-pill` 6, `--r-in` 10 | Botón, campo, panel, estado, bloque interno (`ronda-3 §2`) |
| Texto base | 15 px / 1.45; títulos con espaciado negativo | |

**Regla de color con significado:** *gris oscuro = costo*, *verde = ganancia*. Se mantiene en toda la interfaz. **No se usa morado** en la interfaz (era el color de la marca de Quick Robot; D36–D37). La mascota (`components/Mascot.tsx`, `styles/mascot.svg`) es arte de marca y conserva sus colores; se ve en la barra lateral, Inicio, estados vacíos y la página de falla (decisión de la persona, 2026-11-13). Todo el color sale de estos tokens, definidos en un solo archivo, de modo que cambiar el color de acento de un negocio sea cambiar una variable. Los colores de **datos** (el swatch de un filamento) no son color de interfaz y no cambian.

**Componentes que ya existen en el mockup y se reconstruyen como componentes reales:**
`Button` (primary / default / sm / link), `Field` (etiqueta + ayuda), `UnitInput` ($, g, h, %), `Segmented`, `Tag`, `Pill`/`Chip` (con punto de color), `Table` ancha (`xlist`, con columnas y fila clicable), `Drawer` (cajón), `Dialog`, `Toast` (con acción), `Stepper` del pedido, `Tabs`, `Details` plegable, `StatBand` (cifras), `KV` (listas de datos), `Calendar` (mes), `CommandPalette`, `DocumentSheet` (cotización/nota con estilos de impresión).

**Responsivo:** tres anchos probados en el mockup (escritorio, tableta, móvil). La barra lateral se oculta tras un botón en tableta y celular (≤ 1099 px, ronda 3): arriba queda una barra fija con el menú, el título de la pantalla y «+»; Esc o tocar fuera cierra el menú y devuelve el foco al botón. Sin desbordes horizontales.

**Accesibilidad mínima:** foco visible (anillo de 2 px con `--accent`), diálogos y cajones con captura de foco y cierre con Esc, `prefers-reduced-motion` respetado, contraste suficiente en texto terciario.

## Cómo hablar con el servidor

`lib/api.ts` es un cliente tipado escrito a mano a partir de `packages/contract`:

```ts
const order = await api.orders.markReady({ orderId });   // POST /orders/:id/ready
```

- Errores de negocio llegan con un `code` estable (`INSUFFICIENT_STOCK`, `ORDER_NOT_ACTIVE`, …) y la interfaz los traduce a un texto en español desde `es.ts` (`13 §3`); el `message` técnico del servidor nunca se muestra.
- Todas las llamadas van al mismo origen (`/api/v1`). En modo local el secreto de sesión **no lo maneja la interfaz**: la ventana de Electron lo agrega como encabezado a cada petición (en desarrollo, lo agrega el proxy de Vite); en la nube viaja la cookie.
- Contrato completo de operaciones, entradas y errores: `12`.

## Estados de carga y de falla

La interfaz nunca queda en blanco ni muestra errores técnicos (`15 §5`):
- Un **límite de errores por ruta** muestra la tarjeta "Esta pantalla no se pudo mostrar" sin tumbar el menú.
- Banner fijo para "la aplicación no responde" (escritorio) o "sin conexión" (nube).
- Esqueletos de carga a los 300 ms; "Tarda más de lo normal" a los 8 s.
- Todo botón que escribe se deshabilita mientras la petición está en curso ("Guardando…").
- Los mensajes de campo salen de `VALIDATION_ERROR.details.fields` y aparecen bajo el campo (`13 §6`).

## Imágenes

Logos y fotos se reducen **en el navegador** (lado mayor ≤ 1 600 px, JPEG o WebP) antes de subirlas con `POST /files`; el servidor solo valida tipo y tamaño (`15 §4`). Los CSV de Ajustes se generan en `lib/csv.ts`, que neutraliza celdas que empiezan con `=`, `+`, `-` o `@`.

## Textos, formatos y accesibilidad de textos

Todo texto sale de `i18n/es.ts` con el ayudante `t()` (parámetros y plural); formatos de moneda, fechas y duraciones en `lib/format.ts` (`13 §1–2`). Un lint prohíbe texto literal en español dentro de los componentes.

## Desarrollo sin servidor completo

Un servidor de desarrollo (`pnpm dev`) levanta `packages/server` en modo local con PGlite en memoria y la semilla de "Quick Robot" (los datos de ejemplo del mockup), y Vite sirve la interfaz con proxy. Así la interfaz se prueba con datos reales sin Electron.
