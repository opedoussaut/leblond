import { describe, expect, it } from "vitest";
import { calendarDayItems, countByDay, entryDayState, templateDayItems, trainingDayState } from "@/lib/calendar/day-summary";

describe("calendar day summary", () => {
  const today = "2026-11-30";

  it("a séance planned on a past day and not done is missed; today or later it is planned", () => {
    expect(trainingDayState("PLANNED", "2026-11-29", today)).toBe("MISSED");
    expect(trainingDayState("PLANNED", today, today)).toBe("PLANNED");
    expect(trainingDayState("SKIPPED", "2026-12-02", today)).toBe("MISSED");
    expect(trainingDayState("INTERRUPTED", "2026-11-29", today)).toBe("DONE");
    expect(trainingDayState("CANCELED", "2026-11-29", today)).toBeNull();
    expect(entryDayState("REST", "PLANNED", "2026-11-29", today)).toBeNull();
    expect(entryDayState("CLIMB", "PLANNED", "2026-11-29", today)).toBe("MISSED");
  });

  it("counts several séances on one day, a linked calendar entry only once", () => {
    const items = calendarDayItems({
      today,
      sessions: [{ eventDate: "2026-11-28" }],
      trainings: [
        { eventDate: "2026-11-28", status: "COMPLETED", calendarEntryId: "e1" },
        { eventDate: "2026-11-28", status: "PLANNED", calendarEntryId: null },
        { eventDate: "2026-12-01", status: "PLANNED", calendarEntryId: null },
      ],
      events: [
        { id: "e1", eventDate: "2026-11-28", kind: "TRAIN", status: "PLANNED" },
        { id: "e2", eventDate: "2026-12-01", kind: "CLIMB", status: "PLANNED" },
        { id: "e3", eventDate: "2026-12-01", kind: "REST", status: "PLANNED" },
      ],
    });
    const byDay = countByDay(items);
    expect(byDay.get("2026-11-28")).toEqual({ done: 2, planned: 0, missed: 1 });
    expect(byDay.get("2026-12-01")).toEqual({ done: 0, planned: 2, missed: 0 });
  });

  it("adds the followed programme's template séances no record stands for: missed in the past, planned from today", () => {
    // 2026-11-16 is a Monday; the template has Monday (twice), Wednesday and an optional Tuesday.
    const items = templateDayItems({
      today: "2026-11-18", planId: "p1", startDate: "2026-11-02",
      dates: ["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19"],
      sessions: [{ day: 0, title: "Force" }, { day: 0, title: "Voie" }, { day: 1, title: "Mobilité", optional: true }, { day: 2, title: "Bloc" }],
      trainings: [
        { date: "2026-11-16", status: "COMPLETED", planId: "p1", planSessionIndex: 0, title: "Force · Plan" },
        { date: "2026-11-18", status: "PLANNED", planId: null, planSessionIndex: null, title: "Bloc · Road to 6A" },
      ],
    });
    expect(items).toEqual([
      { date: "2026-11-16", index: 1, state: "MISSED" },
      { date: "2026-11-17", index: 2, state: null },
    ]);
    const before = templateDayItems({ today: "2026-11-18", planId: "p1", startDate: "2026-11-18", dates: ["2026-11-16", "2026-11-18"],
      sessions: [{ day: 0, title: "Force" }, { day: 2 }], trainings: [] });
    expect(before).toEqual([{ date: "2026-11-18", index: 1, state: "PLANNED" }]);
  });
});
