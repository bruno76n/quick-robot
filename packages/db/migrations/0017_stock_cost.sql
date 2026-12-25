-- Ronda 12 «costo real de existencias» (mejoras/ronda-12.md §5). Only adds: every stock movement may say the cost of one piece it entered or
-- left with (null for everything that exists: it reads at the piece's cost, as today), and a shelf may keep the cost its pieces from before
-- are worth once a costed entry arrives (no row for any shelf today). Every number stays the same. Back up before applying (docs/11);
-- packages/db/test/migration-stock-cost.test.ts runs it with the mockup backup and with ronda 10's plates.
CREATE TABLE "stock_opening" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"fil_key" text DEFAULT '' NOT NULL,
	"cost_cents" numeric(14, 4) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_opening_ws_shelf" UNIQUE("workspace_id","product_id","fil_key"),
	CONSTRAINT "stock_opening_cost" CHECK ("stock_opening"."cost_cents" >= 0)
);
--> statement-breakpoint
ALTER TABLE "stock_movement" ADD COLUMN "unit_cost_cents" numeric(14, 4);--> statement-breakpoint
ALTER TABLE "stock_opening" ADD CONSTRAINT "stock_opening_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_opening" ADD CONSTRAINT "stock_opening_product_fk" FOREIGN KEY ("workspace_id","product_id") REFERENCES "public"."product"("workspace_id","id") ON DELETE no action ON UPDATE no action;