// «Una pieza» of «Registrar impresión» (ronda 9 · D): «¿Para qué?» (Existencias · Pedido · Prueba), the piece or the material test, amount, printer and time,
// «¿Cómo salió?» (Bien · Falló), the grams of each filament with its suggested spool, what the print does and, when it failed, «Pérdida».
import { Field } from '../../components/Field';
import { UnitInput } from '../../components/UnitInput';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { grams as fmtGrams } from '../../lib/format';
import { parseNumber } from '../../lib/input';
import { SpoolUse } from '../filament/SpoolUse';
import { LossBlock } from './LossBlock';
import type { PrintRunForm } from './usePrintRunForm';

const L = es.screens.production;

export function PrintRunPiece({ f }: { f: PrintRunForm }) {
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
          {fil(f.testFil) ? <div className="mt"><SpoolUse key={f.testFil} fold f={fil(f.testFil)!} grams={parseNumber(f.testGrams)} purgePct={f.purge} choice={f.choices[f.testFil]} onChange={f.choose(f.testFil)} /></div> : null}
        </div>
      ) : (
        <div>{f.products.length ? <Field label={L.piece}><select name="prod" value={f.pieceId} onChange={(e) => f.setPieceId(e.target.value)}>{f.products.map((p) => <option key={p.id} value={p.id}>{p.displayName}</option>)}</select></Field> : null}</div>
      )}
      <div className="grid3">
        {test ? null : <Field label={L.qty}><input name="cant" inputMode="numeric" value={f.qty} onChange={(e) => f.setQty(e.target.value)} data-autofocus={f.productId ? '' : undefined} /></Field>}
        {f.printers.length ? <Field label={L.printer} hint={L.printerHint}><select name="imp" value={f.printerId} onChange={(e) => f.setPrinter(e.target.value)}>{f.printers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field> : null}
        <Field label={L.realTime}><UnitInput unit="h" name="horas" inputMode="decimal" value={f.hours} onChange={(e) => f.setHours(e.target.value)} /></Field>
      </div>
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
            {ready ? (ready.filaments.length ? ready.filaments.map((rf) => {
              const x = fil(rf.filamentId);
              const input = <UnitInput unit="g" className="g" inputMode="decimal" value={f.gramsOf(rf.filamentId)} onChange={(e) => f.setGramsOf(rf.filamentId, e.target.value)} aria-label={t('screens.production.gramsOf', { name: x ? `${x.material} ${x.color}` : '' })} />;
              return x ? <SpoolUse key={rf.filamentId} fold f={x} grams={parseNumber(f.gramsOf(rf.filamentId))} purgePct={f.purge} choice={f.choices[rf.filamentId]} onChange={f.choose(rf.filamentId)} gramsInput={input} /> : null;
            }) : <p className="muted">{L.noPieceFilaments}</p>) : null}
          </div>
          <small>{L.gramsHint}</small>
        </div>
      )}
      {notice ? <p className="note ok" data-testid="print-effect">{notice}</p> : null}
      {f.loss ? <LossBlock cost={f.loss} orders={f.openOrders} orderId={f.orderId} onPick={f.setPickedOrder} /> : null}
    </>
  );
}

/** What a good print does (the mockup's green line): Existencias get the pieces; a test changes nothing. A failure says it in «Pérdida». */
function effectLine(f: PrintRunForm): string | null {
  if (f.result !== 'ok') return null;
  return f.test ? L.isTest : f.why === 'stock' ? t('screens.production.addsToStock', { count: f.n }) : null;
}
