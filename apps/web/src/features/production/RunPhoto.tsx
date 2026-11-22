// The optional photo of «Registrar impresión».
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { es } from '../../i18n/es';
import type { PrintRunForm } from './usePrintRunForm';

const L = es.screens.production;

export function RunPhoto({ f }: { f: Pick<PrintRunForm, 'photo' | 'setPhoto' | 'upload' | 'uploading'> }) {
  return (
    <div className="fld">
      <span>{L.photoOptional}</span>
      <div className="btnrow">
        <label className="btn sm" htmlFor="run-photo"><Icon name="plus" size={14} />{f.uploading ? es.common.saving : L.uploadPhoto}</label>
        <input type="file" id="run-photo" accept="image/jpeg,image/png,image/webp" className="sr" onChange={(e) => { void f.upload(e.target.files?.[0]); e.target.value = ''; }} />
        {f.photo ? <Button size="sm" variant="ghost" onClick={() => f.setPhoto(null)}>{L.removePhoto}</Button> : null}
      </div>
      <small>{f.photo ? L.photoSaved : L.noPhoto}</small>
    </div>
  );
}
