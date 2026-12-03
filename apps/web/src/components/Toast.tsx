// One toast at a time (like the mockup). Deletions carry "Deshacer", which calls restore… (docs/13 §5).
import { useEffect, useRef } from 'react';
import { create } from 'zustand';
import { es } from '../i18n/es';

interface ToastState {
  text: string;
  undo: (() => void) | null;
  seq: number;
  show: (text: string, undo?: () => void) => void;
  hide: () => void;
}

export const useToast = create<ToastState>((set) => ({
  text: '',
  undo: null,
  seq: 0,
  show: (text, undo) => set((s) => ({ text, undo: undo ?? null, seq: s.seq + 1 })),
  hide: () => set({ text: '', undo: null }),
}));

export const toast = (text: string, undo?: () => void) => useToast.getState().show(text, undo);

export function ToastViewport() {
  const { text, undo, seq, hide } = useToast();
  const ref = useRef<HTMLDivElement>(null);
  // A native <dialog> lives in the browser's top layer, above any z-index: the notice goes there too, and again on each text so it ends up in front.
  useEffect(() => {
    const el = ref.current;
    if (!el || !text || typeof el.showPopover !== 'function') return;
    el.popover = 'manual';
    if (el.matches(':popover-open')) el.hidePopover();
    el.showPopover();
  }, [seq, text]);
  useEffect(() => {
    if (!text) return;
    const id = setTimeout(hide, undo ? 7000 : 3200);
    return () => clearTimeout(id);
  }, [seq, text, undo, hide]);
  return (
    <div ref={ref} className={`toast${text ? ' on' : ''}`} role="status" aria-live="polite">
      {text}
      {undo ? <>{' '}<button type="button" className="toast-b" onClick={() => { hide(); undo(); }}>{es.common.undo}</button></> : null}
    </div>
  );
}
