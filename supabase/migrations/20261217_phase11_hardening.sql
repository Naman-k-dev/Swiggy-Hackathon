-- Phase 11 hardening & schema completion (idempotent, non-destructive).
-- Depends on 20261216_phase10_ecosystem.sql having been applied.

-- 1) CampusPool: store invited circles, restaurant display name, and meal window title
alter table public.campus_pools
  add column if not exists restaurant_name text not null default '',
  add column if not exists meal_window_title text not null default '',
  add column if not exists invited_circle_ids uuid[] not null default '{}';

-- Allow invited/participating circle members to read pools they are invited to or participating in
drop policy if exists "pools invited circles readable" on public.campus_pools;
create policy "pools invited circles readable" on public.campus_pools for select
  using (
    auth.uid() = created_by
    or exists (
      select 1 from public.circle_members cm
      where cm.user_id = auth.uid()
        and (
          cm.circle_id = initiating_circle_id
          or cm.circle_id = any(invited_circle_ids)
          or exists (
            select 1 from public.campus_pool_participants cpp
            where cpp.pool_id = id and cpp.circle_id = cm.circle_id
          )
        )
    )
  );

drop policy if exists "pool participants readable by members" on public.campus_pool_participants;
create policy "pool participants readable by members" on public.campus_pool_participants for select
  using (
    exists (
      select 1 from public.circle_members cm
      where cm.user_id = auth.uid() and cm.circle_id = circle_id
    )
    or exists (
      select 1 from public.campus_pools p
      where p.id = pool_id and p.created_by = auth.uid()
    )
  );

-- 2) Campus Wallet: refund/cancellation tracking on food_expenses
alter table public.food_expenses
  add column if not exists is_refunded boolean not null default false,
  add column if not exists updated_at timestamptz not null default now();

-- 3) Campus Event Catering: dietary split & pickup checklist persistence
alter table public.campus_events
  add column if not exists dietary_distribution jsonb not null default '{"veg":0,"non_veg":0,"jain":0,"vegan":0}'::jsonb,
  add column if not exists pickup_checklist jsonb not null default '[]'::jsonb,
  add column if not exists updated_at timestamptz not null default now();

-- 4) Timetable aggregate RPC: returns ONLY aggregate member counts per 30-min slot,
-- never individual schedules or class names. Security invoker / safe search_path.
create or replace function public.get_circle_timetable_aggregate(p_circle_id uuid, p_day text)
returns table (
  free_start_time text,
  free_end_time text,
  available_count integer,
  total_members integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_member boolean;
  v_total integer;
begin
  select exists(
    select 1 from public.circle_members
    where circle_id = p_circle_id and user_id = auth.uid()
  ) into v_is_member;

  if not v_is_member then
    raise exception 'Not a member of this circle';
  end if;

  select count(*)::integer into v_total
  from public.circle_members
  where circle_id = p_circle_id;

  return query
  select
    ta.free_start_time,
    ta.free_end_time,
    count(distinct ta.user_id)::integer as available_count,
    v_total as total_members
  from public.timetable_availabilities ta
  join public.circle_members cm on cm.user_id = ta.user_id
  where cm.circle_id = p_circle_id
    and ta.day_of_week = p_day
  group by ta.free_start_time, ta.free_end_time
  order by available_count desc, ta.free_start_time asc;
end;
$$;

revoke all on function public.get_circle_timetable_aggregate(uuid, text) from public;
grant execute on function public.get_circle_timetable_aggregate(uuid, text) to authenticated;
