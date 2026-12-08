-- Ronda 10 (mejoras/ronda-10.md §3): printing a piece in another filament. Adds the density of each material, the filaments changed
-- on a print or an item (null = the piece's own) and the combination of filaments of each movement of Existencias ('' = the piece's own),
-- and counts Existencias per piece and combination. Everything already saved is in the piece's own filament, so no movement or number
-- changes. Materials that exist with those names get their density by default (PLA 1.24 · PETG 1.27 · ABS 1.04 · ASA 1.07 · TPU 1.21 ·
-- PC 1.20 · Nylon 1.14; also «PLA+», «PLA Silk», «TPU 95A»…, not «PCTG»). Back up before applying (docs/11);
-- packages/db/test/migration-filament-overrides.test.ts runs it with the mockup backup.
ALTER TABLE "catalog_item" ADD COLUMN "density" numeric(4, 2);--> statement-breakpoint
ALTER TABLE "line_item" ADD COLUMN "filament_overrides" jsonb;--> statement-breakpoint
ALTER TABLE "print_run" ADD COLUMN "filament_overrides" jsonb;--> statement-breakpoint
ALTER TABLE "stock_movement" ADD COLUMN "fil_key" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "catalog_item" ADD CONSTRAINT "catalog_item_density" CHECK ("catalog_item"."density" is null or ("catalog_item"."density" >= 0.5 and "catalog_item"."density" <= 3));--> statement-breakpoint
UPDATE "catalog_item" c SET "density" = d."density"
FROM (VALUES ('pla', 1.24), ('petg', 1.27), ('abs', 1.04), ('asa', 1.07), ('tpu', 1.21), ('pc', 1.20), ('nylon', 1.14)) AS d("base", "density")
WHERE c."kind" = 'material' AND c."density" IS NULL AND (c."name_key" = d."base" OR c."name_key" ~ ('^' || d."base" || '[^a-z0-9]'));--> statement-breakpoint
DROP VIEW "stock_levels";--> statement-breakpoint
CREATE VIEW "stock_levels" AS
SELECT p.workspace_id, p.id AS product_id, COALESCE(m.fil_key, '') AS fil_key, GREATEST(COALESCE(SUM(m.qty), 0), 0)::numeric(14, 0) AS physical, MAX(m.on) AS last_on
FROM product p
LEFT JOIN stock_movement m ON m.workspace_id = p.workspace_id AND m.product_id = p.id
WHERE p.deleted_at IS NULL
GROUP BY p.workspace_id, p.id, COALESCE(m.fil_key, '');
