import { describe, expect, it } from "vitest";
import {
  COUNT_IN_SECONDS, futureTimerBeeps, restBeeps, resumeTimerStartAt, spokenDuration, timerBeeps, timerPlan, timerState, totalSeconds,
} from "@/lib/training/timer";

const T0 = Date.parse("2026-11-12T18:00:00.000Z");
const s = (n: number) => T0 + n * 1000;

describe("timerPlan", () => {
  it("times holds, hangs and stretches, after a 15-second preparation", () => {
    const plan = timerPlan({ modality: "HOLD", targetSeconds: 40, targetReps: null })!;
    expect(plan.phases).toEqual([
      { kind: "ready", seconds: COUNT_IN_SECONDS, rep: 0 },
      { kind: "work", seconds: 40, rep: 1 },
    ]);
    expect(totalSeconds(plan)).toBe(55);
  });

  it("times repeaters: hang and recovery, no recovery after the last rep", () => {
    const plan = timerPlan({ modality: "INTERVALS", targetSeconds: 7, targetReps: 6 })!;
    expect(plan.phases.filter((p) => p.kind === "work")).toHaveLength(6);
    expect(plan.phases.filter((p) => p.kind === "recover")).toHaveLength(5);
    expect(plan.phases.at(-1)).toEqual({ kind: "work", seconds: 7, rep: 6 });
    expect(totalSeconds(plan)).toBe(15 + 6 * 7 + 5 * 3);
  });

  it("times timed blocks (minutes)", () => {
    expect(timerPlan({ modality: "TIME", targetSeconds: 1200, targetReps: null })?.workSeconds).toBe(1200);
  });

  it("allows an immediate start when preparation is set to zero", () => {
    const plan = timerPlan({ modality: "HOLD", targetSeconds: 2, targetReps: null }, { preparationSeconds: 0 })!;
    expect(plan.phases).toEqual([{ kind: "work", seconds: 2, rep: 1 }]);
    expect(timerState(plan, T0, T0)).toMatchObject({ phase: { kind: "work", rep: 1 }, remaining: 2 });
  });

  it("gives no timer to reps, routes, free work or a missing duration", () => {
    expect(timerPlan({ modality: "REPS", targetSeconds: 30, targetReps: 8 })).toBeNull();
    expect(timerPlan({ modality: "ROUTES", targetSeconds: null, targetReps: 4 })).toBeNull();
    expect(timerPlan({ modality: "FREE", targetSeconds: 600, targetReps: null })).toBeNull();
    expect(timerPlan({ modality: "HOLD", targetSeconds: null, targetReps: null })).toBeNull();
    expect(timerPlan({ modality: "HOLD", targetSeconds: 0, targetReps: null })).toBeNull();
  });
});

describe("timerBeeps", () => {
  it("sounds only the final 3 seconds of a 15-second preparation", () => {
    const beeps = timerBeeps(timerPlan({ modality: "HOLD", targetSeconds: 10, targetReps: null })!, T0);
    expect(beeps).toEqual([
      { at: s(12), tone: "pip" }, { at: s(13), tone: "pip" }, { at: s(14), tone: "pip" },
      { at: s(15), tone: "go" },
      { at: s(22), tone: "pip" }, { at: s(23), tone: "pip" }, { at: s(24), tone: "pip" },
      { at: s(25), tone: "end" },
    ]);
  });

  it("supports 4 × 45 s with an exact 15 s between sets", () => {
    const plan = timerPlan({ modality: "HOLD", targetSeconds: 45, targetReps: null, targetSets: 4 },
      { sets: 4, restSeconds: 15, preparationSeconds: 15 })!;
    expect(plan.phases).toEqual([
      { kind: "ready", seconds: 15, rep: 0 },
      { kind: "work", seconds: 45, rep: 1 }, { kind: "recover", seconds: 15, rep: 1 },
      { kind: "work", seconds: 45, rep: 2 }, { kind: "recover", seconds: 15, rep: 2 },
      { kind: "work", seconds: 45, rep: 3 }, { kind: "recover", seconds: 15, rep: 3 },
      { kind: "work", seconds: 45, rep: 4 },
    ]);
    expect(totalSeconds(plan)).toBe(240);
    const beeps = timerBeeps(plan, T0);
    expect(beeps.filter(b => b.tone === "go").map(b => b.at - T0))
      .toEqual([15000, 75000, 135000, 195000]);
    expect(beeps.filter(b => b.tone === "stop").map(b => b.at - T0))
      .toEqual([60000, 120000, 180000]);
    expect(beeps.filter(b => b.tone === "end")).toEqual([{at:s(240),tone:"end"}]);
  });

  it("allows 10 s rests and fewer sets without changing prescribed work", () => {
    const plan = timerPlan({ modality: "HOLD", targetSeconds: 45, targetReps: null, targetSets: 4 },
      { sets: 2, restSeconds: 10 })!;
    expect(plan.reps).toBe(2);
    expect(plan.workSeconds).toBe(45);
    expect(totalSeconds(plan)).toBe(15 + 90 + 10);
    expect(timerState(plan,T0,s(15))).toMatchObject({phase:{kind:"work",rep:1},remaining:45});
    expect(timerState(plan,T0,s(60))).toMatchObject({phase:{kind:"recover",rep:1},remaining:10});
  });

  it("interval repeaters retain their 3-second default recovery", () => {
    const beeps = timerBeeps(timerPlan({ modality: "INTERVALS", targetSeconds: 7, targetReps: 2 })!, T0);
    expect(beeps).toEqual([
      { at: s(12), tone: "pip" }, { at: s(13), tone: "pip" }, { at: s(14), tone: "pip" },
      { at: s(15), tone: "go" }, { at: s(22), tone: "stop" },
      { at: s(25), tone: "go" }, { at: s(32), tone: "end" },
    ]);
  });

  it("ends exactly when the timer does", () => {
    const plan = timerPlan({ modality: "INTERVALS", targetSeconds: 7, targetReps: 6 })!;
    const beeps = timerBeeps(plan, T0);
    expect(beeps.filter((b) => b.tone === "end")).toEqual([{ at: s(totalSeconds(plan)), tone: "end" }]);
    expect(beeps.filter((b) => b.tone === "go")).toHaveLength(6);
  });
});

