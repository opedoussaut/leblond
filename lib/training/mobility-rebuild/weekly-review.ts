import { z } from "zod";

/** Self-reported functional measures; missing is null, never silently zero. */
const cm = z.number().finite().min(0).max(150).nullable();
const seconds = z.number().finite().min(0).max(300).nullable();
const reps = z.number().int().min(0).max(100).nullable();
const pain = z.number().int().min(0).max(10).nullable();
export const weeklyReviewSchema = z.object({
  week: z.number().int().min(1).max(24),
  stepLeftCm: cm, stepRightCm: cm,
  balanceLeftS: seconds, balanceRightS: seconds,
  hipLeftReps: reps, hipRightReps: reps, chairReps: reps,
  backPain: pain, legPain: pain,
  recovery: z.enum(["BETTER", "SAME", "WORSE"]).nullable(),
  notes: z.string().trim().max(1000),
}).strict().refine((value) =>
  [value.stepLeftCm,value.stepRightCm,value.balanceLeftS,value.balanceRightS,
  value.hipLeftReps,value.hipRightReps,value.chairReps,value.backPain,value.legPain]
    .some((v) => v !== null) || value.recovery !== null || value.notes.length > 0,
  { message: "record at least one observation" }
);
export type WeeklyReviewInput = z.infer<typeof weeklyReviewSchema>;

export const REVIEW_METRICS = [
  "step_left_cm", "step_right_cm", "balance_left_s", "balance_right_s",
  "hip_left_reps", "hip_right_reps", "chair_reps", "back_pain", "leg_pain",
] as const;
export type ReviewMetric = typeof REVIEW_METRICS[number];
export type ReviewPoint = { week: number } & Partial<Record<ReviewMetric, number | null>>;

/** Show actual measured values, not a composite clinical mobility score. */
export function metricSeries(rows: readonly ReviewPoint[], metric: ReviewMetric) {
  return [...rows].sort((a,b) => a.week-b.week)
    .flatMap((r) => typeof r[metric] === "number" ? [{week:r.week,value:r[metric]!}] : []);
}
