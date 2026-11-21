// A number box that keeps what the person is typing ("1." stays "1.") and reports the number: null while it is empty.
import { useState } from 'react';
import { parseNumber } from '../../lib/input';

const show = (n: number | undefined) => (n === undefined || !Number.isFinite(n) ? '' : String(Math.round(n * 10_000) / 10_000));

export function NumField({ value, onChange, unit, name, label, disabled, className }: { value: number | undefined; onChange: (n: number | null) => void; unit?: string; name?: string; label: string; disabled?: boolean; className?: string }) {
  const [text, setText] = useState(show(value));
  const [seen, setSeen] = useState(value);
  // Another change of the value (a color chosen, a reload) replaces the text; the person's own typing does not.
  if (value !== seen) { setSeen(value); if (value !== undefined && parseNumber(text, Number.NaN) !== value) setText(show(value)); }
  const input = (
    <input name={name} inputMode="decimal" value={text} disabled={disabled} aria-label={label}
      onChange={(e) => { setText(e.target.value); onChange(e.target.value.trim() === '' ? null : parseNumber(e.target.value)); }} />
  );
  return unit ? <span className={`unit ${className ?? ''}`}>{input}<i>{unit}</i></span> : <span className={`unit ${className ?? ''}`}>{input}</span>;
}
