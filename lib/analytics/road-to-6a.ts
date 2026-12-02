import { completesProject, routeGradeIndex, type RouteResult, type RouteStyle, type StopReason } from "@/lib/climbing/routes";
import {
  levelFor, roadRecovery, swapFor, ROAD_SESSION_BY_KEY,
  type Level, type RecentDay, type RoadDone, type RoadRecovery,
} from "@/lib/training/road-to-6a";
import { roadPhaseAt, roadWeekSlots, ROAD_HORIZON_WEEKS, ROAD_PHASES, ROAD_WEEKS, type RoadConfig } from "@/lib/training/road-to-6a/programme";

/**
 * Road to 6A — pure analytics (no I/O): the goal's status computed from the
 * route log, the week and phase of the programme, the next séance with its
 * reason, weekly indicators and the limiting-factor hypothesis.
 *
 * Nothing here is a measurement of ability: pump and the share of a route
 * reached are self-reported estimates, and a weaker result is never read as a
 * regression on its own (fatigue, route difficulty and conditions vary).
 * French route grades only; a grade is never converted from another scale.
 */

export { STOP_REASONS, type StopReason } from "@/lib/climbing/routes";

/** One logged route line, as these rules read it. */
export type RouteAttempt = {
  date: string;
  gymId: string | null;
  grade: string;
  style: RouteStyle;
  result: RouteResult;
  pump: number | null;
  reachedPct: number | null;
  stopReason: StopReason | null;
  moves: number | null;
};

export type Milestone = {
  id: string;
  name: string;
  grade: string;
  style: RouteStyle;
  primaryGymId: string | null;
  secondaryGymId: string | null;
  planId: string | null;
  startsOn: string;
  targetOn: string;
  horizonOn: string;
  status: "ACTIVE" | "RECALIBRATE" | "ABANDONED";
};

export type MilestoneStatus = "TO_START" | "IN_PROGRESS" | "ACHIEVED" | "RECALIBRATE" | "ABANDONED";

const DAY = 86_400_000;
const dayNumber = (d: string) => Math.floor(Date.parse(d + "T12:00:00Z") / DAY);

/** Does this line validate the goal: the target grade or harder, climbed clean (no fall, no rest), in the goal's style or lead. */
export function validates(a: Pick<RouteAttempt, "grade" | "style" | "result">, m: Pick<Milestone, "grade" | "style">): boolean {
  const g = routeGradeIndex(a.grade);
  return g >= 0 && g >= routeGradeIndex(m.grade) && completesProject(a.result, a.style, m.style);
}

/** Programme week (1-based) of a date; 0 before the start. */
export function programmeWeek(startsOn: string, today: string): number {
  const d = dayNumber(today) - dayNumber(startsOn);
  return d < 0 ? 0 : Math.floor(d / 7) + 1;
}

export type MilestoneView = {
  status: MilestoneStatus;
  week: number;
  /** Phase of the main 12 weeks (null past week 12, in the complementary phase). */
  phaseIndex: number | null;
  /** First validating line at the main gym, then at the second gym (kept apart: never one result for both). */
  achieved: RouteAttempt | null;
  achievedSecondary: RouteAttempt | null;
  /** The best clean grade at the main gym since the start, in the goal's style or lead. */
  bestClean: RouteAttempt | null;
  /** The furthest point reached on a line of the target grade or harder at the main gym (estimate, %). */
  bestReach: { pct: number; date: string } | null;
  /** The latest line of the target grade or one below, anywhere: the "last significant performance". */
  lastSignificant: RouteAttempt | null;
  daysToTarget: number;
  pastTarget: boolean;
  pastHorizon: boolean;
};

