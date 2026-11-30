import { describe, expect, it } from "vitest";
import type { Localized } from "@/lib/training/catalogue";
import { AWAY_EXERCISE_BY_ID } from "@/lib/training/away";
import { isIllustration } from "@/lib/training/illustrations";
import { catalogueProgramme, cataloguePlan, catalogueWeeks, PROGRAMME_CATALOGUE } from "@/lib/training/programme-catalogue";
import { trainingPlanSchema } from "@/lib/training/plans";
import {
  HOME_EQUIPMENT, LEVELS, ROAD_EXERCISES, ROAD_SESSIONS, ROAD_SESSION_BY_KEY, equipmentOf, exerciseById, itemsAt, levelFor,
  missingEquipment, parsePlanSessionRef, planSessionRef, roadExerciseRows, roadRecovery, roadSessionOf, roadSnapshotKey, roadTitle,
  sessionEquipment, sessionMinutes, swapFor, tolerated, type RoadDone,
} from "@/lib/training/road-to-6a";
import { ROAD_PHASES, ROAD_PROGRAMME_IDS, ROAD_WEEKS, roadPhaseAt, roadWeekSlots } from "@/lib/training/road-to-6a/programme";
import {
  milestoneView, nextSession, programmeWeek, rankLimiters, rescheduleMissed, roadProgress, validates, weeklyPoints, LIMITER_SESSION, LIMITERS,
  type Milestone, type RouteAttempt,
} from "@/lib/analytics/road-to-6a";

const filled = (l: Localized | undefined) => !!l && l.fr.trim().length > 0 && l.en.trim().length > 0;
const ALL_EQUIPMENT = [...HOME_EQUIPMENT];
const DURATION = /\d+\s*(min|h\b|heures?|hours?|minutes?)/i;

describe("Road to 6A séances", () => {
  it("has the spec's eight séances plus the baseline, with stable unique keys", () => {
    expect(ROAD_SESSIONS.map((s) => s.code).sort()).toEqual(
      ["BASELINE-6A", "FORCE-01", "MOBILITÉ-03", "RESI-02", "VOIE-CONTI-01", "VOIE-PROJET-6A", "VOIE-RESI-01", "VOIE-TECH-01"].sort());
    expect(new Set(ROAD_SESSIONS.map((s) => s.key)).size).toBe(ROAD_SESSIONS.length);
  });

  it("never puts a duration in a séance title, in either language", () => {
    for (const s of ROAD_SESSIONS) {
      expect(s.title.fr).not.toMatch(DURATION);
      expect(s.title.en).not.toMatch(DURATION);
      expect(roadTitle(s, "fr")).not.toMatch(DURATION);
    }
  });

  it("is written in French and English", () => {
    for (const s of ROAD_SESSIONS) for (const t of [s.title, s.summary, s.why]) expect(filled(t)).toBe(true);
    for (const e of ROAD_EXERCISES) {
      for (const t of [e.name, e.summary, e.cue, ...e.steps]) expect(filled(t)).toBe(true);
      if (e.safety) expect(filled(e.safety)).toBe(true);
    }
  });

  it("names only known exercises, and every fallback exists", () => {
    for (const s of ROAD_SESSIONS) for (const sec of s.sections) for (const it of sec.items) expect(() => exerciseById(it.id)).not.toThrow();
    for (const e of ROAD_EXERCISES) if (e.fallback) expect(() => exerciseById(e.fallback!)).not.toThrow();
    for (const e of ROAD_EXERCISES) if (e.illustration) expect(isIllustration(e.illustration)).toBe(true);
  });

  it("books each séance within its planned range at every level, rests included", () => {
    for (const s of ROAD_SESSIONS) for (const level of LEVELS) {
      const minutes = sessionMinutes(s, level);
      expect(minutes, `${s.key} level ${level}`).toBeGreaterThanOrEqual(s.range[0]);
      expect(minutes, `${s.key} level ${level}`).toBeLessThanOrEqual(s.range[1]);
    }
    // The spec's lengths: route séances 75–90, technique 60–75, home about 60.
    for (const key of ["voie-conti-01", "voie-resi-01", "voie-projet-6a", "baseline-6a"]) expect(ROAD_SESSION_BY_KEY.get(key)!.range).toEqual([75, 90]);
    expect(ROAD_SESSION_BY_KEY.get("voie-tech-01")!.range).toEqual([60, 75]);
  });

  it("keeps hard four-by-four style work out of the first level: no double laps before level 3", () => {
    const resi = ROAD_SESSION_BY_KEY.get("voie-resi-01")!;
    expect(itemsAt(resi, 1).map((x) => x.item.id)).not.toContain("double-laps");
    expect(itemsAt(resi, 3).map((x) => x.item.id)).toContain("double-laps");
  });

  it("uses only home equipment on home séances and no hangboard, campus board or home wall", () => {
    for (const s of ROAD_SESSIONS.filter((x) => x.place === "HOME")) {
      for (const level of LEVELS) {
        const need = sessionEquipment(s, level);
        expect(need).not.toContain("HANGBOARD");
        expect(need).not.toContain("CAMPUS_BOARD");
        expect(need).not.toContain("HOME_WALL");
      }
      for (const { item } of itemsAt(s, 1)) {
        const x = exerciseById(item.id);
        expect(x.kind === "road" ? !x.e.wall : true).toBe(true);
      }
    }
  });

  it("works RESI-02 as the spec's 7 s / 3 s intermittents on 20 mm, 2 × 6 per hand to start", () => {
    const rows = roadExerciseRows(ROAD_SESSION_BY_KEY.get("resi-02")!, 1, { locale: "fr", hipStage: 2, equipment: ALL_EQUIPMENT });
    const rep = rows.find((r) => r.instructions.key.endsWith(":" + rows.findIndex((x) => x.name.startsWith("No-hang intermittent"))))!;
    expect(rep.target_sets).toBe(2);
    expect(rep.target_reps).toBe(6);
    expect(rep.instructions.edgeMm).toBe(20);
    expect(rep.instructions.perHand).toBe(true);
  });
});

