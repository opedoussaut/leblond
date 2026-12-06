"use server";

import { revalidatePath } from "next/cache";
import { requireViewer } from "@/lib/auth/viewer";
import { loadRebuild } from "@/lib/data/mobility-rebuild";
import { roadCurrentWeek } from "@/lib/training/mobility-rebuild/roadmap";
import { weeklyReviewSchema } from "@/lib/training/mobility-rebuild/weekly-review";

type SaveResult = { ok: true } | { ok: false; error: "invalid" | "not_enrolled" | "future" | "unknown" };

/** Upsert one owner's own weekly record. Never accepts user_id or enrollment_id from the client. */
export async function saveRoadWeeklyReview(input: unknown): Promise<SaveResult> {
  const viewer = await requireViewer();
  const parsed = weeklyReviewSchema.safeParse(input);
  if (!parsed.success) return { ok:false, error:"invalid" };
  const enrollment = await loadRebuild(viewer.supabase);
  if (!enrollment) return { ok:false, error:"not_enrolled" };
  const v = parsed.data;
  if (v.week > roadCurrentWeek(enrollment.enrollment.startedOn,enrollment.today)) {
    return { ok:false, error:"future" };
  }
  const { error } = await viewer.supabase.from("mobility_road_reviews").upsert({
    user_id: viewer.userId,
    enrollment_id: enrollment.enrollment.id,
    week: v.week,
    step_left_cm: v.stepLeftCm, step_right_cm: v.stepRightCm,
    balance_left_s: v.balanceLeftS, balance_right_s: v.balanceRightS,
    hip_left_reps: v.hipLeftReps, hip_right_reps: v.hipRightReps,
    chair_reps: v.chairReps, back_pain: v.backPain, leg_pain: v.legPain,
    recovery: v.recovery, notes: v.notes,
  }, {onConflict:"enrollment_id,week"});
  if (error) return { ok:false, error:"unknown" };
  revalidatePath("/train/mobility/road-to-level-1");
  revalidatePath("/follow-up/mobility");
  return { ok:true };
}
