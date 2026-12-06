import { describe, expect, it } from "vitest";
import { LEVEL_ONE_FUNCTIONS, readinessSummary, roadCurrentWeek, roadStage, roadWeeks } from "@/lib/training/mobility-rebuild/roadmap";

describe("Mobility Road to Level 1", () => {
  it("creates 24 non-overlapping weekly checkpoints from the enrolment start", () => {
    const weeks = roadWeeks("2026-12-07");
    expect(weeks).toHaveLength(24);
    expect(weeks[0]).toMatchObject({ week: 1, stage: 1, startsOn: "2026-12-07", endsOn: "2026-12-13" });
    expect(weeks[23]).toMatchObject({ week: 24, stage: 6, startsOn: "2027-05-17", endsOn: "2027-05-23" });
    expect(weeks.every((w, i) => i === 0 || w.startsOn > weeks[i - 1]!.endsOn)).toBe(true);
    expect(weeks.filter((w) => w.consolidation).map((w) => w.week)).toEqual([4, 8, 12, 16, 20, 24]);
  });
  it("has six distinct four-week stages and rejects invalid weeks", () => {
    expect(roadStage(4)).toBe(1);
    expect(roadStage(5)).toBe(2);
    expect(roadStage(24)).toBe(6);
    expect(() => roadStage(0)).toThrow();
    expect(() => roadStage(25)).toThrow();
    expect(() => roadWeeks("invalid")).toThrow();
  });
  it("uses elapsed calendar time without moving any existing scheduled sessions", () => {
    expect(roadCurrentWeek("2026-12-07", "2026-12-06")).toBe(0);
    expect(roadCurrentWeek("2026-12-07", "2026-12-07")).toBe(1);
    expect(roadCurrentWeek("2026-12-07", "2026-12-14")).toBe(2);
    expect(roadCurrentWeek("2026-12-07", "2027-05-23")).toBe(24);
    expect(roadCurrentWeek("2026-12-07", "2027-05-24")).toBe(25);
  });
  it("does not grant medical clearance from a functional checklist", () => {
    const incomplete = Object.fromEntries(LEVEL_ONE_FUNCTIONS.map((k) => [k, "not_tested"])) as Parameters<typeof readinessSummary>[0];
    expect(readinessSummary(incomplete)).toBe("needs_assessment");
    expect(readinessSummary({ ...incomplete, comfortableStep: "improving" })).toBe("needs_assessment");
    const allRepeatable = Object.fromEntries(LEVEL_ONE_FUNCTIONS.map((k) => [k, "repeatable"])) as Parameters<typeof readinessSummary>[0];
    expect(readinessSummary(allRepeatable)).toBe("review_level_one");
    expect(readinessSummary({ ...allRepeatable, symptomRecovery: "limited" })).toBe("building");
  });
});
