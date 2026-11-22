# Ronda 8 · Dinero del negocio

> **DESCARTADA (22 de noviembre de 2026).** El dueño decidió no aplicar esta ronda: el sistema se piensa como un punto de venta para cualquier taller, sin «lo que te debe el negocio» ni «Pagado con». Lo que la sustituye está en `ronda-9.md §2.6` (Gastos como todo el dinero que sale, sin restar dos veces la compra de material). Este documento queda solo como historial.


El dueño paga con su dinero los rollos, los insumos (las argollas), las impresoras y varios gastos, y el sistema solo calcula el costo de cada pieza y la ganancia de cada venta. No sabe de dónde salió el dinero ni cuánto debe recuperar, así que sus $1,662 de rollos no aparecen en ninguna cuenta. Quiere ver **cuánto le debe el negocio**, **sacar dinero** con una justificación («pago de argollas», un sueldo, ganancia) hasta que ya no le deba nada y todo salga de la caja del negocio, y poder **pagar a empleados** en el futuro. Es lo que tiene cualquier sistema de ventas: entradas y salidas de caja con su motivo.

**Decisión del dueño (21 de noviembre de 2026):** (1) cada compra y gasto dice **con qué se pagó**: caja del negocio o su bolsillo; (2) **«Sacar dinero»** con tres motivos, **recuperar lo que puse**, **pagar sueldo** y **retirar ganancia**; (3) los sueldos de empleados son una categoría de Gastos con el nombre de la persona, sin módulo de nómina; (4) **nada de lo que ya se calcula cambia**: el costo de cada pieza, la ganancia de cada venta, Reportes y Existencias siguen igual (por ejemplo, $2,050 en ventas con $1,700 de ganancia; lo demás es costo).

**Material:** este documento y `reference/ronda-8/` (9 pantallas con su `index.html`, `dinero.css`, `dinero.js` y `README.md`). Lee el CSS de `reference/ronda-3/`, `ronda-4/rollos.css` y `ronda-7/correc.css`. Va **después de la ronda 7 y su ajuste**.

**Qué manda si hay conflicto:** 1) este documento; 2) las maquetas de `reference/ronda-8/`; 3) `docs/04`, `05`, `06`, `12` y `13`.

**Principio:** el dinero es **otra cuenta**, no una vuelta a las que ya existen. La ganancia es lo que dejó cada venta (precio − costo); la caja es el dinero que entró y salió. Lo que el dueño saca de la ganancia o recupera de lo que puso **no es un gasto** y no la baja.

---

## 1. Qué cambia, en corto

1. **«Pagado con»** en cada compra y gasto: caja del negocio o mi bolsillo (y «No cuenta»).
2. Pantalla **Dinero del negocio**: lo que el negocio te debe, cuánto hay en caja y los movimientos.
3. **«Sacar dinero»** (recuperar lo que puse · pagar sueldo · retirar ganancia) y **«Meter dinero»**.
4. Categoría de gasto **«Sueldos»** con el campo **Persona**.
5. Un **repaso de una sola vez** de las compras y gastos de antes, para decir con qué se pagaron.

## 2. Reglas (`docs/04`, sección nueva «Dinero del negocio»)

### 2.1 Lo que no cambia (regla de oro)

**No cambia ninguna cuenta que ya existe:** el costo de cada pieza y de cada artículo, la ganancia de cada venta y pedido, la reserva por fallos, las pérdidas, **Reportes** (ventas, ganancia bruta y neta), **Existencias** y su valor, **Insumos**, **Compras**, **Gastos** (ganancia real y punto de equilibrio), la inversión recuperada de Impresoras y las correcciones de la ronda 7. «Pagado con» y los movimientos de dinero **no entran en ninguna de esas cuentas**. La única excepción es **Pagar sueldo**, que crea un gasto (§2.5) y baja la «ganancia real» de Gastos, como cualquier gasto.

> **Prueba obligatoria:** todos los casos numéricos y el golden que ya existen siguen iguales; y una prueba de propiedad: marcar o cambiar «Pagado con», registrar, anular o repasar movimientos de dinero **no cambia ni un número** de Reportes, Gastos (salvo sueldos), Existencias, Insumos ni Compras.

### 2.2 «Pagado con»

