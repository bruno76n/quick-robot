# Informe de la ronda 6 · Fase D · Revisión

## Resumen
Se completó la comparación visual que la fase C había dejado a medias (con la app compilada de nuevo y datos dentro del rango de Reportes), se amplió el flujo I para que entregue el pedido y compare las cifras de Reportes con las del servidor, se probó la seguridad de lo nuevo, se revisaron los textos y se actualizaron `README` y `prompts.md`. Un detalle de pantalla se corrigió: la fila «Fallos de impresión» del pedido mostraba pesos enteros ($18 reales − $1 de la reserva); ahora muestra centavos como la maqueta.

## Pasos
| # | Paso | Estado | Notas |
|---|---|---|---|
| D1 | Comparación visual pendiente de la fase C | hecho | Ver «Comparación con la maqueta» |
| D2 | Flujo I ampliado (`e2e/flow-i-failures.spec.ts`, caso I2) | hecho | Entrega el pedido y compara Reportes con el servidor |
| D3 | Seguridad de lo nuevo | hecho | `packages/server/test/security/ronda6.test.ts`, 26 pruebas |
| D4 | Textos y documentos | hecho | Sin segunda persona en lo nuevo; `README`, `prompts.md`, `06 §17` |
| D5 | Puerta completa | hecho | Ver «Pruebas» |

## Comparación con la maqueta
Capturas de la app (compilada de nuevo, ventana alta para ver la página completa) contra `reference/ronda-6/` a 1440, 820 y 390, con datos de aspecto real (un fallo sin pedido, uno en un pedido cotizado, uno de existencias, uno en un pedido aceptado). **Se abrieron las imágenes** de: Reportes a 820 y 390; Pedido a 820 y 390 (y la maqueta a 820); Registrar impresión (con pedido elegido) y Ligar a un pedido a 1440, con la maqueta de Registrar impresión a 1440; la maqueta de Reportes a 820 y 390. **No se abrieron** esta vez: las capturas de Producción, ni Registrar impresión y Ligar a 820 y 390 (las vio la fase C), ni las de Pedido a 1440.

- Reportes: el panel «Fallos de impresión» (costo real, reserva cobrada, Faltó/Sobró, fallos sin pedido, fallos de pedidos, «En pedidos abiertos…», aviso) y «después de $X de fallos sin pedido» salen como la maqueta a 820 y 390. Diferencia aceptada: el panel va a todo el ancho y no en dos columnas con otro panel al lado (la página de Reportes del sistema es de una columna; ronda 3).
- Pedido: filas, panel con «Cambiar de pedido · Desligar» y «sin el fallo habría sido» iguales a la maqueta. **Corregido:** la fila decía «$18 reales − $1 de la reserva» (pesos enteros) y el panel «$18.29»; ahora usa centavos (`cents`: «$18.29 reales − $1.34 de la reserva»). El cambio es de una línea y pasó la puerta completa, pero no se volvió a capturar la pantalla. Aceptado: la franja de tres cifras del sistema en lugar de la tabla de la maqueta (como las rondas 3 y 5).
- Registrar impresión y Ligar a un pedido: igual salvo lo ya aceptado en la fase C (sin ×, segmentados de siempre arriba de la Pieza, lista con todos los pedidos abiertos).
- Observación fuera de esta ronda: a 390 px los chips de periodo de Reportes (7 días · 30 días · 90 días · Todo) se parten en dos renglones dentro de un óvalo grande; ya era así antes de la ronda 6 y no se tocó.

## Flujo I (`e2e/flow-i-failures.spec.ts`)
- **Caso I** (fase C): fallo sin pedido → Producción → pedido nuevo → ligar → la ganancia baja lo que pasa de la reserva → desligar → detalle del registro.
- **Caso I2** (nuevo): un fallo ligado a un pedido aceptado (todo de Existencias) y otro de prueba. Se comprueba: exceso = máx(0, pérdida − reserva) y menor que la pérdida; ganancia del pedido = total − costo; en Reportes **antes** de entregar el fallo del pedido abierto está en «en pedidos abiertos» y no resta, y los sin pedido son la suma de las pérdidas sin pedido; se marca listo y se entrega desde la pantalla; la venta copia el costo del pedido (con exceso) y su ganancia; **después**, costo real = Σ pérdidas del periodo, abiertos = 0, sin pedido = Σ pérdidas sin pedido, ganancia neta = bruta − gastos − sin pedido; y la pantalla de Reportes muestra exactamente el costo real, la reserva cobrada y «Faltó»/«Sobró» del servidor.
- El reloj del servidor en e2e está fijo (la semilla): los fallos del caso nuevo se fechan con el «hoy» del propio Reportes; con la fecha real quedaban en el futuro y no contaban.
- Los números exactos de los casos 2.1a, 2.3a y 2.5a están en `core` y en `ronda6.test.ts` del servidor (caso 13.1: faltó $7.80, neta $2,331.90); el flujo e2e usa los datos de la semilla y comprueba las relaciones, no esos importes.

