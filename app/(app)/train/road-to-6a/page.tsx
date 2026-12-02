import Link from "next/link";
import { CalendarClock, Flag, Gauge, Sparkles, TrendingUp } from "lucide-react";
import { HeadingMark, HeroFigure, ToneIcon } from "@/components/ui/hero-figure";
import { PageHeader } from "@/components/ui/card";
import { PAGE_ICONS } from "@/components/layout/nav-icons";
import { linkClass } from "@/components/ui/button";
import { IconNext } from "@/components/ui/icons";
import { cn } from "@/components/ui/cn";
import { DayDots } from "@/components/calendar/day-dots";
import { RoadGoalActions, RoadRescheduleButton, RoadRestartButton, RoadStartButton, RoadStartForm } from "@/components/training/road-to-6a";
import { requireViewer } from "@/lib/auth/viewer";
import { listGymsWithFavourites } from "@/lib/data/gyms";
import { loadRoadState } from "@/lib/data/road-to-6a";
import { formatDate } from "@/lib/format";
import { fmt } from "@/lib/i18n";
import { roadDictionary } from "@/lib/i18n/road-to-6a";
import { getI18n } from "@/lib/i18n/server";
import { LIMITER_SESSION } from "@/lib/analytics/road-to-6a";
import { ROAD_SESSIONS, ROAD_SESSION_BY_KEY, equipmentOf, levelFor, missingEquipment, sessionMinutes } from "@/lib/training/road-to-6a";
import { ROAD_HORIZON_WEEKS, ROAD_PHASES, ROAD_WEEKS, roadPhaseAt } from "@/lib/training/road-to-6a/programme";
import { localDate_ } from "@/lib/training/sessions";

export const metadata = { title: "LEBLOND — Road to 6A" };

const SOURCE_URL = "https://latticetraining.com/blog/what-is-endurance-training-in-climbing";

/**
 * Road to 6A: the intermediate route goal (6a on auto-belay, no fall and no
 * rest) under the climber's long-term goal, its 12-week programme in two
 * configurations, the next séance and why, and the tracking that comes from
 * the route log. Every figure is computed in lib/analytics.
 */
