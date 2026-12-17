-- Ronda 10 «producir y vender» (mejoras/ronda-10.md §5): plates, preparation, parts and options when selling. Only adds: the preparation of
-- each piece (0), the time of each colour (null), the plate of a print and its part and unit cost (null: every print that exists is a
-- print of one row), the ledger of parts waiting for the others, the option groups of a piece and the options chosen on an item (null).
-- With those defaults every number stays the same. Back up before applying (docs/11); packages/db/test/migration-plates.test.ts runs it
-- with the mockup backup.
CREATE TABLE "product_option" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"group_id" uuid NOT NULL,
	"name" text NOT NULL,
	"hex" text,
	"supply_id" uuid,
	"cost_cents" integer,
	"price_delta_cents" integer DEFAULT 0 NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "product_option_amounts" CHECK ("product_option"."price_delta_cents" >= 0 and ("product_option"."cost_cents" is null or "product_option"."cost_cents" >= 0))
);
--> statement-breakpoint
CREATE TABLE "product_option_group" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"name" text NOT NULL,
	"required" boolean DEFAULT true NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "product_option_group_ws_id" UNIQUE("workspace_id","id")
);
--> statement-breakpoint
CREATE TABLE "part_movement" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"slot" integer NOT NULL,
	"filament_id" uuid NOT NULL,
	"order_id" uuid,
	"order_item_id" uuid,
	"on" date NOT NULL,
	"kind" text NOT NULL,
	"qty" integer NOT NULL,
	"unit_cost_cents" numeric(14, 4) NOT NULL,
	"ref_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "part_movement_kind" CHECK ("part_movement"."kind" in ('print', 'assemble', 'discard')),
	CONSTRAINT "part_movement_slot" CHECK ("part_movement"."slot" >= 0)
);
--> statement-breakpoint
CREATE TABLE "print_plate" (
	"id" uuid PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"printer_id" uuid,
	"on" date NOT NULL,
	"real_minutes" numeric(10, 2),
	"real_grams" jsonb,
	"result" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "print_plate_ws_id" UNIQUE("workspace_id","id"),
	CONSTRAINT "print_plate_result" CHECK ("print_plate"."result" in ('ok', 'fail'))
);
--> statement-breakpoint
ALTER TABLE "product" ADD COLUMN "prep_minutes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "product_filament" ADD COLUMN "minutes" integer;--> statement-breakpoint
ALTER TABLE "line_item" ADD COLUMN "options" jsonb;--> statement-breakpoint
ALTER TABLE "print_run" ADD COLUMN "plate_id" uuid;--> statement-breakpoint
ALTER TABLE "print_run" ADD COLUMN "part_slot" integer;--> statement-breakpoint
ALTER TABLE "print_run" ADD COLUMN "unit_cost_cents" numeric(14, 4);--> statement-breakpoint
ALTER TABLE "product_option" ADD CONSTRAINT "product_option_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_option" ADD CONSTRAINT "product_option_group_fk" FOREIGN KEY ("workspace_id","group_id") REFERENCES "public"."product_option_group"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_option" ADD CONSTRAINT "product_option_supply_fk" FOREIGN KEY ("workspace_id","supply_id") REFERENCES "public"."supply"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_option_group" ADD CONSTRAINT "product_option_group_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_option_group" ADD CONSTRAINT "product_option_group_product_fk" FOREIGN KEY ("workspace_id","product_id") REFERENCES "public"."product"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "part_movement" ADD CONSTRAINT "part_movement_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "part_movement" ADD CONSTRAINT "part_movement_product_fk" FOREIGN KEY ("workspace_id","product_id") REFERENCES "public"."product"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "part_movement" ADD CONSTRAINT "part_movement_filament_fk" FOREIGN KEY ("workspace_id","filament_id") REFERENCES "public"."filament"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "part_movement" ADD CONSTRAINT "part_movement_order_fk" FOREIGN KEY ("workspace_id","order_id") REFERENCES "public"."order"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "part_movement" ADD CONSTRAINT "part_movement_item_fk" FOREIGN KEY ("workspace_id","order_item_id") REFERENCES "public"."line_item"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "print_plate" ADD CONSTRAINT "print_plate_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "print_plate" ADD CONSTRAINT "print_plate_printer_fk" FOREIGN KEY ("workspace_id","printer_id") REFERENCES "public"."printer"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "product_option_ws_group" ON "product_option" USING btree ("workspace_id","group_id");--> statement-breakpoint
CREATE INDEX "product_option_ws_supply" ON "product_option" USING btree ("workspace_id","supply_id");--> statement-breakpoint
CREATE INDEX "product_option_group_ws_product" ON "product_option_group" USING btree ("workspace_id","product_id");--> statement-breakpoint
CREATE INDEX "part_movement_ws_product" ON "part_movement" USING btree ("workspace_id","product_id");--> statement-breakpoint
CREATE INDEX "part_movement_ws_filament" ON "part_movement" USING btree ("workspace_id","filament_id");--> statement-breakpoint
CREATE INDEX "part_movement_ws_order" ON "part_movement" USING btree ("workspace_id","order_id");--> statement-breakpoint
CREATE INDEX "part_movement_ws_item" ON "part_movement" USING btree ("workspace_id","order_item_id");--> statement-breakpoint
CREATE INDEX "part_movement_ws_ref" ON "part_movement" USING btree ("workspace_id","ref_id");--> statement-breakpoint
CREATE INDEX "print_plate_ws_on" ON "print_plate" USING btree ("workspace_id","on");--> statement-breakpoint
CREATE INDEX "print_plate_ws_printer" ON "print_plate" USING btree ("workspace_id","printer_id");--> statement-breakpoint
ALTER TABLE "print_run" ADD CONSTRAINT "print_run_plate_fk" FOREIGN KEY ("workspace_id","plate_id") REFERENCES "public"."print_plate"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "print_run_ws_plate" ON "print_run" USING btree ("workspace_id","plate_id");--> statement-breakpoint
ALTER TABLE "product" ADD CONSTRAINT "product_prep_minutes" CHECK ("product"."prep_minutes" >= 0 and "product"."prep_minutes" <= 100000);--> statement-breakpoint
ALTER TABLE "product_filament" ADD CONSTRAINT "product_filament_minutes" CHECK ("product_filament"."minutes" is null or ("product_filament"."minutes" >= 0 and "product_filament"."minutes" <= 100000));--> statement-breakpoint
ALTER TABLE "print_run" ADD CONSTRAINT "print_run_part_slot" CHECK ("print_run"."part_slot" is null or "print_run"."part_slot" >= 0);