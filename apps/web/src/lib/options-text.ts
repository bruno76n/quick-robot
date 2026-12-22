// The options chosen for an item, as text (ronda 10 §3.2: «Correa: Negra»; ronda 11 §3: a group of several picks lists them with their
// count, «Teclas: 2 Letra negra, 1 Letra amarilla»). Used under the item in sales and orders and in the documents for customers.
import { t } from '../i18n/t';

export const optionsText = (options: readonly { group: string; name: string; count?: number }[]) => {
  const byGroup = new Map<string, { name: string; count: number }[]>();
  for (const o of options) byGroup.set(o.group, [...(byGroup.get(o.group) ?? []), { name: o.name, count: o.count ?? 1 }]);
  return [...byGroup].map(([group, os]) => t('screens.saleOptions.chosen', {
    group, name: os.length === 1 && os[0]!.count === 1 ? os[0]!.name : os.map((o) => t('screens.saleOptions.pickCount', { count: o.count, name: o.name })).join(', '),
  })).join(' · ');
};
