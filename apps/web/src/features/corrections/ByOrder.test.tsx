// Ronda 9 · phase C (docs/mejoras/ronda-9.md §2.3): the pieces «Recalcular lo gastado» and «Dividir un insumo» share: a titled section,
// the «Por pedido» cards (one per order) and the checkbox row. They draw the markup the two dialogs always had.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ByOrder, CheckRow, OrderCards, Section } from './ByOrder';

afterEach(cleanup);

const cards = [
  { key: 'a', testId: 'cards', title: 'Pedido #5 · Llavero con nombre', meta: '20 piezas · 3 nov', children: <p>uno</p> },
  { key: 'b', testId: 'cards', title: 'Pedido #7 · Llavero de taza', meta: '50 piezas · 12 nov', children: <p>dos</p> },
];

describe('Section', () => {
  it('is the titled block of the dialogs: a bold title, a line of help and its content', () => {
    const { container } = render(<Section title="Existencias" sub="Lo que habrá al aplicar"><p>contenido</p></Section>);
    const sec = container.firstElementChild!;
    expect(sec.className).toBe('fsec');
    expect(sec.querySelector(':scope > .fsec-h > b')!.textContent).toBe('Existencias');
    expect(sec.querySelector(':scope > .fsec-h > .meta')!.textContent).toBe('Lo que habrá al aplicar');
    expect(sec.querySelector(':scope > p')!.textContent).toBe('contenido');
  });
});

describe('OrderCards', () => {
  it('draws one card per order: a head with the title in bold and its line, then what the card holds', () => {
    const { container } = render(<OrderCards cards={cards} />);
    expect(container.querySelectorAll('ul.gas > li.ga')).toHaveLength(2);
    const [first, second] = screen.getAllByTestId('cards');
    expect(first!.querySelector(':scope > .ga-h > b')!.textContent).toBe('Pedido #5 · Llavero con nombre');
    expect(first!.querySelector(':scope > .ga-h > .meta')!.textContent).toBe('20 piezas · 3 nov');
    expect(within(first!).getByText('uno')).toBeTruthy();
    expect(within(second!).getByText('dos')).toBeTruthy();
  });
});

describe('ByOrder', () => {
  it('is the section «Por pedido» with its cards', () => {
    const { container } = render(<ByOrder title="Por pedido" sub="Solo pedidos que ya gastaron insumos" empty="Ninguno" cards={cards} />);
    expect(container.querySelector('.fsec > .fsec-h > b')!.textContent).toBe('Por pedido');
    expect(container.querySelectorAll('.fsec > ul.gas > li.ga')).toHaveLength(2);
    expect(screen.queryByText('Ninguno')).toBeNull();
  });

  it('says so when there is no order', () => {
    const { container } = render(<ByOrder title="Por pedido" sub="Solo pedidos que ya gastaron insumos" empty="Ningún pedido de ese periodo tiene diferencias." cards={[]} />);
    expect(container.querySelector('ul.gas')).toBeNull();
    expect(container.querySelector('.fsec > p.meta')!.textContent).toBe('Ningún pedido de ese periodo tiene diferencias.');
  });
});

describe('CheckRow', () => {
  it('is a label around the checkbox and its words, and passes the checkbox its own attributes', () => {
    const onChange = vi.fn();
    const { container } = render(<CheckRow className="rc-pick" name="insumo-1" checked={false} onChange={onChange} aria-label="Cuadrar Aro" data-testid="box"><b>Aro</b></CheckRow>);
    const label = container.firstElementChild!;
    expect(label.tagName).toBe('LABEL');
    expect(label.className).toBe('rc-pick');
    const box = screen.getByRole('checkbox', { name: 'Cuadrar Aro' }) as HTMLInputElement;
    expect(box.name).toBe('insumo-1');
    expect(box.checked).toBe(false);
    expect(label.contains(box)).toBe(true);
    expect(label.textContent).toBe('Aro');
    fireEvent.click(box);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('can be disabled', () => {
    render(<CheckRow className="chk sp-cost" name="corregir-costo" checked disabled onChange={() => undefined}><span>Corregir también el costo de esos pedidos</span></CheckRow>);
    const box = screen.getByRole('checkbox') as HTMLInputElement;
    expect(box.checked).toBe(true);
    expect(box.disabled).toBe(true);
  });
});
