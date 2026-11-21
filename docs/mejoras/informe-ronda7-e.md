# Informe de la ronda 7 · Fase E · Revisión

## Resumen
Revisión de lo construido en las fases A a D: seguridad de lo nuevo, flujos de punta a punta, textos y documentos.

## Flujos (Playwright)
- **Corregir:** `ronda7-corrections.spec.ts`: corregir lo gastado de un pedido entregado y ver «Corregido»; deshacer desde Ajustes › Correcciones; dividir el paquete en tres pasos; cambiar una receta y corregir lo ya hecho.
- **Cotizar:** `ronda7-quotes.spec.ts`: cotizar con otro color y otras horas, ver los totales, marcar enviada, «Cliente aceptó» con la etiqueta de la variante y llegar al pedido.
- **Cancelar y probar:** `ronda7-cancel-noPiece.spec.ts`: cancelar con anticipo («Me lo quedé») y ver «Anticipos retenidos» en Reportes; registrar una prueba sin pieza ligada a un pedido.
- Los flujos A–I de rondas anteriores siguen en verde (`flow-d-cancel-order` e `flow-i-failures` se adaptaron al diálogo y al texto nuevos).

## Seguridad (`security/ronda7.test.ts`, 18 pruebas)
- Ids de otro negocio en cotizaciones (cliente, pieza, filamento, impresora, insumo, cotización), en aceptar (cliente, canal) y en correcciones (artículo, insumo, corrección) → 404, sin eco del id y sin cambiar lo del otro negocio.
- Valores hostiles (palabras, SQL, arreglos, objetos, vacío, 5,000 caracteres) en todos los campos nuevos → 4xx, nunca 5xx, y nada cambia; los valores válidos en algún campo (7, `true`, `null`) nunca rompen nada.
- Cuerpos estrictos (`overrides`, cambio de estado), cantidades fuera de límite, cien artículos de más.
- El servidor no confía en costos, totales ni `lossCents` del cliente; reembolso mayor a lo pagado y pérdida donde no se gastó nada se rechazan antes de escribir.
- Cadenas de ataque en nombre, cliente y nota de una cotización y en el nombre de una parte se guardan y devuelven como texto.
- Ya cubiertos antes: la matriz de acceso de todas las rutas nuevas, los fallos a la mitad (`failure-midway.test.ts`), el aislamiento en `db` y la importación de respaldos con referencias inválidas.

## Resumen de la ronda 7
- **Reglas** (decisión del dueño): corregir el costo solo con una corrección explícita que guarda el original; dividir un insumo sin perder el historial; cambio de receta con aviso; anticipo retenido como ingreso sin costo; cotizaciones que no son pedidos; filamento sin pieza como pérdida.
- **Datos:** migración `0011` aditiva (dos columnas de costo pasan de entero a `numeric`).
- **Fases:** A `5e7cd65`, B `be28622`, C `96194db`, D `663a41e`, E este merge; etiquetas `antes-ronda7-a`…`d`.

## Qué debe revisar la persona (`ronda-7.md §10`)
Ver el documento; además: el total pagado de una compra se confirma al dividir; el canal y la entrega por omisión al aceptar una cotización; el texto del cliente se arma en la interfaz.

## Bloqueado o dudoso
Nada bloqueado. Una prueba e2e (`flow-h-batch-order`) falló una vez por tiempo con la máquina muy cargada y pasó sola.
