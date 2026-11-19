// Notice of Gastos (ronda-5 §2.8): a concept that looks like a registered supply may belong in Insumos.
import { normalizeName } from '@app/core';

const MIN_LENGTH = 3;

/** The supply whose name contains the concept or is contained by it (no case, no accents); null when none. */
export function similarSupply<T extends { name: string }>(concept: string, supplies: readonly T[]): T | null {
  const c = normalizeName(concept);
  if (c.length < MIN_LENGTH) return null;
  return supplies.find((s) => { const n = normalizeName(s.name); return n.length >= MIN_LENGTH && (n.includes(c) || c.includes(n)); }) ?? null;
}
