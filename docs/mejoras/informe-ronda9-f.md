# Informe · Ronda 9 · Fase F · Cierre

## Qué se construyó

- **Inicio avisa** «N insumos no cuadran con los pedidos ya hechos.» en **Para revisar** (`supply_mismatch`, `core › classifyAttention`), con el botón **Cuadrar** que abre Materiales › Insumos con «Recalcular lo gastado» ya abierto (`?tab=insumos&cuadrar=recalcular`; al cerrarlo, el parámetro se quita). Usa la misma vista previa que el aviso de Insumos. No cambia ninguna otra atención ni su prioridad.
- **Textos:** el estado vacío de Gastos ya no dice que el filamento no se anota ahí (ahora una compra de filamento sí; no se resta otra vez de la ganancia) y la ayuda de Insumos manda a «Cuadrar › Un paquete traía piezas distintas».
- **Documentos** (`ronda-9.md §8`): `04` (§10 con los casos 10.2–10.5, §11, §13), `05` (`is_material_purchase`, migración 0013), `06` (menú, Materiales, Cuadrar, Producción, Impresoras, Registrar impresión, Gastos, Reportes, Inicio), `07` (rutas), `12`, `13` (§9.11 a §9.15), `CLAUDE.md` (la ronda 8 descartada y la 9), `decisiones.md` (una entrada por fase), `progreso.md`, `prompts.md` y `README` de `docs/`.

## Línea base contra final

| Medida | Línea base (fase 0) | Final | Diferencia pedida por la ronda |
|---|---|---|---|
| Pruebas | 1095 unidades · 231 e2e | **1240 unidades · 276 e2e** (+ las de la fase F) | las de cada fase |
| Números de pantalla (seed y respaldo v7) | `numeros-base.json` | **iguales** | solo campos nuevos de Reportes y Gastos (fase E) y **la atención nueva de Inicio** (fase F) |
| Cuerpos de los 19 formularios | `cuerpos-base.json` | **idénticos** | ninguna |
| Identidad de píxeles (Productos, pieza, Ventas, Pedidos, Existencias, Clientes × 3 anchos, sin el menú) | 18 de 18 | **18 de 18 con 0 píxeles** | solo el menú |
| Clics (presupuestos de `e2e/clicks`) | 37 pruebas | 47 pruebas; ningún presupuesto de antes sube | flujos nuevos medidos; **Recalcular y Dividir por la cabecera suben 1** (pasan por «Cuadrar», ver informe C) |
| JS inicial (gzip) | 258.9 KB | 262.4 KB (+1.4 %) | el menú, Materiales, Cuadrar, la cola y los bloques nuevos |
| Abrir (mín. / mediana, ms) Filamentos · Insumos · Gastos · Reportes | 106/118 · 118/126 · 47/88 · 101/117 | 93/95 · 93/96 · 26/36 · 89/95 (fase E, máquina tranquila) | ninguna (todas por debajo) |

La diferencia de números en Inicio es exactamente una atención más (`supply_mismatch`, antes de la de la copia de seguridad); lo demás del seed y de v7 no cambió. La línea base de números (`numeros-base.json`) se regeneró en esta fase con ese cambio y los campos de la fase E, revisando el diff (solo eso).

## Qué no se corrió al cierre (a petición: el equipo se necesitaba ya)

- **No se repitió el e2e completo ni `pnpm measure:r9 f despues`** después de agregar la atención de Inicio: la fase E cerró con la compuerta completa en verde (1240 unidades, 276 e2e) y en la fase F se corrieron las unidades completas (solo falló la línea base de números, que era la diferencia esperada y se regeneró), los e2e de Inicio y los de la atención (`ronda9-home`, `home-attention`), lint, tipos y la prueba de números. Por eso no hay `capturas/f-despues/`.
- **No se midió el rendimiento de `GET /home` con el negocio grande** (`pnpm perf`, 25 000 ventas): la atención nueva calcula en cada carga la vista previa de «Recalcular lo gastado». Con el seed y v7 no se nota; con muchos pedidos puede pesar. *Queda como pendiente.*

## Para revisar (lo marcado por la ronda, `§10`)

1. Orden de las secciones de Materiales y cuál abre por omisión: Filamentos · Insumos · Por comprar, Filamentos primero.
2. Letras de los atajos `g`: se conservan (`f`, `n`, `o` llevan a su sección de Materiales).
3. «Se carga a» aparece en cualquier pérdida; elegir un pedido equivale a «Ligar a un pedido» (motivo `order`).
4. El cajón en pantalla angosta: lo que ya hace la pantalla hoy.
5. «Cobrado»: ver `decisiones.md` (fase E).
6. Los clics de «Cuadrar» y «Pedido · Bien» (fases C y D).
