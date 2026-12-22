// The «Opciones al vender» of a piece as core takes them (ronda 10 §3.2; ronda 11: options of products, groups of «Varias»), and the
// texts the builder shows about them.
import type { OptionGroupView } from '@app/contract';
import { stockKey, type OptionGroup, type OptionProblem } from '@app/core';
import { t } from '../../i18n/t';
import { groupWithArticle } from '../products/costing';

export const toOptionGroup = (g: OptionGroupView): OptionGroup => ({
  id: g.id, name: g.name, required: g.required, ...(g.pickCount ? { pickCount: g.pickCount } : {}), ...(g.allowRepeat ? { allowRepeat: true } : {}),
  options: g.options.map((o) => ({
    id: o.id, name: o.name, supplyId: o.supplyId, cost: o.costCents / 100, priceDelta: o.priceDeltaCents / 100,
    ...(o.kind === 'product' ? { kind: 'product' as const, productId: o.productId ?? null, filKey: o.filKey ?? '', units: o.units ?? 1, cost: o.costCents / 100 } : {}),
  })),
});

/** «Tecla · PLA Rojo»: the shelf an option of a product takes from, by `stockKey` (its own filament: only the product's name). */
export function optionShelfNames(groups: readonly OptionGroupView[]): [string, string][] {
  return groups.flatMap((g) => g.options.flatMap((o) => (o.kind === 'product' && o.productId
    ? [[stockKey(o.productId, o.filKey ?? ''), o.filKey && o.filaments?.length ? `${o.productName ?? ''} · ${o.filaments.map((f) => f.label).join(', ')}` : o.productName ?? ''] as [string, string]]
    : [])));
}

/** «Falta 1 de Teclas: el llavero lleva 3.» (case L2): the first word of the piece's name, as on the piece page. */
export function pickCountText(p: Extract<OptionProblem, { code: 'OPTION_PICK_COUNT' }>, pieceName: string) {
  const piece = groupWithArticle(pieceName.trim().split(/\s+/)[0] ?? '');
  const missing = p.pickCount - p.picked;
  if (missing <= 0) return t('errors.OPTION_PICK_COUNT', { group: p.group, pickCount: p.pickCount, picked: p.picked });
  return missing === 1 ? t('screens.saleOptions.missing', { group: p.group, piece, n: p.pickCount }) : t('screens.saleOptions.missingMany', { count: missing, group: p.group, piece, n: p.pickCount });
}
