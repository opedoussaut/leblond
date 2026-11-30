-- Road to 6A: goal milestones are owner-only, one active per climber, dates checked;
-- the new route-attempt and home-equipment columns accept only their fixed values.
-- (Named rls_* to run after rls.test.sql, which creates the test climbers.)
\set ON_ERROR_STOP 1
create or replace function pg_temp.expect_error(stmt text, label text) returns void
language plpgsql as $$
begin
  begin execute stmt; exception when others then
    raise notice 'ok (expected failure) %: [%] %', label, sqlstate, sqlerrm; return; end;
  raise exception 'EXPECTED FAILURE did not happen: %', label;
end $$;
create or replace function pg_temp.expect(cond boolean, label text) returns void
language plpgsql as $$
begin if cond is not true then raise exception 'ASSERTION FAILED: %', label; end if; end $$;
grant execute on function pg_temp.expect_error(text, text) to authenticated, anon;
grant execute on function pg_temp.expect(boolean, text) to authenticated, anon;

set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","email":"olivier@example.test","role":"authenticated"}', false);

insert into public.training_plans (id, user_id, name, goal, weeks, sessions)
values ('0e600000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'Road to 6A', '6a', 12,
  '[{"day":1,"methodId":"easy-volume","minutes":75,"notes":""}]'::jsonb);

insert into public.goal_milestones (id, user_id, name, grade, style, primary_gym_id, secondary_gym_id, plan_id, starts_on, target_on, horizon_on)
values ('0e500000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'Road to 6A', '6a', 'AUTOBELAY',
  (select id from public.gyms where name = 'Climbing District Sèvres-Lecourbe'),
  (select id from public.gyms where name = 'Climbing District Saint-Lazare'),
  '0e600000-0000-0000-0000-000000000001', '2026-12-01', '2027-02-23', '2027-05-18');
select pg_temp.expect((select count(*) = 1 from public.goal_milestones), 'owner creates a milestone');
select pg_temp.expect_error($$insert into public.goal_milestones (user_id, name, grade, style, starts_on, target_on, horizon_on)
  values ('00000000-0000-0000-0000-00000000000a', 'Again', '6a', 'AUTOBELAY', '2026-12-01', '2027-02-23', '2027-05-18')$$,
  'one active Road to 6A per climber');
select pg_temp.expect_error($$insert into public.goal_milestones (user_id, name, grade, style, starts_on, target_on, horizon_on, status)
  values ('00000000-0000-0000-0000-00000000000a', 'Back', '6a', 'AUTOBELAY', '2026-12-01', '2026-11-01', '2027-05-18', 'ABANDONED')$$,
  'target date after the start');
select pg_temp.expect_error($$insert into public.goal_milestones (user_id, name, grade, style, starts_on, target_on, horizon_on, status)
  values ('00000000-0000-0000-0000-00000000000a', 'Font', '6A', 'AUTOBELAY', '2026-12-01', '2027-02-23', '2027-05-18', 'ABANDONED')$$,
  'French route grades only');
update public.goal_milestones set status = 'RECALIBRATE', horizon_on = '2027-05-25' where id = '0e500000-0000-0000-0000-000000000001';
select pg_temp.expect((select status = 'RECALIBRATE' from public.goal_milestones where id = '0e500000-0000-0000-0000-000000000001'),
  'owner recalibrates');
select pg_temp.expect_error($$update public.goal_milestones set grade = '5a' where id = '0e500000-0000-0000-0000-000000000001'$$,
  'grade of a milestone is fixed');

-- Home equipment: fixed list only.
update public.profiles set home_equipment = array['PULL_UP_BAR', 'NO_HANG', 'EDGE_20'], home_kettlebell_max_kg = 16
  where id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.expect((select home_kettlebell_max_kg = 16 from public.profiles where id = '00000000-0000-0000-0000-00000000000a'),
  'owner saves home equipment');
select pg_temp.expect_error($$update public.profiles set home_equipment = array['TREADMILL'] where id = '00000000-0000-0000-0000-00000000000a'$$,
  'unknown equipment refused');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","email":"thomas@example.test","role":"authenticated"}', false);
select pg_temp.expect((select count(*) = 0 from public.goal_milestones where user_id = '00000000-0000-0000-0000-00000000000a'), 'milestones are private');
update public.goal_milestones set name = 'Pirate' where id = '0e500000-0000-0000-0000-000000000001';
select pg_temp.expect_error($$insert into public.goal_milestones (user_id, name, grade, style, starts_on, target_on, horizon_on)
  values ('00000000-0000-0000-0000-00000000000a', 'X', '6a', 'AUTOBELAY', '2026-12-01', '2027-02-23', '2027-05-18')$$,
  'cannot create a milestone for someone else');
select pg_temp.expect_error($$insert into public.goal_milestones (user_id, name, grade, style, plan_id, starts_on, target_on, horizon_on)
  values ('00000000-0000-0000-0000-00000000000b', 'X', '6a', 'AUTOBELAY', '0e600000-0000-0000-0000-000000000001', '2026-12-01', '2027-02-23', '2027-05-18')$$,
  'cannot link someone else''s programme');
reset role;
select pg_temp.expect((select name = 'Road to 6A' from public.goal_milestones where id = '0e500000-0000-0000-0000-000000000001'),
  'another climber cannot edit');

-- Route attempt details: bounded values (checked on the constraints, the table may be empty here).
select pg_temp.expect((select count(*) = 3 from pg_constraint where conrelid = 'public.route_ascents'::regclass
  and pg_get_constraintdef(oid) ~ '(pump|reached_pct|stop_reason)'), 'pump, reach and stop reason are checked');

delete from public.goal_milestones where id = '0e500000-0000-0000-0000-000000000001';
delete from public.training_plans where id = '0e600000-0000-0000-0000-000000000001';
update public.profiles set home_equipment = '{}', home_kettlebell_max_kg = null where id = '00000000-0000-0000-0000-00000000000a';