describe("Road to 6A rows", () => {
  const conti = ROAD_SESSION_BY_KEY.get("voie-conti-01")!;
  const force = ROAD_SESSION_BY_KEY.get("force-01")!;

  it("snapshots every exercise with a key back to the séance and level", () => {
    const rows = roadExerciseRows(conti, 2, { locale: "en", hipStage: 1, equipment: [] });
    expect(rows.map((r) => r.position)).toEqual(rows.map((_, i) => i));
    for (const r of rows) {
      expect(roadSessionOf(r.instructions.key)).toEqual({ key: "voie-conti-01", level: 2 });
      expect(r.method_id).toBe("easy-volume");
      expect(r.intensity.length).toBeLessThanOrEqual(160);
    }
    expect(roadSnapshotKey("voie-conti-01", 2, 3)).toBe("r6a:voie-conti-01@2:3");
    expect(roadSessionOf("r6a:unknown@1:0")).toBeNull();
  });

  it("starts with the auto-belay check on every route séance", () => {
    for (const s of ROAD_SESSIONS.filter((x) => x.place === "ROUTE_GYM")) {
      expect(roadExerciseRows(s, 1, { locale: "fr", hipStage: null, equipment: [] })[0].name).toMatch(/enrouleurs/);
    }
  });

  it("swaps missing equipment to the fallback exercise and says so", () => {
    const rows = roadExerciseRows(force, 1, { locale: "fr", hipStage: 2, equipment: ["NO_HANG", "EDGE_20", "BANDS"] });
    const names = rows.map((r) => r.name);
    expect(names.some((n) => n.startsWith("Tractions contrôlées"))).toBe(false);
    expect(names).toContain(AWAY_EXERCISE_BY_ID.get("band-overhead-pulldown")!.name.fr);
    expect(rows.find((r) => r.name === AWAY_EXERCISE_BY_ID.get("band-overhead-pulldown")!.name.fr)!.instructions.adaptation?.fr).toMatch(/Tractions/);
    expect(missingEquipment(force, ["NO_HANG", "EDGE_20", "BANDS"])).toEqual(expect.arrayContaining(["PULL_UP_BAR", "PULLEY", "DIP_BARS"]));
    expect(missingEquipment(force, ALL_EQUIPMENT)).toEqual([]);
  });

  it("keeps a no-hang without the device, with what to do instead", () => {
    const rows = roadExerciseRows(force, 1, { locale: "en", hipStage: 2, equipment: [] });
    const nohang = rows.find((r) => r.name.startsWith("No-hang"))!;
    expect(nohang.instructions.adaptation?.en).toMatch(/skip this exercise/);
  });

  it("adapts hip-demanding mobility to the hip test, as Away Training does", () => {
    const mob = ROAD_SESSION_BY_KEY.get("mobilite-03")!;
    const low = roadExerciseRows(mob, 1, { locale: "fr", hipStage: null, equipment: [] });
    const high = roadExerciseRows(mob, 1, { locale: "fr", hipStage: 4, equipment: [] });
    expect(low.some((r) => r.name.includes("version adaptée"))).toBe(true);
    expect(high.every((r) => !r.name.includes("version adaptée"))).toBe(true);
  });

  it("reads the stored equipment list safely", () => {
    expect(equipmentOf(["PULL_UP_BAR", "TREADMILL"])).toEqual(["PULL_UP_BAR"]);
    expect(equipmentOf(null)).toEqual([]);
  });
});

