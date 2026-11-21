// Which items of an order can have what they spent corrected: one piece with a product (never a set), docs/12 › correctOrderConsumption.
export const isCorrectableItem = <T extends { kind: string; productId: string | null }>(i: T) => i.kind === 'piece' && i.productId !== null;
