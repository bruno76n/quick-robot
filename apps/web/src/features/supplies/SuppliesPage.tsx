// Materiales › Insumos (docs/06 §7): wide list with stock, minimum, supplier and status, filtered by status in the browser;
// drawer with movements; purchase and use dialogs. Ronda 3: table and chips of reference/ronda-3/insumos.html.
import type { RecalcPreview, SupplyDetail, SupplyListItem } from '@app/contract';
import { useQuery } from '@tanstack/react-query';
import { useSearch } from '@tanstack/react-router';
import { go } from '../../lib/nav';
import { materialsHref } from '../../lib/materials';
import type { SectionHead } from '../materials/SectionHead';
import { useState, type CSSProperties } from 'react';
import { Button } from '../../components/Button';
import { Drawer } from '../../components/Drawer';
import { Icon } from '../../components/Icon';
import { Mascot } from '../../components/Mascot';
import { Panel } from '../../components/Panel';
import { Pill, type Tone } from '../../components/Pill';
import { Table, Td, Th } from '../../components/Table';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { api } from '../../lib/api';
import { date, listOf, money, number1 } from '../../lib/format';
import { keys, useSupplies } from '../../lib/queries';
import { useRecalcPreview } from '../corrections/api';
import { recalcOrderCount } from '../corrections/helpers';
import { CorrectionsDialog } from '../corrections/CorrectionsList';
import { CuadrarFlowDialog, type CuadrarDialogFlow } from '../corrections/CuadrarFlows';
import { CuadrarMenu, type CuadrarFlow } from '../corrections/CuadrarMenu';
import { SplitDialog } from '../corrections/SplitDialog';
import { AdjustDialog, PurchaseDialog, SupplyDialog, UseDialog } from './SupplyDialogs';
import '../filament/filament.css';
import './supplies.css';

const L = es.screens.supplies;
export const SUPPLY_TONE: Record<SupplyListItem['status'], Tone> = { out: 'bad', low: 'warn', ok: 'good' };
export const SupplyIcon = ({ size = 20 }: { size?: number }) => <span className="ins-ic" style={{ '--s': `${size}px` } as CSSProperties}><Icon name="nut" size={Math.round(size * 0.6)} /></span>;
type Filter = 'all' | SupplyListItem['usedIn'] | SupplyListItem['status'];
const FILTERS: Filter[] = ['all', 'piece', 'order', 'ok', 'low', 'out'];
const matches = (i: SupplyListItem, k: Filter) => k === 'all' || i.usedIn === k || i.status === k;
const filterLabel = (k: Filter) => (k === 'all' ? L.all : k === 'piece' ? L.usedInPiece : k === 'order' ? L.usedInOrder : es.status.supply[k]);
type Dlg = { kind: 'new' } | { kind: 'cuadrar'; flow: CuadrarDialogFlow } | { kind: 'split'; id: string } | { kind: 'edit' | 'purchase' | 'use' | 'adjust'; supply: SupplyDetail } | null;

