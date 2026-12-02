import { describe, expect, it } from "vitest";
import { computeSnapshot, summarizeRoutes, type ClimbingDataset } from "@/lib/analytics";
import { buildCoachContext, CONTEXT_CHAR_BUDGET, serializeContext, trainingContext } from "@/lib/coach/context";
import { programmeView } from "@/lib/training/programme";
import { attemptsFor, daysAgo, NOW, problem, session } from "./fixtures";

function dataset(): ClimbingDataset {
  const ark = Array.from({ length: 6 }, () => ({ ...problem("RED"), gymId: "ark", tags: ["slab" as const] }));
  const cd = Array.from({ length: 4 }, () => ({ ...problem("BLUE", "CLIMBING_DISTRICT_COLOR"), gymId: "cd" }));
  return {
    gyms: [
      { id: "ark", name: "Arkose X", brand: "ARKOSE", gradingSystem: "ARKOSE_COLOR" },
      { id: "cd", name: "CD Y", brand: "CLIMBING_DISTRICT", gradingSystem: "CLIMBING_DISTRICT_COLOR" },
    ],
    problems: [...ark, ...cd],
    attempts: [
      ...ark.flatMap((p, i) => attemptsFor(p, i < 4 ? ["ATTEMPT", "TOP"] : ["ATTEMPT"], daysAgo(5), "s1")),
      ...cd.flatMap((p) => attemptsFor(p, ["FLASH"], daysAgo(2), "s2")),
    ],
    sessions: [session("s1", daysAgo(5), 100), session("s2", daysAgo(2), 80)],
  };
}

describe("Patrick context", () => {
  const data = dataset();
  const target = { grade: "7A", system: "FONT" as const };
  const ctx = buildCoachContext({
    climber: { name: "Alex", language: "fr", target },
    snapshot30: computeSnapshot(data, target, NOW, 30),
    snapshot90: computeSnapshot(data, target, NOW, 90),
    recentSessions: [],
    activeProjects: [],
    now: NOW,
  });

  it("carries computed figures with counts, not raw rows", () => {
    expect(ctx.last30Days.sendRate).toEqual({ value: 0.8, count: "8/10" });
    expect(ctx.last30Days).not.toHaveProperty("attemptsList");
    expect(JSON.stringify(ctx)).not.toContain("problemId");
  });

  it("keeps native networks separate and states the normalised coverage", () => {
    expect(ctx.gyms.native.map((n) => n.network)).toEqual(["ARKOSE", "CLIMBING_DISTRICT"]);
    expect(ctx.gyms.normalizedFont.sufficient).toBe(false);
    expect(ctx.gyms.normalizedFont.grades).toEqual([]);
    expect(ctx.gyms.normalizedFont.coverage.none).toBe(10);
  });

  it("states missing data explicitly instead of inventing it", () => {
    expect(ctx.climber.fontWorkingGrade).toBeNull();
    expect(ctx.wearable.latestComparison).toBeNull();
    expect(ctx.focusSession).toBeNull();
    expect(ctx.definitions.workingLevel).toContain("60 days");
  });

  it("stays within the context budget", () => {
    expect(serializeContext(ctx).length).toBeLessThan(CONTEXT_CHAR_BUDGET + 50);
  });
});

describe("grade scales in Patrick's context", () => {
  it("lists only the real grades of the systems in use, easiest first", async () => {
    const { gradeScalesFor } = await import("@/lib/coach/context");
    const scales = gradeScalesFor(["ARKOSE_COLOR", "CLIMBING_DISTRICT_COLOR", "ARKOSE_COLOR"]);
    expect(Object.keys(scales)).toEqual(["ARKOSE_COLOR", "CLIMBING_DISTRICT_COLOR"]);
    expect(scales.ARKOSE_COLOR.ordered).toEqual(["YELLOW", "GREEN", "BLUE", "RED", "BLACK", "PURPLE"]);
    expect(scales.CLIMBING_DISTRICT_COLOR.unranked).toEqual(["PINK"]);
  });
});

