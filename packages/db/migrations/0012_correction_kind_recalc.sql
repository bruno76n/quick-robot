-- Ronda 7, ajuste (mejoras/ronda-7-ajuste.md §3). Only widens a CHECK: the new correction kind `recalc_consumption`. No data changes.
-- Back up before applying (docs/11); packages/db/test/migration-corrections.test.ts keeps checking 0011 and the full set with the mockup backup.
ALTER TABLE "correction" DROP CONSTRAINT "correction_kind";--> statement-breakpoint
ALTER TABLE "correction" ADD CONSTRAINT "correction_kind" CHECK ("correction"."kind" in ('split_supply', 'order_consumption', 'recipe_change', 'recalc_consumption'));