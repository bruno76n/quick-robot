# Informe · Ronda 9 · Fase A · Limpiar la ronda 8

**Resultado:** la ronda 8 («Dinero del negocio») **no llegó al repositorio**. No hay nada que quitar y no se escribe ninguna migración.

## Qué se buscó

| Dónde | Qué | Hallazgo |
|---|---|---|
| Código (`apps/`, `packages/`, `e2e/`, `scripts/`) | «Pagado con», «Sacar dinero», «Meter dinero», «Debes tener en caja», «Te debe el negocio», pantalla Dinero, `paid_with`, movimientos de dinero del dueño | Ninguno |
| Migraciones (`packages/db/migrations`) | columnas de «Pagado con», tabla de movimientos de dinero | Ninguna: la última es `0012_correction_kind_recalc` |
| Datos por omisión | categoría «Sueldos», campo «Persona» | No existen (la lista de hoy trae «Sueldo propio») |
| `reference/` | `reference/ronda-8/` | No existe |
| Historia de git | commits de la ronda 8 | Ninguno |
| Documentos | `ronda-7.md §156` | Una frase que dice que una vista de «dinero del negocio» queda fuera de alcance. Es una nota, no una función; se deja |

## Medidas

Sin cambios de código: **las medidas son las de la línea base** (`0-base.json`): mismos números, mismos cuerpos, mismas capturas. Las pruebas son las de la fase 0 (1095 unidades, 231 e2e).

## Decisiones

- Se deja `docs/mejoras/ronda-8.md` marcado «DESCARTADA» (solo dice qué buscar) y `CLAUDE.md` ya lo dice.