- Valores: `business` (caja del negocio), `owner` (mi bolsillo), `none` («No cuenta») y **sin marcar** (`null`). Sin marcar y «No cuenta» **no cuentan** ni en lo que te debe ni en caja.
- Se elige en: la **compra de un rollo** (costo + envío), la **compra de un insumo** (total pagado), la **impresora** (costo de compra) y el **gasto**. **Al registrar algo nuevo no viene ninguna opción marcada: hay que elegir** (el botón de guardar no se activa hasta elegir). Así un gasto pagado con la caja no cae por omisión en el bolsillo y deja la caja sin bajar. La operación sí acepta `paidWith` nulo, para que el seed, las importaciones y las pruebas que ya existen sigan igual; lo nulo sale en el aviso «sin marcar» (§2.7). Se puede cambiar después; las sumas se recalculan.
- Un **gasto que se repite** cada mes tiene un solo «Pagado con» y cuenta **un pago por mes**, el mismo día del mes de su fecha (el último día si el mes es más corto), desde su fecha hasta hoy o hasta su fecha final. (La ganancia real de Gastos sigue prorrateada como hoy, `04 §10`; esto solo es para la caja.)

### 2.3 Lo que te debe el negocio

`te debe = Σ de compras y gastos pagados con «Mi bolsillo» + Σ aportaciones (Meter dinero) − Σ retiros «Recuperar lo que puse»`

Se ve con su desglose y una barra de lo ya recuperado. Si por un cambio de «Pagado con» saliera negativo, se muestra tal cual con el aviso «Ya recuperaste más de lo que pusiste». Los movimientos **anulados** no cuentan.

### 2.4 Lo que debes tener en caja

`en caja = Σ cobros − Σ compras y gastos pagados con «Caja del negocio» + Σ aportaciones − Σ retiros (cualquier motivo, salvo el sueldo, que ya baja por su gasto: §2.5)`

**Cobros** = Σ de los pagos de pedidos y ventas, en efectivo o por transferencia (anticipos, pagos y reembolsos en negativo; un anticipo retenido de un pedido cancelado sigue siendo cobro). Es una **cuenta del sistema**, no el banco ni el efectivo contado: en pantalla se llama «Debes tener en caja». Si el dueño cobra una parte por transferencia, esa parte está en la cuenta aunque no esté en el cajón.

### 2.5 Sacar dinero y meter dinero

- **Sacar dinero:** monto (> 0), fecha, **justificación** (1–120 caracteres, obligatoria) y **motivo**:
  - `recover` **Recuperar lo que puse**: baja lo que te debe; baja caja; no toca ganancia. No puede pasar de lo que te debe (`WITHDRAWAL_OVER_OWED`).
  - `salary` **Pagar sueldo**: pide **Persona** (vacía = «Sueldo propio», para pagarte a ti). Crea un gasto de categoría **Sueldos** (con la persona) o **Sueldo propio**, con el concepto = la justificación, pagado con la caja. **El gasto es la fuente**: la caja baja por él y el retiro solo lo enlaza (`expense_id`) y no vuelve a restar. Baja la ganancia real de Gastos.
  - `profit` **Retirar ganancia**: baja caja; no toca lo que te debe ni la ganancia.
  - En todos: no puede pasar de lo que hay en caja (`WITHDRAWAL_OVER_CASH`).
- **Meter dinero:** monto, fecha y justificación; sube caja y sube lo que te debe. Es para dinero que pones sin que sea una compra; lo que pagas con tu bolsillo al comprar se anota en la compra.
- **Anular:** un movimiento no se borra. «Anular» lo marca (`voided_at`), sale de las sumas y sigue visible tachado. Anular un sueldo anula también su gasto.

### 2.6 Sueldos

La categoría **Sueldos** entra al catálogo de categorías de gasto (editable, como las demás) y el gasto lleva **Persona** (opcional, 1–60 caracteres, solo para esa categoría). La lista de Gastos muestra la persona. No hay nómina, horas ni prestaciones.

### 2.7 El repaso de lo anterior

Las compras, impresoras y gastos que ya existen quedan **sin marcar**: la migración no supone nada. Mientras haya sin marcar, Dinero avisa «N compras y gastos de antes todavía no dicen con qué se pagaron» y lleva al **repaso**: cada fila con «Caja · Mi bolsillo · No cuenta», un botón **«Marcar todo con «Mi bolsillo»»** y el total de cada grupo. Se puede guardar a medias. De ahí en adelante todo registro nuevo trae su «Pagado con».