describe("timerState", () => {
  const plan = timerPlan({ modality: "INTERVALS", targetSeconds: 7, targetReps: 2 })!;

  it("counts in, then the hang, the recovery and the last hang, in whole seconds", () => {
    expect(timerState(plan, T0, s(0))).toMatchObject({ done: false, phase: { kind: "ready" }, remaining: 15 });
    expect(timerState(plan, T0, s(14.2))).toMatchObject({ phase: { kind: "ready" }, remaining: 1 });
    expect(timerState(plan, T0, s(15))).toMatchObject({ phase: { kind: "work", rep: 1 }, remaining: 7 });
    expect(timerState(plan, T0, s(21.5))).toMatchObject({ phase: { kind: "work", rep: 1 }, remaining: 1 });
    expect(timerState(plan, T0, s(22))).toMatchObject({ phase: { kind: "recover", rep: 1 }, remaining: 3 });
    expect(timerState(plan, T0, s(25))).toMatchObject({ phase: { kind: "work", rep: 2 }, remaining: 7 });
  });

  it("is done at the end, and stays done", () => {
    expect(timerState(plan, T0, s(32))).toEqual({ done: true });
    expect(timerState(plan, T0, s(500))).toEqual({ done: true });
  });
});

describe("restBeeps", () => {
  it("pips for the last 3 seconds of a rest, then go", () => {
    expect(restBeeps(s(60), s(0)).map((b) => [b.at - T0, b.tone])).toEqual([
      [57000, "pip"], [58000, "pip"], [59000, "pip"], [60000, "go"],
    ]);
  });

  it("only the beeps still to come (a rest restored late, or a short one)", () => {
    expect(restBeeps(s(60), s(58.5)).map((b) => b.tone)).toEqual(["pip", "go"]);
    expect(restBeeps(s(60), s(61))).toEqual([]);
  });

  it("resumes each phase at the same remaining time and schedules only future cues", () => {
    const plan = timerPlan({ modality: "HOLD", targetSeconds: 2, targetReps: null },
      { sets: 2, restSeconds: 4, preparationSeconds: 4 })!;
    const pausedAt = s(2);
    const resumedAt = s(12);
    const resumedStart = resumeTimerStartAt(T0, pausedAt, resumedAt);
    expect(timerState(plan, T0, pausedAt)).toEqual(timerState(plan, resumedStart, resumedAt));
    expect(timerState(plan, resumedStart, resumedAt)).toMatchObject({ phase: { kind: "ready" }, remaining: 2 });
    expect(futureTimerBeeps(plan, resumedStart, resumedAt).every((beep) => beep.at > resumedAt)).toBe(true);

    const recoveryPause = s(7);
    const recoveryResume = s(30);
    const recoveryStart = resumeTimerStartAt(T0, recoveryPause, recoveryResume);
    expect(timerState(plan, T0, recoveryPause)).toMatchObject({ phase: { kind: "recover", rep: 1 }, remaining: 3 });
    expect(timerState(plan, T0, recoveryPause)).toEqual(timerState(plan, recoveryStart, recoveryResume));
    expect(futureTimerBeeps(plan, recoveryStart, recoveryResume).every((beep) => beep.at > recoveryResume)).toBe(true);
  });
});

describe("spokenDuration", () => {
  it("says durations the way they are said", () => {
    expect(spokenDuration(10)).toBe("10 s");
    expect(spokenDuration(1200)).toBe("20 min");
    expect(spokenDuration(90)).toBe("1:30");
  });
});
