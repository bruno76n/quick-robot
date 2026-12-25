// Existencias (docs/06 §10, mejoras/ronda-2.md §4): finished pieces by family, as Lista (default) or Fichas, with
// filters by state, search, fewest-free-first order and a drawer per piece with movements (StockDrawer).
import type { CollectionListItem } from '@app/contract';
import { useSearch } from '@tanstack/react-router';
import { Fragment, useDeferredValue, useState, type CSSProperties, type ReactNode } from 'react';
import { PageHead } from '../../components/PageHead';
import { Button } from '../../components/Button';
import { Mascot } from '../../components/Mascot';
import { toast } from '../../components/Toast';
import { es } from '../../i18n/es';
import { fill, formatParam, t, type Params } from '../../i18n/t';
import { centsTotal, money2d } from '../../lib/format';
import { go } from '../../lib/nav';
import { useCollections } from '../../lib/queries';
import { PrintRunDialog } from '../production/PrintRunDialog';
import { PieceThumb } from '../../components/PieceThumb';
import { useStock, type StockFilter, type StockMember, type StockRow, type StockSort, type StockStatus } from './api';
import { AdjustDialog, EnableDialog } from './StockDialogs';
import { StockDrawer, type Dlg } from './StockDrawer';
import { shelfHexes, shelfName } from './shelf';
import './stock.css';

const L = es.screens.stock;
type View = 'fichas' | 'lista';
const VIEW_KEY = 'view.stock';
const FILTERS: { key: StockFilter; count: 'all' | 'few' | 'allReserved' | 'ok' | 'out'; label: string }[] = [
  { key: 'all', count: 'all', label: L.filter.all }, { key: 'few', count: 'few', label: L.filter.few },
  { key: 'all_reserved', count: 'allReserved', label: L.filter.allReserved }, { key: 'ok', count: 'ok', label: L.filter.ok },
  { key: 'out', count: 'out', label: L.filter.out },
];
const FILTER_CLASS: Record<StockFilter, string> = { all: '', few: 'few', all_reserved: '', ok: 'ok', out: 'out' };

/** D-7: `?vista=` wins; otherwise the remembered view of this screen; otherwise Lista. */
function storedView(): View | null {
  try { const v = localStorage.getItem(VIEW_KEY); return v === 'fichas' || v === 'lista' ? v : null; } catch { return null; }
}
function rememberView(v: View) {
  try { localStorage.setItem(VIEW_KEY, v); } catch { /* private window: the URL still carries it */ }
}

/** The summary with some figures in bold, as the mockup shows it. */
function boldSome(key: string, template: string, params: Params, bold: string[]): ReactNode {
  try {
    const marked = template.replace(/\{([A-Za-z0-9_]+)\}/g, (m, n: string) => (bold.includes(n) ? `${bold.indexOf(n)}` : m));
    return fill(marked, params).split(/(\d+)/).map((p, i) => (i % 2 ? <b key={i}>{formatParam(bold[Number(p)]!, params[bold[Number(p)]!])}</b> : <Fragment key={i}>{p}</Fragment>));
  } catch {
    return t(key, params);
  }
}

const Chevron = ({ dir = 'right' }: { dir?: 'right' | 'up' | 'down' }) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={dir === 'right' ? 'm9 6 6 6-6 6' : dir === 'up' ? 'M12 19V5M5 12l7-7 7 7' : 'M12 5v14M5 12l7 7 7-7'} />
  </svg>
);
const Thumb = ({ p }: { p: { photoUrl: string | null; hexes: string[]; productId: string } }) => (
  <span className="sk-thumb"><PieceThumb photoUrl={p.photoUrl} hexes={p.hexes} size={44} /></span>
);
const Dot = ({ hex }: { hex: string | undefined }) => <span className="sk-dot" style={hex ? ({ '--c': hex } as CSSProperties) : undefined} />;
const StatePill = ({ status }: { status: StockStatus }) => <span className={`pill ${STATE_PILL[status]}`}>{es.status.stock[status]}</span>;
const STATE_PILL: Record<StockStatus, string> = { out: 'bad', all_reserved: 'info', few: 'warn', ok: 'good' };
const memberName = (m: StockMember) => (m.isOriginal ? m.name : m.label ?? m.displayName);
/** The piece whose drawer a card opens: the original if it carries stock, else the first member. */
const drawerIdOf = (r: StockRow) => r.members[0]?.productId ?? r.productId;
type Open = (id: string, fil?: string) => void;
interface Sel { p: string | null; fil: string }

/**
 * Ronda 12 §2: «Costo promedio $6.38 c/u · valor $134.00» under a piece whose pieces in Existencias are worth other than the piece's cost
 * (they entered with their real cost); the others cost the same and keep the row as it was.
 */
