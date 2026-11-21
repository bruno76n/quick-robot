-- Ronda 7 (mejoras/ronda-7.md §3). Additive: new tables, nullable columns, two cost columns widened from integer to numeric(14,4)
-- (lossless: a split part can cost $0.885) and the supply_levels view that ignores replaced entries.
-- Back up before applying (docs/11); packages/db/test/migration-corrections.test.ts checks it with the mockup backup.
CREATE TABLE "correction" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"reason" text,
	"note" text,
	"summary" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"undone_at" timestamp with time zone,
	"undone_by" uuid,
	CONSTRAINT "correction_ws_id" UNIQUE("workspace_id","id"),
	CONSTRAINT "correction_kind" CHECK ("correction"."kind" in ('split_supply', 'order_consumption', 'recipe_change'))
);
--> statement-breakpoint
CREATE TABLE "cost_revision" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"correction_id" uuid NOT NULL,
	"line_item_id" uuid NOT NULL,
	"sale_item_id" uuid,
	"before_cents" numeric(14, 4) NOT NULL,
	"after_cents" numeric(14, 4) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quote" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"customer_id" uuid,
	"customer_name" text,
	"status" text DEFAULT 'draft' NOT NULL,
	"valid_until" date NOT NULL,
	"note" text,
	"order_id" uuid,
	"created_on" date NOT NULL,
	"sent_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "quote_ws_id" UNIQUE("workspace_id","id"),
	CONSTRAINT "quote_ws_number" UNIQUE("workspace_id","number"),
	CONSTRAINT "quote_status" CHECK ("quote"."status" in ('draft', 'sent', 'accepted', 'lost'))
);
--> statement-breakpoint
CREATE TABLE "quote_item" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"quote_id" uuid NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"product_id" uuid,
	"name" text NOT NULL,
	"quantity" integer NOT NULL,
	"price_cents" integer NOT NULL,
	"overrides" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"color_hours" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "quote_item_quantity" CHECK ("quote_item"."quantity" > 0)
);
--> statement-breakpoint
ALTER TABLE "supply" ALTER COLUMN "cost_cents" SET DATA TYPE numeric(14, 4);--> statement-breakpoint
ALTER TABLE "order_supply" ALTER COLUMN "unit_cost_cents" SET DATA TYPE numeric(14, 4);--> statement-breakpoint
ALTER TABLE "supply" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "supply" ADD COLUMN "split_from" uuid;--> statement-breakpoint
ALTER TABLE "supply_movement" ADD COLUMN "correction_id" uuid;--> statement-breakpoint
ALTER TABLE "supply_movement" ADD COLUMN "superseded_by" uuid;--> statement-breakpoint
ALTER TABLE "supply_movement" ADD COLUMN "line_item_id" uuid;--> statement-breakpoint
ALTER TABLE "print_run" ADD COLUMN "kind" text;--> statement-breakpoint
ALTER TABLE "correction" ADD CONSTRAINT "correction_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cost_revision" ADD CONSTRAINT "cost_revision_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cost_revision" ADD CONSTRAINT "cost_revision_correction_fk" FOREIGN KEY ("workspace_id","correction_id") REFERENCES "public"."correction"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote" ADD CONSTRAINT "quote_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote" ADD CONSTRAINT "quote_customer_fk" FOREIGN KEY ("workspace_id","customer_id") REFERENCES "public"."customer"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote" ADD CONSTRAINT "quote_order_fk" FOREIGN KEY ("workspace_id","order_id") REFERENCES "public"."order"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_item" ADD CONSTRAINT "quote_item_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_item" ADD CONSTRAINT "quote_item_quote_fk" FOREIGN KEY ("workspace_id","quote_id") REFERENCES "public"."quote"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quote_item" ADD CONSTRAINT "quote_item_product_fk" FOREIGN KEY ("workspace_id","product_id") REFERENCES "public"."product"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "correction_ws_created" ON "correction" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "cost_revision_ws_correction" ON "cost_revision" USING btree ("workspace_id","correction_id");--> statement-breakpoint
CREATE INDEX "cost_revision_ws_item" ON "cost_revision" USING btree ("workspace_id","line_item_id");--> statement-breakpoint
CREATE INDEX "quote_ws_status" ON "quote" USING btree ("workspace_id","status");--> statement-breakpoint
CREATE INDEX "quote_ws_customer" ON "quote" USING btree ("workspace_id","customer_id");--> statement-breakpoint
CREATE INDEX "quote_ws_order" ON "quote" USING btree ("workspace_id","order_id");--> statement-breakpoint
CREATE INDEX "quote_item_ws_quote" ON "quote_item" USING btree ("workspace_id","quote_id");--> statement-breakpoint
CREATE INDEX "quote_item_ws_product" ON "quote_item" USING btree ("workspace_id","product_id");--> statement-breakpoint
ALTER TABLE "supply" ADD CONSTRAINT "supply_split_from_fk" FOREIGN KEY ("workspace_id","split_from") REFERENCES "public"."supply"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supply_movement" ADD CONSTRAINT "supply_movement_correction_fk" FOREIGN KEY ("workspace_id","correction_id") REFERENCES "public"."correction"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supply_movement" ADD CONSTRAINT "supply_movement_superseded_fk" FOREIGN KEY ("workspace_id","superseded_by") REFERENCES "public"."correction"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "supply_ws_split_from" ON "supply" USING btree ("workspace_id","split_from");--> statement-breakpoint
CREATE INDEX "supply_movement_ws_correction" ON "supply_movement" USING btree ("workspace_id","correction_id");--> statement-breakpoint
CREATE INDEX "supply_movement_ws_superseded" ON "supply_movement" USING btree ("workspace_id","superseded_by");--> statement-breakpoint
CREATE INDEX "supply_movement_ws_item" ON "supply_movement" USING btree ("workspace_id","line_item_id");--> statement-breakpoint
ALTER TABLE "print_run" ADD CONSTRAINT "print_run_kind" CHECK ("print_run"."kind" is null or "print_run"."kind" in ('test', 'waste', 'fail'));--> statement-breakpoint
-- Stock ignores the entries a correction replaced (ronda 7 §2.1): stock = Σ movements that are still valid.
CREATE OR REPLACE VIEW "supply_levels" AS
SELECT s.workspace_id, s.id AS supply_id, COALESCE(SUM(m.qty), 0)::numeric(14, 2) AS stock
FROM supply s
LEFT JOIN supply_movement m ON m.workspace_id = s.workspace_id AND m.supply_id = s.id AND m.superseded_by IS NULL
WHERE s.deleted_at IS NULL
GROUP BY s.workspace_id, s.id;