describe("Patrick route context", () => {
  const data = dataset();
  const target = { grade: "7A", system: "FONT" as const };
  const route = (grade: string, result: "ONSIGHT" | "REDPOINT" | "TOP_WITH_REST", style: "LEAD" | "TOPROPE" = "LEAD") =>
    ({ id: grade + result + style, sessionId: "r1", grade, style, result, falls: result === "TOP_WITH_REST" ? 2 : 0, createdAt: daysAgo(3) });
  const ascents = [route("6b", "ONSIGHT"), route("6c", "REDPOINT"), route("7a", "TOP_WITH_REST"), route("7a+", "REDPOINT", "TOPROPE")];
  const summary = summarizeRoutes(ascents);
  const ctx = buildCoachContext({
    climber: { name: "Alex", language: "fr", target },
    snapshot30: computeSnapshot(data, target, NOW, 30),
    snapshot90: computeSnapshot(data, target, NOW, 90),
    recentSessions: [], activeProjects: [], now: NOW,
    routeClimbing: { last30: summary, last90: summary, leadWorkingGrade: { grade: null, sampleSize: 4 } },
    focusRouteProject: { name: "Le dièdre", grade: "7a", goalStyle: "LEAD", status: "ACTIVE", gymName: "Climb Up", startedAt: "2026-10-01",
      sentAt: null, notes: "", goes: [{ n: 1, date: "2026-10-10", style: "LEAD", result: "TOP_WITH_REST", falls: 2 }], sessionsCount: 1 },
    activeRouteProjects: [{ name: "Le dièdre", grade: "7a", goalStyle: "LEAD", gymName: "Climb Up", goes: 1 }],
  });

  it("gives route figures with counts, lead kept apart from top-rope", () => {
    expect(ctx.routeClimbing?.last30Days).toMatchObject({ routes: 4, clean: 3, hardestCleanLead: "6c", hardestOnsight: "6b",
      cleanRate: { count: "3/4" }, byStyle: { lead: 3, toprope: 1 } });
    expect(ctx.routeClimbing?.leadWorkingGrade.grade).toBeNull();
  });
  it("lists the French sport scale separately and defines route terms", () => {
    expect(ctx.gradeScales.FRENCH_SPORT_ROUTES?.ordered).toContain("6b+");
    expect(ctx.definitions.routeVsBoulder).toMatch(/Never convert/);
    expect(ctx.focusRouteProject?.goes).toHaveLength(1);
    expect(ctx.activeRouteProjects[0]).toMatchObject({ name: "Le dièdre", goes: 1 });
  });
  it("omits route data entirely for climbers who never logged routes", () => {
    const plain = buildCoachContext({
      climber: { name: "Alex", language: "fr", target },
      snapshot30: computeSnapshot(data, target, NOW, 30), snapshot90: computeSnapshot(data, target, NOW, 90),
      recentSessions: [], activeProjects: [], now: NOW,
    });
    expect(plain.routeClimbing).toBeNull();
    expect(plain.gradeScales).not.toHaveProperty("FRENCH_SPORT_ROUTES");
    expect(serializeContext(plain).length).toBeLessThan(CONTEXT_CHAR_BUDGET + 200);
  });
});

