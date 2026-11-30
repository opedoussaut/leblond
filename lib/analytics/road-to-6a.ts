import { completesProject, routeGradeIndex, type RouteResult, type RouteStyle } from "@/lib/climbing/routes";
import {
  levelFor, roadRecovery, swapFor, ROAD_SESSION_BY_KEY,
  type Level, type RecentDay, type RoadDone, type RoadRecovery,
} from "@/lib/training/road-to-6a";
import { roadPhaseAt, roadWeekSlots, ROAD_PHASES, ROAD_WEEKS, type RoadConfig } from "@/lib/training/road-to-6a/programme";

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

export type StopReason = "PUMP" | "FINGERS_OPENING" | "TECHNIQUE" | "FEAR" | "PAIN" | "BREATH" | "OTHER";
export const STOP_REASONS: readonly StopReason[] = ["PUMP", "FINGERS_OPENING", "TECHNIQUE", "FEAR", "PAIN", "BREATH", "OTHER"];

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

export const LIMITERS = ["RESI", "CONTI", "FINGERS", "TECHNIQUE", "MOBILITY", "EFFORT", "VOLUME", "RECOVERY"] as const;
export type Limiter = (typeof LIMITERS)[number];

export type LimiterInput = {
  /** Route lines since the start of the programme. */
  attempts: readonly RouteAttempt[];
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
 * measured value). Editorial weights: a pump-driven stop mid-route points at
 * résistance; fingers opening with little pump at finger strength; pump high
 * even on easy, clean lines at continuity. Returns the factors with any
 * evidence, highest first, or an empty list when there are fewer than
 * LIMITER_MIN_OBSERVATIONS observations: one séance never characterises a climber.
 */
export function rankLimiters(input: LimiterInput): LimiterScore[] {
  const observations = input.attempts.length + input.sessionLimiters.length;
  if (observations < LIMITER_MIN_OBSERVATIONS) return [];
  const count = (f: (a: RouteAttempt) => boolean) => input.attempts.filter(f).length;
  const tick = (l: string) => input.sessionLimiters.filter((x) => x === l).length;
  const pumpStopsMid = count((a) => a.stopReason === "PUMP" && (a.reachedPct === null || (a.reachedPct >= 30 && a.reachedPct < 100)));
  const openingLowPump = count((a) => a.stopReason === "FINGERS_OPENING" && (a.pump ?? 10) <= 5);
  const openingHighPump = count((a) => a.stopReason === "FINGERS_OPENING" && (a.pump ?? 0) > 5);
  const pumpedClean = count((a) => a.pump !== null && a.pump >= 7 && (a.result === "ONSIGHT" || a.result === "FLASH" || a.result === "REDPOINT"));
  const ratio = input.planned > 0 ? input.done / input.planned : 1;
  const scores: LimiterScore[] = [
    { factor: "RESI", score: 2 * pumpStopsMid + openingHighPump + tick("ENDURANCE"), evidence: { pumpStopsMid, openingHighPump, endurance: tick("ENDURANCE") } },
    { factor: "CONTI", score: 2 * pumpedClean + (tick("ENDURANCE") > 0 && pumpedClean > 0 ? 1 : 0), evidence: { pumpedClean } },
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
  RESI: "voie-resi-01", CONTI: "voie-conti-01", FINGERS: "force-01", TECHNIQUE: "voie-tech-01",
  MOBILITY: "mobilite-03", EFFORT: "voie-projet-6a", VOLUME: "voie-conti-01", RECOVERY: "mobilite-03",
};

/** Number of main-programme weeks, for the 12-week view. */
export const MAIN_PHASES = ROAD_PHASES;