export function SuppliesPage({ head }: { head: SectionHead }) {
  const { data } = useSupplies();
  const search = useSearch({ strict: false }) as { i?: string; compra?: string; cuadrar?: string };
  const [filter, setFilter] = useState<Filter>('all');
  const [dlg, setDlg] = useState<Dlg>(null);
  const [recalced, setRecalced] = useState(false);
  const recalc = useRecalcPreview('', Boolean(data?.items.length)).data;
  const select = (id: string | null) => go(materialsHref('insumos', id ? { i: id } : {}), true);
  // «Historial de correcciones» is the address `?cuadrar=historial` (the old Ajustes › Correcciones lands here): open on arrival, closed by dropping it.
  const history = (on: boolean) => go(materialsHref('insumos', { ...(search.i ? { i: search.i } : {}), ...(on ? { cuadrar: 'historial' } : {}) }), true);
  const cuadrar = (flow: CuadrarFlow) => (flow === 'history' ? history(true) : setDlg({ kind: 'cuadrar', flow }));
  // `?cuadrar=recalcular` (the attention of Inicio): «Recalcular lo gastado» opens on arrival; closing it drops the parameter.
  const recalcOnArrival = search.cuadrar === 'recalcular' && !dlg;
  const closeRecalc = () => { setDlg(null); go(materialsHref('insumos', search.i ? { i: search.i } : {}), true); };
  // `?i=<id>&compra=1` ("Registrar compra" of a line in Compras): the purchase opens over its drawer (ronda-2 §12, D9).
  const buying = search.compra === '1' && search.i ? search.i : null;
  const { data: toBuy } = useQuery({ queryKey: [...keys.supplies, 'detail', buying], queryFn: async () => (await api.supplies.get(buying!)).data, enabled: Boolean(buying) });
  const items = data?.items ?? [];
  const shown = items.filter((i) => matches(i, filter));
  const unitOf = (i: SupplyListItem) => i.unit || L.pza;
  return (
    <>
      {head(<>{items.length ? <CuadrarMenu mismatches={recalc?.supplies.length ?? 0} onPick={cuadrar} /> : null}<Button variant="primary" icon="plus" onClick={() => setDlg({ kind: 'new' })}>{L.newSupply}</Button></>)}
      {items.length ? (
        <div className="tags ins-f" role="group" aria-label={L.filterAria}>
          {FILTERS.map((k) => (
            <button key={k} type="button" className={`tag${filter === k ? ' on' : ''}`} aria-pressed={filter === k} onClick={() => setFilter(k)}>
              {filterLabel(k)}<span className="num">{items.filter((i) => matches(i, k)).length}</span>
            </button>
          ))}
        </div>
      ) : null}
      {data && !items.length ? <div className="empty-card"><Mascot size={64} /><p>{L.empty}</p><Button variant="primary" icon="plus" onClick={() => setDlg({ kind: 'new' })}>{L.emptyButton}</Button></div> : null}
      {items.length ? (
        <Panel flush className="ins-p">
          <Table fit className="ins-t" head={<><Th>{L.colSupply}</Th><Th hideSm>{L.colUsedIn}</Th><Th r>{L.colStock}</Th><Th r hideSm>{L.colMinimum}</Th><Th r hideSm>{L.colCost}</Th><Th className="ins-s">{L.colStatus}</Th></>}>
            {shown.map((i) => (
              <tr key={i.id} className={`click${search.i === i.id ? ' sel' : ''}`} tabIndex={0} onClick={() => select(i.id)} onKeyDown={(e) => { if (e.key === 'Enter') select(i.id); }} data-testid="supply-card">
                <Td><b className="ins-n">{i.name}</b><span className="meta">{i.supplier?.name ?? L.noSupplier}</span></Td>
                <Td hideSm><span className={`use${i.usedIn === 'order' ? ' o' : ''}`}>{i.usedIn === 'order' ? L.usedInOrder : L.usedInPiece}</span></Td>
                <Td r className="num nw">{number1(i.stock)} {unitOf(i)}</Td>
                <Td r hideSm className="num nw">{number1(i.minimum)} {unitOf(i)}</Td>
                <Td r hideSm className="num">{money(i.costCents / 100)}</Td>
                <Td className="ins-s"><Pill tone={SUPPLY_TONE[i.status]}>{es.status.supply[i.status]}</Pill></Td>
              </tr>
            ))}
            {!shown.length ? <tr><td colSpan={6} className="empty-td">{L.noMatch}</td></tr> : null}
          </Table>
        </Panel>
      ) : null}
      {recalc?.supplies.length ? <RecalcNotice supplies={recalc.supplies} onOpen={() => setDlg({ kind: 'cuadrar', flow: 'recalc' })} /> : recalced && items.length ? (
        <p className="msg ok rc-done" data-testid="recalc-done-note"><span><b>{es.screens.corrections.recalc.doneTitle}</b> {es.screens.corrections.recalc.doneNotice}{' '}
          <button type="button" className="lnk" onClick={() => history(true)}>{es.screens.corrections.recalc.seeCorrection}</button></span>
          <button type="button" className="link" onClick={() => setRecalced(false)}>{es.screens.corrections.recalc.dismiss}</button></p>
      ) : null}
      {items.length ? <p className="hint ins-foot">{L.footNote}</p> : null}
      {items.length ? <p className="hint ins-foot">{es.screens.corrections.split.help}</p> : null}
      <SupplyDrawer id={search.i ?? null} onClose={() => select(null)} open={(kind, supply) => setDlg({ kind, supply })} split={(sid) => setDlg({ kind: 'split', id: sid })} />
      {dlg?.kind === 'new' || dlg?.kind === 'edit' ? <SupplyDialog supply={dlg.kind === 'edit' ? dlg.supply : null} onClose={() => setDlg(null)} onSaved={(id) => { setDlg(null); select(id); }} onDeleted={() => { setDlg(null); select(null); }} /> : null}
      {dlg?.kind === 'split' ? <SplitDialog supplyId={dlg.id} onClose={() => setDlg(null)} /> : null}
      {dlg?.kind === 'cuadrar' ? <CuadrarFlowDialog flow={dlg.flow} supplyId={search.i ?? null} onClose={() => setDlg(null)} onRecalcApplied={() => { setDlg(null); setRecalced(true); }} /> : null}
      {search.cuadrar === 'historial' ? <CorrectionsDialog onClose={() => history(false)} /> : null}
      {recalcOnArrival ? <CuadrarFlowDialog flow="recalc" supplyId={null} onClose={closeRecalc} onRecalcApplied={() => { closeRecalc(); setRecalced(true); }} /> : null}
      {dlg?.kind === 'purchase' ? <PurchaseDialog supply={dlg.supply} onClose={() => setDlg(null)} /> : null}
      {buying && toBuy && !dlg ? <PurchaseDialog key={buying} supply={toBuy} onClose={() => select(buying)} /> : null}
      {dlg?.kind === 'adjust' ? <AdjustDialog supply={dlg.supply} onClose={() => setDlg(null)} /> : null}
      {dlg?.kind === 'use' ? <UseDialog supply={dlg.supply} onClose={() => setDlg(null)} /> : null}
    </>
  );
}

