// A time written as hours and minutes («2 h 30 min»), kept by the form as decimal hours (what the API takes).
// What is typed stays as typed; when the form proposes another time (another piece or quantity), the fields show it.
import { useState } from 'react';
import { es } from '../i18n/es';
import { parseNumber } from '../lib/input';
import { UnitInput } from './UnitInput';

const split = (hours: string) => {
  const total = Math.round(Math.max(0, parseNumber(hours)) * 60);
  return { h: String(Math.floor(total / 60)), m: String(total % 60) };
};
/** Decimal hours of h + min, with four decimals (53 min = 0.8833 h). */
export const hoursOf = (h: string, m: string) => String(Math.round((parseNumber(h) + parseNumber(m) / 60) * 10_000) / 10_000);

export function HoursMinutes({ value, onChange, name }: { value: string; onChange: (hours: string) => void; name: string }) {
  // `from`: the value these fields show; another value from the form (not the one they sent) is shown as it comes.
  const [st, setSt] = useState(() => ({ from: value, ...split(value) }));
  const shown = st.from === value ? st : { from: value, ...split(value) };
  if (shown !== st) setSt(shown);
  const set = (next: { h: string; m: string }) => { const hours = hoursOf(next.h, next.m); setSt({ from: hours, ...next }); onChange(hours); };
  const L = es.common;
  return (
    <span className="hm">
      <UnitInput unit="h" name={name} inputMode="decimal" value={shown.h} onChange={(e) => set({ ...shown, h: e.target.value })} aria-label={L.hours} />
      <UnitInput unit="min" name={`${name}-min`} inputMode="numeric" value={shown.m} onChange={(e) => set({ ...shown, m: e.target.value })} aria-label={L.minutes} />
    </span>
  );
}
