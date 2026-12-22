-- Ronda 11 «opciones que son productos» (mejoras/ronda-11.md §5). Only adds, with defaults that give what there is today: a group asks for one
-- (pick_count 1, no repeats); an option uses a supply when it has one and nothing otherwise (its typed cost), one unit; the options chosen on an
-- item get count 1; an order item may be the pieces an option of another item uses (option_of, null for every item that exists); and a stock
-- movement may say a piece left as an option ('option'). Every number stays the same. Back up before applying (docs/11);
-- packages/db/test/migration-option-products.test.ts runs it with the mockup backup and with ronda 10's options.
ALTER TABLE "stock_movement" DROP CONSTRAINT "stock_movement_kind";--> statement-breakpoint
ALTER TABLE "product_option" ADD COLUMN "kind" text DEFAULT 'supply' NOT NULL;--> statement-breakpoint
ALTER TABLE "product_option" ADD COLUMN "product_id" uuid;--> statement-breakpoint
ALTER TABLE "product_option" ADD COLUMN "fil_key" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "product_option" ADD COLUMN "units" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "product_option_group" ADD COLUMN "pick_count" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "product_option_group" ADD COLUMN "allow_repeat" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "line_item" ADD COLUMN "option_of" uuid;--> statement-breakpoint
ALTER TABLE "product_option" ADD CONSTRAINT "product_option_product_fk" FOREIGN KEY ("workspace_id","product_id") REFERENCES "public"."product"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "product_option_ws_product" ON "product_option" USING btree ("workspace_id","product_id");--> statement-breakpoint
ALTER TABLE "product_option" ADD CONSTRAINT "product_option_kind" CHECK ("product_option"."kind" in ('supply', 'product', 'none') and ("product_option"."kind" <> 'product' or "product_option"."product_id" is not null));--> statement-breakpoint
ALTER TABLE "product_option" ADD CONSTRAINT "product_option_units" CHECK ("product_option"."units" between 1 and 1000);--> statement-breakpoint
ALTER TABLE "product_option_group" ADD CONSTRAINT "product_option_group_pick_count" CHECK ("product_option_group"."pick_count" between 1 and 20);--> statement-breakpoint
ALTER TABLE "stock_movement" ADD CONSTRAINT "stock_movement_kind" CHECK ("stock_movement"."kind" in ('initial', 'print', 'order_print', 'sale', 'return', 'delivery', 'adjustment', 'option'));--> statement-breakpoint
UPDATE "product_option" SET "kind" = 'none' WHERE "supply_id" IS NULL;--> statement-breakpoint
UPDATE "line_item" SET "options" = (SELECT jsonb_agg(CASE WHEN e ? 'count' THEN e ELSE e || '{"count": 1}'::jsonb END ORDER BY i) FROM jsonb_array_elements("options") WITH ORDINALITY AS x(e, i))
  WHERE "options" IS NOT NULL AND jsonb_typeof("options") = 'array' AND jsonb_array_length("options") > 0;