/** The goal's status and indicators, computed from the route log (ACHIEVED is never stored). */
export function milestoneView(m: Milestone, attempts: readonly RouteAttempt[], today: string, programmeSessionsDone: number): MilestoneView {
  const since = attempts.filter((a) => a.date >= m.startsOn).sort((a, b) => a.date.localeCompare(b.date));
  const atPrimary = since.filter((a) => m.primaryGymId !== null && a.gymId === m.primaryGymId);
  const achieved = atPrimary.find((a) => validates(a, m)) ?? null;
  const achievedSecondary = since.find((a) => m.secondaryGymId !== null && a.gymId === m.secondaryGymId && validates(a, m)) ?? null;
  const target = routeGradeIndex(m.grade);
  const clean = atPrimary.filter((a) => validates(a, { grade: "3a", style: m.style }));
  const bestClean = clean.reduce<RouteAttempt | null>((best, a) => (!best || routeGradeIndex(a.grade) > routeGradeIndex(best.grade) ? a : best), null);
  const reach = atPrimary.filter((a) => routeGradeIndex(a.grade) >= target)
    .map((a) => ({ pct: validates(a, m) ? 100 : a.reachedPct, date: a.date }))
    .filter((r): r is { pct: number; date: string } => r.pct !== null);
  const bestReach = reach.reduce<{ pct: number; date: string } | null>((b, r) => (!b || r.pct > b.pct ? r : b), null);
  const significant = since.filter((a) => routeGradeIndex(a.grade) >= target - 1);
  const week = programmeWeek(m.startsOn, today);
  const daysToTarget = dayNumber(m.targetOn) - dayNumber(today);
  const status: MilestoneStatus = m.status === "ABANDONED" ? "ABANDONED"
    : achieved ? "ACHIEVED"
    : m.status === "RECALIBRATE" || daysToTarget < 0 ? "RECALIBRATE"
    : programmeSessionsDone === 0 && since.length === 0 ? "TO_START"
    : "IN_PROGRESS";
  return {
    status, week, phaseIndex: week >= 1 && week <= ROAD_WEEKS ? roadPhaseAt(week).index : null,
    achieved, achievedSecondary, bestClean, bestReach, lastSignificant: significant.at(-1) ?? null,
    daysToTarget, pastTarget: daysToTarget < 0, pastHorizon: dayNumber(m.horizonOn) < dayNumber(today),
  };
}

/* ── Weekly indicators ─────────────────────────────────────────────────── */

export type WeekPoint = {
  week: number;
  /** Lines logged that week. */
  routes: number;
  /** Clean lines that week. */
  clean: number;
  /** Average pump of the lines that week that carry one (estimate). */
  avgPump: number | null;
  /** Furthest point on target-grade lines that week (%), 100 when one was climbed clean. */
  bestReach: number | null;
};

/** One point per programme week since the start, for the progress chart. Only recorded lines, no filling in. */
export function weeklyPoints(m: Pick<Milestone, "startsOn" | "grade" | "style">, attempts: readonly RouteAttempt[], today: string): WeekPoint[] {
  const last = Math.max(0, programmeWeek(m.startsOn, today));
  const target = routeGradeIndex(m.grade);
  const out: WeekPoint[] = [];
  for (let w = 1; w <= last; w++) {
    const lines = attempts.filter((a) => programmeWeek(m.startsOn, a.date) === w);
    const pumps = lines.map((a) => a.pump).filter((p): p is number => p !== null);
    const reaches = lines.filter((a) => routeGradeIndex(a.grade) >= target)
      .map((a) => (validates(a, m) ? 100 : a.reachedPct)).filter((p): p is number => p !== null);
    out.push({
      week: w, routes: lines.length, clean: lines.filter((a) => validates(a, { grade: "3a", style: m.style })).length,
      avgPump: pumps.length ? Math.round((pumps.reduce((s, p) => s + p, 0) / pumps.length) * 10) / 10 : null,
      bestReach: reaches.length ? Math.max(...reaches) : null,
    });
  }
  return out;
}

/* ── Next séance ───────────────────────────────────────────────────────── */

export type NextSession = {
  key: string;
  level: Level;
  /** The phase allows a harder level that the séances so far have not opened yet. */
  held: boolean;
  /** Planned day of the week (0 = Monday). */
  day: number;
  /** The planned séance it replaces after a recovery check, or null. */
  swappedFrom: string | null;
  recovery: RoadRecovery["reason"];
};

/**
 * The next séance of the week: the first planned slot from today on that was not
 * done yet this week (by séance key), at the level the rules allow. A hard
 * séance after a hard day (or while the load ratio is high) is replaced by
 * technique at the gym or mobility at home, with the reason. Null when the
 * week is done.
 */
