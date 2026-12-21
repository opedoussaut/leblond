-- Road to Level 1: one private functional review per programme week.
-- No automated diagnoses or clinical clearance, no changes to REBUILD_12W sessions.
create table public.mobility_road_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  enrollment_id uuid not null references public.mobility_enrollments(id) on delete cascade,
  week smallint not null check (week between 1 and 24),
  step_left_cm numeric(5,1) check (step_left_cm is null or step_left_cm between 0 and 150),
  step_right_cm numeric(5,1) check (step_right_cm is null or step_right_cm between 0 and 150),
  balance_left_s numeric(5,1) check (balance_left_s is null or balance_left_s between 0 and 300),
  balance_right_s numeric(5,1) check (balance_right_s is null or balance_right_s between 0 and 300),
  hip_left_reps smallint check (hip_left_reps is null or hip_left_reps between 0 and 100),
  hip_right_reps smallint check (hip_right_reps is null or hip_right_reps between 0 and 100),
  chair_reps smallint check (chair_reps is null or chair_reps between 0 and 100),
  back_pain smallint check (back_pain is null or back_pain between 0 and 10),
  leg_pain smallint check (leg_pain is null or leg_pain between 0 and 10),
  recovery text check (recovery is null or recovery in ('BETTER','SAME','WORSE')),
  notes text not null default '' check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (enrollment_id, week)
);

create index mobility_road_reviews_owner on public.mobility_road_reviews (user_id, week);
create trigger mobility_road_reviews_updated_at before update on public.mobility_road_reviews
  for each row execute function public.set_updated_at();

-- RLS must also verify the linked enrolment belongs to the same user and programme.
create or replace function public.mobility_road_enrollment_owned(p_enrollment uuid, p_user uuid)
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1 from public.mobility_enrollments e
    where e.id = p_enrollment and e.user_id = p_user and e.programme = 'REBUILD_12W'
  )
$$;

alter table public.mobility_road_reviews enable row level security;
revoke all on public.mobility_road_reviews from anon, authenticated;
grant select, insert, delete on public.mobility_road_reviews to authenticated;
grant update (step_left_cm, step_right_cm, balance_left_s, balance_right_s,
  hip_left_reps, hip_right_reps, chair_reps, back_pain, leg_pain, recovery, notes)
on public.mobility_road_reviews to authenticated;

create policy mobility_road_reviews_select on public.mobility_road_reviews for select to authenticated
  using (user_id = auth.uid() and public.is_active_beta_user()
    and public.mobility_road_enrollment_owned(enrollment_id, auth.uid()));
create policy mobility_road_reviews_insert on public.mobility_road_reviews for insert to authenticated
  with check (user_id = auth.uid() and public.is_active_beta_user()
    and public.mobility_road_enrollment_owned(enrollment_id, auth.uid()));
create policy mobility_road_reviews_update on public.mobility_road_reviews for update to authenticated
  using (user_id = auth.uid() and public.is_active_beta_user()
    and public.mobility_road_enrollment_owned(enrollment_id, auth.uid()))
  with check (user_id = auth.uid() and public.is_active_beta_user()
    and public.mobility_road_enrollment_owned(enrollment_id, auth.uid()));
create policy mobility_road_reviews_delete on public.mobility_road_reviews for delete to authenticated
  using (user_id = auth.uid() and public.is_active_beta_user()
    and public.mobility_road_enrollment_owned(enrollment_id, auth.uid()));

comment on table public.mobility_road_reviews is
 'User-reported weekly functional measurements for Road to Level 1, not clinical clearance.';
