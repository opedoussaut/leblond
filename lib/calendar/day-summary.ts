/**
 * What a calendar day holds, counted the same way everywhere (agenda grid,
 * Aujourd'hui's week strip): séances done, still planned, and missed. A séance
 * planned on a past day and never done (or marked skipped) counts as missed;
 * one planned today or later is planned. Rest days are not séances. A calendar
 * entry that carries a guided training séance is counted once, through it.
 */

export type DayState = "DONE" | "PLANNED" | "MISSED";
export type DayCounts = { done: number; planned: number; missed: number };

type TrainingStatus = "PLANNED" | "IN_PROGRESS" | "COMPLETED" | "INTERRUPTED" | "SKIPPED" | "CANCELED";

/** A guided training séance's state on its day (null: canceled, not counted). */
export function trainingDayState(status: TrainingStatus, date: string, today: string): DayState | null {
  if (status === "CANCELED") return null;
  if (status === "COMPLETED" || status === "INTERRUPTED" || status === "IN_PROGRESS") return "DONE";
  if (status === "SKIPPED") return "MISSED";
  return date < today ? "MISSED" : "PLANNED";
}

/** A calendar entry's state on its day (null: a rest day, not a séance). */
export function entryDayState(kind: string, status: "PLANNED" | "DONE" | "SKIPPED", date: string, today: string): DayState | null {
  if (kind === "REST") return null;
  if (status === "DONE") return "DONE";
  if (status === "SKIPPED") return "MISSED";
  return date < today ? "MISSED" : "PLANNED";
}

/** Counts per day from already classified items. */
export function countByDay(items: ReadonlyArray<{ date: string; state: DayState | null }>): Map<string, DayCounts> {
  const out = new Map<string, DayCounts>();
  for (const { date, state } of items) {
    if (!state) continue;
    const c = out.get(date) ?? { done: 0, planned: 0, missed: 0 };
    if (state === "DONE") c.done++; else if (state === "PLANNED") c.planned++; else c.missed++;
    out.set(date, c);
  }
  return out;
}

/** Every séance of the agenda as a dated state: climbing sessions are done, entries linked to a training séance are skipped. */
export function calendarDayItems(input: {
  today: string;
  sessions: ReadonlyArray<{ eventDate: string }>;
  trainings: ReadonlyArray<{ eventDate: string; status: TrainingStatus; calendarEntryId: string | null }>;
  events: ReadonlyArray<{ id: string; eventDate: string; kind: string; status: "PLANNED" | "DONE" | "SKIPPED" }>;
}): Array<{ date: string; state: DayState | null }> {
  const linked = new Set(input.trainings.map((t) => t.calendarEntryId).filter((id): id is string => !!id));
  return [
    ...input.sessions.map((s) => ({ date: s.eventDate, state: "DONE" as const })),
    ...input.trainings.map((t) => ({ date: t.eventDate, state: trainingDayState(t.status, t.eventDate, input.today) })),
    ...input.events.filter((e) => !linked.has(e.id)).map((e) => ({ date: e.eventDate, state: entryDayState(e.kind, e.status, e.eventDate, input.today) })),
  ];
}

/** A séance of the followed programme's weekly template (day: 0 = Monday). */
export type TemplateSession = { day: number; title?: string | null; optional?: boolean };
/** A guided training séance as the template matching needs it. */
export type DatedTraining = { date: string; status: TrainingStatus; planId: string | null; planSessionIndex: number | null; title: string };

function weekday(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

/**
 * The followed programme's weekly séances on the given days that no séance
 * record stands for yet: they live only in the template until started or
 * scheduled. A record of the same day stands for a slot when it was created
 * from it (same plan and index) or carries its title; each record counts once.
 * Days before the programme starts are left out. A past slot is missed, unless
 * it is optional; today's and later ones are planned.
 */
export function templateDayItems(input: {
  today: string; planId: string; startDate: string; dates: readonly string[];
  sessions: readonly TemplateSession[]; trainings: readonly DatedTraining[];
}): Array<{ date: string; index: number; state: DayState | null }> {
  const out: Array<{ date: string; index: number; state: DayState | null }> = [];
  for (const date of input.dates) {
    if (date < input.startDate) continue;
    const left = input.trainings.filter((t) => t.date === date && t.status !== "CANCELED");
    const wd = weekday(date);
    input.sessions.forEach((s, index) => {
      if (s.day !== wd) return;
      const title = (s.title ?? "").trim();
      const at = left.findIndex((t) => (t.planId === input.planId && t.planSessionIndex === index)
        || (!!title && t.title.startsWith(title)));
      if (at >= 0) { left.splice(at, 1); return; }
      out.push({ date, index, state: date < input.today ? (s.optional ? null : "MISSED") : "PLANNED" });
    });
  }
  return out;
}
