// «Cuadrar ▾» (ronda-9 §2.3, reference/ronda-9/materiales-insumos.html): the one button that gathers the five doors of correction.
// It is the menu of a spool (`.rmenu`, FilamentList) with a bold title, an optional pill and a line of help under each entry.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '../../components/Button';
import { Pill } from '../../components/Pill';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import '../filament/spools.css';
import './corrections.css';

const L = es.screens.corrections.cuadrar;
export const CUADRAR_FLOWS = ['count', 'recalc', 'split', 'order', 'history'] as const;
export type CuadrarFlow = (typeof CUADRAR_FLOWS)[number];

/** `mismatches` = how many supplies do not match the orders already made (the preview of «Recalcular lo gastado»); the pill only shows above zero. */
export function CuadrarMenu({ mismatches, onPick }: { mismatches: number; onPick: (flow: CuadrarFlow) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = () => root.current?.querySelector<HTMLElement>(':scope > button');
  const entries = () => [...(root.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])];
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    // Capture and stop: the drawer behind closes with Esc too, and this one Esc is for the menu.
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); button()?.focus(); } };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc, true);
    entries()[0]?.focus();
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc, true); };
  }, [open]);
  const move = (e: KeyboardEvent) => {
    const all = entries();
    const at = all.indexOf(document.activeElement as HTMLElement);
    const to = e.key === 'ArrowDown' ? (at + 1) % all.length : e.key === 'ArrowUp' ? (at - 1 + all.length) % all.length : e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : -1;
    if (to >= 0) { e.preventDefault(); all[to]?.focus(); } else if (e.key === 'Tab') setOpen(false);
  };
  // The entry disappears with the menu: the focus goes back to the button first, so it is not lost while the dialog opens.
  const pick = (flow: CuadrarFlow) => { setOpen(false); button()?.focus(); onPick(flow); };
  const entry = (flow: CuadrarFlow, title: string, line: string, pill?: string) => (
    <li key={flow} role="none" className={flow === 'history' ? 'cua-h' : undefined}>
      <button type="button" role="menuitem" onClick={() => pick(flow)} data-testid={`cuadrar-${flow}`}>
        <b>{title}{pill ? <Pill tone="warn">{pill}</Pill> : null}</b>
        <span className="meta">{line}</span>
      </button>
    </li>
  );
  return (
    <div className="cua" ref={root}>
      <Button aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} onKeyDown={(e) => { if (e.key === 'ArrowDown' && !open) { e.preventDefault(); setOpen(true); } }} data-testid="cuadrar-menu">
        {L.button} <span aria-hidden="true">{L.caret}</span>
      </Button>
      {open ? (
        <ul className="rmenu" role="menu" aria-label={L.button} onKeyDown={move}>
          {entry('count', L.count.title, L.count.line)}
          {entry('recalc', L.recalc.title, L.recalc.line, mismatches > 0 ? t('screens.corrections.cuadrar.recalc.pill', { n: mismatches }) : undefined)}
          {entry('split', L.split.title, L.split.line)}
          {entry('order', L.order.title, L.order.line)}
          {entry('history', L.history.title, L.history.line)}
        </ul>
      ) : null}
    </div>
  );
}
