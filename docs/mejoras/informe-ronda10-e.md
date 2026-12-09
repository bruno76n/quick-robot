# Informe · Ronda 10 · Fase E · Variantes

**Qué se hizo:** una variante de solo otro filamento en un paso. «+ Variante» pregunta **¿Qué cambia?** (Solo el filamento · Más cosas); Registrar impresión ofrece **«Guardar también como variante»**; y cuando la familia ya tiene una variante con esos filamentos, el sistema dice **«Ya tienes la variante «PETG Negro».»** con **Usarla**, para no duplicarla. Productos y la página de la pieza se ven igual: solo cambia lo que hace el clic en «+ Variante».

## Pantallas

| Dónde | Qué |
|---|---|
| Productos (ficha, panel de variantes, fila y «Agregar variante de …» de la lista) y «Guardar como variante nueva» de la pieza | Abren el diálogo «Variante de {pieza}» con **¿Qué cambia?** (el `seg` de siempre). *Solo el filamento:* cada filamento con «Cambiar filamento» (con uno solo, la lista viene abierta) y su aviso de gramos; **Nombre de la variante** se llena solo («PETG Negro»); Precio · Costo · Ganancia; **Guardar variante** (`saveProductAsVariant`, copia todo lo demás, foto incluida) se activa al cambiar un filamento. *Más cosas:* la calculadora de siempre |
| Registrar impresión | Con un filamento cambiado, Existencias y «Bien»: la casilla **«Guardar también como variante «PETG Negro»»** (sin marcar) con «Solo si lo vas a repetir…». Marcada manda `saveAsVariant`: la variante se crea y lo impreso entra a sus existencias, en una transacción; el aviso lo dice |
| «Ya tienes la variante» | En «+ Variante» (Usarla abre la variante y no se guarda otra), en Registrar impresión (Usarla elige esa pieza; no hay casilla) y en los artículos de un pedido del armador (Usarla pone la variante en el artículo) |

Servidor: sin cambios (usa `saveProductAsVariant`, `logPrintRun › saveAsVariant` y `GET /products/:id/variant-by-filaments`, de la fase B).

Componentes de siempre: `seg`, `Dialog`, `Picker` (su `autoOpen`), `SlotLine`, `Field` y las cifras de Productos (`Figures`). Archivos nuevos: `features/products/QuickVariant.tsx` (el diálogo), `features/products/variantStore.ts` (qué pieza lo abrió), `features/products/draft.ts` (`fromDetail` · `toInput` del editor, movidos sin cambios) y `features/filament/sameVariant.tsx` («Ya tienes la variante» y el nombre por filamentos).

## Pruebas

| Qué | Resultado |
|---|---|
| `production/PrintRunSwap.test.tsx` | + 4: la casilla solo con un filamento cambiado y sin marcar (cuerpo de antes); marcada manda `saveAsVariant` y el aviso lo dice; no con «Falló»; «Ya tienes la variante» sin casilla y Usarla elige la variante |
| `e2e/ronda10-variants.spec.ts` | 6: Solo el filamento (lista abierta, nombre solo, copia igual salvo el filamento); «Ya tienes» en «+ Variante» y Usarla; Más cosas = calculadora; la casilla en Registrar impresión (variante con sus 2 piezas); «Ya tienes» al imprimir otra vez y Usarla; Usarla en un artículo de pedido |
| `e2e/clicks` | `newVariantFilament` 3 toques y nada escrito (antes, en la calculadora: 4 toques y escribir el nombre); `newVariant` (calculadora) 2 → 3 por la pregunta |
| `pnpm test` | **1298** (7 omitidas) |
| `pnpm e2e` | **314** (5 omitidas, 9.5 min) |
| `pnpm lint`, `pnpm typecheck` | 0 errores; 75 avisos, los mismos de antes |
| `pnpm security` | lint, secretos y **241 pruebas** de seguridad en verde. **`pnpm audit` en rojo**, igual que en las fases B a D (`cross-spawn`, `ws`, `tar` de herramientas); sin cambios de dependencias en esta fase. Sigue esperando la decisión de la persona |

## Medidas (`medidas-ronda10/e-despues.json`; «antes» = `d-despues`, mismo commit)

| Medida | D | E |
|---|---|---|
| Números (seed y v7) | iguales | **iguales** |
| Cuerpos sin cambiar el filamento (9) | iguales | **iguales** |
| Capturas / identidad de píxeles (Productos, la pieza, Ventas, Pedidos, Existencias, Clientes) | 18 en 0 | **18 en 0** |
| Clics y accesibilidad | 47, 0 fallas | 48, 0 fallas (+ `newVariantFilament`) |
| JS inicial | 268 KB | 270 KB (límite 350) |

Productos y la pieza se ven igual (identidad de píxeles en 0): el diálogo solo aparece al tocar «+ Variante». Se revisaron en 1440 y 390 capturas propias del diálogo (al abrir, con la lista abierta, y con PETG Negro elegido: aviso de gramos, nombre, cifras) y de la casilla en Registrar impresión; usan los componentes y el espaciado de siempre.

## Decisiones (detalle en `decisiones.md`)

- «+ Variante» pregunta primero en sus cinco entradas; la calculadora cuesta un toque más y la variante de solo filamento, uno menos y nada escrito.
- Con un solo filamento la lista viene abierta; el nombre se llena con los filamentos cambiados.
- El precio del diálogo es el de la pieza en su modo (fijo: el mismo; con margen: sobre el nuevo costo), lo mismo que guarda el servidor.
- «Ya tienes la variante» en «+ Variante», Registrar impresión y los artículos del armador; no en la venta, Poner en producción ni el diálogo del artículo del pedido (marcado para revisión).
- La casilla solo con Existencias y «Bien»; el nombre no se escribe ahí.

## Para revisar

- Si «Ya tienes la variante» debe estar también en Poner en producción y en «Filamento de {artículo}» (hoy el filamento queda en el artículo, como en la fase D).
- `pnpm audit` (de la fase B): sigue igual.
