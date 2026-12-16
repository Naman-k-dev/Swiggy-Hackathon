-- Phase 10 schema: CampusPool, Wallet, Planner, Rewards, Copilot, Timetable,
-- Nutrition, Map config, Best Basket, Event Catering.
-- NOTE (honest status): authored for review; NOT applied to the remote project
-- by this commit. Apply via Supabase CLI/dashboard only after review and backup.
-- All money is stored as integer paise. No financial transactions are created.

create extension if not exists pgcrypto;

-- CampusPool (simulation-only coordination between circles)
create table if not exists public.campus_pools (
  id uuid primary key default gen_random_uuid(),
  initiating_circle_id uuid not null references public.circles(id) on delete cascade,
  restaurant_id text not null,
  pickup_location text not null,
  status text not null check (status in ('proposed','approval_pending','open','locked','finalized','cancelled','expired')),
  cutoff_time timestamptz not null,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.campus_pool_participants (
  pool_id uuid not null references public.campus_pools(id) on delete cascade,
  circle_id uuid not null references public.circles(id) on delete cascade,
  individual_subtotal_paise integer not null default 0 check (individual_subtotal_paise >= 0),
  constraint campus_pool_participants_pkey primary key (pool_id, circle_id)
);

-- Personal budget tracker (NOT a stored-value wallet)
create table if not exists public.food_budgets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  weekly_budget_paise integer not null default 0 check (weekly_budget_paise >= 0),
  monthly_budget_paise integer not null default 0 check (monthly_budget_paise >= 0),
  category_limits_paise jsonb not null default '{}'::jsonb,
  warning_threshold_pct integer not null default 80 check (warning_threshold_pct between 0 and 100),
  updated_at timestamptz not null default now()
);

create table if not exists public.food_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  category text not null,
  amount_paise integer not null check (amount_paise >= 0),
  expense_date date not null,
  is_verified_order boolean not null default false,
  idempotency_key text,
  created_at timestamptz not null default now()
);
create unique index if not exists food_expenses_idempotency_uidx
  on public.food_expenses (user_id, idempotency_key) where idempotency_key is not null;
create index if not exists food_expenses_user_date_idx on public.food_expenses (user_id, expense_date desc);

-- Weekly meal planner
create table if not exists public.weekly_meal_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, week_start_date)
);
create table if not exists public.weekly_meal_plan_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.weekly_meal_plans(id) on delete cascade,
  day_of_week text not null,
  meal_type text not null,
  is_locked boolean not null default false,
  restaurant_id text,
  dish_name text,
  estimated_price_paise integer not null default 0 check (estimated_price_paise >= 0),
  is_veg boolean not null default true
);

-- Rewards (virtual demonstration points only; no monetary value)
create table if not exists public.reward_achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  badge_id text not null,
  unique_event_id text not null,
  earned_at timestamptz not null default now(),
  constraint reward_achievements_unique_event unique (user_id, unique_event_id)
);

-- Copilot (conversations + unapplied action proposals)
create table if not exists public.copilot_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.copilot_action_proposals (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.copilot_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  tool_name text not null,
  payload jsonb not null default '{}'::jsonb,
  requires_confirmation boolean not null default true,
  status text not null default 'pending' check (status in ('pending','confirmed','rejected','applied')),
  created_at timestamptz not null default now()
);

-- Timetable availability (private; aggregates are computed server-side)
create table if not exists public.timetable_availabilities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  day_of_week text not null check (day_of_week in ('Mon','Tue','Wed','Thu','Fri','Sat','Sun')),
  free_start_time text not null,
  free_end_time text not null,
  created_at timestamptz not null default now()
);
create index if not exists timetable_user_day_idx on public.timetable_availabilities (user_id, day_of_week);

create table if not exists public.nutrition_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  prefer_high_protein boolean not null default false,
  prefer_low_calorie boolean not null default false,
  avoid_ingredients text[] not null default '{}',
  updated_at timestamptz not null default now()
);

-- Map config (organizer-configured, verified pickup locations only)
create table if not exists public.campus_map_pickup_locations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null,
  building_code text,
  pickup_point_description text,
  is_verified boolean not null default false,
  created_at timestamptz not null default now()
);

-- Event catering (planning estimates/enquiries only; capacity unconfirmed until provider confirms)
create table if not exists public.campus_events (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references auth.users(id) on delete restrict,
  event_name text not null,
  event_type text not null,
  event_date date not null,
  expected_attendance integer not null check (expected_attendance between 20 and 500),
  confirmed_attendance integer not null default 0 check (confirmed_attendance >= 0),
  per_person_budget_paise integer not null check (per_person_budget_paise >= 0),
  total_budget_paise integer not null check (total_budget_paise >= 0),
  status text not null default 'planning' check (status in ('planning','menu_proposed','approved','completed','cancelled')),
  created_at timestamptz not null default now()
);

-- RLS: owner-only for private tables; circle-scoped reads handled by app authz + policies below.
alter table public.campus_pools enable row level security;
alter table public.campus_pool_participants enable row level security;
alter table public.food_budgets enable row level security;
alter table public.food_expenses enable row level security;
alter table public.weekly_meal_plans enable row level security;
alter table public.weekly_meal_plan_items enable row level security;
alter table public.reward_achievements enable row level security;
alter table public.copilot_conversations enable row level security;
alter table public.copilot_action_proposals enable row level security;
alter table public.timetable_availabilities enable row level security;
alter table public.nutrition_preferences enable row level security;
alter table public.campus_map_pickup_locations enable row level security;
alter table public.campus_events enable row level security;

create policy "budgets owner only" on public.food_budgets for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "expenses owner only" on public.food_expenses for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "plans owner only" on public.weekly_meal_plans for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "plan items via plan owner" on public.weekly_meal_plan_items for all
  using (exists (select 1 from public.weekly_meal_plans p where p.id = plan_id and p.user_id = auth.uid()))
  with check (exists (select 1 from public.weekly_meal_plans p where p.id = plan_id and p.user_id = auth.uid()));
create policy "rewards owner only" on public.reward_achievements for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "copilot owner only" on public.copilot_conversations for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "copilot proposals owner only" on public.copilot_action_proposals for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "timetable owner only" on public.timetable_availabilities for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "nutrition owner only" on public.nutrition_preferences for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "events organizer manages" on public.campus_events for all
  using (auth.uid() = organizer_id) with check (auth.uid() = organizer_id);
-- Authenticated users may read verified pickup locations; writes require organizer role (enforced in app + future role table).
create policy "verified pickup locations readable" on public.campus_map_pickup_locations for select
  using (is_verified = true and auth.uid() is not null);
-- Pool rows are readable by the creator and initiating-circle admins; stricter circle-membership checks live in app authz.
create policy "pools creator manages" on public.campus_pools for all
  using (auth.uid() = created_by) with check (auth.uid() = created_by);
create policy "pool participants creator manages" on public.campus_pool_participants for all
  using (exists (select 1 from public.campus_pools p where p.id = pool_id and p.created_by = auth.uid()))
  with check (exists (select 1 from public.campus_pools p where p.id = pool_id and p.created_by = auth.uid()));
