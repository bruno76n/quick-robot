-- Ronda 6 (mejoras/ronda-6.md §3). Additive only: a nullable column (print_run.order_id already exists) and two columns with 0.
-- Back up before applying (docs/11); packages/db/test/migration-failures.test.ts checks it with the mockup backup.
ALTER TABLE "print_run" ADD COLUMN "loss_cents" integer;--> statement-breakpoint
ALTER TABLE "sale" ADD COLUMN "failure_reserve_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "sale" ADD COLUMN "failure_cost_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "print_run" ADD CONSTRAINT "print_run_loss" CHECK ("print_run"."loss_cents" is null or "print_run"."loss_cents" >= 0);