// What «Recalcular lo gastado» and «Dividir un insumo» (steps 2 and 3) share (ronda-9 §2.3): a titled section, the cards «Por pedido»
// (one per order, with what each dialog says about it) and the checkbox row. One markup for both; the classes are those of corrections.css.
import type { InputHTMLAttributes, ReactNode } from 'react';

/** A titled block of a dialog: a bold title, its line of help and the content. */
export function Section({ title, sub, children }: { title: ReactNode; sub: ReactNode; children: ReactNode }) {
  return <div className="fsec"><div className="fsec-h"><b>{title}</b><span className="meta">{sub}</span></div>{children}</div>;
}

export interface OrderCard { key: string; testId: string; title: ReactNode; meta: ReactNode; children: ReactNode }

/** The cards of the orders: «Pedido #5 · Llavero con nombre», its line («20 piezas · 3 nov») and what the dialog says about that order. */
export function OrderCards({ cards }: { cards: readonly OrderCard[] }) {
  return (
    <ul className="gas">
      {cards.map((c) => <li key={c.key} className="ga" data-testid={c.testId}><div className="ga-h"><b>{c.title}</b><span className="meta">{c.meta}</span></div>{c.children}</li>)}
    </ul>
  );
}

/** «Por pedido»: the section with its cards, or `empty` when no order has anything to say. */
export function ByOrder({ title, sub, empty, cards }: { title: ReactNode; sub: ReactNode; empty: ReactNode; cards: readonly OrderCard[] }) {
  return <Section title={title} sub={sub}>{cards.length ? <OrderCards cards={cards} /> : <p className="meta">{empty}</p>}</Section>;
}

/** A checkbox with its words (the supplies of «Recalcular lo gastado», «Corregir también el costo» of «Dividir»): the label is the click area. */
export function CheckRow({ className, children, ...box }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className' | 'children'> & { className: string; children: ReactNode }) {
  return <label className={className}><input type="checkbox" {...box} />{children}</label>;
}
