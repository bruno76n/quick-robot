-- Ronda 12 adjustment «costo del pedido al entregarse» (docs/decisiones.md). Only adds: the cost of one piece of each shelf an order item
-- takes from Existencias, as it was costed, so delivering moves the sale to the average those pieces leave with. Every item that exists stays
-- null and delivers as before. Back up before applying (docs/11).
ALTER TABLE "line_item" ADD COLUMN "stock_costs" jsonb;