export function nextSession(input: {
  config: RoadConfig;
  week: number;
  /** Today's weekday, 0 = Monday. */
  weekday: number;
  /** Séance keys already done (completed or interrupted) this week. */
  doneThisWeek: readonly string[];
  history: readonly RoadDone[];
  recent: readonly RecentDay[];
  today: string;
  loadRatio?: number | null;
}): NextSession | null {
  const week = Math.max(1, Math.min(input.week, ROAD_WEEKS));
  const done = [...input.doneThisWeek];
  const slots = roadWeekSlots(week, input.config).filter((s) => !s.optional);
  const pending = slots.filter((s) => {
    const i = done.indexOf(s.key);
    if (i >= 0) { done.splice(i, 1); return false; }
    return true;
  });
  const slot = pending.find((s) => s.day >= input.weekday) ?? pending[0];
  if (!slot) return null;
  const s = ROAD_SESSION_BY_KEY.get(slot.key)!;
  const rec = roadRecovery(s, input.recent, input.today, input.loadRatio ?? null);
  if (rec.status === "SWAP") {
    const swap = swapFor(s);
    return { key: swap.key, level: levelFor(swap.key, 1, input.history).level, held: false, day: slot.day, swappedFrom: s.key, recovery: rec.reason };
  }
  const { level, held } = levelFor(slot.key, slot.level, input.history);
  return { key: slot.key, level, held, day: slot.day, swappedFrom: null, recovery: null };
}

/* ── Limiting factor ───────────────────────────────────────────────────── */

export const LIMITERS = ["CONTI", "RESI", "FINGERS", "TECHNIQUE", "MOBILITY", "EFFORT", "VOLUME", "RECOVERY"] as const;
export type Limiter = (typeof LIMITERS)[number];

export type LimiterInput = {
  /** Route lines since the start of the programme. */
  attempts: readonly RouteAttempt[];
  /** The goal's grade ("6a"): pump on routes well below it points at continuity, near it at résistance. */
  targetGrade?: string;
  /** Limiters ticked in climbing-session summaries since the start (STRENGTH, ENDURANCE, TECHNIQUE, MOBILITY…). */
  sessionLimiters: readonly string[];
  /** Programme séances planned so far and done (completed or interrupted). */
  planned: number;
  done: number;
  /** Days a hard séance followed a hard day, and séances that ended with pain above 2/10. */
  stackedHardDays: number;
  painfulSessions: number;
};

export type LimiterScore = { factor: Limiter; score: number; evidence: Record<string, number> };

/** Observations needed before a hypothesis is offered at all. */
export const LIMITER_MIN_OBSERVATIONS = 3;

/**
 * Ranks the possible limits from the logged evidence (counts, never a single
 * measured value). Editorial weights, keeping the qualities apart: pump that
 * stops you, or runs high, on routes two grades or more below the goal points
 * at continuity (aerobic capacity); a pump-driven stop mid-route near the goal,
 * with easier routes fine, at résistance; fingers opening with little pump at
 * finger strength. Without a goal grade, a mid-route pump stop counts for both
 * continuity and résistance. Returns the factors with any evidence, highest
 * first (continuity first on a tie: it comes first in a cycle), or an empty
 * list when there are fewer than LIMITER_MIN_OBSERVATIONS observations: one
 * séance never characterises a climber.
 */
