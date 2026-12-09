// «+ Variante» (ronda 10 §2.7): which piece the quick dialog is open for, and what «Más cosas» does there (Productos: the calculator copy
// of always; the piece's page: its own «Guardar como variante nueva»). The dialog is QuickVariant.tsx, rendered once per screen.
import { create } from 'zustand';
import { go } from '../../lib/nav';

interface QuickVariantState { pieceId: string | null; more: (() => void) | null; open: (pieceId: string, more: () => void) => void; close: () => void }
export const useQuickVariant = create<QuickVariantState>((set) => ({
  pieceId: null, more: null,
  open: (pieceId, more) => set({ pieceId, more }),
  close: () => set({ pieceId: null, more: null }),
}));

/** «+ Variante» of a piece in Productos: the quick dialog; «Más cosas» opens the calculator copy (`/productos/pieza?variante=`). */
export const openVariant = (pieceId: string, calculator: string) => useQuickVariant.getState().open(pieceId, () => go(calculator));