describe("Patrick training context", () => {
  const view = programmeView({
    assessment: {
      id: "a1", methodId: "technique", horizonWeeks: 8, sessionsPerWeek: 3, goal: "Réussir un 7A", startDate: "2026-11-02",
      context: {
        discipline: "BOULDER", experienceMonths: 24, sessionsPerWeekNow: 3, rested24h: false, warmedUp: false, venue: "", notes: "", observed: [],
        injuries: [{ area: "fingers", level: "PAIN" }],
        availability: { climbingPerWeek: 2, offWallPerWeek: 1, homeEquipment: ["pullupBar"] },
      },
    },
    plan: { id: "p1", name: "Programme", sessions: [{ day: 1, methodId: "technique", minutes: 90, place: "BOULDER_GYM", notes: "" }] },
    scheduled: [],
    today: "2026-11-09",
  });

  it("summarises the programme, declared areas and the last daily check-in", () => {
    const t = trainingContext({
      view,
      lastCheck: { date: "2026-11-09", outcome: "TECHNIQUE", reasons: ["pain:fingers"],
        input: { sleep: 2, fatigue: 2, soreness: 1, pain: [{ area: "fingers", level: "PAIN" }], minutes: 60, place: "BOULDER_GYM" } },
      replanSuggested: true,
    });
    expect(t?.programme).toMatchObject({ methodId: "technique", week: 2, horizonWeeks: 8, climbingSessionsPerWeek: 2, offWallSessionsPerWeek: 1 });
    expect(t?.programme?.nextSession).toMatchObject({ date: "2026-11-10", place: "BOULDER_GYM" });
    expect(t?.declaredBodyAreas).toEqual([{ area: "fingers", level: "PAIN" }]);
    expect(t?.lastDailyCheck).toMatchObject({ outcome: "TECHNIQUE", minutesAvailable: 60, pain: [{ area: "fingers", level: "PAIN" }] });
    expect(t?.replanSuggested).toBe(true);
  });

  it("is omitted when there is no programme and no check-in, and stays in budget otherwise", () => {
    expect(trainingContext(null)).toBeNull();
    expect(trainingContext({ view: null, lastCheck: null, replanSuggested: false })).toBeNull();
    const data = dataset();
    const target = { grade: "7A", system: "FONT" as const };
    const ctx = buildCoachContext({
      climber: { name: "Alex", language: "fr", target },
      snapshot30: computeSnapshot(data, target, NOW, 30), snapshot90: computeSnapshot(data, target, NOW, 90),
      recentSessions: [], activeProjects: [], now: NOW,
      training: { view, lastCheck: null, replanSuggested: false },
    });
    expect(ctx.training?.programme?.methodId).toBe("technique");
    expect(ctx.definitions.declaredBodyAreas).toMatch(/NOT a diagnosis/);
    expect(serializeContext(ctx).length).toBeLessThan(CONTEXT_CHAR_BUDGET + 50);
  });
});

describe("Patrick training-load context", () => {
  it("gives bounded computed facts, never the daily series", async () => {
    const { trainingLoadReport } = await import("@/lib/analytics/training-load");
    const { trainingLoadContext } = await import("@/lib/coach/context");
    const start = Date.parse("2026-06-01T18:00:00Z");
    const climbs = Array.from({ length: 60 }, (_, i) => {
      const at = new Date(start + i * 2 * 86_400_000);
      return { id: `c${i}`, discipline: "BOULDER" as const, date: at.toISOString().slice(0, 10), startedAt: at, endedAt: null, durationMinutes: 90, fatigue: 3, fatigueBefore: null };
    });
    const report = trainingLoadReport({
      today: "2026-09-28", climbs, scaledAttempts: [], training: [], mobility: [],
      // Five results in each 6-week window: enough for a direction.
      perf: [{ key: "route", kind: "route", threshold: 1, points: [
        ...["2026-07-20", "2026-07-24", "2026-07-28", "2026-08-01", "2026-08-05"].map((date) => ({ date, score: 10, display: "6a" })),
        ...["2026-09-08", "2026-09-12", "2026-09-16", "2026-09-20", "2026-09-24"].map((date) => ({ date, score: 12, display: "6b" })),
      ] }],
    });
    const facts = trainingLoadContext(report)!;
    expect(facts.verdict).toBe("progressing");
    expect(facts.resultTrends).toEqual([{ scale: "route FRENCH", direction: "up", bestRecent: "6b", bestPrevious: "6a", recentCount: 5, previousCount: 5 }]);
    expect(facts.weekAhead?.minSessions).toBeGreaterThan(0);
    // A steady rhythm sits in the band, on the rolling ratio.
    expect(facts.fingersRatio).toBeGreaterThan(0.8);
    expect(facts.fingersRatio).toBeLessThan(1.3);
    expect(facts.zone).toBe("optimal");
    // The page's own figures: hours against the usual week, in the zone at a steady rhythm.
    expect(facts.shownToClimber.zone).toBe("zone");
    expect(facts.shownToClimber.usualWeekMinutes).toBeGreaterThan(0);
    expect(facts.shownToClimber.next7DaysSessions?.typicalSessionMinutes).toBe(90);
    expect(JSON.stringify(facts)).not.toContain("2026-06-0");
    expect(trainingLoadContext(null)).toBeNull();

    const data = dataset();
    const target = { grade: "7A", system: "FONT" as const };
    const ctx = buildCoachContext({
      climber: { name: "Alex", language: "fr", target },
      snapshot30: computeSnapshot(data, target, NOW, 30), snapshot90: computeSnapshot(data, target, NOW, 90),
      recentSessions: [], activeProjects: [], now: NOW, trainingLoad: report,
    });
    expect(ctx.definitions.trainingLoad).toMatch(/ESTIMATED/);
    expect(serializeContext(ctx).length).toBeLessThan(CONTEXT_CHAR_BUDGET + 50);
  });
});

