// Right side of the calculator (ronda-3 pieza.html): cost breakdown with bar and %, the price block (method, list
// price, profit, margin, times the cost, status against the minimum price), price shortcuts, profit by channel,
// by quantity and on another printer.
import type { ChannelView, RealCostView } from '@app/contract';
import { floorPrice, groupRange, nicePrice, optionRange, profitAt, suggestedPrice } from '@app/core';
import type { ReactNode } from 'react';
import { Icon } from '../../components/Icon';
import { Meter } from '../../components/Meter';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { date, grams, hours as fmtHours, minutesText, money, money2d, moneyTotal, number1, pct } from '../../lib/format';
import { costSourceLong } from '../filament/spools';
import { draftGroups, draftHours, draftPrep, groupWithArticle, isTechnical, optionEnds, marginOf, num, pieceReference, previewCost, priceOf, type Catalog, type Draft } from './costing';

const L = es.screens.calculator;

/**
 * - method: the Por valor | Por fórmula switch (owned by the form), full width above the breakdown and the price block.
 * - price: the list price field and the margin (owned by the form), shown in the price block.
 * - channels: the business's sales channels; profit per channel is core's profitAt at the list price.
 * - real: what the saved piece's printed pieces really cost (ronda 12 §3); profit, margin, times and the floor warning use the reference cost.
 */