function AvgLine({ x }: { x: { avgCostCents?: number | undefined; valueCents?: number | undefined; costCents: number } }) {
  if (x.avgCostCents === undefined || x.avgCostCents === x.costCents) return null;
  return <small data-testid="stock-avg">{t('screens.stock.avgLine', { cost: money2d(x.avgCostCents / 100), value: money2d((x.valueCents ?? 0) / 100) })}</small>;
}

export function StockPage() {
  const search = useSearch({ strict: false }) as { p?: string; fil?: string; vista?: string };
  const [stored, setStored] = useState<View | null>(storedView);
  const view: View = search.vista === 'fichas' || search.vista === 'lista' ? search.vista : stored ?? 'lista';
  const [status, setStatus] = useState<StockFilter>('all');
  const [sort, setSort] = useState<StockSort>('free_asc');
  const [q, setQ] = useState('');
  const needle = useDeferredValue(q.trim());
  const [dlg, setDlg] = useState<Dlg>(null);
  const query = useStock({ q: needle, status, sort });
  const first = query.data?.pages[0];
  const rows = query.data?.pages.flatMap((pg) => pg.items) ?? [];

  const href = (p: string | null, vista: View | undefined, fil = '') => {
    const s = new URLSearchParams();
    if (vista) s.set('vista', vista);
    if (p) s.set('p', p);
    if (p && fil) s.set('fil', fil);
    return `/existencias${s.size ? `?${s}` : ''}`;
  };
  const urlView = search.vista === 'fichas' || search.vista === 'lista' ? search.vista : undefined;
  const select = (id: string | null, fil = '') => go(href(id, urlView, fil), true);
  const setView = (v: View) => { rememberView(v); setStored(v); go(href(search.p ?? null, v, search.fil), true); };
  const sel: Sel = { p: search.p ?? null, fil: search.fil ?? '' };
  const enable = () => { if (first && !first.untracked.length) toast(es.toast['stock.allTracked']); else setDlg({ kind: 'enable' }); };
  const T = first?.totals;
  const anyStock = Boolean(first && (first.counts.all > 0 || needle));
  // Sets that can be put together from what is in stock (mockup "Sets"): only on the whole list, not while filtering.
  const collections = useCollections().data?.items ?? [];
  const sets = status === 'all' && !needle && collections.length ? <SetsBlock items={collections} /> : null;
  const hexesOf = (id: string | null) => {
    for (const r of rows) { if (r.productId === id) return r.hexes; const m = r.members.find((x) => x.productId === id); if (m) return m.hexes; }
    return [];
  };

  return (
    <>
      <PageHead
        title={L.title}
        sub={T && T.pieces ? boldSome('screens.stock.summary', L.summary, { units: T.units, pieces: T.pieces, free: T.free, reserved: T.reserved }, ['units', 'free', 'reserved']) : L.subEmpty}
        actions={<><Button onClick={enable}>{L.enableOther}</Button><Button variant="primary" icon="plus" onClick={() => setDlg({ kind: 'print' })}>{L.register}</Button></>}
      />
      {first && !anyStock ? (
        <div className="empty-card"><Mascot size={64} /><p>{L.empty}</p><Button variant="primary" icon="plus" onClick={() => setDlg({ kind: 'print' })}>{L.register}</Button> <Button onClick={enable}>{L.enableOne}</Button></div>
      ) : (
        <>
          <div className="sk-tools">
            <div className="sk-filters" role="group" aria-label={L.filter.aria}>
              {FILTERS.map((f) => (
                <button key={f.key} type="button" className={`sk-f ${FILTER_CLASS[f.key]}${status === f.key ? ' on' : ''}`} aria-pressed={status === f.key} onClick={() => setStatus(f.key)}>
                  {f.label} <span>{first?.counts[f.count] ?? 0}</span>
                </button>
              ))}
            </div>
            <div className="tb-r">
              <label className="search"><span className="sr">{es.common.search}</span><input type="search" placeholder={L.search} value={q} onChange={(e) => setQ(e.target.value)} /></label>
              <div className="seg2" role="group" aria-label={L.view.aria}>
                {(['fichas', 'lista'] as const).map((k) => <button key={k} type="button" className={view === k ? 'on' : ''} aria-pressed={view === k} onClick={() => setView(k)}>{k === 'fichas' ? L.view.cards : L.view.list}</button>)}
              </div>
            </div>
          </div>
          {view === 'lista'
            ? <StockList rows={rows} sel={sel} needle={needle} sort={sort} onSort={() => setSort(sort === 'free_asc' ? 'free_desc' : 'free_asc')} onOpen={select} foot={sets} />
            : <><StockCards rows={rows} sel={sel} onOpen={select} />{sets ? <div className="panel sk-sets-p">{sets}</div> : null}</>}
          {query.data && !rows.length ? <p className="muted">{L.noMatch}</p> : null}
          {query.hasNextPage ? <div className="sk-more"><Button onClick={() => void query.fetchNextPage()} disabled={query.isFetchingNextPage}>{L.more}</Button></div> : null}
        </>
      )}
      <StockDrawer id={search.p ?? null} fil={sel.fil} hexes={hexesOf(search.p ?? null)} onClose={() => select(null)} open={setDlg} />
      {dlg?.kind === 'print' ? <PrintRunDialog productId={dlg.productId} onClose={() => setDlg(null)} /> : null}
      {dlg?.kind === 'adjust' ? <AdjustDialog detail={dlg.detail} onClose={() => setDlg(null)} /> : null}
      {dlg?.kind === 'enable' && first ? <EnableDialog candidates={first.untracked} onClose={() => setDlg(null)} onDone={(id) => { setDlg(null); select(id); }} /> : null}
    </>
  );
}