> **Datos del caso (taller de ejemplo).** Ventas cobradas **$2,050.00**, costo **$350.00**, ganancia **$1,700.00** (la de Reportes). Compras y gastos de antes: rollos PLA Blanco × 4 $664.80, PLA Negro × 3 $498.60, PLA Amarillo × 3 $498.60 (= **$1,662.00**); paquete de 360 piezas $159.00, cola loca × 2 $76.00, cinta × 2 $124.00 (= **$359.00**); herramientas $420.00 y publicidad $180.00 (= **$600.00**); impresora A1 mini $4,999.00.
>
> **Caso 2.7a** — Todo con «Mi bolsillo» menos la impresora, que queda «No cuenta»: **te debe $2,621.00** y **en caja $2,050.00**. La ganancia sigue en **$1,700.00**.
>
> **Caso 2.7b** — Sacar **$1,000.00** «Recuperar lo que puse» (justificación «Pago de argollas»): te debe **$1,621.00**; en caja **$1,050.00**; ganancia, costo y Reportes **iguales**.
>
> **Caso 2.7c** — Sacar $2,100.00 con caja de $2,050.00 → `WITHDRAWAL_OVER_CASH`. Recuperar $2,621.01 con caja suficiente → `WITHDRAWAL_OVER_OWED`. Sin justificación → error de validación.
>
> **Caso 2.7d** — Pagar sueldo **$500.00** a «Ana López»: en caja **$1,550.00**; te debe **$2,621.00** (sin cambio); Gastos suma $500.00 en Sueldos (Ana López) y la «ganancia real» baja $500.00; la ganancia de las ventas sigue en $1,700.00. Sin persona, el gasto es de «Sueldo propio».
>
> **Caso 2.7e** — Retirar ganancia **$300.00**: en caja **$1,750.00**; te debe sin cambio.
>
> **Caso 2.7f** — Compra de 120 Aros por **$26.40** (costo por unidad $0.22): pagada con caja → en caja **$2,023.60**, te debe sin cambio; pagada con «Mi bolsillo» → en caja sin cambio, te debe **$2,647.40**. El costo del insumo y las existencias son iguales en los dos casos.
>
> **Caso 2.7g** — Renta de $1,000.00 al mes desde el 5 de octubre, pagada con caja, hoy 21 de noviembre: **2 pagos** (5 oct y 5 nov) → caja −$2,000.00. La ganancia real de Gastos sigue prorrateada como hoy (`04 §10`).
>
> **Caso 2.7h** — Meter **$500.00**: en caja **$2,550.00**; te debe **$3,121.00**.
>
> **Caso 2.7i** — Cambiar la impresora de «No cuenta» a «Mi bolsillo»: te debe **$7,620.00**; caja igual.
>
> **Caso 2.7j** — Anular el retiro del 2.7b: te debe **$2,621.00** y en caja **$2,050.00**; el movimiento sigue en la lista, tachado.
>
> **Caso 2.7k** — El dueño cobró **$2,050.00** y gastó **$50.00** de ese dinero: lo registra en Gastos con «Caja del negocio». «Debes tener en caja» = **$2,000.00**; Gastos muestra $50.00; la ganancia de las ventas sigue en $1,700.00 y lo que te debe no cambia. Si el mismo gasto se marca «Mi bolsillo»: caja sigue en **$2,050.00** y te debe **+$50.00**. Sin elegir, no se puede guardar.

## 3. Datos (`docs/05`) y migración

| Tabla | Cambio |
|---|---|
| `cash_movement` (nueva) | `workspace_id`, `kind` (`contribution` \| `recover` \| `profit` \| `salary`), `amount_cents` (> 0), `on`, `justification` (1–120), `person?` (solo `salary`), `expense_id?` (solo `salary`), `voided_at?`, `created_at` |
| `spool` (compra), `supply_movement` (solo compras), `printer`, `expense` | + `paid_with` (`business` \| `owner` \| `none`, nulo = sin marcar) |
| `expense` | + `person?` (texto, 1–60, solo categoría Sueldos) |
| Categorías de gasto | + «Sueldos» en el catálogo de cada negocio |

La migración (la siguiente en la numeración) solo agrega la tabla y las columnas, todas nulas; **no cambia ningún dato ni ningún cálculo**. Copia de seguridad antes de migrar y prueba con `reference/mockup-backup-v7.json`. Exportar e importar incluyen lo nuevo; un respaldo anterior se importa con todo «sin marcar» y sin movimientos.

## 4. Operaciones (`docs/12`)

