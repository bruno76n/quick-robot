-- Ronda 5 (mejoras/ronda-5.md §3). Additive only: a nullable column, a new table, a column with 0 and supply.used_in with 'piece' for
-- everything that exists. Back up before applying (docs/11); packages/db/test/migration-batches.test.ts checks it with the mockup backup.
CREATE TABLE "order_supply" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"supply_id" uuid NOT NULL,
	"quantity" numeric(12, 2) NOT NULL,
	"unit_cost_cents" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "order_supply_ws_order_supply" UNIQUE("workspace_id","order_id","supply_id"),
	CONSTRAINT "order_supply_quantity" CHECK ("order_supply"."quantity" > 0)
);
--> statement-breakpoint
ALTER TABLE "supply" ADD COLUMN "used_in" text DEFAULT 'piece' NOT NULL;--> statement-breakpoint
ALTER TABLE "supply_movement" ADD COLUMN "reason" text;--> statement-breakpoint
ALTER TABLE "line_item" ADD COLUMN "print_batches" jsonb;--> statement-breakpoint
ALTER TABLE "sale" ADD COLUMN "order_supplies_cost_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "order_supply" ADD CONSTRAINT "order_supply_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_supply" ADD CONSTRAINT "order_supply_order_fk" FOREIGN KEY ("workspace_id","order_id") REFERENCES "public"."order"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_supply" ADD CONSTRAINT "order_supply_supply_fk" FOREIGN KEY ("workspace_id","supply_id") REFERENCES "public"."supply"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "order_supply_ws_order" ON "order_supply" USING btree ("workspace_id","order_id");--> statement-breakpoint
CREATE INDEX "order_supply_ws_supply" ON "order_supply" USING btree ("workspace_id","supply_id");--> statement-breakpoint
ALTER TABLE "supply" ADD CONSTRAINT "supply_used_in" CHECK ("supply"."used_in" in ('piece', 'order'));