export default async function RoadToSixAPage() {
  const viewer = await requireViewer();
  const { locale } = await getI18n(viewer.profile.preferred_language);
  const d = roadDictionary(locale);
  const today = localDate_(new Date());
  const dateLabel = (x: string) => formatDate(x + "T12:00:00", locale, { weekday: "short", day: "numeric", month: "short" });
  const longDate = (x: string) => formatDate(x + "T12:00:00", locale, { day: "numeric", month: "long", year: "numeric" });
  const longTerm = viewer.profile.target_route_grade;
  const [state, { gyms }] = await Promise.all([loadRoadState(viewer.supabase, today), listGymsWithFavourites(viewer.supabase, viewer.userId)]);
  const milestone = state?.milestone ?? null;
  const routeGyms = gyms.filter((g) => g.has_routes).map((g) => ({ id: g.id, name: g.name }));
  const gymName = (id: string | null) => gyms.find((g) => g.id === id)?.name ?? d.none;
  const equipment = equipmentOf(viewer.profile.home_equipment);

  const header = <PageHeader icon={<PAGE_ICONS.roadTo6a />} title={d.title} subtitle={d.subtitle} />;
  const goalLadder = <p className="text-sm text-ink-2">
    {d.longTerm} : <strong className="text-ink">{longTerm ?? d.longTermNone}</strong> › {d.intermediate} : <strong className="text-ink">{d.goalLine}</strong>
  </p>;
  const footer = <footer className="space-y-1 text-xs text-ink-3">
    <p>{d.autobelaySafety}</p>
    <p>{d.fingerSafety}</p>
    <p>{d.source} <a href={SOURCE_URL} className={linkClass} rel="noreferrer" target="_blank">Lattice Training</a></p>
  </footer>;

  const day = new Date(today + "T12:00:00Z").getUTCDay();
  const nextMonday = new Date(Date.parse(today + "T12:00:00Z") + (((8 - day) % 7) || 7) * 86_400_000).toISOString().slice(0, 10);
  if (!state || !milestone) {
    return <div className="space-y-8">
      {header}
      {goalLadder}
      <RoadStartForm locale={locale} gyms={routeGyms} today={today} defaultStart={day === 1 ? today : nextMonday} />
      <PhaseList d={d} locale={locale} current={null} />
      {footer}
    </div>;
  }

  const { config, progress, view, next, points, reschedule } = state;
  const nextS = next ? ROAD_SESSION_BY_KEY.get(next.key)! : null;
  const ranked = state.limiters;
  const top = ranked[0] ?? null;
  const weekLabel = view.week < 1 ? fmt(d.weekBefore, { date: longDate(milestone.startsOn) })
    : view.week <= ROAD_WEEKS ? fmt(d.week, { n: view.week }) : fmt(d.weekBeyond, { n: view.week });
  const slots = view.week >= 1 ? roadPhaseAt(Math.min(view.week, ROAD_WEEKS)).phase[config] : [];
  const levelOf = (key: string, phaseLevel: 1 | 2 | 3) => levelFor(key, phaseLevel, progress.done).level;
  const sameDay = (day: number) => slots.filter((sl) => sl.day === day).length;
  const phaseLevel = view.week >= 1 ? roadPhaseAt(Math.min(view.week, ROAD_WEEKS)).phase.level : 1;

  return <div className="space-y-8">
    <div className="space-y-3">
      {header}
      <HeroFigure variant="panel" size="page" art={Flag} eyebrow={d.eyebrow} value={milestone.grade} label={d.goalLine}
        note={`${d.status[view.status]} · ${weekLabel}`}
        stats={[
          { label: d.deadline, value: dateLabel(milestone.targetOn), hint: view.pastTarget ? d.status.RECALIBRATE
            : view.daysToTarget === 1 ? d.dayLeft : fmt(d.daysLeft, { n: view.daysToTarget }), icon: CalendarClock, tone: "sky" },
          { label: d.bestReach, value: view.bestReach ? `${view.bestReach.pct} %` : "—", hint: view.bestReach ? d.estimate : undefined, icon: Gauge, tone: "violet" },
          { label: d.bestClean, value: view.bestClean?.grade ?? "—", hint: view.bestClean ? dateLabel(view.bestClean.date) : undefined, icon: TrendingUp, tone: "teal" },
        ]} />
      {goalLadder}
      <p className="text-sm text-ink-2">{d.primaryGym} : <strong className="text-ink">{gymName(milestone.primaryGymId)}</strong>
        {milestone.secondaryGymId ? <> · {d.secondaryGym} : <strong className="text-ink">{gymName(milestone.secondaryGymId)}</strong></> : null}
        {" · "}{config === "A" ? d.configAShort : d.configBShort}</p>
      {view.achieved ? <p role="status" className="rounded-2xl border border-ok/40 bg-ok/10 p-4 font-semibold text-ink">
        {fmt(d.achievedOn, { date: longDate(view.achieved.date), gym: gymName(milestone.primaryGymId) })}</p> : null}
      {view.achievedSecondary ? <p className="text-sm text-ink-2">{fmt(d.achievedSecondary, { gym: gymName(milestone.secondaryGymId), date: longDate(view.achievedSecondary.date) })}</p> : null}
      {view.pastHorizon ? <p role="status" className="rounded-2xl border border-warn/40 bg-warn/10 p-4 text-sm font-semibold text-ink">{d.pastHorizon}</p>
        : view.pastTarget ? <p role="status" className="rounded-2xl border border-warn/40 bg-warn/10 p-4 text-sm font-semibold text-ink">{d.pastTarget}</p> : null}
    </div>

    {!state.planCurrent && view.status !== "ACHIEVED" ? <section aria-labelledby="road-revised" role="status"
      className="space-y-3 rounded-2xl border border-warn/40 bg-warn/10 p-5 text-sm">
      <h2 id="road-revised" className="font-black text-ink">{d.revisedTitle}</h2>
      <p className="text-ink-2">{d.revisedText}</p>
      <RoadRestartButton locale={locale} startsOn={day === 1 ? today : nextMonday} startLabel={longDate(day === 1 ? today : nextMonday)} />
    </section> : null}

    {view.status !== "ACHIEVED" ? <section aria-labelledby="road-next" className="space-y-3">
      <h2 id="road-next" className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-ink-3"><HeadingMark />{d.nextSession}</h2>
      {nextS && next ? <div className="leblond-premium-surface flex flex-col gap-4 p-5 sm:flex-row sm:items-start">
        <ToneIcon icon={Sparkles} tone="gold" />
        <div className="min-w-0 flex-1 space-y-1 text-sm">
          <p className="font-semibold text-ink">{nextS.code} · {nextS.title[locale]} · {fmt(d.levelLabel, { n: next.level })} · {fmt(d.minutes, { n: sessionMinutes(nextS, next.level) })}</p>
          <p className="text-ink-2">{fmt(d.plannedDay, { day: d.dayNames[next.day] })} · {d.places[nextS.place]}</p>
          <p className="text-ink-2"><strong>{d.why} :</strong> {next.recovery ? d.recovery[next.recovery] : nextS.why[locale]}</p>
          {next.swappedFrom ? <p className="text-ink-3">{fmt(d.swapped, { name: ROAD_SESSION_BY_KEY.get(next.swappedFrom)!.title[locale] })}</p> : null}
          {next.held ? <p className="text-ink-3">{d.held}</p> : null}
          {nextS.place === "HOME" && missingEquipment(nextS, equipment, next.level).length
            ? <p className="text-ink-3">{fmt(d.missing, { list: missingEquipment(nextS, equipment, next.level).map((e) => d.equipment[e]).join(", ") })}{" "}
              <Link href="/profile#home-equipment" className={linkClass}>{d.equipmentTitle} <IconNext /></Link></p> : null}
        </div>
        <RoadStartButton locale={locale} roadKey={next.key} level={next.level} today={today} />
      </div> : <p className="rounded-2xl border border-dashed border-line p-4 text-sm text-ink-2">{view.week < 1 ? weekLabel : d.nextNone}</p>}
      <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-ink-3">{d.lastSignificant}</p>
          <p className="mt-1 text-ink">{view.lastSignificant
            ? `${view.lastSignificant.grade} · ${dateLabel(view.lastSignificant.date)}${view.lastSignificant.reachedPct !== null ? " · " + fmt(d.reachedShort, { n: view.lastSignificant.reachedPct }) : ""}${view.lastSignificant.stopReason ? " · " + d.stops[view.lastSignificant.stopReason] : ""}`
            : d.lastSignificantNone}</p>
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-ink-3">{d.bestReach}</p>
          <p className="mt-1 text-ink">{view.bestReach ? `${view.bestReach.pct} % · ${dateLabel(view.bestReach.date)} (${d.estimate})` : d.bestReachNone}</p>
        </div>
      </div>
    </section> : null}

    {slots.length ? <section aria-labelledby="road-week" className="space-y-3">
      <h2 id="road-week" className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-ink-3"><HeadingMark />{d.thisWeek}</h2>
      {progress.days.length ? <ol className="grid grid-cols-7 gap-1.5">
        {progress.days.map((day) => {
          const missedDay = slots.filter((sl, i) => sl.day === day.day && !sl.optional && progress.weekStatus[i] === "MISSED").length;
          const planned = Math.max(0, day.planned - day.done - missedDay);
          return <li key={day.date} aria-current={day.date === today ? "date" : undefined}
            className={cn("flex min-h-14 flex-col items-center justify-center rounded-xl border px-1 py-2",
              day.date === today ? "border-accent bg-accent-soft" : "border-line bg-surface")}>
            <span aria-hidden="true" className="text-xs font-semibold uppercase text-ink-3">{d.dayNames[day.day].slice(0, 3)}</span>
            <DayDots done={day.done} planned={planned} missed={missedDay} />
            <span className="sr-only">{fmt(d.daySummary, { day: d.dayNames[day.day], planned: day.planned, done: day.done, missed: missedDay })}</span>
          </li>;
        })}
      </ol> : null}
      <ul className="leblond-premium-surface divide-y divide-line overflow-hidden">
        {slots.map((slot, i) => {
          const s = ROAD_SESSION_BY_KEY.get(slot.key)!;
          const done = progress.weekStatus[i];
          return <li key={i} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{s.code} · {s.title[locale]}</span>
              <span className="block text-xs text-ink-3">{d.dayNames[slot.day]} · {d.categories[s.category]} · {d.places[s.place]}
                {slot.optional ? ` · ${d.optional}` : ""}
                {sameDay(slot.day) > 1 ? ` · ${fmt(d.severalToday, { n: sameDay(slot.day) })}` : ""}</span>
              {done === "MISSED" && !slot.optional ? <span className="block text-xs text-ink-2">{d.catchUp}</span> : null}
            </span>
            {done === "DONE" ? <span className="text-xs font-bold text-ok">{d.done}</span>
              : <>{done === "PLANNED" ? <span className="text-xs font-semibold text-ink-3">{d.planned}</span> : null}
                {done === "MISSED" && !slot.optional ? <span className="rounded-full bg-warn/12 px-2 py-0.5 text-xs font-bold text-warn">{d.missed}</span> : null}
                {done === "RESCHEDULED" ? <span className="text-xs font-semibold text-ink-3">{(() => {
                  const r = progress.rescheduled.find((x) => x.week === view.week && x.key === slot.key);
                  return r ? fmt(d.rescheduledOn, { date: dateLabel(r.date) }) : d.rescheduled;
                })()}</span> : null}
                <RoadStartButton locale={locale} roadKey={slot.key} level={levelOf(slot.key, slot.level)} today={today} size="sm" /></>}
          </li>;
        })}
      </ul>
      {progress.extraThisWeek.length ? <p className="text-sm text-ink-2"><strong className="text-ink">{d.extraTitle} :</strong>{" "}
        {progress.extraThisWeek.map((k) => ROAD_SESSION_BY_KEY.get(k)?.title[locale] ?? k).join(", ")}</p> : null}
    </section> : null}

    {progress.missedCount ? <section aria-labelledby="road-missed" className="space-y-3">
      <h2 id="road-missed" className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-ink-3"><HeadingMark />{d.missedTitle} · {progress.missedCount}</h2>
      <div className="rounded-2xl border border-warn/40 bg-warn/10 p-4 text-sm">
        <p className="text-ink-2">{d.missedIntro}</p>
        <ul className="mt-2 space-y-1">
          {progress.missed.map((m) => <li key={m.week}><strong className="text-ink">{fmt(d.missedWeek, { n: m.week })} :</strong>{" "}
            {m.keys.map((k) => { const r = ROAD_SESSION_BY_KEY.get(k); return r ? `${r.code} · ${r.title[locale]}` : k; }).join(", ")}</li>)}
        </ul>
      </div>
      {reschedule.placed.length || reschedule.unplaced.length ? <div className="leblond-premium-surface space-y-3 p-5 text-sm">
        <p className="font-semibold text-ink">{d.rescheduleTitle}</p>
        <p className="text-ink-2">{d.rescheduleIntro}</p>
        {reschedule.placed.length ? <ul className="space-y-1">
          {reschedule.placed.map((p) => { const r = ROAD_SESSION_BY_KEY.get(p.key); return <li key={p.key + p.date}>
            {fmt(d.rescheduleOn, { name: r ? `${r.code} · ${r.title[locale]}` : p.key, date: dateLabel(p.date) })}</li>; })}
        </ul> : null}
        {reschedule.unplaced.length ? <p className="text-ink-3">{fmt(d.rescheduleNone, {
          list: reschedule.unplaced.map((k) => ROAD_SESSION_BY_KEY.get(k)?.code ?? k).join(", ") })}</p> : null}
        {reschedule.placed.length ? <RoadRescheduleButton locale={locale} today={today} /> : null}
      </div> : null}
    </section> : null}

    <RoadGoalActions locale={locale} id={milestone.id} config={config} today={today}
      recalibrate={milestone.status === "RECALIBRATE"} canExtend={milestone.targetOn < milestone.horizonOn} />

    <PhaseList d={d} locale={locale} current={view.phaseIndex} />

    <section aria-labelledby="road-indicators" className="space-y-3">
      <h2 id="road-indicators" className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-ink-3"><HeadingMark />{d.indicators}</h2>
      {points.every((p) => p.routes === 0) ? <p className="rounded-2xl border border-dashed border-line p-4 text-sm text-ink-2">{d.indicatorsEmpty}</p>
        : <div className="overflow-x-auto rounded-2xl border border-line">
          <table className="w-full text-sm">
            <thead className="bg-surface-2 text-left text-xs text-ink-3">
              <tr><th scope="col" className="px-3 py-2">{d.colWeek}</th><th scope="col" className="px-3 py-2">{d.colRoutes}</th>
                <th scope="col" className="px-3 py-2">{d.colClean}</th><th scope="col" className="px-3 py-2">{d.colPump}</th>
                <th scope="col" className="px-3 py-2">{d.colReach}</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {points.slice(-ROAD_HORIZON_WEEKS).map((p) => <tr key={p.week}>
                <th scope="row" className="px-3 py-2 font-semibold">{p.week}</th>
                <td className="leblond-number px-3 py-2">{p.routes}</td>
                <td className="leblond-number px-3 py-2">{p.clean}</td>
                <td className="leblond-number px-3 py-2">{p.avgPump ?? "—"}</td>
                <td className="leblond-number px-3 py-2">{p.bestReach !== null ? `${p.bestReach} %` : "—"}</td>
              </tr>)}
            </tbody>
          </table>
        </div>}
      <p className="text-xs text-ink-3">{d.indicatorsNote}</p>
    </section>

    <section aria-labelledby="road-limiter" className="space-y-2">
      <h2 id="road-limiter" className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-ink-3"><HeadingMark />{d.limiter}</h2>
      {top ? <div className="rounded-2xl border border-line bg-surface p-4 text-sm">
        <p className="font-semibold text-ink">{fmt(d.limiterLead, { factor: d.limiters[top.factor] })}</p>
        <p className="mt-1 text-ink-2">{Object.entries(top.evidence).filter(([, n]) => n > 0).map(([k, n]) => fmt(d.evidence[k] ?? k, { n })).join(" · ")}</p>
        <p className="mt-1 text-ink-2">{fmt(d.limiterSession, { name: ROAD_SESSION_BY_KEY.get(LIMITER_SESSION[top.factor])!.title[locale] })}</p>
        <p className="mt-1 text-xs text-ink-3">{d.limiterCaveat}</p>
      </div> : <p className="rounded-2xl border border-dashed border-line p-4 text-sm text-ink-2">{d.limiterNotYet}</p>}
    </section>

    <section aria-labelledby="road-catalogue" className="space-y-3">
      <h2 id="road-catalogue" className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-ink-3"><HeadingMark />{d.catalogue}</h2>
      <p className="text-sm text-ink-2">{d.catalogueHint}</p>
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {ROAD_SESSIONS.map((s) => {
          const level = levelOf(s.key, phaseLevel);
          const missing = s.place === "HOME" ? missingEquipment(s, equipment, level) : [];
          return <li key={s.key} className="leblond-premium-surface space-y-2 p-4">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-ink-3">{s.code} · {d.categories[s.category]} · {d.places[s.place]}</p>
            <p className="font-semibold text-ink">{s.title[locale]}</p>
            <p className="text-sm text-ink-2">{s.summary[locale]}</p>
            <p className="text-xs text-ink-3">{fmt(d.levelLabel, { n: level })} · {fmt(d.minutes, { n: sessionMinutes(s, level) })}</p>
            {missing.length ? <p className="text-xs text-ink-3">{fmt(d.missing, { list: missing.map((e) => d.equipment[e]).join(", ") })}</p> : null}
            <RoadStartButton locale={locale} roadKey={s.key} level={level} today={today} size="sm" />
          </li>;
        })}
      </ul>
    </section>

    {footer}
  </div>;
}