| Operación | Qué hace |
|---|---|
| `getMoney` · `GET /money` | `{ owed, owedParts{ ownerPaid, contributions, recovered }, cash, cashParts{ collected, businessPaid, contributions, withdrawn }, unmarked{ count, cents }, collectedGainCents }` (la ganancia de lo cobrado sale de la misma función de Reportes; no se calcula aparte) |
| `listMovements` · `GET /money/movements?kind=&cursor=` | Los movimientos con su efecto en caja y en lo que te debe: compras y gastos por su «Pagado con», aportaciones, retiros y sueldos; anulados incluidos. Los cobros no se listan: se resumen |
| `listUnmarked` · `GET /money/unmarked` | Las compras, impresoras y gastos sin marcar: `{ kind, id, date, label, amountCents }` |
| `markPaidWith` · `POST /money/paid-with` | `{ items: [{ kind, id, paidWith }] }`; atómico; no cambia ninguna otra cosa del registro |
| `createWithdrawal` · `POST /money/withdrawals` | `{ kind: recover \| profit \| salary, amountCents, on, justification, person?, dryRun? }`. Errores: `WITHDRAWAL_OVER_CASH` (409), `WITHDRAWAL_OVER_OWED` (409) |
| `createContribution` · `POST /money/contributions` | `{ amountCents, on, justification }` |
| `voidMovement` · `POST /money/movements/:id/void` | Anula; con `salary`, anula también su gasto. `MOVEMENT_ALREADY_VOIDED` (409) |
| Operaciones de compras, rollos, impresoras y gastos | + `paidWith` en crear y editar. Gastos + `person` |

Todo con las reglas del servidor: calcula con `core`, nunca confía en lo que mande el cliente, y un `workspaceId` ajeno responde 404. Textos nuevos en `13` (§5) y los errores de arriba: «En caja solo hay {x}.» · «El negocio solo te debe {x}. Lo demás sácalo como ganancia.» · «Escribe la justificación.».

## 5. Pantallas (`docs/06`)

| Pantalla | Maqueta | Qué trae |
|---|---|---|
| Dinero del negocio | `dinero.html`, `dinero-marcado.html`, `dinero-listo.html` | Menú nuevo **Dinero** en Negocio, entre Gastos y Reportes. «Meter dinero» y «Sacar dinero». **Lo que el negocio te debe** (número grande, barra de lo ya recuperado y su desglose), **En caja**, que dice «Debes tener en caja» (cobrado con la ganancia de esas ventas, lo pagado con caja, lo sacado) y **Movimientos** (Caja y Te debe, con filtros). Sin marcar: aviso con «Repasarlos» y la deuda en $0.00 |
| Compras y gastos de antes | `dinero-repaso.html` | Cada fila con «Caja · Mi bolsillo · No cuenta», «Marcar todo con «Mi bolsillo»», contador de sin marcar y totales por opción; «Ahora no» y «Guardar» |
| Sacar dinero | `dinero-sacar.html` | Monto, fecha, **motivo** (tres opciones con su explicación), persona (solo al pagar sueldo), justificación y el efecto al escribir: en caja hoy, sacas, te debe antes → después, «Se anota en Gastos» (sueldo) y en caja después. El botón se deshabilita con el error a la vista |
| Meter dinero | `dinero-meter.html` | Monto, fecha, justificación y el efecto |
| Registrar compra | `compra-pagado.html` | «Pagado con: Caja del negocio · Mi bolsillo», **sin ninguna marcada**: el botón de registrar se activa al elegir. Avisa cuánto sale de caja o cuánto más te debe el negocio. Igual en la compra de un rollo, en la impresora y al registrar un gasto |
| Registrar gasto | `gasto-sueldo.html` | Categoría **Sueldos** con **Persona** y «Pagado con» |

**Textos** (van en `es.ts` y en `13`): «Dinero del negocio» · «Lo que el negocio te debe» · «En caja» · «Movimientos» · «Meter dinero» · «Sacar dinero» · «Recuperar lo que puse» · «Pagar sueldo» · «Retirar ganancia» · «Justificación» · «Pagado con» · «Caja del negocio» · «Mi bolsillo» · «No cuenta» · «Marcar todo con «Mi bolsillo»» · «Compras y gastos de antes» · «Sueldos» · «Persona» · «Debes tener en caja» · «Elige con qué pagaste: así se sabe si sale de caja o si el negocio te lo debe.» · «Cuenta todo lo cobrado, en efectivo o por transferencia, menos lo que salió de caja. Es una cuenta del sistema, no tu banco ni tu efectivo contado. Si no coincide con lo que tienes, revisa que cada compra y gasto diga con qué se pagó.» y los de las maquetas.

## 6. Cómo se trabaja

Mismas reglas que las rondas anteriores (`ronda-2.md §1`). Cuatro fases.