export function PieceResult({ d, c, parent, channels, real, method, price, onPrice, onFormula }: { d: Draft; c: Catalog; parent: Draft | null; channels: ChannelView[]; real?: RealCostView | undefined; method: ReactNode; price: ReactNode; onPrice: (v: number) => void; onFormula: () => void }) {
  const k = previewCost(d, c);
  const pr = priceOf(d, c, k.total);
  const tot = k.total;
  // Ronda 12 §3: the first of Existencias' average, the last plate and one alone (the breakdown, the shortcuts and the quantities stay one alone).
  const { cost: ref, real: useReal, floor: refFloor } = pieceReference(real, tot, c.settings.minMarginPct);
  const gain = pr - ref;
  const rows: [string, number][] = [[L.material, k.M], [L.machine, k.Q], [L.failures, k.F], [L.power, k.L], [L.extras, k.E]];
  rows.sort((a, b) => b[1] - a[1]);
  const loss = pr < ref;
  const floor = floorPrice(tot, c.settings.minMarginPct);
  const status: ['info' | 'bad' | 'warn' | 'good', string] = pr <= 0 ? ['info', L.needPrice]
    : loss ? ['bad', t('screens.calculator.loss', { amount: money(ref - pr) })]
    : pr < refFloor ? ['warn', t('screens.calculator.belowFloor', { floor: moneyTotal(refFloor) })]
    : ['good', t(useReal ? 'screens.calculator.aboveFloorReal' : 'screens.calculator.aboveFloor', { floor: money(refFloor), minPct: c.settings.minMarginPct })];
  const mg = Math.min(95, marginOf(d, c));
  // With a real cost the status uses its floor; this shortcut stays at one alone's (suggesting from the real cost is another ronda).
  const refs: [string, number, string][] = [[useReal ? L.floorSingle : L.floor, Math.ceil(floor), t('screens.calculator.costPlus', { pct: c.settings.minMarginPct })], [L.formula, Math.ceil(suggestedPrice(tot, mg)), t('screens.calculator.marginOf', { pct: mg })], ['×3', nicePrice(tot * 3), ''], ['×5', nicePrice(tot * 5), ''], ['×10', nicePrice(tot * 10), '']];
  // Ronda 10 §3.1: the cost stays without options; below it, what they add, and profit, margin and times as a range.
  const groups = draftGroups(d, c);
  const ends = pr > 0 ? optionEnds(groups, pr, ref) : null;
  // The group the profit depends on (ronda 11: the one whose choice changes it, «según el llavero»), else «las opciones».
  const varying = groups.filter((g) => { const r = groupRange(g); return Math.abs(r.maxGain - r.minGain) >= 0.005; });
  const ofGroup = varying.length === 1 ? groupWithArticle(varying[0]!.name) : groups.length === 1 ? groupWithArticle(groups[0]!.name) : L.theOptions;
  const range = groups.length ? optionRange(groups) : null;
  const dear = groups.flatMap((g) => g.options.map((o) => ({ g, o }))).sort((a, b) => b.o.priceDelta - a.o.priceDelta)[0];
  // Ronda 11: one optional choice (the muñeco's base) says its cost and price; several groups or picks, what each one adds.
  const lone = groups.length === 1 && !groups[0]!.required && groups[0]!.options.length === 1 && (groups[0]!.pickCount ?? 1) === 1 ? groups[0]!.options[0]! : null;
  const parts = groups.length > 1 || groups.some((g) => (g.pickCount ?? 1) > 1);
  const rangeText = !range ? '' : lone ? t('screens.calculator.optionOne', { option: lone.name, cost: money2d(tot + lone.cost), price: money2d(pr + lone.priceDelta) })
    : parts ? t('screens.calculator.optionsMoreParts', { parts: joinParts(groups.map((g) => {
      const r = groupRange(g);
      const n = g.pickCount ?? 1;
      const what = n > 1 ? t('screens.calculator.partCount', { n, name: g.name.toLowerCase() }) : groupWithArticle(g.name);
      return Math.abs(r.maxCost - r.minCost) < 0.005 ? t('screens.calculator.partOne', { what, amount: money2d(r.minCost) }) : t('screens.calculator.partRange', { what, min: money2d(r.minCost), max: money2d(r.maxCost) });
    })) })
    : `${t('screens.calculator.optionsMore', { group: ofGroup, min: money2d(range.minCost), max: money2d(range.maxCost) })}${dear && dear.o.priceDelta > 0 && pr > 0 ? ` ${t('screens.calculator.optionsCharge', { option: `${dear.g.name} ${dear.o.name}`.toLowerCase(), price: money2d(pr + dear.o.priceDelta) })}` : ''}`;
  const span = (f: (e: { price: number; cost: number; gain: number }) => number, fmt: (n: number) => string, unit = '') => {
    const [a, b] = ends!.map(f).sort((x, y) => x - y) as [number, number];
    return fmt(a) === fmt(b) ? `${fmt(a)}${unit}` : `${fmt(a)}–${fmt(b)}${unit}`;
  };
  const grTot = d.filaments.reduce((a, f) => a + num(f.grams), 0);
  const perPlate = Math.max(1, Math.round(num(d.batch, 1)) || 1);
  const pTot = parent ? previewCost(parent, c).total : 0;
  const pPrice = parent ? priceOf(parent, c, pTot) : 0;
  const dc = tot - pTot;
  // Ronda 4: a filament without any way to cost it (no purchases, no material, no reference) counts at $0: say so.
  const noReference = c.filaments.filter((f) => f.costSource === 'none' && d.filaments.some((x) => x.filamentId === f.id && num(x.grams) > 0));
  const ids = [...(d.printerId === '' ? [''] : []), ...c.printers.map((p) => p.id)];
  return (
    <>
      {method}
      <div className="res-top">
        <section className="pz-bd" aria-label={L.breakdown}>
          <span className="k">{L.breakdown}</span>
          <ul className="pz-rows">
            {rows.map(([label, v]) => <li key={label}><b>{label}</b><Meter value={tot > 0 ? (v / tot) * 100 : 0} /><span className="num mut">{tot > 0 ? pct((v / tot) * 100) : '—'}</span><span className="num">{money(v)}</span></li>)}
          </ul>
          <div className="pz-cost"><span>{L.cost}</span><b className="big num">{money(tot)}</b></div>
          {range ? <p className="hint op-r" data-testid="option-range">{rangeText}</p> : null}
          {real && (real.stock || real.lastPlate) ? <RealCost real={real} single={tot} /> : null}
        </section>
        <div className="pz-price">
          {price}
          <dl className="pz-k">
            <div className="g"><dt>{L.gain}</dt>{ends
              ? <dd className={`num ${ends[0].gain >= 0 ? 'pos' : 'neg'}`}>{money(ends[0].gain)}{Math.abs(ends[1].gain - ends[0].gain) >= 0.005 ? <small className="rng">{lone ? t('screens.calculator.gainWith', { option: lone.name.toLowerCase(), amount: money(ends[1].gain) }) : t('screens.calculator.gainRange', { amount: money(ends[1].gain), group: ofGroup })}</small> : null}</dd>
              : <dd className={`num ${gain >= 0 ? 'pos' : 'neg'}`}>{pr > 0 ? money(gain) : '—'}{pr > 0 && useReal ? <small className="rng" data-testid="with-real">{t('screens.calculator.withReal', { cost: money2d(ref) })}</small> : null}</dd>}</div>
            <div><dt>{L.margin}</dt><dd className="num">{ends ? span((e) => (e.gain / e.price) * 100, (n) => String(Math.round(n)), '%') : pr > 0 ? pct((gain / pr) * 100) : '—'}</dd></div>
            <div><dt>{L.timesCost}</dt><dd className="num">{ends && ref > 0 ? span((e) => e.price / e.cost, number1, '×') : pr > 0 && ref > 0 ? `${number1(pr / ref)}×` : '—'}</dd></div>
          </dl>
          <p className={`pz-st ${status[0]}`}><Icon name={status[0] === 'good' ? 'check' : 'warn'} size={14} /><span>{status[1]}</span></p>
        </div>
      </div>
      {parent && d.mode === 'value' ? <p className="note">{t('screens.calculator.vsParent', { name: parent.name })} {Math.abs(dc) < 0.005 ? L.costSame : t(dc > 0 ? 'screens.calculator.costUp' : 'screens.calculator.costDown', { amount: money(Math.abs(dc)) })} {pr === pPrice ? L.priceSame : t('screens.calculator.priceChanges', { price: moneyTotal(pr) })}</p> : null}
      {noReference.map((f) => <p key={f.id} className="note warn" data-testid="no-reference">{costSourceLong(f)}</p>)}
      {isTechnical(d, c) && d.mode === 'value' ? <p className="note warn">{L.technical} <button type="button" className="link" onClick={onFormula}>{L.useFormula}</button></p> : null}
      {d.mode === 'value' ? (
        <div className="refs"><span className="k">{L.shortcuts}</span><div>{refs.map((r) => <button key={r[0]} type="button" className="ref" onClick={() => onPrice(r[1])}><b>{moneyTotal(r[1])}</b><small>{r[0]}{r[2] ? ` · ${r[2]}` : ''}</small></button>)}</div></div>
      ) : <p className="hint">{t('screens.calculator.formulaNote', { pct: mg })}</p>}
      <p className="hint pz-ph">{d.mode === 'value' ? L.valueHint : L.formulaHint} {L.listHint}</p>
      {channels.length ? (
        <section className="pz-sec" aria-label={L.byChannel}>
          <span className="k">{L.byChannel}</span>
          <table className="tbl sm fit"><thead><tr><th>{L.colChannel}</th><th className="r">{L.colCommission}</th><th className="r">{L.gain}</th></tr></thead><tbody>
            {channels.map((ch) => { const g = profitAt(pr, ref, ch.commissionPct).profit; return <tr key={ch.id}><td>{ch.name}</td><td className="r num">{pct(ch.commissionPct)}</td><td className={`r num pz-g ${g >= 0 ? 'pos' : 'neg'}`}>{pr > 0 ? money(g) : '—'}</td></tr>; })}
          </tbody></table>
        </section>
      ) : null}
      <section className="pz-sec" aria-label={L.byQty}>
        <span className="k">{L.byQty}</span>
        <div className="tw"><table className="tbl sm fit"><thead><tr><th>{L.colPieces}</th><th className="r">{L.colPlates}</th><th className="r">{L.colPrint}</th><th className="r">{L.colFilament}</th><th className="r">{L.colCost}</th></tr></thead><tbody>
          {[1, 2, 5, 10, 25, 50].map((n) => <tr key={n}><td>{n}</td><td className="r num">{Math.ceil(n / perPlate)}</td><td className="r num nw">{fmtHours(draftPrep(d) / 60 + draftHours(d) * n)}</td><td className="r num">{grams(grTot * n)}</td><td className="r num">{money(tot * n)}</td></tr>)}
        </tbody></table></div>
        <p className="hint">{t('screens.calculator.byQtyHint', { cost: money(tot) })}</p>
      </section>
      {c.printers.length >= 2 ? (
        <section className="pz-sec" aria-label={L.otherPrinter}>
          <span className="k">{L.otherPrinter}</span>
          <table className="tbl sm fit"><tbody>
            {ids.map((id) => { const x = previewCost(d, c, id).total; const ref = d.printerId === id; return <tr key={id || 'avg'}><td>{id ? c.printers.find((p) => p.id === id)?.name : L.averagePrinter}{ref ? <> <small>{L.reference}</small></> : null}</td><td className="r num">{money(x)}</td><td className="r num mut">{ref ? '' : `${x >= tot ? '+' : '−'}${money(Math.abs(x - tot))}`}</td></tr>; })}
          </tbody></table>
          <p className="hint">{L.otherPrinterHint}</p>
        </section>
      ) : null}
    </>
  );
}