/** The six phases of the 12 weeks, the current one marked. */
function PhaseList({ d, locale, current }: { d: ReturnType<typeof roadDictionary>; locale: "fr" | "en"; current: number | null }) {
  // Consecutive phases with the same name show as one block (in A, weeks 9–11 alternate their wall séance week by week).
  const groups: Array<{ first: number; last: number; start: number; weeks: number }> = [];
  let week = 1;
  ROAD_PHASES.forEach((p, i) => {
    const prev = groups.at(-1);
    if (prev && ROAD_PHASES[prev.last].name.en === p.name.en) { prev.last = i; prev.weeks += p.weeks; }
    else groups.push({ first: i, last: i, start: week, weeks: p.weeks });
    week += p.weeks;
  });
  return <section aria-labelledby="road-phases" className="space-y-3">
    <h2 id="road-phases" className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-ink-3"><HeadingMark />{d.phases}</h2>
    <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {groups.map((g) => {
        const p = ROAD_PHASES[g.first];
        const now = current !== null && current >= g.first && current <= g.last;
        const label = g.weeks === 1 ? fmt(d.phaseWeek, { n: g.start }) : fmt(d.phaseWeeks, { from: g.start, to: g.start + g.weeks - 1 });
        return <li key={g.first} aria-current={now ? "step" : undefined}
          className={cn("rounded-2xl border p-4 text-sm", now ? "border-accent bg-surface-2" : "border-line bg-surface")}>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-ink-3">{label}{now ? ` · ${d.now}` : ""}</p>
          <p className="mt-1 font-semibold text-ink">{p.name[locale]}</p>
          <p className="mt-1 text-ink-2">{p.objective[locale]}</p>
        </li>;
      })}
    </ol>
  </section>;
}
