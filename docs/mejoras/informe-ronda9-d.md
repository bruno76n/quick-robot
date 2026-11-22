# Informe · Ronda 9 · Fase D · Producción y Registrar impresión

## Qué se construyó

- **Producción** muestra «En impresión» (`PrintingNow.tsx`): por impresora, el trabajo y su pedido, el avance, «Tiempo restante», **«Sigue:»** lo que sigue en su cola (o «Sin cola», y «y N más» si hay más) y el botón **«Terminó este trabajo»**, que llama a la misma operación que «Terminar trabajo» de antes (`POST /printers/:id/queue/:entryId/finish`, sin cuerpo; si ya no queda nada del pedido en ninguna impresora, el pedido queda listo, `04 §7`). Una impresora sin trabajo dice «Libre · Sin trabajo ni cola». El resto de Producción (KPIs, lista, filtros, detalle) no cambió.
- **Impresoras** queda con las máquinas (estado, horas, mantenimiento, inversión recuperada). Donde estaban el trabajo y la cola, una línea: «Su trabajo y su cola están en Producción.» con enlace. Inicio conserva su resumen «En impresión».
- **Registrar impresión** con las preguntas del plan, con los `seg wide` de siempre:
  - **¿Qué imprimiste?** Una pieza · Otra cosa.
  - Para una pieza: **¿Para qué?** Existencias · Pedido · Prueba y **¿Cómo salió?** Bien · Falló. Por omisión Existencias y Bien; «Pedido» obliga «Falló» y deshabilita «Bien» (como hoy; decisión de la fase 0).
  - **Pérdida** y **Se carga a** (Todavía sin pedido · un pedido abierto) aparecen **solo en una pérdida**. Elegir un pedido ahí, para Existencias · Falló, manda el mismo cuerpo que Pedido · Falló (motivo `order` + `orderId`), que es lo que hacía «Ligar a un pedido» después.
  - El rollo es **una línea** («Sale del rollo #4 (el sugerido: el que ya está abierto)») con **«Cambiar rollo»**, que abre la elección de la ronda 4 (otro rollo o repartir entre dos). Sin tocarlo, el cuerpo no lleva `spools`, igual que hoy.
  - Los avisos de efecto conservan sus textos (rondas 6 y 7).
  - El diálogo se partió en archivos chicos (`usePrintRunForm`, `printRunBody`, `PrintRunPiece`, `PrintRunOther`, `LossBlock`, `RunPhoto`).

## Medidas (antes = fase C, después = `d-despues.json`)

| Medida | Antes | Después | Diferencia pedida por la fase |
|---|---|---|---|
| Pruebas | 1149 unidades · 262 e2e | **1201 unidades · 272 e2e** | +52 de unidad (tabla de §2.5, cola, Impresoras) y +10 e2e |
| Números de pantalla (seed y v7) | base | **idénticos** | ninguna |
| Cuerpos de los 19 formularios | base | **idénticos** (14 pruebas; cada fila de §2.5 guarda lo mismo) | ninguna |
| Identidad de píxeles (6 pantallas × 3 anchos, sin el menú) | 18 de 18 | **18 de 18 con 0 píxeles** | ninguna |
| Clics y accesibilidad | 42 | **46 pruebas, 0 fallas** | flujos nuevos medidos |
| JS inicial (gzip) | 261.1 KB | 261.5 KB (+0.2 %) | el diálogo y la cola |
| Abrir (mín. / mediana, ms): Filamentos · Insumos · Gastos · Reportes | 95/97 · 98/103 · 32/55 · 96/102 | 115/119 · 113/128 · 38/78 · 108/117 | **ruido**: ninguna de estas pantallas cambió en la fase y todas suben parecido (se repite al cierre, en la fase F) |

### Clics (medidos con el diálogo de antes y vueltos a medir)

| Flujo | Antes | Después |
|---|---|---|
| Registrar una pieza buena (desde Producción) | 4 + 1 campo | igual (`printRun`) |
| Registrar una pieza buena (desde Existencias, con la pieza elegida) | 3 | igual (`printRunFromPiece`) |
| Registrar un fallo de pieza (nuevo, `printFail`) | 3 | **3** |
| Fallo del pedido que tiene la pieza (`printFailOrder`) | 3 | **3** |
| «Otra cosa» (`printOther`) | 3 + 2 campos | igual |
| Terminar un trabajo (`finishJob`, ahora desde `/produccion`) | 1 | **1** |

Cargar un fallo de Existencias a un pedido que no es el sugerido cuesta 4, lo mismo que elegir un pedido no sugerido con «Pedido» hoy.

## Intermitentes (carga de la máquina)

Se corrió el e2e completo dos veces; cada una tuvo **un** fallo distinto y ninguno se repitió: `production-stock › print run for stock` (primera corrida; aislado pasa 16 de 16 y el archivo completo 3 de 3) y `failure-states › a write in progress disables its button` (segunda; el archivo pasa 3 de 3). La máquina estaba con carga de 16 a 20 por otras sesiones. Los dos pasan en cuanto la máquina respira; para el segundo, que espera la respuesta del servidor, la espera del aviso final sube a 30 s. Total de la segunda corrida: 271 de 272.

## Decisiones (también en `decisiones.md`)

1. Una prueba de material que falla y se carga a un pedido no tiene pieza de catálogo y el contrato solo acepta `orderId` con motivo `order` y pieza: se manda como la impresión sin pieza (`kind: 'test'`, `text`, `orderId`), igual que «Otra cosa · Prueba» con ese pedido. Sin pedido, el cuerpo es el de hoy.
2. El aviso «Sin pedido: la pérdida de $X resta a la ganancia neta en Reportes hasta que se ligue a un pedido.» se muestra en toda pérdida sin pedido (sustituye a «La pérdida de $X resta…»). Cambia el texto, no ningún cuerpo.
3. «Pedido · Bien» sigue sin existir (decisión de la fase 0).
4. «Sigue:» agrega «y N más» cuando hay más trabajos detrás del siguiente; sin eso, lo demás de la cola no se vería en ninguna pantalla (Impresoras ya no lo lista).
5. «Libre» (Producción) y «Disponible» (pastilla de Impresoras, ronda 3) significan lo mismo en dos pantallas; sigue la maqueta.
6. **Corrección de un error de siempre:** «Otra cosa» subía la foto pero no la mandaba (`buildNoPiece` descartaba `photoFileId`). Ahora se manda si hay foto; sin foto el cuerpo no cambia.
7. El orden de las preguntas es el de hoy (qué → para qué → campos → cómo salió), no el de la maqueta, que pone los campos de la pieza primero y chocaría con que «Prueba» sustituye el campo de pieza.

## Aserciones existentes cambiadas (por la puerta o por la etiqueta)

`flow-b`, `flow-h` y `clicks/orders` (terminar el trabajo ahora arranca en `/produccion`); `flow-i` (Fallida/Correcta → Falló/Bien; «Todavía no hay pedido» → «Todavía sin pedido»); `ronda7-cancel-noPiece` («Sin pieza» → «Otra cosa»); `flow-g` y `spools` («Prueba de material» → «Prueba», más un clic en «Cambiar rollo» antes de la elección de rollo); `a11y` (un clic en «Cambiar rollo»); `ronda9-doors` y una aserción de `ronda9-bodies` («Correcta» deshabilitada → «Bien» deshabilitado). Ninguna cambió lo que comprueba después.

## Para revisar

- `usePrintRunForm` tiene 95 líneas (una advertencia de longitud, como las 101 que tenía el formulario de antes); sin errores de lint.
