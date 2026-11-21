// Quotes (docs/04 §7, ronda 7 §2.7): a price for a customer that is not an order. Cost is the formula of §2 with today's prices.
import { costProduct, type CostSettings, type PrinterCost, type ProductCostInput } from './costs';
import { floorPrice } from './pricing';

export interface QuoteLine { qty: number; price: number; cost: number }
export interface QuoteTotals { total: number; cost: number; profit: number; marginPct: number }

export function quoteTotals(lines: readonly QuoteLine[]): QuoteTotals {
  const total = lines.reduce((a, l) => a + l.qty * l.price, 0);
  const cost = lines.reduce((a, l) => a + l.qty * l.cost, 0);
  const profit = total - cost;
  return { total, cost, profit, marginPct: total ? (profit / total) * 100 : 0 };
}

export interface ColorBase extends Omit<ProductCostInput, 'filaments' | 'hours'> {
  /** Grams of the filament being swapped. */
  grams: number;
  /** The rest of the piece's filaments, which stay as they are. */
  others?: readonly { grams: number; costPerGram: number }[];
}
export interface ColorChoice { id: string; costPerGram: number; /** Typed by the person: the system does not know how long each color takes. */ hours: number }
export interface ColorOption { id: string; hours: number; cost: number; /** Whole pesos, rounded up, keeping the minimum margin. */ minPrice: number }

/** "Comparar colores": the cost and minimum price of one piece in each filament of the same material. */
export function colorOptions(base: ColorBase, choices: readonly ColorChoice[], printers: readonly PrinterCost[], s: CostSettings, minMarginPct: number): ColorOption[] {
  return choices.map((c) => {
    const cost = costProduct({ ...base, hours: c.hours, filaments: [{ grams: base.grams, costPerGram: c.costPerGram }, ...(base.others ?? [])] }, printers, s).total;
    return { id: c.id, hours: c.hours, cost, minPrice: Math.ceil(floorPrice(cost, minMarginPct)) };
  });
}
