"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Play } from "lucide-react";
import { createTrainingSession } from "@/lib/actions/training-sessions";
import { rescheduleRoadMissed, restartRoadToSixA, saveHomeEquipment, setRoadConfig, startRoadToSixA, updateRoadGoal } from "@/lib/actions/road-to-6a";
import { HOME_EQUIPMENT, type HomeEquipment } from "@/lib/training/road-to-6a/equipment";
import { fmt, type Locale } from "@/lib/i18n";
import { roadDictionary } from "@/lib/i18n/road-to-6a";
import { buttonClass, segmentClass, segmentGroupClass, toggleClass } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/field";
import { cn } from "@/components/ui/cn";
import { LiveNotice } from "./session-actions";

type Gym = { id: string; name: string };
type Config = "A" | "B";

/** Starts a Road to 6A séance now, at the level the rules allow. */
export function RoadStartButton({ locale, roadKey, level, today, size = "md" }: {
  locale: Locale; roadKey: string; level: 1 | 2 | 3; today: string; size?: "sm" | "md";
}) {
  const d = roadDictionary(locale);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<{ live: boolean; liveId?: string } | null>(null);
  function go() {
    setError(null);
    start(async () => {
      const r = await createTrainingSession({ source: "road6a", roadKey, level, date: today, time: "", startNow: true });
      if (!r.ok) { setError({ live: r.error === "live", liveId: r.liveId }); return; }
      router.push("/train/sessions/" + r.data.id);
    });
  }
  return <div className="space-y-2">
    <button type="button" disabled={pending} onClick={go} className={buttonClass(size === "sm" ? "secondary" : "primary", size)}>
      <Play aria-hidden="true" className="size-4" /> {d.start}</button>
    {error ? (error.live ? <LiveNotice locale={locale} liveId={error.liveId} />
      : <p role="alert" className="text-xs font-semibold text-danger">{d.startError}</p>) : null}
  </div>;
}

