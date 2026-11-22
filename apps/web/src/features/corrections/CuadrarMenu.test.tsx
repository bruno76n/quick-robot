// Ronda 9 · phase C (docs/mejoras/ronda-9.md §2.3): the «Cuadrar ▾» menu: five entries in order, the «N no cuadran» pill only when N > 0,
// and the behaviour of a menu (click opens and closes, Esc gives the focus back, a click outside closes, arrows move, Tab leaves).
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CUADRAR_FLOWS, CuadrarMenu, type CuadrarFlow } from './CuadrarMenu';

afterEach(cleanup);

const TITLES = ['Contar lo que hay', 'Los pedidos ya hechos gastaron otra cosa', 'Un paquete traía piezas distintas', 'Corregir un pedido', 'Historial de correcciones'];
const mount = (mismatches = 0, onPick: (f: CuadrarFlow) => void = () => undefined) => render(<CuadrarMenu mismatches={mismatches} onPick={onPick} />);
const button = () => screen.getByRole('button', { name: 'Cuadrar' });
const items = () => screen.getAllByRole('menuitem');
const open = () => fireEvent.click(button());

describe('CuadrarMenu', () => {
  it('is a closed button «Cuadrar ▾» that announces a menu', () => {
    mount();
    expect(button().getAttribute('aria-haspopup')).toBe('menu');
    expect(button().getAttribute('aria-expanded')).toBe('false');
    expect(button().textContent).toBe('Cuadrar ▾');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('opens with a click and closes with another click on the button', () => {
    mount();
    open();
    expect(button().getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('menu', { name: 'Cuadrar' })).toBeTruthy();
    fireEvent.click(button());
    expect(screen.queryByRole('menu')).toBeNull();
    expect(button().getAttribute('aria-expanded')).toBe('false');
  });

  it('has five entries, in order, each with its title in bold and its one-line explanation', () => {
    mount();
    open();
    expect(CUADRAR_FLOWS).toEqual(['count', 'recalc', 'split', 'order', 'history']);
    expect(items().map((i) => i.querySelector('b')!.firstChild!.textContent)).toEqual(TITLES);
    expect(items().map((i) => i.querySelector('.meta')!.textContent)).toEqual([
      'Pones la existencia de un insumo en lo que tienes en la mano. No cambia costos.',
      'Cuadra las existencias con la receta de hoy, pedido por pedido. No cambia costos.',
      'Lo separa en varios insumos sin perder el historial.',
      'Lo gastado en un artículo, aunque ya se entregó. Corrige existencias y costo.',
      'Cada una con «Deshacer».',
    ]);
    expect(items().map((i) => i.getAttribute('data-testid'))).toEqual(CUADRAR_FLOWS.map((f) => `cuadrar-${f}`));
    // The history is set apart by a rule, like the mockup.
    expect(items()[4]!.closest('li')!.className).toContain('cua-h');
    expect(items()[3]!.closest('li')!.className).not.toContain('cua-h');
  });

  it('shows the pill «N no cuadran» only on the second entry and only when N is above zero', () => {
    mount(0);
    open();
    expect(document.querySelector('.chip')).toBeNull();
    cleanup();
    mount(3);
    open();
    const pills = [...document.querySelectorAll('.chip')];
    expect(pills.map((p) => p.textContent)).toEqual(['3 no cuadran']);
    expect(items()[1]!.contains(pills[0]!)).toBe(true);
    expect(pills[0]!.className).toContain('warn');
    cleanup();
    mount(1);
    open();
    expect(document.querySelector('.chip')!.textContent).toBe('1 no cuadra');
  });

  it('puts the focus on the first entry when it opens; arrows, Home and End move between entries', () => {
    mount();
    open();
    expect(document.activeElement).toBe(items()[0]);
    fireEvent.keyDown(items()[0]!, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items()[1]);
    fireEvent.keyDown(items()[1]!, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items()[2]);
    fireEvent.keyDown(items()[2]!, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(items()[1]);
    fireEvent.keyDown(items()[1]!, { key: 'End' });
    expect(document.activeElement).toBe(items()[4]);
    fireEvent.keyDown(items()[4]!, { key: 'ArrowDown' }); // wraps to the first
    expect(document.activeElement).toBe(items()[0]);
    fireEvent.keyDown(items()[0]!, { key: 'ArrowUp' }); // and back to the last
    expect(document.activeElement).toBe(items()[4]);
    fireEvent.keyDown(items()[4]!, { key: 'Home' });
    expect(document.activeElement).toBe(items()[0]);
  });

  it('Esc closes it, gives the focus back to the button and does not reach the screen behind (the drawer closes with Esc too)', () => {
    const behind = vi.fn();
    document.addEventListener('keydown', behind);
    mount();
    open();
    fireEvent.keyDown(items()[2]!, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(button());
    expect(behind).not.toHaveBeenCalled();
    document.removeEventListener('keydown', behind);
  });

  it('a click outside closes it, and a click inside the menu does not', () => {
    render(<><CuadrarMenu mismatches={0} onPick={() => undefined} /><p>fuera</p></>);
    open();
    fireEvent.mouseDown(screen.getByRole('menu'));
    expect(screen.getByRole('menu')).toBeTruthy();
    fireEvent.mouseDown(screen.getByText('fuera'));
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('Tab leaves the menu and closes it', () => {
    mount();
    open();
    fireEvent.keyDown(items()[0]!, { key: 'Tab' });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('ArrowDown on the closed button opens it on the first entry', () => {
    mount();
    fireEvent.keyDown(button(), { key: 'ArrowDown' });
    expect(screen.getByRole('menu')).toBeTruthy();
    expect(document.activeElement).toBe(items()[0]);
  });

  it('choosing an entry says which one, closes the menu and leaves the focus on the button (the entry is gone)', () => {
    const picked: CuadrarFlow[] = [];
    mount(2, (f) => picked.push(f));
    for (const [n, flow] of CUADRAR_FLOWS.entries()) {
      open();
      fireEvent.click(within(screen.getByRole('menu')).getAllByRole('menuitem')[n]!);
      expect(picked.at(-1)).toBe(flow);
      expect(screen.queryByRole('menu')).toBeNull();
      expect(document.activeElement).toBe(button());
    }
    expect(picked).toEqual([...CUADRAR_FLOWS]);
  });
});
