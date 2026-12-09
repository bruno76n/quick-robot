// Ronda 10 §2.7: a variant with the filaments chosen. «Ya tienes la variante» when the family already has one (so it is not duplicated),
// and the label a new one takes from those filaments («PETG Blanco»).
import { filKeyOf } from '@app/core';
import { useQuery } from '@tanstack/react-query';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { api } from '../../lib/api';
import { keys } from '../../lib/queries';

type Changed = readonly { slot: number; filamentId: string }[];
type Fil = { material: string; color: string } | undefined;

/** The label of a variant with these filaments: their names, joined (at most 60 letters). */
export const variantLabelOf = (changed: Changed, fil: (id: string) => Fil) =>
  changed.map((s) => { const x = fil(s.filamentId); return x ? `${x.material} ${x.color}`.trim() : ''; }).filter(Boolean).join(' + ').slice(0, 60);

/** The piece of the family that already has these filaments (null when none, or nothing changed). */
export function useSameVariant(pieceId: string, changed: Changed, enabled = true) {
  const filKey = filKeyOf(changed);
  const on = enabled && Boolean(pieceId && filKey);
  const q = useQuery({
    queryKey: [...keys.products, 'variant-by-filaments', pieceId, filKey],
    queryFn: async () => (await api.products.variantByFilaments(pieceId, filKey)).data.variant,
    enabled: on,
  });
  return { filKey, variant: on ? q.data ?? null : null, checking: on && q.isLoading };
}

/** «Ya tienes la variante «PETG Blanco».» with «Usarla». */
export function HasVariant({ label, onUse }: { label: string; onUse: () => void }) {
  return (
    <p className="note" data-testid="has-variant">
      {t('screens.filSwap.hasVariant', { label })}{' '}
      <button type="button" className="link" onClick={onUse}>{es.screens.filSwap.useIt}</button>
    </p>
  );
}
