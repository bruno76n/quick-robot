-- Ronda 9 (mejoras/ronda-9.md §2.6 and §3). A category of expenses can be a purchase of material or equipment: money that went out that is
-- not subtracted from the profit again (its cost is already in every piece). Adds the flag and, in every workspace that has a list of
-- categories, creates «Compra de filamento», «Compra de insumos» and «Compra de equipo» marked as such (dated just before «Otros»; the screens list them before it); a category
-- that already has that name is only marked. No expense changes category and nothing is deleted. Back up before applying (docs/11);
-- packages/db/test/migration-material-purchase.test.ts runs it with the mockup backup.
ALTER TABLE "catalog_item" ADD COLUMN "is_material_purchase" boolean DEFAULT false NOT NULL;--> statement-breakpoint
INSERT INTO "catalog_item" ("id", "workspace_id", "kind", "name", "name_key", "is_material_purchase", "created_at", "updated_at")
SELECT gen_random_uuid(), w."id", 'expense_category', c."name", c."key", true,
  COALESCE((SELECT o."created_at" FROM "catalog_item" o WHERE o."workspace_id" = w."id" AND o."kind" = 'expense_category' AND o."name_key" = 'otros'), now()) - (4 - c."pos") * interval '1 millisecond', now()
FROM "workspace" w
CROSS JOIN (VALUES ('Compra de filamento', 'compra de filamento', 1), ('Compra de insumos', 'compra de insumos', 2), ('Compra de equipo', 'compra de equipo', 3)) AS c("name", "key", "pos")
WHERE EXISTS (SELECT 1 FROM "catalog_item" x WHERE x."workspace_id" = w."id" AND x."kind" = 'expense_category')
ON CONFLICT ("workspace_id", "kind", "name_key") DO UPDATE SET "is_material_purchase" = true, "updated_at" = now();