/** The start form: main gym, optional second gym, start date and configuration. */
export function RoadStartForm({ locale, gyms, today, defaultStart }: { locale: Locale; gyms: readonly Gym[]; today: string; defaultStart: string }) {
  const d = roadDictionary(locale);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [primary, setPrimary] = useState(gyms[0]?.id ?? "");
  const [secondary, setSecondary] = useState("");
  const [startsOn, setStartsOn] = useState(defaultStart);
  const [config, setConfig] = useState<Config>("A");
  const [error, setError] = useState<string | null>(null);
  function submit() {
    setError(null);
    start(async () => {
      const r = await startRoadToSixA({ primaryGymId: primary, secondaryGymId: secondary || null, startsOn, config });
      if (!r.ok) { setError(d.errors[r.error]); return; }
      router.refresh();
    });
  }
  return <form aria-labelledby="road-start" onSubmit={(e) => { e.preventDefault(); submit(); }} className="leblond-premium-surface space-y-4 p-5">
    <h2 id="road-start" className="text-lg font-bold">{d.startTitle}</h2>
    <p className="text-sm text-ink-2">{d.startIntro}</p>
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <label className="text-sm font-semibold">{d.primaryGym}
        <select required className={fieldClass} value={primary} onChange={(e) => { setPrimary(e.target.value); if (e.target.value === secondary) setSecondary(""); }}>
          {gyms.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      </label>
      <label className="text-sm font-semibold">{d.secondaryGym}
        <select className={fieldClass} value={secondary} onChange={(e) => setSecondary(e.target.value)}>
          <option value="">{d.none}</option>
          {gyms.filter((g) => g.id !== primary).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      </label>
      <label className="text-sm font-semibold">{d.startDate}
        <input type="date" required className={fieldClass} min={today} max="2100-12-31" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
        <span className="mt-1 block text-xs font-normal text-ink-3">{d.startDateHint}</span>
      </label>
    </div>
    <fieldset>
      <legend className="text-sm font-semibold">{d.config}</legend>
      <div className={cn(segmentGroupClass, "mt-2 grid-cols-2")}>
        {(["A", "B"] as const).map((c) => <button key={c} type="button" aria-pressed={config === c} onClick={() => setConfig(c)}
          className={segmentClass(config === c)}>{c === "A" ? d.configA : d.configB}</button>)}
      </div>
    </fieldset>
    <button type="submit" disabled={pending || !primary || !startsOn} className={buttonClass("primary", "md")}>{d.submitStart}</button>
    {error ? <p role="alert" className="text-sm font-semibold text-danger">{error}</p> : null}
  </form>;
}

/** The climber's own decisions: switch configuration, recalibrate, extend, resume or abandon. */
export function RoadGoalActions({ locale, id, config, today, recalibrate, canExtend }: {
  locale: Locale; id: string; config: Config; today: string; recalibrate: boolean; canExtend: boolean;
}) {
  const d = roadDictionary(locale);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const other: Config = config === "A" ? "B" : "A";
  function run(f: () => Promise<{ ok: true } | { ok: false; error: keyof typeof d.errors }>) {
    setNotice(null);
    start(async () => {
      const r = await f();
      setNotice(r.ok ? { ok: true, text: d.saved } : { ok: false, text: d.errors[r.error] });
      if (r.ok) router.refresh();
    });
  }
  return <section aria-labelledby="road-manage" className="space-y-3">
    <h2 id="road-manage" className="text-sm font-bold">{d.manage}</h2>
    <div className="leblond-actions flex-wrap">
      <button type="button" disabled={pending} onClick={() => run(() => setRoadConfig(other, today))} className={buttonClass("secondary", "sm")}>
        {fmt(d.switchTo, { config: other === "A" ? d.configAShort : d.configBShort })}</button>
      {recalibrate
        ? <button type="button" disabled={pending} onClick={() => run(() => updateRoadGoal({ id, action: "RESUME" }))} className={buttonClass("secondary", "sm")}>{d.resume}</button>
        : <button type="button" disabled={pending} title={d.recalibrateHint} onClick={() => run(() => updateRoadGoal({ id, action: "RECALIBRATE" }))} className={buttonClass("secondary", "sm")}>{d.recalibrate}</button>}
      {canExtend ? <button type="button" disabled={pending} onClick={() => run(() => updateRoadGoal({ id, action: "EXTEND" }))} className={buttonClass("secondary", "sm")}>{d.extend}</button> : null}
      <button type="button" disabled={pending} onClick={() => { if (window.confirm(d.abandonConfirm)) run(() => updateRoadGoal({ id, action: "ABANDON" })); }}
        className={buttonClass("ghost", "sm")}>{d.abandon}</button>
    </div>
    <p className="text-xs text-ink-3">{d.switchHint}</p>
    {notice ? <p role={notice.ok ? "status" : "alert"} className={cn("text-sm font-semibold", notice.ok ? "text-ink-2" : "text-danger")}>{notice.text}</p> : null}
  </section>;
}

/** The climber's home equipment (profile setting): home séances fit what is ticked. */
export function HomeEquipmentForm({ locale, initial, initialKettlebellKg }: {
  locale: Locale; initial: readonly HomeEquipment[]; initialKettlebellKg: number | null;
}) {
  const d = roadDictionary(locale);
  const [pending, start] = useTransition();
  const [have, setHave] = useState<HomeEquipment[]>([...initial]);
  const [kg, setKg] = useState(initialKettlebellKg?.toString() ?? "");
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const toggle = (e: HomeEquipment) => setHave((l) => (l.includes(e) ? l.filter((x) => x !== e) : [...l, e]));
  function save() {
    setNotice(null);
    const n = Number.parseInt(kg, 10);
    start(async () => {
      const r = await saveHomeEquipment({ equipment: have, kettlebellMaxKg: have.includes("KETTLEBELL") && Number.isFinite(n) ? Math.min(64, Math.max(2, n)) : null });
      setNotice(r.ok ? { ok: true, text: d.saved } : { ok: false, text: d.errors[r.error] });
    });
  }
  return <form onSubmit={(e) => { e.preventDefault(); save(); }} className="space-y-3">
    <p className="text-sm text-ink-2">{d.equipmentHint}</p>
    <div className="flex flex-wrap gap-2">
      {HOME_EQUIPMENT.map((e) => <button key={e} type="button" aria-pressed={have.includes(e)} onClick={() => toggle(e)}
        className={toggleClass(have.includes(e))}>{d.equipment[e]}</button>)}
    </div>
    {have.includes("KETTLEBELL") ? <label className="block text-sm font-semibold">{d.kettlebellMax}
      <input type="number" inputMode="numeric" min={2} max={64} value={kg} onChange={(e) => setKg(e.target.value)} className={cn(fieldClass, "w-28")} />
    </label> : null}
    <button type="submit" disabled={pending} className={buttonClass("primary", "md")}>{d.saveEquipment}</button>
    {notice ? <p role={notice.ok ? "status" : "alert"} className={cn("text-sm font-semibold", notice.ok ? "text-ink-2" : "text-danger")}>{notice.text}</p> : null}
  </form>;
}

/** Plans the missed séances again on the days the page proposes. */
export function RoadRescheduleButton({ locale, today }: { locale: Locale; today: string }) {
  const d = roadDictionary(locale);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  return <div className="space-y-2">
    <button type="button" disabled={pending} className={buttonClass("primary", "md")}
      onClick={() => start(async () => {
        setMessage(null);
        const r = await rescheduleRoadMissed(today);
        setMessage(r.ok ? { ok: true, text: fmt(d.rescheduleDone, { n: r.placed }) } : { ok: false, text: d.rescheduleError });
        if (r.ok) router.refresh();
      })}>{d.rescheduleCta}</button>
    {message ? <p role={message.ok ? "status" : "alert"} className={cn("text-sm font-semibold", message.ok ? "text-ink-2" : "text-danger")}>{message.text}</p> : null}
  </div>;
}

/** Starts the goal again from week 1 with the revised programme (the history stays). */
export function RoadRestartButton({ locale, startsOn, startLabel }: { locale: Locale; startsOn: string; startLabel: string }) {
  const d = roadDictionary(locale);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  return <div className="space-y-2">
    <button type="button" disabled={pending} className={buttonClass("primary", "md")}
      onClick={() => start(async () => {
        setError(false);
        const r = await restartRoadToSixA({ startsOn });
        if (r.ok) router.refresh(); else setError(true);
      })}>{fmt(d.revisedCta, { date: startLabel })}</button>
    {error ? <p role="alert" className="text-sm font-semibold text-danger">{d.revisedError}</p> : null}
  </div>;
}
