// Cancelling an order (docs/04 §7, ronda 7 §2.6): what happens to the deposit and to the filament already spent.

export type RefundKind = 'all' | 'none' | 'partial';
export interface CancelOutcome { kind: RefundKind; /** Deposit kept by the business: an income with no cost. */ retained: number; /** retained − loss. */ profitEffect: number }

/** The caller guarantees 0 ≤ refund ≤ paid (`REFUND_EXCEEDS_PAID`). */
export function cancelOutcome(paid: number, refund: number, loss: number): CancelOutcome {
  const retained = paid - refund;
  const kind: RefundKind = paid > 0 && refund >= paid ? 'all' : refund <= 0 ? 'none' : 'partial';
  return { kind, retained, profitEffect: retained - loss };
}

/** Net margin: retained deposits are income of the business but not sales (§2.6). */
export const netMarginPct = (net: number, salesIncome: number, retained: number) => {
  const income = salesIncome + retained;
  return income ? (net / income) * 100 : 0;
};
