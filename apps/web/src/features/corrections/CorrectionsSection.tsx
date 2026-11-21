// Ajustes › Correcciones (ronda 7 §2.1, reference/ronda-7/correcciones.html): the history, the latest first, each with «Deshacer».
import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
import { Pill } from '../../components/Pill';
import { Table, Td, Th } from '../../components/Table';
import { es } from '../../i18n/es';
import { t } from '../../i18n/t';
import { date } from '../../lib/format';
import { useWrite } from '../../lib/mutate';
import { CORRECTION_TOUCHES, correctionsApi, useCorrections } from './api';
import { signed } from './ConsumptionDialog';
import { correctionLines, noProfitEffect } from './helpers';
import './corrections.css';

const L = es.screens.corrections;

export function CorrectionsSection() {
  const { data } = useCorrections();
  const undo = useWrite((id: string) => correctionsApi.undo(id), { touches: [...CORRECTION_TOUCHES], ok: () => L.undone });
  const items = data ?? [];
  return (
    <Panel id="set-corrections" title={L.title}>
      <p className="meta set-lead">{L.sub}</p>
      {items.length ? (
        <Table fit className="cor-t" head={<><Th>{L.colDate}</Th><Th>{L.colWhat}</Th><Th r hideSm>{L.colEffect}</Th><Th><span className="sr">{L.undo}</span></Th></>}>
          {items.map((c) => {
            const { title, sub } = correctionLines(c);
            return (
              <tr key={c.id} data-testid="correction-row" className={c.undoneAt ? 'cor-undone' : undefined}>
                <Td className="num nw">{date(c.createdAt.slice(0, 10))}</Td>
                <Td><b>{title}</b><span className="meta blk">{sub}</span></Td>
                <Td r hideSm className={`num${c.profitDeltaCents > 0 ? ' pos' : c.profitDeltaCents < 0 ? ' neg' : ''}`}>{c.profitDeltaCents ? t('screens.corrections.effectProfit', { amount: signed(c.profitDeltaCents) }) : noProfitEffect(c) ? L.noProfitEffect : L.effectNone}</Td>
                <Td r className="nw">
                  {c.undoneAt ? <Pill>{L.undoneTag}</Pill>
                    : <Button size="sm" disabled={!c.canUndo} title={c.canUndo ? undefined : es.errors.CORRECTION_NOT_LAST} aria-label={`${L.undo}: ${title}`} busy={undo.isPending && undo.variables === c.id} onClick={() => undo.mutate(c.id)} data-testid="undo-correction">{L.undo}</Button>}
                </Td>
              </tr>
            );
          })}
        </Table>
      ) : <p className="meta">{L.empty}</p>}
      {items.length ? <p className="hint">{L.undoHint}</p> : null}
    </Panel>
  );
}
