// Ronda 9 · D (docs/mejoras/ronda-9.md §2.5): each combination of «¿Para qué?», «¿Cómo salió?» and «Se carga a» builds the body that
// «Registrar impresión» always sent (the table of §2.5 «Se guarda como hoy»). The bodies are the ones of cuerpos-base.json.
import { describe, expect, it } from 'vitest';
import { buildRun, type RunDraft } from './printRunBody';

const draft: RunDraft = {
  on: '2026-11-01', why: 'stock', result: 'ok', printerId: 'pr1', hours: 12.6, photoFileId: null, orderId: null,
  productId: 'p1', qty: 3, text: '', filaments: [{ filamentId: 'f1', grams: 120 }],
};
const piece = { printerId: 'pr1', productId: 'p1', on: '2026-11-01', filaments: [{ filamentId: 'f1', grams: 120 }] };
const test = { ...draft, why: 'test' as const, text: ' Torre de temperatura ', qty: 1, hours: 1.5, filaments: [{ filamentId: 'f1', grams: 40 }] };

describe('Una pieza: «¿Para qué?» × «¿Cómo salió?» (table of §2.5)', () => {
  it.each<[string, Partial<RunDraft>, Record<string, unknown>]>([
    ['Existencias · Bien → reason stock, result ok', {}, { ...piece, hours: 12.6, qty: 3, reason: 'stock', result: 'ok' }],
    ['Existencias · Falló, Todavía sin pedido → reason stock, result fail, no orderId', { result: 'fail' }, { ...piece, hours: 12.6, qty: 3, reason: 'stock', result: 'fail' }],
    ['Pedido · Falló, with the suggested order → reason order with its orderId', { why: 'order', result: 'fail', orderId: 'o1' }, { ...piece, hours: 12.6, qty: 3, reason: 'order', result: 'fail', orderId: 'o1' }],
    ['Pedido · Falló, Todavía sin pedido → reason order with orderId null (as today)', { why: 'order', result: 'fail' }, { ...piece, hours: 12.6, qty: 3, reason: 'order', result: 'fail', orderId: null }],
  ])('%s', (_name, over, body) => {
    expect(buildRun({ ...draft, ...over })).toEqual({ input: body });
  });

  it('an order chosen in «Se carga a» under Existencias is the same body as «Pedido · Falló» with that order (it is «Ligar a un pedido»)', () => {
    const viaOrder = buildRun({ ...draft, why: 'order', result: 'fail', orderId: 'o7' });
    const viaStock = buildRun({ ...draft, why: 'stock', result: 'fail', orderId: 'o7' });
    expect(viaStock).toEqual(viaOrder);
    expect('input' in viaStock && viaStock.input).toMatchObject({ reason: 'order', result: 'fail', orderId: 'o7', productId: 'p1' });
  });

  it('only a failure carries an order: with «Bien» the order of «Se carga a» is not sent', () => {
    expect(buildRun({ ...draft, result: 'ok', orderId: 'o7' })).toEqual({ input: { ...piece, hours: 12.6, qty: 3, reason: 'stock', result: 'ok' } });
  });

  it('leaves out a filament at zero grams; sends the spools only when the person chose them', () => {
    const out = buildRun({ ...draft, filaments: [{ filamentId: 'f1', grams: 120, spools: [{ spoolId: 's9' }] }, { filamentId: 'f2', grams: 0 }] });
    expect(out).toEqual({ input: { ...piece, hours: 12.6, qty: 3, reason: 'stock', result: 'ok', filaments: [{ filamentId: 'f1', grams: 120, spools: [{ spoolId: 's9' }] }] } });
  });

  it('no printer sends printerId null; hours never go below zero; the photo goes in only when there is one', () => {
    expect(buildRun({ ...draft, printerId: '', hours: -2 })).toEqual({ input: expect.objectContaining({ printerId: null, hours: 0 }) });
    expect(buildRun({ ...draft, photoFileId: 'ph1' })).toEqual({ input: expect.objectContaining({ photoFileId: 'ph1' }) });
    expect(JSON.stringify(buildRun(draft))).not.toContain('photoFileId');
  });
});

describe('Una pieza · Prueba (the material test: text, one filament, grams, no catalog piece)', () => {
  const body = { on: '2026-11-01', printerId: 'pr1', hours: 1.5, qty: 1, reason: 'test', text: 'Torre de temperatura', filaments: [{ filamentId: 'f1', grams: 40 }] };
  it('Prueba · Bien → reason test, result ok (no loss, as today)', () => {
    expect(buildRun(test)).toEqual({ input: { ...body, result: 'ok' } });
  });
  it('Prueba · Falló, Todavía sin pedido → reason test, result fail', () => {
    expect(buildRun({ ...test, result: 'fail' })).toEqual({ input: { ...body, result: 'fail' } });
  });
  it('Prueba · Falló charged to an order → a failure without a piece of kind test with that order (the only body the server takes for it)', () => {
    expect(buildRun({ ...test, result: 'fail', orderId: 'o7' })).toEqual({ input: { on: '2026-11-01', kind: 'test', text: 'Torre de temperatura', hours: 1.5, printerId: 'pr1', filaments: [{ filamentId: 'f1', grams: 40 }], orderId: 'o7' } });
  });
  it('needs the text and some grams', () => {
    expect(buildRun({ ...test, text: '  ' })).toEqual({ error: 'name' });
    expect(buildRun({ ...test, filaments: [{ filamentId: 'f1', grams: 0 }] })).toEqual({ error: 'grams' });
    expect(buildRun({ ...test, result: 'fail', orderId: 'o7', text: ' ' })).toEqual({ error: 'name' });
  });
});