export function rankLimiters(input: LimiterInput): LimiterScore[] {
  const observations = input.attempts.length + input.sessionLimiters.length;
  if (observations < LIMITER_MIN_OBSERVATIONS) return [];
  const count = (f: (a: RouteAttempt) => boolean) => input.attempts.filter(f).length;
  const tick = (l: string) => input.sessionLimiters.filter((x) => x === l).length;
  const target = input.targetGrade ? routeGradeIndex(input.targetGrade) : -1;
  // French grades step by half grades ("5c", "5c+"): two grades below = four steps.
  const easy = (a: RouteAttempt) => target >= 0 && routeGradeIndex(a.grade) >= 0 && routeGradeIndex(a.grade) <= target - 4;
  const near = (a: RouteAttempt) => target < 0 || routeGradeIndex(a.grade) > target - 4;
  const midRoute = (a: RouteAttempt) => a.reachedPct === null || (a.reachedPct >= 30 && a.reachedPct < 100);
  const pumpStopsMid = count((a) => a.stopReason === "PUMP" && midRoute(a) && near(a));
  const pumpStopsEasy = count((a) => a.stopReason === "PUMP" && easy(a));
  const pumpedEasy = count((a) => easy(a) && a.stopReason !== "PUMP" && a.pump !== null && a.pump >= 5);
  const unknownTarget = target < 0 ? pumpStopsMid : 0;
  const openingLowPump = count((a) => a.stopReason === "FINGERS_OPENING" && (a.pump ?? 10) <= 5);
  const openingHighPump = count((a) => a.stopReason === "FINGERS_OPENING" && (a.pump ?? 0) > 5);
  const pumpedClean = count((a) => a.pump !== null && a.pump >= 7 && (a.result === "ONSIGHT" || a.result === "FLASH" || a.result === "REDPOINT"));
  const endurance = tick("ENDURANCE");
  const ratio = input.planned > 0 ? input.done / input.planned : 1;
  const scores: LimiterScore[] = [
    { factor: "CONTI", score: 2 * pumpStopsEasy + pumpedEasy + 2 * pumpedClean + 2 * unknownTarget + endurance,
      evidence: { pumpStopsEasy, pumpedEasy, pumpedClean, endurance } },
    { factor: "RESI", score: 2 * pumpStopsMid + openingHighPump + endurance, evidence: { pumpStopsMid, openingHighPump, endurance } },
    { factor: "FINGERS", score: 2 * openingLowPump + tick("STRENGTH"), evidence: { openingLowPump, strength: tick("STRENGTH") } },
    { factor: "TECHNIQUE", score: 2 * count((a) => a.stopReason === "TECHNIQUE") + tick("TECHNIQUE"), evidence: { stops: count((a) => a.stopReason === "TECHNIQUE"), ticks: tick("TECHNIQUE") } },
    { factor: "MOBILITY", score: tick("MOBILITY") + tick("FLEXIBILITY"), evidence: { ticks: tick("MOBILITY") + tick("FLEXIBILITY") } },
    { factor: "EFFORT", score: 2 * count((a) => a.stopReason === "FEAR" || a.stopReason === "BREATH") + tick("ENGAGEMENT"), evidence: { stops: count((a) => a.stopReason === "FEAR" || a.stopReason === "BREATH"), ticks: tick("ENGAGEMENT") } },
    { factor: "VOLUME", score: input.planned >= 4 && ratio < 0.6 ? Math.round((1 - ratio) * 6) : 0, evidence: { planned: input.planned, done: input.done } },
    { factor: "RECOVERY", score: 2 * input.stackedHardDays + 2 * input.painfulSessions + tick("FATIGUE") + count((a) => a.stopReason === "PAIN"), evidence: { stackedHardDays: input.stackedHardDays, painfulSessions: input.painfulSessions, fatigue: tick("FATIGUE") } },
  ];
  return scores.filter((s) => s.score > 0).sort((a, b) => b.score - a.score || LIMITERS.indexOf(a.factor) - LIMITERS.indexOf(b.factor));
}

/** The séance that works a limiting factor, for the complementary weeks 13–24. */
export const LIMITER_SESSION: Record<Limiter, string> = {
  RESI: "voie-resi-02", CONTI: "voie-conti-01", FINGERS: "force-01", TECHNIQUE: "voie-tech-01",
  MOBILITY: "mobilite-03", EFFORT: "voie-projet-6a", VOLUME: "voie-conti-01", RECOVERY: "mobilite-03",
};

/** Number of main-programme weeks, for the 12-week view. */
export const MAIN_PHASES = ROAD_PHASES;

/* ── Where the climber is in the programme ─────────────────────────────── */

/** DONE, PLANNED (put on the calendar, still ahead), TODO (ahead), MISSED (its day has passed and it was not done). */
export type SlotStatus = "DONE" | "PLANNED" | "TODO" | "MISSED" | "RESCHEDULED";

/** A day of the current week: required séances planned that day, and Road to 6A séances done that day (planned or not). */
export type RoadDay = { day: number; date: string; planned: number; done: number };

export type RoadProgress = {
  /** Today's weekday, 0 = Monday. */
  weekday: number;
  /** Séances done (completed or interrupted), newest first: the level rule reads them. */
  done: RoadDone[];
  /** Keys done in the current programme week. */
  doneThisWeek: string[];
  doneSinceStart: number;
  /** Required séances planned from the start up to yesterday. */
  plannedSoFar: number;
  /** One status per slot of the current week, in slot order. */
  weekStatus: SlotStatus[];
  /** Séances done this week beyond the planned slots (keys). */
  extraThisWeek: string[];
  /** The 7 days of the current week (empty before the start). */
  days: RoadDay[];
  /** Required séances of the past weeks and of this week's past days that were not done, newest week first. */
  missed: Array<{ week: number; keys: string[] }>;
  missedCount: number;
  /** Missed séances already planned again on a later date (today or after), newest week first. */
  rescheduled: Array<{ week: number; key: string; date: string }>;
  /** Hard séances done the day after another hard séance. */
  stackedHardDays: number;
  /** Séances since the start that ended with pain above 2/10. */
  painfulSessions: number;
};