/** «el llavero ($3.00 a $5.00) y 3 teclas ($3.60)»: the parts joined with commas and «y». */
const joinParts = (xs: readonly string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${es.screens.calculator.and} ${xs[xs.length - 1]}`);

/** «Costo real · de lo que ya imprimiste» (ronda 12 §3, pieza.html): Existencias' average, the last plate and one alone. */
function RealCost({ real, single }: { real: RealCostView; single: number }) {
  const lp = real.lastPlate;
  const rows: [string, string, number][] = [
    ...(real.stock ? [[L.realStock, t('screens.calculator.realStockSub', { count: real.stock.pieces }), real.stock.avgCents / 100] as [string, string, number]] : []),
    ...(lp ? [[L.realPlate, t('screens.calculator.realPlateSub', { date: date(lp.on), count: lp.qty, grams: grams(Math.round(lp.grams * 10) / 10), time: minutesText(lp.minutes) }), lp.costCents / 100] as [string, string, number]] : []),
    [L.realSingle, L.realSingleSub, single],
  ];
  return (
    <div className="rc" data-testid="real-cost">
      <div className="rc-h"><b>{L.realCost}</b><span className="mut">{L.realCostSub}</span></div>
      <dl className="rc-l">{rows.map(([label, sub, v]) => <div key={label}><dt>{label} <small className="mut">{sub}</small></dt><dd className="num">{money2d(v)}</dd></div>)}</dl>
      <p className="hint">{L.realHint}</p>
    </div>
  );
}
