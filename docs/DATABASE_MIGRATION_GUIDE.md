# Database Migration Guide — Swiggy Campus Circles (Phase 11)

## Required Dependency Order (DO NOT run `20261123_*` alphabetically!)

Several `20261123_*` files share the same date prefix, and `20261123_circlematch_schema.sql` / `20261123_circlevote_order_rescue.sql` depend on `public.circles` and `public.ordering_sessions` created in `20261123_initial_schema.sql`.

Run migrations in this exact order:

1. `supabase/migrations/20261123_initial_schema.sql`
2. `supabase/migrations/20261123_security_hardening.sql`
3. `supabase/migrations/20261123_circlematch_schema.sql`
4. `supabase/migrations/20261123_circlevote_order_rescue.sql`
5. `supabase/migrations/20261125_checkpoint1_schema.sql`
6. `supabase/migrations/20261125_competition_readiness_sync.sql`
7. `supabase/migrations/20261126_phase8_buddymatch_circleguard.sql`
8. `supabase/migrations/20261127_phase9_campus_pilot_lab.sql`
9. `supabase/migrations/20261216_phase10_ecosystem.sql`
10. `supabase/migrations/20261217_phase11_hardening.sql`

## Remote Migration Status
**Remote Supabase credentials and `supabase` CLI are not configured on this fresh workspace.**
- Always create a database backup before applying migrations to production.
- Never disable RLS to resolve errors.
- Verify RLS policies with two independent authenticated accounts after applying.
- Until remote migrations are applied, `src/lib/supabase/cloud-sync.ts` checks table readiness and falls back cleanly without crashing.
