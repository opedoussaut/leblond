import { addDays, daysBetween } from "./engine";

/**
 * A 24-week functional mobility review horizon alongside the existing 12-week
 * session programme. This does not change the clinical gates, templates,
 * database enrolment or scheduled sessions of REBUILD_12W.
 */
export const ROAD_WEEKS = 24 as const;

export type RoadStage = 1 | 2 | 3 | 4 | 5 | 6;
export type RoadWeek = {
  week: number;
  stage: RoadStage;
  startsOn: string;
  endsOn: string;
  assessmentFrom: string;
  consolidation: boolean;
};

export function roadStage(week: number): RoadStage {
  if (!Number.isInteger(week) || week < 1 || week > ROAD_WEEKS) throw new RangeError("week");
  return Math.ceil(week / 4) as RoadStage;
}

export function roadWeeks(startedOn: string): RoadWeek[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startedOn) || Number.isNaN(Date.parse(startedOn + "T12:00:00Z"))) {
    throw new RangeError("startedOn");
  }
  return Array.from({ length: ROAD_WEEKS }, (_, i) => {
    const week = i + 1;
    const startsOn = addDays(startedOn, i * 7);
    const endsOn = addDays(startsOn, 6);
    return {
      week, stage: roadStage(week), startsOn, endsOn,
      assessmentFrom: endsOn,
      consolidation: week % 4 === 0,
    };
  });
}

/** 0 means the programme has not started yet; 25 means beyond the 24-week horizon. */
export function roadCurrentWeek(startedOn: string, today: string): number {
  const elapsed = daysBetween(startedOn, today);
  return elapsed < 0 ? 0 : Math.min(ROAD_WEEKS + 1, Math.floor(elapsed / 7) + 1);
}

export const LEVEL_ONE_FUNCTIONS = [
  "comfortableStep",
  "seatedHipControl",
  "lateralLegControl",
  "supportedBalance",
  "standardizedChairRise",
  "symptomRecovery",
] as const;
export type LevelOneFunction = (typeof LEVEL_ONE_FUNCTIONS)[number];

/** This is an editorial readiness summary, never a diagnosis or automatic medical clearance. */
export type FunctionalReview = Record<LevelOneFunction, "not_tested" | "limited" | "improving" | "repeatable">;
export function readinessSummary(review: FunctionalReview): "needs_assessment" | "building" | "review_level_one" {
  const values = LEVEL_ONE_FUNCTIONS.map((key) => review[key]);
  if (values.some((v) => v === "not_tested")) return "needs_assessment";
  return values.every((v) => v === "repeatable") ? "review_level_one" : "building";
}
