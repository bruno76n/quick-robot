// "Registrar impresión" (mockup printDlg, ronda 9 · D): two questions («¿Qué imprimiste?» and, for a piece, «¿Para qué?» and «¿Cómo salió?»);
// the rest appears when it is needed. Also opened from Existencias with the piece already chosen. The state is in usePrintRunForm.
import { useEffect, useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { toast } from '../../components/Toast';
import { es } from '../../i18n/es';
import { usePrinters, useProducts } from '../../lib/queries';
import { useFilaments } from '../filament/api';
import { PrintRunOther } from './PrintRunOther';
import { PrintRunPiece } from './PrintRunPiece';
import { PlateDialog } from './PlateDialog';
import { colour } from './PlateColours';
import { RunPhoto } from './RunPhoto';
import type { PlateSeed } from './usePlateForm';
import { usePrintRunForm, type Filaments, type Printers, type Products } from './usePrintRunForm';

const L = es.screens.production;
interface Props { productId?: string | undefined; onClose: () => void; onDone?: () => void }

/** Waits for filaments, pieces and printers; without any spool it does not open (NO_SPOOLS, like the mockup). */
export function PrintRunDialog(props: Props) {
  const filaments = useFilaments().data?.items;
  const products = useProducts().data?.items;
  const printers = usePrinters().data?.items;
  const noSpools = filaments !== undefined && !filaments.some((f) => f.spoolCount > 0);
  const { onClose } = props;
  // Ronda 10 §2.3: «Agregar otra pieza a la placa» turns this dialog into «Registrar placa» with what was chosen.
  const [plate, setPlate] = useState<PlateSeed | null>(null);
  useEffect(() => { if (noSpools) { toast(es.errors.NO_SPOOLS); onClose(); } }, [noSpools, onClose]);
  if (!filaments || !products || !printers || noSpools) return null;
  if (plate) return <PlateDialog seed={plate} onClose={onClose} onDone={props.onDone} />;
  return <PrintRunForm {...props} filaments={filaments} products={products} printers={printers} onPlate={setPlate} />;
}

function PrintRunForm({ filaments, products, printers, onPlate, ...props }: Props & { filaments: Filaments; products: Products; printers: Printers; onPlate: (seed: PlateSeed) => void }) {
  const f = usePrintRunForm({ ...props, filaments, products, printers });
  const toPlate = () => onPlate({ printerId: f.printerId, rows: [{ productId: f.pieceId, qty: String(f.n) }, {}] });
  // Ronda 11 §4 with one piece: the last filament changes (as in the plate), its first colour is the one chosen here with the amount typed.
  const toColours = () => {
    const slot = f.slots.length - 1;
    const over = f.slots.filter((s) => s.changed && s.slot !== slot).map((s) => ({ slot: s.slot, filamentId: s.filamentId, grams: s.perPiece }));
    onPlate({ printerId: f.printerId, rows: [{ productId: f.pieceId, qty: String(f.n), ...(over.length ? { over } : {}), colours: { slot, list: [colour(f.slots[slot]!.filamentId, String(f.n)), colour('', '')] } }] });
  };
  return (
    <Dialog open wide className="sheet r4w" title={L.register} submitLabel={L.register} onClose={props.onClose} onSubmit={f.submit} busy={f.save.isPending}>
      <div className="fld">
        <span>{L.whatPrinted}</span>
        <div className="seg wide">
          <label className="rad"><input type="radio" name="que" value="pieza" checked={!f.other} onChange={() => f.setOther(false)} /><span>{L.onePiece}</span></label>
          <label className="rad"><input type="radio" name="que" value="sin-pieza" checked={f.other} onChange={() => f.setOther(true)} /><span>{L.noPiece}</span></label>
        </div>
      </div>
      {f.other ? <PrintRunOther f={f} /> : <PrintRunPiece f={f} onPlate={f.test || f.noPieces ? undefined : toPlate} onColours={toColours} />}
      <RunPhoto f={f} />
    </Dialog>
  );
}