## Seguridad (`security/ronda6.test.ts`)
- Ids de otro negocio: un pedido de B en `logPrintRun` y en `linkPrintRun`, un fallo de B ligado, desligado o cambiado, y B sobre un fallo de A → 404 `NOT_FOUND`, sin eco del id y sin cambiar lo de B.
- `orderId` hostil (palabra, SQL, número, arreglo, objeto, vacío, 5,000 caracteres, booleano) en las dos operaciones → 4xx, nunca 5xx, y nada cambia; ids de ruta mal formados → 4xx.
- Cuerpo estricto de `POST /print-runs/:id/order`: sin `orderId`, claves de más, arreglo, texto o `null` → 422.
- El costo del fallo es del servidor: `lossCents` o `workspaceId` en el cuerpo se ignoran o se rechazan; `orderId` en un resultado correcto o con motivo `stock` o `test` → 422 sin escribir; horas y gramos fuera de rango → 422.
- Texto con ataque en un fallo ligado se guarda y se devuelve como texto; Reportes y la lista siguen respondiendo.
- Ya cubiertos desde la fase B: la matriz de acceso de la ruta nueva y las referencias cruzadas, y los casos de «fallo a la mitad» (`failure-midway.test.ts`).
- Una prueba de la primera versión usaba mal el ayudante `first` (con un texto da su primer carácter) y pasaba sin probar nada; se corrigió y se vuelve a verificar con ids reales.

## Pruebas
`pnpm test` **77 archivos (1 omitido), 907 pruebas** en verde (7 omitidas, las de siempre); `pnpm test:tz` 228; `pnpm lint` 0 errores y 48 avisos (los mismos de la fase C); `pnpm typecheck` ok; `pnpm security` en verde (210 pruebas de seguridad); `pnpm size` **236.0 KB** de 350; `pnpm e2e` **137 pasan, 5 omitidas** (las de escritorio). Flujos A–H en verde.

## Resumen final de la ronda 6
- **Regla (decisión del dueño):** un fallo de impresión tiene costo real (filamento con purga + luz + máquina, sin extras, sin dividir entre 1 − fallos), guardado al registrarlo. La reserva por fallos de cada pedido cubre primero; solo el exceso baja su ganancia y entra a su costo (también al precio mínimo). Los fallos sin pedido, de existencias, de pruebas o de pedidos cancelados restan a la ganancia neta. Reportes compara el costo real contra la reserva cobrada y dice si faltó o sobró.
- **Datos:** migración `0010` aditiva; el respaldo exporta e importa los campos nuevos. Probada con el respaldo v7.
- **Operaciones:** `logPrintRun` con `orderId`, `linkPrintRun`, pedidos con fallos, entrega y venta directa copian reserva y exceso, `GET /reports › failures`.
- **Pantallas:** Producción (Pérdida, Fallidas, Ligar), Registrar impresión fallida, Ligar a un pedido, Pedido, Reportes.
- **Fases:** A `d3bc333`, B `35859c0`, C `8b9debc`, D este merge; etiquetas `antes-ronda6-a`…`d` como punto de regreso.

## Qué debe revisar la persona (`ronda-6.md §10`)
- Registrar una impresión fallida sin pedido, ver su pérdida en Producción y en Reportes, crear el pedido, ligarla y ver cuánto baja la ganancia.
- Con un pedido real, ver si la reserva por fallos cubre un fallo común o si el exceso baja la ganancia.
- En Reportes, ver si dice «Faltó» o «Sobró» y, si falta, subir el porcentaje de fallos en Ajustes › Costos del taller.
- **Decididos con lo más simple, para revisión** (`decisiones.md`): (1) los fallos de existencias y pruebas restan enteros a la ganancia neta, aunque las piezas de Existencias que se vendan también traen su reserva (puede contar un poco doble); (2) el precio mínimo de un pedido usa el costo con el exceso; (3) los fallos anteriores a la ronda no se recalculan (no tienen pérdida y no cuentan).
- Otras decisiones de las fases B y C: un fallo se puede ligar a un pedido listo; un fallo ligado a un pedido ya entregado no se puede deshacer (`PRINT_RUN_LOCKED`); Reportes no escribe la línea «fallos anteriores no cuentan» porque no se guarda la fecha de la actualización; el texto «perdiste más de lo que cobras» de la maqueta es «se perdió más de lo que se cobra».

## Bloqueado o dudoso
Nada bloqueado. No se reconstruyó el `.dmg`: la Mac sigue en 0.5.0 (cada actualización lleva versión nueva).
