import { describe, expect, it } from "vitest";
import { AWAY_EXERCISE_BY_ID } from "@/lib/training/away/exercises";
import { AWAY_SESSIONS } from "@/lib/training/away/sessions";
import { ROAD_EXERCISE_BY_ID } from "@/lib/training/road-to-6a/exercises";
import { ROAD_SESSIONS } from "@/lib/training/road-to-6a/sessions";
import { EXECUTABLE_METHOD_IDS, snapshotOf, templateFor } from "@/lib/training/session-templates";

/**
 * Every exercise a séance can show should come with a picture. These are the
 * ones that still have none (audit of 2026-12-02). The list may only shrink:
 * a new exercise without a picture fails here, and an exercise that gets one
 * must leave the list. A picture is only added once it shows exactly what the
 * exercise's steps say.
 */
const STILL_WITHOUT_PICTURE = {
  away: [
    "balance-reach", "band-bent-row", "band-external-rotation-free", "band-face-pull-free", "band-lockoff", "band-one-arm-row",
    "band-overhead-pulldown", "band-squat", "bear-crawl", "bird-dog", "burpees", "dead-bug", "eyes-closed-balance", "finger-extensions",
    "high-knee-hold", "hip-airplane", "hollow-hold", "hollow-rocks", "joint-circles", "jumping-jacks", "lateral-foot-placement",
    "march-arm-swings", "mountain-climbers", "ninety-ninety-lift", "pancake", "pigeon", "pike-push-up", "plank-shoulder-taps",
    "prone-towel-pulldown", "prone-ytw", "push-up", "reverse-crunch", "reverse-snow-angels", "rock-over-lunge", "scapular-push-up",
    "shadow-boxing", "side-lying-adductor", "side-plank", "single-leg-bridge", "single-leg-rdl", "single-leg-squat-to-chair",
    "skater-hops", "split-squat", "squat-jumps", "squat-to-stand",
  ],
  road: [
    "autobelay-check", "baseline-laps", "conti-blocks", "conti-probe", "double-laps", "easy-laps", "finger-warmup", "interval-laps",
    "project-attempts", "rest-shake", "same-route-compare", "silent-feet", "straight-arms", "warmup-laps",
  ],
  templates: [
    "arc-blocks", "campus-ladders", "constraint-rounds", "cooldown", "easy-climbing-warmup", "finger-warmup", "four-by-four-sets",
    "frog", "general-warmup", "hamstrings", "hollow-hold", "limit-attempts", "low-lunge", "max-hang-sets", "plan-review",
    "push-ups", "reading-routine", "repeater-sets", "silent-feet", "video-review", "wall-shoulders",
  ],
};

type Item = { id: string };
const usedIds = (sessions: readonly { sections: readonly { items: readonly Item[] }[] }[]) =>
  new Set(sessions.flatMap((s) => s.sections.flatMap((sec) => sec.items.map((i) => i.id))));

function withoutPicture() {
  const away = usedIds(AWAY_SESSIONS);
  const road = usedIds(ROAD_SESSIONS);
  const templates = new Map<string, boolean>();
  for (const m of EXECUTABLE_METHOD_IDS) for (const min of [30, 60, 90]) for (const t of templateFor(m, min)) {
    templates.set(t.key, !!snapshotOf(t).illustration);
  }
  return {
    away: [...away].filter((id) => !AWAY_EXERCISE_BY_ID.get(id)?.illustration).sort(),
    road: [...road].filter((id) => ROAD_EXERCISE_BY_ID.has(id) && !ROAD_EXERCISE_BY_ID.get(id)?.illustration).sort(),
    templates: [...templates].filter(([, has]) => !has).map(([key]) => key).sort(),
  };
}

describe("exercise pictures", () => {
  it("only the listed exercises still lack a picture", () => {
    const sorted = Object.fromEntries(Object.entries(STILL_WITHOUT_PICTURE).map(([k, v]) => [k, [...v].sort()]));
    expect(withoutPicture()).toEqual(sorted);
  });

  it("method templates carry their picture into the séance", () => {
    const pullUps = templateFor("strength-conditioning", 60).find((t) => t.key === "pull-ups")!;
    expect(snapshotOf(pullUps).illustration).toBe("easy-pull-up");
    const hip = templateFor("hip-mobility", 45);
    expect(hip.length).toBeGreaterThan(0);
    for (const t of hip) expect(snapshotOf(t).illustration).toBe(t.key.replace(/^hip:/, ""));
  });

  it("never borrows another exercise's picture", () => {
    expect(ROAD_EXERCISE_BY_ID.get("finger-warmup")?.illustration).toBeUndefined();
    expect(ROAD_EXERCISE_BY_ID.get("scap-pull-up")?.illustration).toBe("scapular-pull-up");
  });
});