describe("Road to 6A level rule", () => {
  const d = (date: string, level: 1 | 2 | 3, extra: Partial<RoadDone> = {}): RoadDone =>
    ({ key: "voie-resi-01", level, date, rpe: 6, pain: 0, status: "COMPLETED", ...extra });

  it("starts at level 1 whatever the phase", () => {
    expect(levelFor("voie-resi-01", 2, [])).toEqual({ level: 1, held: true });
  });

  it("opens the next level after two tolerated séances in a row, never two at once", () => {
    expect(levelFor("voie-resi-01", 3, [d("2026-12-01", 1)]).level).toBe(1);
    expect(levelFor("voie-resi-01", 3, [d("2026-12-01", 1), d("2026-12-08", 1)]).level).toBe(2);
    expect(levelFor("voie-resi-01", 2, [d("2026-12-01", 1), d("2026-12-08", 1)])).toEqual({ level: 2, held: false });
  });

  it("never goes above the phase level", () => {
    expect(levelFor("voie-resi-01", 1, [d("2026-12-01", 2), d("2026-12-08", 2)]).level).toBe(1);
  });

  it("holds the level after a séance that was too hard, and steps back after pain", () => {
    expect(levelFor("voie-resi-01", 3, [d("2026-12-01", 2), d("2026-12-08", 2, { rpe: 9 })]).level).toBe(2);
    expect(levelFor("voie-resi-01", 3, [d("2026-12-01", 2), d("2026-12-08", 2, { pain: 5 })]).level).toBe(1);
    expect(tolerated(d("x", 1, { status: "INTERRUPTED" }), { rpeMax: 7 })).toBe(false);
  });
});

describe("Road to 6A recovery", () => {
  const resi = ROAD_SESSION_BY_KEY.get("voie-resi-01")!;
  const conti = ROAD_SESSION_BY_KEY.get("voie-conti-01")!;

  it("never stacks hard finger days", () => {
    expect(roadRecovery(resi, [{ date: "2026-12-07", strain: "HARD", fingers: true }], "2026-12-08").reason).toBe("HARD_FINGERS_YESTERDAY");
    expect(roadRecovery(resi, [{ date: "2026-12-08", strain: "HARD", fingers: true }], "2026-12-08").reason).toBe("HARD_FINGERS_TODAY");
    expect(roadRecovery(resi, [{ date: "2026-12-06", strain: "HARD", fingers: true }], "2026-12-08").status).toBe("OK");
  });

  it("leaves light and moderate séances alone and swaps hard ones when the load ratio is high", () => {
    expect(roadRecovery(conti, [{ date: "2026-12-07", strain: "HARD", fingers: true }], "2026-12-08").status).toBe("OK");
    expect(roadRecovery(resi, [], "2026-12-08", 1.4).reason).toBe("LOAD_HIGH");
    expect(roadRecovery(resi, [], "2026-12-08", 1.1).status).toBe("OK");
  });

  it("swaps to technique at the gym and mobility at home", () => {
    expect(swapFor(resi).key).toBe("voie-tech-01");
    expect(swapFor(ROAD_SESSION_BY_KEY.get("resi-02")!).key).toBe("mobilite-03");
  });
});

