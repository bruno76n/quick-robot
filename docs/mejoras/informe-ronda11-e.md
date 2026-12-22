# Informe · Ronda 11 · Fase E · Varios colores en la placa

**Qué se construyó** (`reference/ronda-11/placa-colores.html`):

| Qué | Dónde |
|---|---|
| Switch **Un color · Varios colores** en el renglón de una pieza completa (grupo con nombre «Colores de {pieza}», botones con `aria-pressed`, funciona con teclado) | `features/production/PlateColours.tsx › ColoursSwitch` |
| **Cambia** (qué filamento de la pieza cambia; solo si tiene más de uno, por omisión el último), una línea por color con su filamento, «el de la pieza», sus pza y, si algo falló, cuántas fallaron; **Otro color** | `PlateColours.tsx › ColourList` |
| El renglón muestra la suma («60 pza») y «60 × 14 min · …» | `PlateRows.tsx` |
| Se calcula y se guarda como un renglón por color (`core › colourRows`): el mismo cuerpo de `logPlate` que varios renglones; «Lo que va a pasar» por color («+20 × Tecla en PLA Gris claro a Existencias.») | `plate.ts › expandRows`, `usePlateForm.ts`, `PlateOutcome.tsx` |
| Pruebas | `plate.test.ts` (+2: C1 846 min, 120 g de blanco y 6 g de cada letra, igual a tres renglones; mismo cuerpo), `e2e/ronda11-plate.spec.ts` (C1 en la interfaz: 14 h 6 min, tres renglones guardados, +20 en cada estante de Existencias, axe sin fallas serias y el switch con teclado) |

**Comparación visual:** la maqueta contra el diálogo «Registrar placa» en 1440, 820 y 390: misma estructura y textos (switch, Cambia, una línea por color, Otro color, Calculado 14 h 6 min). El switch es el `seg` gris de la app y el filamento se elige con el selector de la app (regla de la persona: el diseño actual manda). «Cambia» muestra el filamento («PLA Negro») porque la pieza no guarda nombre por ranura (decisiones.md).

## Medidas (`d-despues` → `e-despues`)

| Medida | Antes | Después | Diferencia pedida |
|---|---|---|---|
| Pruebas | 1423 unidades · 362 e2e | **1425 unidades** (7 omitidas) · **363 e2e** (5 omitidas) | + 2 de la placa y + 1 e2e (C1) |
| Números (r9, r10, r10pv, r11) | iguales | **iguales** | — |
| Cuerpos (15 formularios, registrar placa incluido) | iguales | **iguales** | — |
| Capturas | 114, 18 identidades en 0 | 114, **18 en 0** (Productos idéntica) | — |
| Clics y accesibilidad | 48, 0 fallas | 48, 0 fallas | — |
| JS inicial | 288.2 KB | 289.6 KB | + 1.4 KB: el switch y las líneas de color |
| Lint · tipos | 0 errores, 75 avisos | 0 errores, 75 avisos | — |
| `pnpm security` | rojo solo por `pnpm audit` | igual (sin cambio de dependencias) | — |

**Qué conviene revisar:** una placa de teclas con «Varios colores» (20 negra, 20 amarilla, 20 roja) y ver que en Existencias cada color sumó 20.
