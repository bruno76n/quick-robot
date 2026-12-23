// «Una pieza» of «Registrar impresión» (ronda 9 · D): «¿Para qué?» (Existencias · Pedido · Prueba), the piece or the material test, amount, printer and time,
// «¿Cómo salió?» (Bien · Falló), the grams of each filament with its suggested spool, what the print does and, when it failed, «Pérdida».
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';
import { HoursMinutes } from '../../components/HoursMinutes';
import { UnitInput } from '../../components/UnitInput';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { grams as fmtGrams } from '../../lib/format';
import { parseGrams } from '../../lib/input';
import { SpoolUse } from '../filament/SpoolUse';
import { SwapControl } from '../filament/swap';
import { HasVariant } from '../filament/sameVariant';
import { LossBlock } from './LossBlock';
import { ColoursSeg } from './PlateColours';
import type { PrintRunForm } from './usePrintRunForm';

const L = es.screens.production;

export function PrintRunPiece({ f, onPlate, onColours }: { f: PrintRunForm; onPlate?: (() => void) | undefined; onColours?: (() => void) | undefined }) {
  const { why, test, forOrder, ready, fil } = f;
  const notice = effectLine(f);
  return (
    <>
      <div className="fld">
        <span>{L.reason}</span>
        <div className="seg wide">
          <label className="rad"><input type="radio" name="motivo" value="inventario" checked={why === 'stock'} disabled={f.noPieces} onChange={() => f.switchWhy('stock')} /><span>{L.reasonStock}</span></label>
          <label className="rad"><input type="radio" name="motivo" value="pedido" checked={forOrder} disabled={f.noPieces} onChange={() => f.switchWhy('order')} /><span>{L.reasonOrder}</span></label>
          <label className="rad"><input type="radio" name="motivo" value="prueba" checked={test} onChange={() => f.switchWhy('test')} /><span>{L.reasonTest}</span></label>
        </div>
        <small>{forOrder ? L.reasonOrderHint : L.reasonHint}</small>
      </div>
      {test ? (
        <div>
          <Field label={L.testText}><input name="texto" value={f.text} onChange={(e) => f.setText(e.target.value)} placeholder={L.testPlaceholder} /></Field>
          <div className="grid2 mt">
            <Field label={L.filament}><select name="fil" value={f.testFil} onChange={(e) => f.setTestFil(e.target.value)}>{f.withSpools.map((x) => <option key={x.id} value={x.id}>{t('screens.production.filamentOption', { name: `${x.material} ${x.color}`, grams: fmtGrams(x.remainingGrams) })}</option>)}</select></Field>
            <Field label={L.gramsUsed}><UnitInput unit="g" name="gt" inputMode="decimal" value={f.testGrams} onChange={(e) => f.setTestGrams(e.target.value)} placeholder="0" /></Field>
          </div>
          {fil(f.testFil) ? <div className="mt"><SpoolUse key={f.testFil} fold f={fil(f.testFil)!} grams={parseGrams(f.testGrams)} purgePct={f.purge} choice={f.choices[f.testFil]} onChange={f.choose(f.testFil)} /></div> : null}
        </div>
      ) : (
        <div>{f.products.length ? <Field label={L.piece}><select name="prod" value={f.pieceId} onChange={(e) => f.setPieceId(e.target.value)}>{f.products.map((p) => <option key={p.id} value={p.id}>{p.displayName}</option>)}</select></Field> : null}</div>
      )}
      <div className="grid3">
        {test ? null : <Field label={L.qty}><input name="cant" inputMode="numeric" value={f.qty} onChange={(e) => f.setQty(e.target.value)} data-autofocus={f.productId ? '' : undefined} /></Field>}
        {f.printers.length ? <Field label={L.printer} hint={L.printerHint}><select name="imp" value={f.printerId} onChange={(e) => f.setPrinter(e.target.value)}>{f.printers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field> : null}
        <Field label={L.realTime}><HoursMinutes name="horas" value={f.hours} onChange={f.setHours} /></Field>
      </div>
      {onPlate ? <PlateButtons f={f} onPlate={onPlate} onColours={onColours} /> : null}
      <div className="fld">
        <span>{L.result}</span>
        <div className="seg wide">
          <label className="rad"><input type="radio" name="res" value="bien" checked={f.result === 'ok'} disabled={forOrder} onChange={() => f.setResult('ok')} /><span>{L.howOk}</span></label>
          <label className="rad"><input type="radio" name="res" value="fallo" checked={f.result === 'fail'} onChange={() => f.setResult('fail')} /><span>{L.howFail}</span></label>
        </div>
      </div>
      {test ? null : (
        <div className="fld">
          <span>{L.gramsUsed}</span>
          <div id="imp-fil" className="fsecs">
            {ready ? (f.slots.length ? f.slots.map((sl) => {
              const x = fil(sl.filamentId);
              const own = fil(sl.own);
              const input = <UnitInput unit="g" className="g" inputMode="decimal" value={f.gramsOf(sl)} onChange={(e) => f.setGramsOf(sl, e.target.value)} aria-label={t('screens.production.gramsOf', { name: x ? `${x.material} ${x.color}` : '' })} />;
              // Ronda 10: «Cambiar filamento» under the name, and what the grams of the piece become in the new material.
              const swap = own ? <div className="fswap" data-testid="fil-slot"><p className="meta"><SwapControl own={own} current={sl.filamentId} filaments={f.swapChoices} onChange={(id) => f.setSwap(sl.slot, id)} /></p>{sl.note ? <p className="note" data-testid="fil-note">{sl.note}</p> : null}</div> : null;
              return x ? <SpoolUse key={`${sl.slot}:${sl.filamentId}`} fold f={x} grams={parseGrams(f.gramsOf(sl))} purgePct={f.purge} choice={f.choices[sl.filamentId]} onChange={f.choose(sl.filamentId)} gramsInput={input} swap={swap} /> : null;
            }) : <p className="muted">{L.noPieceFilaments}</p>) : null}
          </div>
          <small>{L.gramsHint}</small>
          <VariantChoice f={f} />
        </div>
      )}
      {notice ? <p className="note ok" data-testid="print-effect">{notice}</p> : null}
      {f.loss ? <LossBlock cost={f.loss} orders={f.openOrders} orderId={f.orderId} onPick={f.setPickedOrder} /> : null}
    </>
  );
}

/** Toward «Registrar placa»: «Un color · Varios colores» (ronda 11 §4) and «Agregar otra pieza a la placa» (ronda 10 §2.3). */
function PlateButtons({ f, onPlate, onColours }: { f: PrintRunForm; onPlate: () => void; onColours?: (() => void) | undefined }) {
  return (
    <div className="btnrow">
      {onColours && f.ready && f.slots.length ? <ColoursSeg name={f.ready.displayName} many={false} onOne={() => undefined} onMany={onColours} /> : null}
      <Button size="sm" icon="plus" onClick={onPlate}>{es.screens.plate.addAnother}</Button>
    </div>
  );
}

/** Ronda 10 §2.7: «Ya tienes la variante» with «Usarla», or the box «Guardar también como variante». */
function VariantChoice({ f }: { f: PrintRunForm }) {
  if (f.sameVariant) return <HasVariant label={f.sameVariant.label} onUse={f.pickVariant} />;
  if (!f.canSaveVariant) return null;
  return (
    <label className="chk mt"><input type="checkbox" data-testid="save-as-variant" checked={f.asVariant} onChange={(e) => f.setAsVariant(e.target.checked)} />
      <span>{t('screens.filSwap.saveAsVariant', { label: f.variantLabel })}</span><small>{es.screens.filSwap.saveAsVariantHint}</small></label>
  );
}

/** What a good print does (the mockup's green line): Existencias get the pieces; a test changes nothing. A failure says it in «Pérdida». */
function effectLine(f: PrintRunForm): string | null {
  if (f.result !== 'ok') return null;
  return f.test ? L.isTest : f.why === 'stock' ? t('screens.production.addsToStock', { count: f.n }) : null;
}