describe("Road to 6A programme", () => {
  it("covers 12 weeks in both configurations, in the spec's phases", () => {
    expect(ROAD_PHASES.reduce((s, p) => s + p.weeks, 0)).toBe(ROAD_WEEKS);
    for (const id of Object.values(ROAD_PROGRAMME_IDS)) expect(catalogueWeeks(catalogueProgramme(id)!)).toBe(12);
    expect(roadPhaseAt(1).phase.name.en).toBe("Start");
    expect(roadPhaseAt(4).phase.name.en).toBe("Rebuild");
    expect(roadPhaseAt(6).phase.name.en).toBe("Power endurance");
    expect(roadPhaseAt(8).phase.kind).toBe("DELOAD");
    expect(roadPhaseAt(10).phase.name.en).toBe("Transfer");
    expect(roadPhaseAt(12).phase.kind).toBe("PERFORMANCE");
  });

  it("has one climbing séance a week in A and two in B, and starts with the baseline", () => {
    const climbing = (slots: { key: string }[]) => slots.filter((s) => ROAD_SESSION_BY_KEY.get(s.key)!.place === "ROUTE_GYM").length;
    for (let w = 1; w <= 12; w++) {
      expect(climbing(roadWeekSlots(w, "A"))).toBe(1);
      expect(climbing(roadWeekSlots(w, "B"))).toBe(w === 8 || w === 12 ? 2 : 2);
    }
    expect(roadWeekSlots(1, "A").map((s) => s.key)).toContain("baseline-6a");
    expect(roadWeekSlots(1, "B").map((s) => s.key)).toContain("baseline-6a");
  });

  it("never plans two hard séances on consecutive days, nor two hard finger days in a row", () => {
    for (const p of ROAD_PHASES) for (const slots of [p.A, p.B]) {
      const hard = slots.filter((s) => ROAD_SESSION_BY_KEY.get(s.key)!.load === "HARD" && !s.optional).map((s) => s.day).sort();
      for (let i = 1; i < hard.length; i++) expect(hard[i] - hard[i - 1]).toBeGreaterThan(1);
    }
  });

  it("turns into a valid plan whose sessions start the real séances", () => {
    for (const id of Object.values(ROAD_PROGRAMME_IDS)) for (const locale of ["fr", "en"] as const) {
      const plan = cataloguePlan(catalogueProgramme(id)!, locale);
      expect(trainingPlanSchema.safeParse(plan).success).toBe(true);
      for (const phase of plan.phases!) for (const s of phase.sessions) {
        expect(parsePlanSessionRef(s.sessionRef)).not.toBeNull();
        expect(s.title).not.toMatch(DURATION);
      }
    }
    expect(PROGRAMME_CATALOGUE.filter((p) => p.id.startsWith("road-to-6a"))).toHaveLength(2);
    expect(planSessionRef("voie-conti-01", 2)).toBe("r6a:voie-conti-01:2");
    expect(trainingPlanSchema.safeParse({ ...cataloguePlan(catalogueProgramme(ROAD_PROGRAMME_IDS.A)!, "fr"),
      sessions: [{ day: 1, methodId: null, minutes: 60, notes: "", title: "X", sessionRef: "r6a:nope:1" }] }).success).toBe(false);
  });
});

const M: Milestone = {
  id: "m1", name: "Road to 6A", grade: "6a", style: "AUTOBELAY", primaryGymId: "sevres", secondaryGymId: "lazare", planId: "p1",
  startsOn: "2026-12-01", targetOn: "2027-02-23", horizonOn: "2027-05-18", status: "ACTIVE",
};
const a = (date: string, gymId: string, grade: string, result: RouteAttempt["result"], extra: Partial<RouteAttempt> = {}): RouteAttempt =>
  ({ date, gymId, grade, style: "AUTOBELAY", result, pump: null, reachedPct: null, stopReason: null, moves: null, ...extra });

