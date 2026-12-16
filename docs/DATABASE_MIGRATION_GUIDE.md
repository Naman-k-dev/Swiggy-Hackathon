# Database Migration Guide — Swiggy Campus Circles (Phase 10)

## Existing Migrations (in `supabase/migrations/`)
- `20261123_circlematch_schema.sql`
- `20261123_circlevote_order_rescue.sql`
- `20261123_initial_schema.sql`
- `20261123_security_hardening.sql`
- `20261125_checkpoint1_schema.sql`
- `20261125_competition_readiness_sync.sql`
- `20261126_phase8_buddymatch_circleguard.sql`
- `20261127_phase9_campus_pilot_lab.sql`

## Phase 10 Migration Status
**No remote Phase 10 migration has been applied.** The application currently uses local/demo storage fallbacks with schema-readiness probing.

Proposed Phase 10 entities (when ready to deploy):
- `campus_pools` (id, initiating_circle_id, status, cutoff_time, created_at)
- `campus_pool_participants` (pool_id, circle_id, individual_subtotal_paise)
- `food_budgets` (user_id, monthly_budget_paise, weekly_budget_paise)
- `food_expenses` (id, user_id, amount_paise, date, is_verified_order, idempotency_key UNIQUE)
- `weekly_meal_plans` (id, user_id, week_start_date)
- `weekly_meal_plan_items` (plan_id, day, meal_type, is_locked, estimated_price_paise)
- `reward_achievements` (id, user_id, badge_id, unique_event_id UNIQUE)
- `copilot_action_proposals` (id, user_id, tool, payload, requires_confirmation)
- `timetable_availabilities` (user_id, day_of_week, free_start_time, free_end_time)
- `nutrition_preferences` (user_id, prefer_high_protein, avoid_ingredients)
- `campus_events` (id, organizer_id, expected_attendance, per_person_budget_paise)

All tables require RLS policies restricting read/write access to the authenticated owner (or circle members for pool/event tables). `food_budgets` and `food_expenses` must never be readable by circle admins.
