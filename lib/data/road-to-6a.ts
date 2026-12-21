import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";
import {
  milestoneView, nextSession, rankLimiters, rescheduleMissed, roadProgress, weeklyPoints,
  type Milestone, type MilestoneView, type RouteAttempt, type StopReason,
} from "@/lib/analytics/road-to-6a";
import { roadConfigOf, roadPlanIsCurrent, type RoadConfig } from "@/lib/training/road-to-6a/programme";
import { climbStrain, strainOf } from "@/lib/training/away";
import { ROAD_KEY_PREFIX, ROAD_SESSION_BY_KEY, roadSessionOf, type RecentDay, type RoadDone } from "@/lib/training/road-to-6a";
import { PLAN_COLUMNS, planFromRow, type TrainingPlanInput } from "@/lib/training/plans";
import { localDate_ } from "@/lib/training/sessions";
import { utcToZoned } from "@/lib/time";
import { ratioSeries, sessionLoads, zoneRatio } from "@/lib/analytics/training-load";
import { loadClimbSessionsForLoad } from "@/lib/data/training-load";
import { listTrainingSessions } from "@/lib/data/training-sessions";
import { HIP_METHOD_ID } from "@/lib/training/hip-mobility/content";

/** Finger-heavy Atlas methods: a hard training séance with one of them is a hard finger day. */
const FINGER_METHODS = new Set(["max-hangs", "repeaters", "four-by-four", "campus", "limit-bouldering", "hangboard", "training-board"]);

/** The climber's current Road to 6A goal (not abandoned), or null. */
export async function loadMilestone(supabase: ServerSupabase): Promise<Milestone | null> {
  const { data } = await supabase.from("goal_milestones")
    .select("id, name, grade, style, primary_gym_id, secondary_gym_id, plan_id, starts_on, target_on, horizon_on, status")
    .eq("kind", "ROAD_TO_6A").neq("status", "ABANDONED").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!data) return null;
  return {
    id: data.id, name: data.name, grade: data.grade, style: data.style, primaryGymId: data.primary_gym_id,
    secondaryGymId: data.secondary_gym_id, planId: data.plan_id, startsOn: data.starts_on, targetOn: data.target_on,
    horizonOn: data.horizon_on, status: data.status,
  };
}

export type RoadSessionRow = RoadDone & { sessionId: string; scheduled: boolean };

/**
 * The climber's Road to 6A séances, newest first: those whose first exercise
 * carries the "r6a:<séance>@<level>:0" key (started from the programme, the
 * Road to 6A page or the séance picker). Planned ones are flagged `scheduled`.
 */
