// Materiales (ronda-9 §2.2): one screen, three sections in the address (`/materiales?tab=…`), each with the parameters it already had.
// The old screens (`/filamentos`, `/insumos`, `/compras`) redirect here with their parameters (LEGACY).
import { flag, idSearch, type SearchIn } from './search';

export const TABS = ['filamentos', 'insumos', 'comprar'] as const;
export type MaterialsTab = (typeof TABS)[number];
export const isTab = (v: unknown): v is MaterialsTab => TABS.includes(v as MaterialsTab);

type Key = 'f' | 'r' | 'a' | 'i' | 'compra' | 'cuadrar';
export type MaterialsParams = Partial<Record<Key, string>>;
/** The parameters of each section, in the order they go in the address. Another section's parameters are dropped. */
const KEYS: Record<MaterialsTab, readonly Key[]> = { filamentos: ['f', 'r', 'a'], insumos: ['i', 'compra', 'cuadrar'], comprar: [] };
const FIELD: Record<Key, (s: SearchIn) => Record<string, string>> = {
  f: idSearch('f'), r: idSearch('r'), i: idSearch('i'), compra: flag('compra'),
  // `cuadrar=historial` opens the history of corrections of «Cuadrar» on arrival (Ajustes › Correcciones moved there, ronda-9 §2.3);
  // `cuadrar=recalcular` opens «Recalcular lo gastado» (the attention of Inicio, ronda-9 §2.7).
  cuadrar: (s) => (s.cuadrar === 'historial' || s.cuadrar === 'recalcular' ? { cuadrar: s.cuadrar } : {}),
  a: (s) => (s.a === 'pesar' || s.a === 'movimientos' ? { a: s.a } : {}),
};

/** The address of a section: `/materiales?tab=insumos&i=<id>&compra=1`. */
export function materialsHref(tab: MaterialsTab, params: MaterialsParams = {}): string {
  const q = new URLSearchParams({ tab });
  for (const k of KEYS[tab]) if (params[k]) q.set(k, params[k]);
  return `/materiales?${q}`;
}

/** The valid parameters of a section out of a raw address search. */
export const materialsSearch = (tab: MaterialsTab, s: SearchIn): Record<string, string> => Object.assign({}, ...KEYS[tab].map((k) => FIELD[k](s)));

/** `/materiales`: `tab` when it is a section (else Filamentos), plus that section's parameters. */
export const validateMaterialsSearch = (s: SearchIn): Record<string, string> => ({ ...(isTab(s.tab) ? { tab: s.tab } : {}), ...materialsSearch(isTab(s.tab) ? s.tab : 'filamentos', s) });

/** The addresses of before and the section each one lives in now. */
export const LEGACY: Record<string, MaterialsTab> = { '/filamentos': 'filamentos', '/insumos': 'insumos', '/compras': 'comprar' };