| Fase | Qué es |
|---|---|
| **A** | Reglas en `core` con los casos 2.7a–2.7k (primero las pruebas): `money(...)` con sus desgloses, los pagos de un gasto que se repite y las validaciones. La prueba de propiedad de §2.1 con el golden actual |
| **B** | Migración, `paidWith` y `person` en las operaciones existentes, las operaciones de dinero (§4), anular, exportar e importar, con sus pruebas (camino feliz, cada error, fallo a la mitad, otro negocio) |
| **C** | Pantallas (§5) comparadas con las maquetas en 1440, 820 y 390, y el selector «Pagado con» en los cuatro lugares |
| **D** | Revisión: flujos e2e nuevos (repasar lo anterior → sacar dinero a «Recuperar lo que puse» → comprar con caja → pagar un sueldo → anular) y los flujos de siempre sin cambios; seguridad y textos |

## 7. Pruebas obligatorias

- Los casos 2.7a a 2.7k en `core` con los números exactos. Todos los casos y el golden que ya existen, **sin cambiar ni uno**.
- La propiedad de §2.1: cualquier secuencia de marcar, cambiar, sacar, meter y anular deja igual Reportes, Existencias, Insumos y Compras, y Gastos salvo por los sueldos.
- El sueldo no se resta dos veces (caso 2.7d); anular el sueldo anula su gasto y devuelve la ganancia real.
- Un gasto recurrente cuenta un pago por mes (caso 2.7g) y la ganancia real no cambia.
- Registrar una compra, impresora o gasto nuevo sin elegir «Pagado con» no se puede (el botón no se activa). Sin marcar y «No cuenta» no entran a ninguna suma. Los movimientos anulados no entran.
- `WITHDRAWAL_OVER_CASH`, `WITHDRAWAL_OVER_OWED`, justificación vacía, monto ≤ 0, `MOVEMENT_ALREADY_VOIDED`, otro negocio → 404.
- La migración con `mockup-backup-v7.json`: ninguna fila cambia; exportar e importar conserva movimientos y «Pagado con».

## 8. Documentos que se actualizan

`04` (sección nueva «Dinero del negocio» con sus casos y la regla de oro) · `05` (§3: `cash_movement`, `paid_with`, `person`) · `06` (Dinero, repaso, sacar y meter, el selector y Sueldos) · `12` (§4) · `13` (textos y errores, categoría Sueldos) · `CLAUDE.md` (línea de rondas) · `decisiones.md` (la regla, por decisión del dueño, y lo marcado para revisión) · `progreso.md` · `prompts.md` y `README` (`docs/` y `reference/`).

## 9. La web

Sin cambios.

## 10. Qué debe revisar la persona al terminar

- **Con sus datos reales,** abrir Dinero: debe avisar que hay compras y gastos sin marcar. Repasarlos: «Marcar todo con «Mi bolsillo»» y dejar la impresora en «No cuenta» si quiere llevarla aparte.
- Ver que **«Te debe el negocio»** sea lo que él puso, y que **«En caja»** sea lo cobrado menos lo que ya sacó.
- Sacar un poco con «Recuperar lo que puse» (justificación «Pago de argollas»): te debe baja y la **ganancia de Reportes no cambia**.
- Registrar una compra de insumo con «Caja del negocio» y otra con «Mi bolsillo» y ver el aviso de cada una.
- Registrar un sueldo de prueba y comprobar que aparece en Gastos con la persona; anularlo.

**Marcado para revisión (decide Code con lo más simple y lo anota en `decisiones.md`):**

1. Las **impresoras** entran como compras con «Pagado con»; su recuperación sigue en Impresoras como hoy. Si el dueño prefiere llevarlas aparte, las deja en «No cuenta».
2. **Sacar más de lo que hay en caja** se bloquea (se puede meter dinero antes). Una compra pagada con caja que la dejaría en negativo solo avisa.
3. **Cobros:** la caja suma los pagos registrados, sin distinguir efectivo, transferencia o tarjeta. No hay conciliación con el banco ni «Ajustar caja» (conteo físico); queda para otra ronda.
4. Los **cobros no se listan** en Movimientos: se resumen en «Cobrado en ventas y pedidos».
5. **Pagar sueldo** sin persona es «Sueldo propio»; con persona, «Sueldos».
6. Un **gasto que se repite** cuenta sus pagos por mes en la caja, no el prorrateo diario.
7. **Meter dinero** y comprar «con mi bolsillo» tienen el mismo efecto en lo que te debe; la diferencia es que meter dinero sube la caja.
8. **Empleados:** sin nómina, horas, IMSS ni prestaciones; solo gastos de Sueldos por persona.