describe("Road to 6A goal status", () => {
  it("validates a clean 6a or harder on auto-belay or lead, never with a rest or a fall", () => {
    expect(validates(a("d", "sevres", "6a", "FLASH"), M)).toBe(true);
    expect(validates(a("d", "sevres", "6a+", "REDPOINT"), M)).toBe(true);
    expect(validates({ ...a("d", "sevres", "6a", "ONSIGHT"), style: "LEAD" }, M)).toBe(true);
    expect(validates(a("d", "sevres", "6a", "TOP_WITH_REST"), M)).toBe(false);
    expect(validates(a("d", "sevres", "6a", "ATTEMPT"), M)).toBe(false);
    expect(validates(a("d", "sevres", "5c+", "FLASH"), M)).toBe(false);
    expect(validates({ ...a("d", "sevres", "6a", "FLASH"), style: "TOPROPE" }, M)).toBe(false);
  });

  it("is to start, then in progress, then achieved only at the main gym", () => {
    expect(milestoneView(M, [], "2026-12-02", 0).status).toBe("TO_START");
    expect(milestoneView(M, [], "2026-12-02", 1).status).toBe("IN_PROGRESS");
    const lazare = milestoneView(M, [a("2026-12-20", "lazare", "6a", "FLASH")], "2026-12-21", 3);
    expect(lazare.status).toBe("IN_PROGRESS");
    expect(lazare.achievedSecondary?.gymId).toBe("lazare");
    const sevres = milestoneView(M, [a("2027-01-10", "sevres", "6a", "REDPOINT")], "2027-01-11", 10);
    expect(sevres.status).toBe("ACHIEVED");
    expect(sevres.achieved?.date).toBe("2027-01-10");
  });

  it("ignores lines before the start, proposes recalibration after the target date, and keeps abandoned goals abandoned", () => {
    expect(milestoneView(M, [a("2026-11-20", "sevres", "6a", "FLASH")], "2026-12-02", 0).status).toBe("TO_START");
    expect(milestoneView(M, [], "2027-02-24", 20).status).toBe("RECALIBRATE");
    expect(milestoneView({ ...M, status: "ABANDONED" }, [a("2027-01-10", "sevres", "6a", "FLASH")], "2027-01-11", 5).status).toBe("ABANDONED");
  });

  it("reports the best clean grade, the furthest point on 6a and the last significant line", () => {
    const v = milestoneView(M, [
      a("2026-12-05", "sevres", "5c", "FLASH"),
      a("2026-12-12", "sevres", "6a", "ATTEMPT", { reachedPct: 55, pump: 9, stopReason: "PUMP" }),
      a("2026-12-19", "sevres", "6a", "ATTEMPT", { reachedPct: 70 }),
      a("2026-12-19", "sevres", "5c+", "TOP_WITH_REST"),
    ], "2026-12-20", 6);
    expect(v.bestClean?.grade).toBe("5c");
    expect(v.bestReach).toEqual({ pct: 70, date: "2026-12-19" });
    expect(v.lastSignificant?.grade).toBe("5c+");
    expect(v.week).toBe(3);
  });

  it("counts programme weeks from the start day", () => {
    expect(programmeWeek("2026-12-01", "2026-11-30")).toBe(0);
    expect(programmeWeek("2026-12-01", "2026-12-01")).toBe(1);
    expect(programmeWeek("2026-12-01", "2026-12-08")).toBe(2);
  });

  it("plots only recorded weeks and lines", () => {
    const pts = weeklyPoints(M, [a("2026-12-02", "sevres", "6a", "ATTEMPT", { reachedPct: 40, pump: 8 }), a("2026-12-03", "sevres", "5b", "FLASH", { pump: 2 })], "2026-12-10");
    expect(pts).toEqual([
      { week: 1, routes: 2, clean: 1, avgPump: 5, bestReach: 40 },
      { week: 2, routes: 0, clean: 0, avgPump: null, bestReach: null },
    ]);
  });
});

describe("Road to 6A next séance", () => {
  const base = { config: "A" as const, week: 2, weekday: 0, doneThisWeek: [], history: [], recent: [], today: "2026-12-07" };

  it("offers the first planned séance not done yet this week", () => {
    expect(nextSession(base)?.key).toBe("mobilite-03");
    expect(nextSession({ ...base, doneThisWeek: ["mobilite-03"], weekday: 1 })?.key).toBe("force-01");
    expect(nextSession({ ...base, doneThisWeek: ["mobilite-03", "force-01", "voie-conti-01"] })).toBeNull();
  });

  it("replaces a hard séance after a hard finger day, with the reason", () => {
    const next = nextSession({ ...base, week: 6, weekday: 2, doneThisWeek: ["mobilite-03"], today: "2026-12-09",
      recent: [{ date: "2026-12-08", strain: "HARD", fingers: true }] });
    expect(next).toMatchObject({ key: "mobilite-03", swappedFrom: "resi-02", recovery: "HARD_FINGERS_YESTERDAY" });
  });

  it("holds the level until the séances have opened it", () => {
    const next = nextSession({ ...base, week: 6, weekday: 5, doneThisWeek: ["mobilite-03", "resi-02"], today: "2026-12-12" });
    expect(next).toMatchObject({ key: "voie-resi-01", level: 1, held: true });
  });
});

