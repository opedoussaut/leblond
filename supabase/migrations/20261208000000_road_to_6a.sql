-- Road to 6A: an intermediate goal under the climber's long-term goal, the
-- details of a route attempt, and the climber's home equipment.
--
--   goal_milestones   an intermediate goal ("6a on auto-belay at a gym") under the
--                     profile's long-term route goal (profiles.target_route_grade).
--                     Not a second goal system: the long-term goal stays on the
--                     profile; a milestone only points to the programme followed
--                     for it. "Achieved" is never stored: the app computes it from
--                     route_ascents (lib/analytics/road-to-6a.ts). Owner-only.
--   route_ascents     + pump (0–10, self-reported), reached_pct (estimated share
--                     of the route climbed), stop_reason, moves (when counted).
--                     All optional: every existing ascent stays valid as is.
--   profiles          + home_equipment (a fixed list) and the heaviest
--                     kettlebell, so home séances only prescribe what is there.
--
-- Additive only: no existing row changes.

-- ── Intermediate goals ───────────────────────────────────────────────────
create table public.goal_milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  kind text not null default 'ROAD_TO_6A' check (kind in ('ROAD_TO_6A')),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  discipline text not null default 'ROUTE' check (discipline in ('ROUTE')),
  grade text not null check (grade = any (array[
    '5a','5a+','5b','5b+','5c','5c+','6a','6a+','6b','6b+','6c','6c+','7a','7a+','7b','7b+','7c','7c+'])),
  style text not null check (style in ('LEAD', 'TOPROPE', 'AUTOBELAY')),
  primary_gym_id uuid references public.gyms(id) on delete set null,
  secondary_gym_id uuid references public.gyms(id) on delete set null,
  plan_id uuid references public.training_plans(id) on delete set null,
  starts_on date not null check (starts_on between '2020-01-01' and '2100-12-31'),
  target_on date not null,
  horizon_on date not null,
  -- ACHIEVED is computed from the route log, never stored.
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'RECALIBRATE', 'ABANDONED')),
  notes text not null default '' check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint goal_milestones_dates check (target_on > starts_on and horizon_on >= target_on and horizon_on <= starts_on + 400),
  constraint goal_milestones_two_gyms check (secondary_gym_id is null or secondary_gym_id <> primary_gym_id)
);
-- One active Road to 6A per climber.
create unique index goal_milestones_one_active on public.goal_milestones (user_id, kind) where status <> 'ABANDONED';
create index goal_milestones_owner on public.goal_milestones (user_id, created_at desc);
create trigger goal_milestones_updated_at before update on public.goal_milestones
  for each row execute function public.set_updated_at();
comment on table public.goal_milestones is
  'Intermediate goals under the profile''s long-term goal (target_route_grade). Achievement is computed from route_ascents.';

alter table public.goal_milestones enable row level security;
revoke all on public.goal_milestones from anon, authenticated;
grant select, insert, delete on public.goal_milestones to authenticated;
grant update (name, primary_gym_id, secondary_gym_id, plan_id, target_on, horizon_on, status, notes) on public.goal_milestones to authenticated;

create policy goal_milestones_select on public.goal_milestones for select to authenticated
  using (user_id = auth.uid() and public.is_active_beta_user());
create policy goal_milestones_insert on public.goal_milestones for insert to authenticated
  with check (user_id = auth.uid() and public.is_active_beta_user()
    and (plan_id is null or exists (select 1 from public.training_plans p where p.id = plan_id and p.user_id = auth.uid())));
create policy goal_milestones_update on public.goal_milestones for update to authenticated
  using (user_id = auth.uid() and public.is_active_beta_user())
  with check (user_id = auth.uid() and public.is_active_beta_user()
    and (plan_id is null or exists (select 1 from public.training_plans p where p.id = plan_id and p.user_id = auth.uid())));
create policy goal_milestones_delete on public.goal_milestones for delete to authenticated
  using (user_id = auth.uid() and public.is_active_beta_user());

-- ── Details of a route attempt ───────────────────────────────────────────
alter table public.route_ascents
  add column pump smallint check (pump is null or pump between 0 and 10),
  add column reached_pct smallint check (reached_pct is null or reached_pct between 0 and 100),
  add column stop_reason text check (stop_reason is null or stop_reason in
    ('PUMP', 'FINGERS_OPENING', 'TECHNIQUE', 'FEAR', 'PAIN', 'BREATH', 'OTHER')),
  add column moves smallint check (moves is null or moves between 1 and 300);
comment on column public.route_ascents.pump is 'Forearm pump felt at the end of the climb, 0 = none … 10 = maximal (self-reported estimate).';
comment on column public.route_ascents.reached_pct is 'Estimated share of the route climbed, in percent (100 = topped).';
comment on column public.route_ascents.stop_reason is 'Main reason for stopping, when the route was not climbed clean.';
grant update (pump, reached_pct, stop_reason, moves) on public.route_ascents to authenticated;

-- ── Home equipment ───────────────────────────────────────────────────────
alter table public.profiles
  add column home_equipment text[] not null default '{}',
  add column home_kettlebell_max_kg smallint check (home_kettlebell_max_kg is null or home_kettlebell_max_kg between 2 and 64);
alter table public.profiles add constraint profiles_home_equipment_check
  check (home_equipment <@ array['PULL_UP_BAR', 'DIP_BARS', 'KETTLEBELL', 'BANDS', 'PULLEY', 'NO_HANG', 'EDGE_20', 'EDGE_12',
    'HANGBOARD', 'CAMPUS_BOARD', 'HOME_WALL']::text[] and cardinality(home_equipment) <= 11);
comment on column public.profiles.home_equipment is 'Training equipment the climber has at home (self-declared), for home séances.';
