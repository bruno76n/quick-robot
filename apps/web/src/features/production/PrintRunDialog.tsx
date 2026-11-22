// "Registrar impresión" (mockup printDlg, ronda 9 · D): two questions («¿Qué imprimiste?» and, for a piece, «¿Para qué?» and «¿Cómo salió?»);
// the rest appears when it is needed. Also opened from Existencias with the piece already chosen. The state is in usePrintRunForm.
import { useEffect } from 'react';
import { Dialog } from '../../components/Dialog';
import { toast } from '../../components/Toast';
import { es } from '../../i18n/es';
import { usePrinters, useProducts } from '../../lib/queries';
import { useFilaments } from '../filament/api';
import { PrintRunOther } from './PrintRunOther';
import { PrintRunPiece } from './PrintRunPiece';
import { RunPhoto } from './RunPhoto';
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
  useEffect(() => { if (noSpools) { toast(es.errors.NO_SPOOLS); onClose(); } }, [noSpools, onClose]);
  if (!filaments || !products || !printers || noSpools) return null;
  return <PrintRunForm {...props} filaments={filaments} products={products} printers={printers} />;
}

function PrintRunForm({ filaments, products, printers, ...props }: Props & { filaments: Filaments; products: Products; printers: Printers }) {
  const f = usePrintRunForm({ ...props, filaments, products, printers });
  return (
    <Dialog open wide className="sheet r4w" title={L.register} submitLabel={L.register} onClose={props.onClose} onSubmit={f.submit} busy={f.save.isPending}>
      <div className="fld">
        <span>{L.whatPrinted}</span>
        <div className="seg wide">
          <label className="rad"><input type="radio" name="que" value="pieza" checked={!f.other} onChange={() => f.setOther(false)} /><span>{L.onePiece}</span></label>
          <label className="rad"><input type="radio" name="que" value="sin-pieza" checked={f.other} onChange={() => f.setOther(true)} /><span>{L.noPiece}</span></label>
        </div>
      </div>
      {f.other ? <PrintRunOther f={f} /> : <PrintRunPiece f={f} />}
      <RunPhoto f={f} />
    </Dialog>
  );
}
