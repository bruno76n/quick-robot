// The first question of a «Cuadrar» entry that needs one thing chosen before its dialog (which supply, which order): a select and «Siguiente».
// «Un paquete traía piezas distintas» always asked for the supply this way; «Contar lo que hay» and «Corregir un pedido» ask the same.
import { useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { es } from '../../i18n/es';

export interface PickDialogProps {
  title: string;
  label: string;
  placeholder: string;
  /** The name of the select (what e2e and the browser see). */
  name: string;
  options: readonly { value: string; label: string }[];
  /** What the dialog says when there is nothing to choose. */
  none: string;
  help?: string;
  /** Comes selected when it is one of the options (the supply open in the drawer). */
  initial?: string | null;
  onClose: () => void;
  onPick: (value: string) => void;
}

export function PickDialog({ title, label, placeholder, name, options, none, help, initial, onClose, onPick }: PickDialogProps) {
  const [picked, setPicked] = useState<string | null>(null);
  // The options can arrive after the dialog opens, so `initial` is looked up on every render.
  const value = picked ?? (initial && options.some((o) => o.value === initial) ? initial : '');
  return (
    <Dialog open title={title} onClose={onClose} submitLabel={es.screens.corrections.split.next} submitDisabled={!value} onSubmit={() => { if (value) onPick(value); }}>
      {options.length ? (
        <Field label={label}><select name={name} value={value} onChange={(e) => setPicked(e.target.value)}><option value="">{placeholder}</option>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></Field>
      ) : <p className="meta">{none}</p>}
      {help ? <p className="meta">{help}</p> : null}
    </Dialog>
  );
}