/** Lista (ronda-3 existencias.html): Producto · Existencia · Apartadas · Disponibles · Precio de lista · Estado; a family row unfolds its members; Sets at the foot. */
function StockList({ rows, sel, needle, sort, onSort, onOpen, foot }: {
  rows: StockRow[]; sel: Sel; needle: string; sort: StockSort; onSort: () => void; onOpen: Open; foot: ReactNode;
}) {
  const selected = sel.p;
  const [toggled, setToggled] = useState<ReadonlySet<string>>(new Set());
  const flip = (id: string) => setToggled((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const lower = needle.toLocaleLowerCase('es');
  return (
    <div className="sk-table" data-testid="stock-list">
      <div className="sk-head" role="presentation">
        <span>{L.col.piece}</span><span className="r">{L.col.total}</span><span className="r">{L.col.reserved}</span>
        <span className="r"><button type="button" className="sk-sort" onClick={onSort} aria-label={sort === 'free_asc' ? L.sortFewFirst : L.sortMostFirst}>{L.col.free} <Chevron dir={sort === 'free_asc' ? 'up' : 'down'} /></button></span>
        <span className="r">{L.col.listPrice}</span><span className="r">{L.col.state}</span><span />
      </div>
      {rows.map((r) => {
        // A piece in more than one filament (ronda 10 §2.5) unfolds like a family: one row per filament.
        const shelved = !r.members.length && Boolean(r.shelves);
        const family = r.members.length > 0 || shelved;
        // A search that only matches a variant, or a selected member or filament, shows the family open.
        const auto = family && ((lower !== '' && !r.name.toLocaleLowerCase('es').includes(lower)) || r.members.some((m) => m.productId === selected) || (shelved && r.productId === selected));
        const open = family && toggled.has(r.productId) !== auto;
        const sub = [r.printerName, r.members.length ? t('screens.stock.variantsSub', { count: r.members.length }) : shelved ? t('screens.stock.filamentsSub', { count: r.shelves!.length }) : null,
          // Ronda 11 §2: a product that is an option of other pieces says so.
          r.optionIn?.length ? t('screens.stock.optionIn', { names: r.optionIn.join(', ') }) : null].filter(Boolean).join(' · ');
        return (
          <div key={r.productId} className="sk-item" data-testid="stock-row" data-family={family ? 'true' : undefined}>
            <div className={`sk-row sk ${r.status} click${!family && selected === r.productId ? ' sel' : ''}`} onClick={() => (family ? flip(r.productId) : onOpen(r.productId))}>
              <div className="sk-cell-piece">
                {family
                  ? <button type="button" className="sk-chev" aria-expanded={open} aria-label={shelved ? (open ? L.hideFilaments : L.showFilaments) : open ? L.hideVariants : L.showVariants} onClick={(e) => { e.stopPropagation(); flip(r.productId); }}><Chevron /></button>
                  : <span className="sk-gap" />}
                <Thumb p={r} />
                <div className="sk-name"><b>{r.name}</b>{sub ? <small>{sub}</small> : null}{family ? null : <AvgLine x={r} />}</div>
              </div>
              <Cells x={r} />
              <span className="sk-act">{family ? null : <>{r.free > 0 ? <SellBtn id={r.productId} name={r.name} /> : null}<OpenBtn name={r.name} onClick={() => onOpen(r.productId)} /></>}</span>
            </div>
            {open ? (
              <div className="sk-members">
                {shelved ? <ShelfRows p={r} sel={sel} onOpen={onOpen} /> : null}
                {r.members.map((m) => (
                  <Fragment key={m.productId}>
                    {/* A member in more than one filament is the head of its filaments (its numbers are their sum). */}
                    <div className={`sk-row sk ${m.status}${m.shelves ? '' : ' click'}${!m.shelves && selected === m.productId ? ' sel' : ''}`} data-testid="stock-member" onClick={m.shelves ? undefined : () => onOpen(m.productId)}>
                      <div className="sk-cell-piece">
                        <Dot hex={m.hexes[0]} />
                        <div className="sk-name"><b>{memberName(m)}</b>{m.isOriginal ? <> <span className="sk-orig">{L.original}</span></> : null}{m.shelves ? <small>{t('screens.stock.filamentsSub', { count: m.shelves.length })}</small> : <AvgLine x={m} />}</div>
                      </div>
                      <Cells x={m} />
                      <span className="sk-act">{m.shelves ? null : <>{m.free > 0 ? <SellBtn id={m.productId} name={m.displayName} /> : null}<OpenBtn name={m.displayName} onClick={() => onOpen(m.productId)} /></>}</span>
                    </div>
                    {m.shelves ? <ShelfRows p={m} sel={sel} onOpen={onOpen} nested /> : null}
                  </Fragment>
                ))}
              </div>
            ) : null}
          </div>
        );
      })}
      {foot}
    </div>
  );
}

/** Ronda 10 §2.5: one row per filament of a piece, with its swatches, «el de la pieza» on its own, its numbers and its drawer. */
function ShelfRows({ p, sel, onOpen, nested }: { p: StockRow | StockMember; sel: Sel; onOpen: Open; nested?: boolean }) {
  return (
    <>
      {(p.shelves ?? []).map((sh) => {
        const name = `${p.displayName} · ${shelfName(sh)}`;
        return (
          <div key={sh.filKey} className={`sk-row sk ${sh.status} click${nested ? ' sk-shelf' : ''}${sel.p === p.productId && sel.fil === sh.filKey ? ' sel' : ''}`} data-testid="stock-shelf" data-fil={sh.filKey}
            onClick={() => onOpen(p.productId, sh.filKey)}>
            <div className="sk-cell-piece">
              <span className="sk-dots">{shelfHexes(p.hexes, sh.filaments).map((h, i) => <Dot key={i} hex={h} />)}</span>
              <div className="sk-name"><b>{shelfName(sh)}</b></div>
            </div>
            <Cells x={{ ...sh, listCents: p.listCents }} />
            <span className="sk-act">{sh.free > 0 ? <SellBtn id={p.productId} fil={sh.filKey} name={name} /> : null}<OpenBtn name={name} onClick={() => onOpen(p.productId, sh.filKey)} /></span>
          </div>
        );
      })}
    </>
  );
}

function Cells({ x }: { x: { physical: number; reserved: number; free: number; listCents: number; status: StockStatus } }) {
  return (
    <>
      <span className="r sk-num tot"><span className="sk-lbl">{L.col.total}</span><span data-testid="stock-total">{x.physical}</span></span>
      <span className="r sk-num res"><span className="sk-lbl">{L.col.reserved}</span>{x.reserved}</span>
      <span className="r"><span className="sk-lbl">{L.col.free}</span><span className="sk-free" data-testid="stock-free">{x.free}</span></span>
      <span className="r sk-num price"><span className="sk-lbl">{L.col.listPrice}</span>{centsTotal(x.listCents)}</span>
      <span className="sk-state"><StatePill status={x.status} /></span>
    </>
  );
}

const OpenBtn = ({ name, onClick }: { name: string; onClick: () => void }) => (
  <button type="button" className="sk-open" aria-label={t('screens.stock.open', { name })} onClick={(e) => { e.stopPropagation(); onClick(); }}><Chevron /></button>
);

/** "Vender" on the row of a piece with free units (ronda-2 §12, D4): the same sale the drawer opens. */
const SellBtn = ({ id, fil, name }: { id: string; fil?: string; name: string }) => (
  <Button size="sm" className="sk-sell" aria-label={t('screens.stock.sellOne', { name })} onClick={(e) => { e.stopPropagation(); go(`/armar?modo=venta&pieza=${id}${fil ? `&fil=${fil}` : ''}`); }}>{L.sell}</Button>
);

/** Fichas: one card per family; a big free number, a thin bar of free against reserved, and free per variant. */
function StockCards({ rows, sel, onOpen }: { rows: StockRow[]; sel: Sel; onOpen: Open }) {
  const selected = sel.p;
  return (
    <div className="sk-grid">
      {rows.map((r) => {
        const target = drawerIdOf(r);
        const isSel = selected === target || (!r.members.length && selected === r.productId);
        return (
          <article key={r.productId} className={`sk-card sk ${r.status}${isSel ? ' sel' : ''}`} tabIndex={0} data-testid="stock-card"
            aria-label={r.name} onClick={() => onOpen(target)} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onOpen(target); }}>
            <div className="sk-card-h">
              <Thumb p={r} />
              <div className="sk-name"><b>{r.name}</b>{r.printerName ? <small>{r.printerName}</small> : null}{r.members.length || r.shelves ? null : <AvgLine x={r} />}</div>
              <StatePill status={r.status} />
            </div>
            <div className="sk-big">
              <span><span className="sk-free" data-testid="stock-free">{r.free}</span>{t('screens.stock.card.free', { count: r.free })}</span>
              <small data-testid="stock-total">{t('screens.stock.card.ofTotal', { total: r.physical })}</small>
            </div>
            <div className="sk-bar" role="img" aria-label={t('screens.stock.card.bar', { free: r.free, reserved: r.reserved })}>
              {r.free > 0 ? <span className="f" style={{ flex: `${r.free} 1 0%` }} /> : null}
              {r.reserved > 0 ? <span className="a" style={{ flex: `${r.reserved} 1 0%` }} /> : null}
            </div>
            <div className="sk-foot"><span>{t('screens.stock.card.reserved', { count: r.reserved })}</span><span className="sk-foot-r">{!r.members.length && r.free > 0 ? <SellBtn id={r.productId} name={r.name} /> : null}<b>{centsTotal(r.listCents)}</b></span></div>
            {!r.members.length && r.shelves ? (
              <div className="sk-vars">
                <div>{t('screens.stock.filamentsSub', { count: r.shelves.length })}</div>
                {r.shelves.map((sh) => (
                  <button key={sh.filKey} type="button" className={`sk-var sk ${sh.status}${selected === r.productId && sel.fil === sh.filKey ? ' sel' : ''}`} data-testid="stock-shelf"
                    aria-label={t('screens.stock.open', { name: `${r.name} · ${shelfName(sh)}` })} onClick={(e) => { e.stopPropagation(); onOpen(r.productId, sh.filKey); }}>
                    <span className="sk-dots">{shelfHexes(r.hexes, sh.filaments).map((h, i) => <Dot key={i} hex={h} />)}</span><span>{shelfName(sh)}</span><span className="sk-free">{sh.free}</span>
                  </button>
                ))}
              </div>
            ) : null}
            {r.members.length ? (
              <div className="sk-vars">
                <div>{t('screens.stock.card.variantsFree', { count: r.members.length })}</div>
                {r.members.flatMap((m) => (m.shelves ?? [null]).map((sh) => (
                  <button key={`${m.productId}/${sh?.filKey ?? ''}`} type="button" className={`sk-var sk ${sh?.status ?? m.status}${selected === m.productId && (!sh || sel.fil === sh.filKey) ? ' sel' : ''}`} data-testid={sh ? 'stock-shelf' : 'stock-variant'}
                    aria-label={t('screens.stock.open', { name: sh ? `${m.displayName} · ${shelfName(sh)}` : m.displayName })} onClick={(e) => { e.stopPropagation(); onOpen(m.productId, sh?.filKey); }}>
                    {sh ? <span className="sk-dots">{shelfHexes(m.hexes, sh.filaments).map((h, i) => <Dot key={i} hex={h} />)}</span> : <Dot hex={m.hexes[0]} />}
                    <span>{m.isOriginal ? L.original : memberName(m)}{sh ? ` · ${shelfName(sh)}` : ''}</span><span className="sk-free">{sh?.free ?? m.free}</span>
                  </button>
                )))}
              </div>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}

/** Sets (collections) and how many can be put together with the pieces in stock (buildableSets). */
function SetsBlock({ items }: { items: CollectionListItem[] }) {
  return (
    <section className="sk-sets" aria-label={L.sets}>
      <h2>{L.sets}</h2>
      {items.map((c) => (
        <button key={c.id} type="button" className="sk-set" onClick={() => go(`/productos/coleccion?id=${c.id}`)}>
          <span className="sk-name"><b>{c.name}</b><small>{t('screens.stock.pieces', { count: c.pieces })}</small></span>
          <span className="sk-set-n"><b className={c.buildableSets > 0 ? '' : 'none'}>{c.buildableSets}</b> {t('screens.stock.buildable', { count: c.buildableSets })}</span>
        </button>
      ))}
    </section>
  );
}
