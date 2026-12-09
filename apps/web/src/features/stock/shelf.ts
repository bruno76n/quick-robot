// Ronda 10 §2.5: a shelf of Existencias (a piece in one combination of filaments), named and painted.
import { es } from '../../i18n/es';
import type { StockShelf } from './api';

/** A shelf is named by the filaments it changed; the piece's own is «El de la pieza». */
export const shelfName = (sh: { filKey: string; filaments: StockShelf['filaments'] }) => (sh.filKey ? sh.filaments.map((f) => f.name).join(' + ') : es.screens.filSwap.own);
/** Its swatches: the piece's, slot by slot, with the changed ones. */
export const shelfHexes = (hexes: readonly string[], changed: StockShelf['filaments'] | undefined) => hexes.map((h, i) => changed?.find((f) => f.slot === i)?.hex ?? h);