export async function loadRoadHistory(supabase: ServerSupabase, limit = 120): Promise<RoadSessionRow[]> {
  const { data: firsts } = await supabase.from("training_session_exercises").select("session_id, instructions")
    .eq("position", 0).like("instructions->>key", ROAD_KEY_PREFIX + "%")
    .order("created_at", { ascending: false }).limit(limit);
  const refOf = new Map<string, { key: string; level: 1 | 2 | 3 }>();
  for (const f of firsts ?? []) {
    const ref = roadSessionOf((f.instructions as { key?: string } | null)?.key);
    if (ref) refOf.set(f.session_id, ref);
  }
  if (!refOf.size) return [];
  const { data: sessions } = await supabase.from("training_sessions")
    .select("id, status, scheduled_date, started_at, created_at, rpe, pain")
    .in("id", [...refOf.keys()]);
  const out: RoadSessionRow[] = [];
  for (const s of sessions ?? []) {
    if (s.status === "SKIPPED" || s.status === "CANCELED") continue;
    const ref = refOf.get(s.id)!;
    const done = s.status === "COMPLETED" || s.status === "INTERRUPTED";
    out.push({
      sessionId: s.id, key: ref.key, level: ref.level, rpe: s.rpe, pain: s.pain, scheduled: !done,
      date: s.started_at ? utcToZoned(s.started_at).date : s.scheduled_date ?? localDate_(new Date(s.created_at)),
      status: s.status === "INTERRUPTED" ? "INTERRUPTED" : "COMPLETED",
    });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

/** Route lines since a day, with the gym of their session, oldest first. */
export async function loadRouteAttempts(supabase: ServerSupabase, since: string): Promise<RouteAttempt[]> {
  const { data } = await supabase.from("route_ascents")
    .select("grade, style, result, pump, reached_pct, stop_reason, moves, created_at, sessions(gym_id, started_at)")
    .gte("created_at", since + "T00:00:00Z").order("created_at").limit(1000);
  return (data ?? []).map((a) => ({
    date: utcToZoned(a.sessions?.started_at ?? a.created_at).date,
    gymId: a.sessions?.gym_id ?? null, grade: a.grade, style: a.style, result: a.result,
    pump: a.pump, reachedPct: a.reached_pct, stopReason: (a.stop_reason as StopReason | null) ?? null, moves: a.moves,
  }));
}

/** Limiters ticked in climbing-session summaries since a day (flattened). */
export async function loadLimitersSince(supabase: ServerSupabase, since: string): Promise<string[]> {
  const { data } = await supabase.from("sessions").select("limiters").gte("started_at", since + "T00:00:00Z").limit(400);
  return (data ?? []).flatMap((s) => (Array.isArray(s.limiters) ? s.limiters : []));
}

/**
 * Yesterday's and today's work (and the day before), for the recovery rules:
 * training séances done or under way and climbing sessions, each with its
 * strain and whether it was hard on the fingers. A Road to 6A séance keeps its
 * own load; a climbing session counts as finger work.
 */
export async function loadRecentDays(supabase: ServerSupabase, today: string, history: readonly RoadSessionRow[]): Promise<RecentDay[]> {
  const since = new Date(Date.parse(today + "T00:00:00Z") - 2 * 86_400_000).toISOString();
  const [{ data: training }, { data: climbs }] = await Promise.all([
    supabase.from("training_sessions").select("id, method_id, status, started_at, rpe")
      .in("status", ["IN_PROGRESS", "COMPLETED", "INTERRUPTED"]).gte("started_at", since).limit(20),
    supabase.from("sessions").select("started_at, duration_minutes, fatigue").gte("started_at", since).limit(20),
  ]);
  const road = new Map(history.map((h) => [h.sessionId, ROAD_SESSION_BY_KEY.get(h.key)!]));
  const days: RecentDay[] = [];
  for (const t of training ?? []) {
    if (!t.started_at) continue;
    const r = road.get(t.id);
    days.push({
      date: utcToZoned(t.started_at).date,
      strain: r ? r.load : strainOf({ rpe: t.rpe, mobility: t.method_id === "mobility" || t.method_id === "hip-mobility" }),
      fingers: r ? r.fingers : FINGER_METHODS.has(t.method_id ?? ""),
    });
  }
  for (const c of climbs ?? []) {
    days.push({ date: utcToZoned(c.started_at).date, strain: climbStrain({ fatigue: c.fatigue, minutes: c.duration_minutes }), fingers: true });
  }
  return days;
}

/** A saved plan by id (RLS-scoped), parsed, or null. */
export async function loadPlan(supabase: ServerSupabase, id: string | null): Promise<(TrainingPlanInput & { id: string; followedSince: string | null }) | null> {
  if (!id) return null;
  const { data } = await supabase.from("training_plans").select(`${PLAN_COLUMNS}, followed_since`).eq("id", id).maybeSingle();
  const plan = data ? planFromRow(data) : null;
  return plan && data ? { ...plan, id: data.id, followedSince: data.followed_since } : null;
}

/** The plan the climber follows now, if any (id and followed-since day). */
export async function loadFollowedPlanId(supabase: ServerSupabase): Promise<string | null> {
  const { data } = await supabase.from("training_plans").select("id").not("followed_since", "is", null).limit(1).maybeSingle();
  return data?.id ?? null;
}

/**
 * Today's acute:chronic ratio (fingers and upper body, else everything) from the
 * last 8 weeks of climbing and training sessions, for the recovery rule. A
 * lighter read than Progrès: no near-limit weighting and no hip-programme
 * records, so it can only read a little lower. Null before 28 days of history.
 */
export async function loadLoadRatio(supabase: ServerSupabase, today: string): Promise<number | null> {
  const since = new Date(Date.parse(today + "T00:00:00Z") - 56 * 86_400_000).toISOString().slice(0, 10);
  const [climbs, training] = await Promise.all([loadClimbSessionsForLoad(supabase, since), listTrainingSessions(supabase, 200).then((l) => l ?? [])]);
  const loads = sessionLoads(
    climbs.map((c) => ({ ...c, attempts: 0, nearLimit: 0 })),
    training.filter((s) => s.methodId !== HIP_METHOD_ID).map((s) => ({
      id: s.id, date: s.scheduledDate ?? (s.completedAt ?? s.createdAt).slice(0, 10), completed: s.status === "COMPLETED",
      actualMinutes: s.actualMinutes, plannedMinutes: s.plannedMinutes, rpe: s.rpe, pain: s.pain,
      mobility: s.methodId === "mobility", climbingSessionId: s.climbingSessionId,
    })),
    [],
  );
  return zoneRatio(ratioSeries(loads, today).at(-1)).ratio;
}

/** The goal card of Aujourd'hui and Progrès: the goal and its computed view, or null without a goal. */
export async function loadRoadSummary(supabase: ServerSupabase, today: string): Promise<{ milestone: Milestone; view: MilestoneView } | null> {
  const milestone = await loadMilestone(supabase);
  if (!milestone) return null;
  const [history, attempts] = await Promise.all([loadRoadHistory(supabase), loadRouteAttempts(supabase, milestone.startsOn)]);
  const done = history.filter((h) => !h.scheduled && h.date >= milestone.startsOn).length;
  return { milestone, view: milestoneView(milestone, attempts, today, done) };
}

/**
 * Everything computed about the current goal, for the Road to 6A page and
 * Patrick: the plan's configuration, the goal's view, where the climber is in
 * the week, the next séance and the ranked limiters. Null without a goal.
 */
export async function loadRoadState(supabase: ServerSupabase, today: string) {
  const milestone = await loadMilestone(supabase);
  if (!milestone) return null;
  const [plan, history, attempts, limiters, loadRatio] = await Promise.all([
    loadPlan(supabase, milestone.planId),
    loadRoadHistory(supabase),
    loadRouteAttempts(supabase, milestone.startsOn),
    loadLimitersSince(supabase, milestone.startsOn),
    loadLoadRatio(supabase, today),
  ]);
  const recent = await loadRecentDays(supabase, today, history);
  const config: RoadConfig = (plan && roadConfigOf(plan)) ?? "A";
  const progress = roadProgress({ startsOn: milestone.startsOn, today, config, history });
  const view = milestoneView(milestone, attempts, today, progress.doneSinceStart);
  const next = view.week >= 1 && view.status !== "ACHIEVED"
    ? nextSession({ config, week: view.week, weekday: progress.weekday, doneThisWeek: progress.doneThisWeek, history: progress.done, recent, today, loadRatio })
    : null;
  const limiterRanking = rankLimiters({
    attempts, targetGrade: milestone.grade, sessionLimiters: limiters, planned: progress.plannedSoFar, done: progress.doneSinceStart,
    stackedHardDays: progress.stackedHardDays, painfulSessions: progress.painfulSessions,
  });
  const reschedule = rescheduleMissed({ startsOn: milestone.startsOn, today, config, progress, history });
  // A plan copied before the programme was revised: the page offers to start again with the current one.
  const planCurrent = plan ? roadPlanIsCurrent(plan, config) : true;
  return { milestone, config, planCurrent, attempts, progress, view, next, reschedule, limiters: limiterRanking, points: weeklyPoints(milestone, attempts, today) };
}

export type RoadState = NonNullable<Awaited<ReturnType<typeof loadRoadState>>>;
