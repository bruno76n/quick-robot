-- Ronda 12 «costo real de existencias», review of phase F (mejoras/ronda-12.md §3–§4). Only adds: the real cost of one good piece of a
-- print, written from now on with everything the piece adds (supplies included). Every print that exists stays null, so «Última placa»
-- and the reference cost ignore them and no number changes until a new plate. Back up before applying (docs/11).
ALTER TABLE "print_run" ADD COLUMN "real_cost_cents" numeric(14, 4);--> statement-breakpoint
ALTER TABLE "print_run" ADD CONSTRAINT "print_run_real_cost" CHECK ("print_run"."real_cost_cents" is null or "print_run"."real_cost_cents" >= 0);