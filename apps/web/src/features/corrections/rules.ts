// Which items of an order can have what they spent corrected: one piece with a product (never a set), docs/12 › correctOrderConsumption.
export const isCorrectableItem = <T extends { kind: string; productId: string | null }>(i: T) => i.kind === 'piece' && i.productId !== null;

/** An order whose spent supplies can be corrected: not cancelled and with at least one correctable item (the rule of «Insumos gastados» on the order and of «Corregir un pedido» in Cuadrar). */
export const isCorrectableOrder = <T extends { status: string; items: readonly { kind: string; productId: string | null }[] }>(o: T) => o.status !== 'cancelled' && o.items.some(isCorrectableItem);