/** The current week's slots done or planned, and the counts the limiter rule reads. */
export function roadProgress(input: {
  startsOn: string; today: string; config: RoadConfig;
  history: ReadonlyArray<RoadDone & { scheduled: boolean }>;
}): RoadProgress {
  const { startsOn, today, config } = input;
  const weekday = (new Date(today + "T12:00:00Z").getUTCDay() + 6) % 7;
  const done: RoadDone[] = input.history.filter((h) => !h.scheduled)
    .map((h) => ({ key: h.key, level: h.level, date: h.date, rpe: h.rpe, pain: h.pain, status: h.status }));
  const since = done.filter((h) => h.date >= startsOn);
  const week = programmeWeek(startsOn, today);
  const doneThisWeek = week >= 1 ? since.filter((h) => programmeWeek(startsOn, h.date) === week).map((h) => h.key) : [];
  // Séances planned today or later: they stand for this week's coming slots first, then for missed ones (rescheduled).
  const upcoming = input.history.filter((h) => h.scheduled && h.date >= today).map((h) => ({ key: h.key, date: h.date }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const claim = (key: string, thisWeekOnly: boolean) => {
    const i = upcoming.findIndex((u) => u.key === key && (!thisWeekOnly || programmeWeek(startsOn, u.date) === week));
    return i < 0 ? null : upcoming.splice(i, 1)[0];
  };

  let plannedSoFar = 0;
  for (let w = 1; w <= Math.min(week, ROAD_HORIZON_WEEKS); w++) {
    for (const s of roadWeekSlots(Math.min(w, ROAD_WEEKS), config)) if (!s.optional && (w < week || s.day < weekday)) plannedSoFar++;
  }

  const left = [...doneThisWeek];
  const take = (list: string[], key: string) => { const i = list.indexOf(key); if (i < 0) return false; list.splice(i, 1); return true; };
  const slots = week >= 1 ? roadWeekSlots(Math.min(week, ROAD_WEEKS), config) : [];
  const weekStatus: Array<SlotStatus | null> = slots.map((s) => (take(left, s.key) ? "DONE" : null));
  slots.forEach((s, i) => { if (!weekStatus[i] && s.day >= weekday) weekStatus[i] = claim(s.key, true) ? "PLANNED" : "TODO"; });
  const rescheduled: Array<{ week: number; key: string; date: string }> = [];
  slots.forEach((s, i) => {
    if (weekStatus[i]) return;
    const again = s.optional ? null : claim(s.key, false);
    if (again) rescheduled.push({ week, key: s.key, date: again.date });
    weekStatus[i] = again ? "RESCHEDULED" : "MISSED";
  });
  const extraThisWeek = left;

  // Past weeks: each required slot is matched with a séance of the same key done that week (the current configuration).
  const missed: Array<{ week: number; keys: string[] }> = [];
  for (let w = Math.min(week, ROAD_HORIZON_WEEKS + 1) - 1; w >= 1; w--) {
    const doneThere = since.filter((h) => programmeWeek(startsOn, h.date) === w).map((h) => h.key);
    const keys = roadWeekSlots(Math.min(w, ROAD_WEEKS), config).filter((sl) => !sl.optional && !take(doneThere, sl.key)).map((sl) => sl.key)
      .filter((key) => { const again = claim(key, false); if (again) rescheduled.push({ week: w, key, date: again.date }); return !again; });
    if (keys.length) missed.push({ week: w, keys });
  }
  const missedThisWeek = slots.filter((sl, i) => !sl.optional && weekStatus[i] === "MISSED").map((sl) => sl.key);
  if (missedThisWeek.length) missed.unshift({ week, keys: missedThisWeek });

  const monday = dayNumber(today) - weekday;
  const dateOf = (n: number) => new Date(n * DAY + 12 * 3_600_000).toISOString().slice(0, 10);
  const days: RoadDay[] = week >= 1 ? Array.from({ length: 7 }, (_, d) => ({
    day: d, date: dateOf(monday + d),
    planned: slots.filter((sl) => sl.day === d && !sl.optional).length,
    done: since.filter((h) => dayNumber(h.date) === monday + d).length,
  })) : [];

  const hardDays = new Set(since.filter((h) => ROAD_SESSION_BY_KEY.get(h.key)?.load === "HARD").map((h) => dayNumber(h.date)));
  const stackedHardDays = [...hardDays].filter((n) => hardDays.has(n - 1)).length;

  return {
    weekday, done, doneThisWeek, doneSinceStart: since.length, plannedSoFar, weekStatus: weekStatus as SlotStatus[], extraThisWeek, days,
    missed, missedCount: missed.reduce((n, m) => n + m.keys.length, 0), rescheduled, stackedHardDays,
    painfulSessions: since.filter((h) => (h.pain ?? 0) > 2).length,
  };
}

/** Days ahead a missed séance can be planned again (today included). */
export const RESCHEDULE_WINDOW_DAYS = 7;

/**
 * Where to plan the missed séances again so the programme stays on track: this
 * week's and last week's missed séances (older ones are let go), newest first,
 * each on the first day of the coming week (today included) that holds no other
 * séance — done, planned, or a slot of the programme still to do — so missed
 * séances are never crammed together. A HARD séance never lands the day before
 * or after another hard one. A séance that finds no such day is left out
 * (`unplaced`): the programme simply carries on.
 */
export function rescheduleMissed(input: {
  startsOn: string; today: string; config: RoadConfig; progress: RoadProgress;
  history: ReadonlyArray<RoadDone & { scheduled: boolean }>;
}): { placed: Array<{ key: string; date: string; week: number }>; unplaced: string[] } {
  const { startsOn, today, config, progress } = input;
  const week = programmeWeek(startsOn, today);
  const empty = { placed: [], unplaced: [] };
  if (week < 1 || week > ROAD_HORIZON_WEEKS) return empty;
  const toPlace = progress.missed.filter((m) => m.week >= week - 1).flatMap((m) => m.keys.map((key) => ({ key, week: m.week })));
  if (!toPlace.length) return empty;

  const t0 = dayNumber(today);
  const dateOf = (n: number) => new Date(n * DAY + 12 * 3_600_000).toISOString().slice(0, 10);
  const load = new Map<number, string[]>();
  const add = (n: number, key: string) => load.set(n, [...(load.get(n) ?? []), key]);
  // What already fills each day: séances done (yesterday counts for the hard-day rule), séances planned, and slots still to do.
  for (const h of input.history) {
    const n = dayNumber(h.date);
    if (n >= t0 - 1 && n <= t0 + RESCHEDULE_WINDOW_DAYS) add(n, h.key);
  }
  for (let n = t0; n <= t0 + RESCHEDULE_WINDOW_DAYS; n++) {
    const date = dateOf(n), w = programmeWeek(startsOn, date);
    if (w < 1 || w > ROAD_HORIZON_WEEKS) continue;
    const wd = (new Date(date + "T12:00:00Z").getUTCDay() + 6) % 7;
    const slots = roadWeekSlots(Math.min(w, ROAD_WEEKS), config);
    slots.forEach((sl, i) => {
      if (sl.optional || sl.day !== wd) return;
      if (w === week && progress.weekStatus[i] !== "TODO") return; // done already, or its planned séance is counted above
      add(n, sl.key);
    });
  }
  const hard = (n: number) => (load.get(n) ?? []).some((k) => ROAD_SESSION_BY_KEY.get(k)?.load === "HARD");

  const placed: Array<{ key: string; date: string; week: number }> = [];
  const unplaced: string[] = [];
  for (const m of toPlace) {
    const isHard = ROAD_SESSION_BY_KEY.get(m.key)?.load === "HARD";
    let at: number | null = null;
    for (let n = t0; n < t0 + RESCHEDULE_WINDOW_DAYS && at === null; n++) {
      if (programmeWeek(startsOn, dateOf(n)) > ROAD_HORIZON_WEEKS) break;
      if ((load.get(n) ?? []).length) continue;
      if (isHard && (hard(n - 1) || hard(n + 1))) continue;
      at = n;
    }
    if (at === null) { unplaced.push(m.key); continue; }
    add(at, m.key);
    placed.push({ key: m.key, date: dateOf(at), week: m.week });
  }
  return { placed, unplaced };
}
