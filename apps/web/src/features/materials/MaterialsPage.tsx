// Materiales (ronda-9 §2.2, reference/ronda-9/materiales*.html): Filamentos · Insumos · Por comprar under one header. The sections are the
// screens of before, unchanged; each draws `head(actions)` where its own header was. The section is in the address (`?tab=`), never stored.
import { useSearch } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { PageHead } from '../../components/PageHead';
import { es } from '../../i18n/es';
import { go } from '../../lib/nav';
import { useSupplies } from '../../lib/queries';
import { useFilaments } from '../filament/api';
import { FilamentList } from '../filament/FilamentList';
import { usePurchases } from '../purchases/api';
import { PurchasesPage } from '../purchases/PurchasesPage';
import { SuppliesPage } from '../supplies/SuppliesPage';
import { isTab, materialsHref, TABS, type MaterialsTab } from '../../lib/materials';
import './materials.css';

const L = es.screens.materials;

export function MaterialsPage() {
  const asked = (useSearch({ strict: false }) as { tab?: string }).tab;
  const tab: MaterialsTab = isTab(asked) ? asked : 'filamentos';
  // The counters of the other sections wait for the one on screen, so opening it costs what it cost before the switch existed.
  const onScreen = [useFilaments(tab === 'filamentos'), useSupplies(tab === 'insumos'), usePurchases(tab === 'comprar')][TABS.indexOf(tab)]!;
  const all = onScreen.isSuccess;
  const filaments = useFilaments(all).data;
  const supplies = useSupplies(all).data;
  const purchases = usePurchases(all).data;
  const counts: Record<MaterialsTab, number | undefined> = { filamentos: filaments?.items.length, insumos: supplies?.items.length, comprar: purchases?.count };
  const head = (actions: ReactNode) => (
    <>
      <PageHead title={L.title} sub={L.sub} actions={actions} />
      <div className="toolbar mat-tb">
        <div className="seg" role="group" aria-label={L.tabsAria}>
          {TABS.map((k) => (
            <button key={k} type="button" className={tab === k ? 'on' : ''} aria-pressed={tab === k} onClick={() => go(materialsHref(k), true)} data-testid={`materials-tab-${k}`}>
              {L.tabs[k]} {counts[k] !== undefined ? <small>{counts[k]}</small> : null}
            </button>
          ))}
        </div>
      </div>
    </>
  );
  return tab === 'insumos' ? <SuppliesPage head={head} /> : tab === 'comprar' ? <PurchasesPage head={head} /> : <FilamentList head={head} />;
}