describe("Road to 6A limiting factor", () => {
  const empty = { attempts: [], sessionLimiters: [], planned: 0, done: 0, stackedHardDays: 0, painfulSessions: 0 };

  it("offers no hypothesis on too few observations", () => {
    expect(rankLimiters({ ...empty, attempts: [a("d", "s", "6a", "ATTEMPT", { stopReason: "PUMP", reachedPct: 60 })] })).toEqual([]);
  });

  it("points at résistance when stops are pump-driven mid-route", () => {
    const attempts = [50, 60, 66].map((pct) => a("d", "s", "6a", "ATTEMPT", { stopReason: "PUMP", reachedPct: pct, pump: 9 }));
    expect(rankLimiters({ ...empty, attempts })[0].factor).toBe("RESI");
  });

  it("points at finger strength when fingers open with little pump", () => {
    const attempts = [1, 2, 3].map(() => a("d", "s", "6a", "ATTEMPT", { stopReason: "FINGERS_OPENING", pump: 3 }));
    expect(rankLimiters({ ...empty, attempts })[0].factor).toBe("FINGERS");
  });

  it("points at volume or recovery from the séances themselves", () => {
    const attempts = [1, 2, 3].map(() => a("d", "s", "5b", "FLASH"));
    expect(rankLimiters({ ...empty, attempts, planned: 10, done: 3 })[0].factor).toBe("VOLUME");
    expect(rankLimiters({ ...empty, attempts, stackedHardDays: 2, painfulSessions: 1 })[0].factor).toBe("RECOVERY");
  });

  it("maps every limit to a séance for the complementary weeks", () => {
    for (const l of LIMITERS) expect(ROAD_SESSION_BY_KEY.has(LIMITER_SESSION[l])).toBe(true);
  });
});