describe("Patrick Road to 6A context", () => {
  const data = dataset();
  const target = { grade: "7A", system: "FONT" as const };
  const milestone = {
    id: "m1", name: "Road to 6A", grade: "6a", style: "AUTOBELAY" as const, primaryGymId: "g1", secondaryGymId: null, planId: null,
    startsOn: "2026-11-02", targetOn: "2027-01-25", horizonOn: "2027-04-19", status: "ACTIVE" as const,
  };
  const attempts = ["5c", "6a", "6a", "6a"].map((grade, i) => ({
    date: `2026-11-2${i}`, gymId: "g1", grade, style: "AUTOBELAY" as const, result: "ATTEMPT" as const,
    pump: 7, reachedPct: 60 + i * 5, stopReason: "PUMP" as const, moves: null,
  }));
  const base = {
    climber: { name: "Alex", language: "fr" as const, target },
    snapshot30: computeSnapshot(data, target, NOW, 30), snapshot90: computeSnapshot(data, target, NOW, 90),
    recentSessions: [], activeProjects: [], now: NOW,
  };
  const road = {
    milestone, config: "A" as const, attempts,
    view: { status: "IN_PROGRESS" as const, week: 5, phaseIndex: 2, achieved: null, achievedSecondary: null, bestClean: null,
      bestReach: { pct: 75, date: "2026-11-23" }, lastSignificant: attempts[3], daysToTarget: 56, pastTarget: false, pastHorizon: false },
    next: { key: "resi-02", level: 2 as const, held: false, day: 2, swappedFrom: null, recovery: null },
    limiters: [{ factor: "RESI" as const, score: 6, evidence: { pumpStopsMid: 3 } }],
    progress: { stackedHardDays: 0, doneSinceStart: 10, plannedSoFar: 12 },
  };

  it("is absent without a goal, with no definition either", () => {
    const ctx = buildCoachContext(base);
    expect(ctx.roadTo6a).toBeNull();
    expect(ctx.definitions).not.toHaveProperty("roadTo6a");
  });

  it("gives the goal, the phase, the next séance, the last 3 lines and the limiter, all computed", () => {
    const ctx = buildCoachContext({ ...base, roadTo6a: road });
    expect(ctx.roadTo6a).toMatchObject({
      status: "IN_PROGRESS", config: "A", week: 5, phase: { name: "Puissance aérobie" },
      next: { level: 2, held: false, swappedFrom: null }, limiter: { factor: "RESI", evidence: { pumpStopsMid: 3 } }, stackedHard: false,
    });
    expect(ctx.roadTo6a?.lastAttempts).toHaveLength(3);
    expect(ctx.roadTo6a?.next?.title).toBeTruthy();
    expect(ctx.definitions.roadTo6a).toMatch(/never set by hand/);
    expect(serializeContext(ctx).length).toBeLessThan(CONTEXT_CHAR_BUDGET + 50);
  });
});