function SupplyDrawer({ id, onClose, open, split }: { id: string | null; onClose: () => void; open: (kind: 'edit' | 'purchase' | 'use' | 'adjust', s: SupplyDetail) => void; split: (id: string) => void }) {
  const { data: s } = useQuery({ queryKey: [...keys.supplies, 'detail', id], queryFn: async () => (await api.supplies.get(id!)).data, enabled: Boolean(id) });
  const unit = s?.unit || L.pza;
  return (
    <Drawer open={Boolean(id)} kind={L.drawerKind} onClose={onClose}>
      {s ? (
        <div className="fdr">
          <div className="fdr-h">
            <SupplyIcon size={32} />
            <div><h2>{s.name}</h2><small className="meta">{t('screens.supplies.perUnit', { cost: money(s.costCents / 100), unit })}{s.note ? ` · ${s.note}` : ''}</small></div>
            <Pill tone={SUPPLY_TONE[s.status]}>{es.status.supply[s.status]}</Pill>
          </div>
          <dl className="mini-kv">
            <div><dt>{L.available}</dt><dd className="num">{number1(s.stock)} {unit}</dd></div>
            <div><dt>{L.warnWhen}</dt><dd className="num">{number1(s.minimum)} {unit}</dd></div>
            <div><dt>{L.value}</dt><dd className="num">{money((Math.max(0, s.stock) * s.costCents) / 100)}</dd></div>
            <div><dt>{L.colUsedIn}</dt><dd>{s.usedIn === 'order' ? L.usedInOrder : L.usedInPiece}</dd></div>
            {s.usedIn === 'piece' ? <div><dt>{L.usedIn}</dt><dd className="num">{t('screens.supplies.pieces', { count: s.products.length })}</dd></div> : null}
          </dl>
          <div className="fdr-a top btnrow">
            <Button variant="primary" onClick={() => open('purchase', s)}>{L.recordPurchase}</Button>
            <Button onClick={() => open('use', s)}>{L.useOrAdjust}</Button>
            <Button onClick={() => open('adjust', s)}>{L.adjust}</Button>
            {s.usedIn === 'piece' ? <Button onClick={() => split(s.id)} data-testid="split-supply">{es.screens.corrections.split.button}</Button> : null}
            <Button variant="ghost" onClick={() => open('edit', s)}>{es.common.edit}</Button>
          </div>
          {s.usedIn === 'order' ? <p className="meta">{L.noOrdersUse}</p> : <h3 className="lbl">{L.piecesWithIt}</h3>}
          {s.usedIn === 'order' ? null : s.products.length ? (
            <ul className="mv ins-pc">{s.products.map((p) => <li key={p.id}><span>{p.name}</span><span className="meta">{t('screens.supplies.perPiece', { qty: number1(p.qty), unit })}</span></li>)}</ul>
          ) : <p className="meta">{L.noPieces}</p>}
          <h3 className="lbl">{L.movements}</h3>
          {s.movements.length ? (
            <>
              <ul className="mv" aria-label={L.movements}>
                {s.movements.slice(0, 14).map((m) => (
                  <li key={m.id}>
                    <span className="num">{date(m.on)}</span>
                    <span><b>{es.status.supplyMovement[m.kind]}</b><span className="meta">{m.reason ? `${L.reasons[m.reason]}${m.note ? ` · ${m.note}` : ''}` : m.note || es.status.supplyMovementNote[m.kind]}</span></span>
                    <b className={`num${m.qty >= 0 ? ' pos' : ''}`}>{m.qty > 0 ? '+' : ''}{number1(m.qty)}</b>
                  </li>
                ))}
              </ul>
              <p className="hint">{L.movementsHint}</p>
            </>
          ) : <p className="meta">{L.noMovements}</p>}
        </div>
      ) : <div className="skel" />}
    </Drawer>
  );
}

/** «No cuadran con los pedidos ya hechos»: from the same preview the dialog uses. */
function RecalcNotice({ supplies, onOpen }: { supplies: RecalcPreview['supplies']; onOpen: () => void }) {
  const mixed = supplies.some((s) => s.rows.some((r) => r.lessThanTaken));
  const params = { n: supplies.length, count: recalcOrderCount(supplies) };
  const R = es.screens.corrections.recalc;
  return (
    <p className="msg warn rc-notice" data-testid="recalc-notice"><span><b>{listOf(supplies.map((s) => s.name))}</b> {t(mixed ? 'screens.corrections.recalc.noticeMixed' : 'screens.corrections.recalc.noticeMore', params)}{' '}
      <button type="button" className="lnk" onClick={onOpen}>{R.link}</button> {t('screens.corrections.recalc.noticeEnd', params)}</span></p>
  );
}