describe("Road to 6A progress in the week", () => {
  const done = (key: string, date: string, extra: Partial<RoadDone> = {}) =>
    ({ key, level: 1 as const, date, rpe: 5, pain: 0, status: "COMPLETED" as const, scheduled: false, ...extra });

  it("marks the week's slots done or planned, in slot order, and counts what was planned so far", () => {
    // Starts Monday 2 Nov; today Wednesday 18 Nov = week 3 (Reconstruction, A: Mon mobility, Wed force, Sat conti).
    const p = roadProgress({
      startsOn: "2026-11-02", today: "2026-11-18", config: "A",
      history: [done("mobilite-03", "2026-11-16"), { ...done("voie-conti-01", "2026-11-21"), scheduled: true }, done("baseline-6a", "2026-11-07")],
    });
    expect(p.weekday).toBe(2);
    expect(p.weekStatus).toEqual(["DONE", "TODO", "PLANNED"]);
    expect(p.doneThisWeek).toEqual(["mobilite-03"]);
    expect(p.doneSinceStart).toBe(2);
    // Weeks 1 and 2: 3 slots each; week 3: Monday only (before Wednesday).
    expect(p.plannedSoFar).toBe(7);
  });

  it("shows missed séances: this week's past days and the past weeks, and extra séances", () => {
    // Today Thursday 19 Nov (week 3, A: Mon mobility, Wed force, Sat conti). Week 2: only the conti was done.
    const p = roadProgress({
      startsOn: "2026-11-02", today: "2026-11-19", config: "A",
      history: [
        done("voie-conti-01", "2026-11-14"),
        done("baseline-6a", "2026-11-07"), done("mobilite-03", "2026-11-02"), done("force-01", "2026-11-04"),
        done("mobilite-03", "2026-11-16"), done("voie-tech-01", "2026-11-16"),
      ],
    });
    expect(p.weekStatus).toEqual(["DONE", "MISSED", "TODO"]);
    expect(p.missed).toEqual([{ week: 3, keys: ["force-01"] }, { week: 2, keys: ["mobilite-03", "force-01"] }]);
    expect(p.missedCount).toBe(3);
    expect(p.extraThisWeek).toEqual(["voie-tech-01"]);
    // Monday 16 Nov: one séance planned, two done.
    expect(p.days[0]).toEqual({ day: 0, date: "2026-11-16", planned: 1, done: 2 });
    expect(p.days[2]).toMatchObject({ date: "2026-11-18", planned: 1, done: 0 });
  });

  const missedHistory = [
    done("voie-conti-01", "2026-11-14"),
    done("baseline-6a", "2026-11-07"), done("mobilite-03", "2026-11-02"), done("force-01", "2026-11-04"),
    done("mobilite-03", "2026-11-16"), done("voie-tech-01", "2026-11-16"),
  ];

  it("a missed séance planned again on a later day reads as rescheduled, not missed", () => {
    const history = [...missedHistory, { ...done("force-01", "2026-11-20"), scheduled: true }, { ...done("mobilite-03", "2026-11-22"), scheduled: true }];
    const p = roadProgress({ startsOn: "2026-11-02", today: "2026-11-19", config: "A", history });
    expect(p.weekStatus).toEqual(["DONE", "RESCHEDULED", "TODO"]);
    expect(p.rescheduled).toEqual([{ week: 3, key: "force-01", date: "2026-11-20" }, { week: 2, key: "mobilite-03", date: "2026-11-22" }]);
    expect(p.missed).toEqual([{ week: 2, keys: ["force-01"] }]);
  });

  it("plans missed séances again on free days, one a day, never next to another hard day", () => {
    const today = "2026-11-19";
    const p = roadProgress({ startsOn: "2026-11-02", today, config: "A", history: missedHistory });
    const r = rescheduleMissed({ startsOn: "2026-11-02", today, config: "A", progress: p, history: missedHistory });
    const dates = r.placed.map((x) => x.date);
    expect(new Set(dates).size).toBe(dates.length);
    expect(r.placed.map((x) => x.key).sort()).toEqual(["force-01", "force-01", "mobilite-03"]);
    // Saturday 21 holds the conti still to do: nothing lands there.
    expect(dates).not.toContain("2026-11-21");
    const hard = r.placed.filter((x) => x.key === "force-01").map((x) => Date.parse(x.date) / 86_400_000).sort((a, b) => a - b);
    expect(hard[1] - hard[0]).toBeGreaterThan(1);
    expect(r.placed[0]).toEqual({ key: "force-01", date: "2026-11-19", week: 3 });
    expect(r.unplaced).toEqual([]);
    // Once they are planned, nothing is left to reschedule.
    const after = [...missedHistory, ...r.placed.map((x) => ({ ...done(x.key, x.date), scheduled: true }))];
    const p2 = roadProgress({ startsOn: "2026-11-02", today, config: "A", history: after });
    expect(rescheduleMissed({ startsOn: "2026-11-02", today, config: "A", progress: p2, history: after }).placed).toEqual([]);
  });

  it("lets go of séances older than last week, and leaves out what finds no free day", () => {
    const p = roadProgress({ startsOn: "2026-11-02", today: "2026-11-26", config: "A", history: missedHistory });
    const r = rescheduleMissed({ startsOn: "2026-11-02", today: "2026-11-26", config: "A", progress: p, history: missedHistory });
    expect(r.placed.every((x) => x.week >= 3)).toBe(true);
  });

  it("counts hard séances on consecutive days and painful séances", () => {
    const p = roadProgress({
      startsOn: "2026-11-02", today: "2026-11-18", config: "A",
      history: [done("force-01", "2026-11-10"), done("voie-resi-01", "2026-11-11", { pain: 4 }), done("mobilite-03", "2026-11-12")],
    });
    expect(p.stackedHardDays).toBe(1);
    expect(p.painfulSessions).toBe(1);
  });

  it("ignores séances from before the start and has no week before it", () => {
    const p = roadProgress({ startsOn: "2026-12-07", today: "2026-12-01", config: "B", history: [done("force-01", "2026-11-30")] });
    expect(p.weekStatus).toEqual([]);
    expect(p.doneSinceStart).toBe(0);
    expect(p.plannedSoFar).toBe(0);
  });
});
