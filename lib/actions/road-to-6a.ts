"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireViewer } from "@/lib/auth/viewer";
import { followCatalogueProgramme } from "@/lib/actions/training-plans";
import { HOME_EQUIPMENT } from "@/lib/training/road-to-6a";
import { ROAD_HORIZON_WEEKS, ROAD_PROGRAMME_IDS, ROAD_WEEKS, roadPhaseAt } from "@/lib/training/road-to-6a/programme";
import { levelFor } from "@/lib/training/road-to-6a";
import { programmeWeek } from "@/lib/analytics/road-to-6a";
import { loadRoadState } from "@/lib/data/road-to-6a";
import { createTrainingSession } from "@/lib/actions/training-sessions";

type Result = { ok: true } | { ok: false; error: "invalid" | "exists" | "limit" | "unknown" };

const addDays = (date: string, days: number) => {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

function revalidateRoad() {
  revalidatePath("/train/road-to-6a");
  revalidatePath("/programmes");
  revalidatePath("/progress");
  revalidatePath("/home");
}

const startSchema = z.object({
  primaryGymId: z.guid(),
  secondaryGymId: z.guid().nullable(),
  startsOn: z.iso.date(),
  config: z.enum(["A", "B"]),
}).strict().refine((v) => v.secondaryGymId !== v.primaryGymId, "Two different gyms");

/**
 * Starts Road to 6A: follows the programme in the chosen configuration (copied
 * into the climber's programmes, as any catalogue programme) and records the
 * intermediate goal under the climber's long-term goal: 6a on auto-belay, a
 * target date 12 weeks out and a planning limit at 24 weeks.
 */
export async function startRoadToSixA(input: unknown): Promise<Result> {
  const viewer = await requireViewer();
  const parsed = startSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const v = parsed.data;
  const { data: active } = await viewer.supabase.from("goal_milestones").select("id")
    .eq("kind", "ROAD_TO_6A").neq("status", "ABANDONED").limit(1).maybeSingle();
  if (active) return { ok: false, error: "exists" };
  const followed = await followCatalogueProgramme(ROAD_PROGRAMME_IDS[v.config], v.startsOn, true);
  if (!followed.ok) return { ok: false, error: followed.error };
  const { error } = await viewer.supabase.from("goal_milestones").insert({
    user_id: viewer.userId, kind: "ROAD_TO_6A", name: "Road to 6A", discipline: "ROUTE", grade: "6a", style: "AUTOBELAY",
    primary_gym_id: v.primaryGymId, secondary_gym_id: v.secondaryGymId, plan_id: followed.id,
    starts_on: v.startsOn, target_on: addDays(v.startsOn, ROAD_WEEKS * 7), horizon_on: addDays(v.startsOn, ROAD_HORIZON_WEEKS * 7),
  });
  if (error) return { ok: false, error: error.code === "23505" ? "exists" : "unknown" };
  revalidateRoad();
  return { ok: true };
}

/** Moves between one and two climbing séances a week; the week count (from the goal's start) is kept. */
export async function setRoadConfig(config: "A" | "B", today: string): Promise<Result> {
  const viewer = await requireViewer();
  if ((config !== "A" && config !== "B") || !z.iso.date().safeParse(today).success) return { ok: false, error: "invalid" };
  const { data: goal } = await viewer.supabase.from("goal_milestones").select("starts_on")
    .eq("kind", "ROAD_TO_6A").neq("status", "ABANDONED").limit(1).maybeSingle();
  // The programme keeps counting its weeks from the goal's start, not from the switch.
  const followed = await followCatalogueProgramme(ROAD_PROGRAMME_IDS[config], goal?.starts_on ?? today, true);
  if (!followed.ok) return { ok: false, error: followed.error };
  const { error } = await viewer.supabase.from("goal_milestones").update({ plan_id: followed.id })
    .eq("kind", "ROAD_TO_6A").neq("status", "ABANDONED");
  if (error) return { ok: false, error: "unknown" };
  revalidateRoad();
  return { ok: true };
}

const restartSchema = z.object({ startsOn: z.iso.date() }).strict();

/**
 * Starts the current goal again from week 1 with the revised programme: the
 * goal in progress is closed (abandoned, with a note saying why) and a new one
 * starts with the same gyms and configuration. Past séances and route lines
 * stay in the history; only the programme's week count starts again.
 */
export async function restartRoadToSixA(input: unknown): Promise<Result> {
  const viewer = await requireViewer();
  const parsed = restartSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const state = await loadRoadState(viewer.supabase, parsed.data.startsOn);
  if (!state) return { ok: false, error: "invalid" };
  const m = state.milestone;
  const { data: before } = await viewer.supabase.from("goal_milestones").select("notes").eq("id", m.id).maybeSingle();
  const notes = before?.notes ?? "";
  const { error } = await viewer.supabase.from("goal_milestones")
    .update({ status: "ABANDONED", notes: ((notes ? notes + "\n" : "") + "Restarted with the revised Road to 6A programme.").slice(-1000) }).eq("id", m.id);
  if (error) return { ok: false, error: "unknown" };
  const started = await startRoadToSixA({ primaryGymId: m.primaryGymId, secondaryGymId: m.secondaryGymId, startsOn: parsed.data.startsOn, config: state.config });
  if (!started.ok) {
    // Put the previous goal back rather than leave the climber without one.
    await viewer.supabase.from("goal_milestones").update({ status: m.status, notes }).eq("id", m.id);
    return started;
  }
  return { ok: true };
}

const statusSchema = z.object({
  id: z.guid(),
  action: z.enum(["RECALIBRATE", "EXTEND", "RESUME", "ABANDON"]),
}).strict();

/**
 * The climber's own decisions on the goal: mark it to recalibrate, extend the
 * target to the 24-week planning limit, resume it, or abandon it. "Achieved"
 * is never set by hand: it comes from the route log.
 */
export async function updateRoadGoal(input: unknown): Promise<Result> {
  const viewer = await requireViewer();
  const parsed = statusSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { id, action } = parsed.data;
  let patch: { status?: "ACTIVE" | "RECALIBRATE" | "ABANDONED"; target_on?: string } = {};
  if (action === "EXTEND") {
    const { data } = await viewer.supabase.from("goal_milestones").select("horizon_on").eq("id", id).maybeSingle();
    if (!data) return { ok: false, error: "invalid" };
    patch = { status: "ACTIVE", target_on: data.horizon_on };
  } else patch = { status: action === "RECALIBRATE" ? "RECALIBRATE" : action === "RESUME" ? "ACTIVE" : "ABANDONED" };
  const { error } = await viewer.supabase.from("goal_milestones").update(patch).eq("id", id);
  if (error) return { ok: false, error: "unknown" };
  revalidateRoad();
  return { ok: true };
}

const equipmentSchema = z.object({
  equipment: z.array(z.enum(HOME_EQUIPMENT)).max(HOME_EQUIPMENT.length),
  kettlebellMaxKg: z.number().int().min(2).max(64).nullable(),
}).strict();

/** The climber's home equipment, used to fit home séances to what they have. */
export async function saveHomeEquipment(input: unknown): Promise<Result> {
  const viewer = await requireViewer();
  const parsed = equipmentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { equipment, kettlebellMaxKg } = parsed.data;
  const { error } = await viewer.supabase.from("profiles").update({
    home_equipment: [...new Set(equipment)],
    home_kettlebell_max_kg: equipment.includes("KETTLEBELL") ? kettlebellMaxKg : null,
  }).eq("id", viewer.userId);
  if (error) return { ok: false, error: "unknown" };
  revalidatePath("/profile");
  revalidateRoad();
  return { ok: true };
}

/**
 * Plans the missed séances again (this week's and last week's) on the free days
 * the recovery rules allow: the proposal is computed again here, from the
 * climber's own data, so what is created is what the page showed. Each becomes
 * a planned Road to 6A séance at the level the rules allow on its new date.
 */
export async function rescheduleRoadMissed(today: string): Promise<{ ok: true; placed: number } | { ok: false; error: "invalid" | "unknown" }> {
  const viewer = await requireViewer();
  if (!z.iso.date().safeParse(today).success) return { ok: false, error: "invalid" };
  const state = await loadRoadState(viewer.supabase, today);
  if (!state) return { ok: false, error: "invalid" };
  let placed = 0;
  for (const p of state.reschedule.placed) {
    const week = Math.min(Math.max(1, programmeWeek(state.milestone.startsOn, p.date)), ROAD_WEEKS);
    const level = levelFor(p.key, roadPhaseAt(week).phase.level, state.progress.done).level;
    const r = await createTrainingSession({ source: "road6a", roadKey: p.key, level, date: p.date, time: "", startNow: false });
    if (!r.ok) return placed ? { ok: true, placed } : { ok: false, error: "unknown" };
    placed++;
  }
  revalidateRoad();
  revalidatePath("/calendar");
  return { ok: true, placed };
}
