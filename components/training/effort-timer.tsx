"use client";

import { Bell, BellOff } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { fmt, type Locale } from "@/lib/i18n";
import { trainingSessionDictionary } from "@/lib/i18n/training-session";
import { scheduleBeeps, setSoundEnabled, soundEnabled, unlockSound } from "@/lib/training/beeper";
import type { TrainingExercise } from "@/lib/training/sessions";
import { COUNT_IN_SECONDS, futureTimerBeeps, resumeTimerStartAt, spokenDuration, timerBeeps, timerPlan, timerState } from "@/lib/training/timer";
import { fieldClass } from "@/components/ui/field";
import { IconAgain, IconCheck, IconPlay, IconStop } from "@/components/ui/icons";
import { buttonClass, iconButtonClass } from "@/components/ui/button";

/** Keeps the screen on while `active` (where the browser allows it), so the phone can lie on the floor. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let stopped = false;
    const request = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (stopped) void next.release().catch(() => undefined);
        else sentinel = next;
      } catch {
        /* refused (battery saver, not allowed): the timer still beeps */
      }
    };
    void request();
    // The lock is lost when the page is hidden; take it again on return.
    const onVisible = () => { if (!stopped) void request(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onVisible);
      void sentinel?.release().catch(() => undefined);
    };
  }, [active]);
}

/** The beeps on/off switch, remembered on this phone. */
export function useSoundSetting(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const t = window.setTimeout(() => setOn(soundEnabled()), 0);
    return () => window.clearTimeout(t);
  }, []);
  return [on, (next: boolean) => { setSoundEnabled(next); setOn(next); }];
}

export function SoundToggle({ locale, on, onChange }: { locale: Locale; on: boolean; onChange: (on: boolean) => void }) {
  const t = trainingSessionDictionary(locale);
  const Icon = on ? Bell : BellOff;
  return (
    <button type="button" aria-pressed={on} onClick={() => { if (!on) unlockSound(); onChange(!on); }}
      aria-label={on ? t.soundOn : t.soundOff} title={on ? t.soundOn : t.soundOff}
      className={iconButtonClass("text-ink-2")}>
      <Icon aria-hidden="true" className="h-5 w-5" />
    </button>
  );
}

/** iPhones mute web sounds with the silent switch: say so, on iPhones only. */
function useIsIos() {
  const [ios, setIos] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setIos(/iPhone|iPad|iPod/.test(navigator.userAgent)
      || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)), 0);
    return () => window.clearTimeout(t);
  }, []);
  return ios;
}

/**
 * The timer of a timed set — a hold, a hang, a stretch, repeaters or a timed
 * block: "3, 2, 1, go", the effort, then a beep at the end. Remounted for every
 * set, which also cancels beeps still to come.
 */
export function EffortTimer({ locale, exercise, sound, sessionPausedAt, onRunningChange }: { locale: Locale; exercise: TrainingExercise; sound: boolean; sessionPausedAt: string | null; onRunningChange?: (running: boolean) => void }) {
  const t = trainingSessionDictionary(locale);
  const fr = locale !== "en";
  const fieldPrefix = useId();
  const defaultSets = Math.min(100, Math.max(1,
    exercise.modality === "INTERVALS" ? exercise.targetReps ?? 1 : exercise.targetSets ?? 1));
  const [sets, setSets] = useState(defaultSets);
  const [restSeconds, setRestSeconds] = useState(
    exercise.modality === "INTERVALS" ? 3 : exercise.restSeconds ?? 15,
  );
  const [preparationSeconds, setPreparationSeconds] = useState(COUNT_IN_SECONDS);
  const plan = useMemo(
    () => timerPlan({
      modality: exercise.modality, targetSeconds: exercise.targetSeconds,
      targetReps: exercise.targetReps, targetSets: exercise.targetSets, restSeconds: exercise.restSeconds,
    }, { sets, restSeconds, preparationSeconds }),
    [exercise.modality, exercise.targetSeconds, exercise.targetReps, exercise.targetSets,
      exercise.restSeconds, sets, restSeconds, preparationSeconds],
  );
  const [startAt, setStartAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const cancel = useRef<(() => void) | null>(null);
  const timerPausedAt = useRef<number | null>(null);
  const ios = useIsIos();
  const pausedAtMs = sessionPausedAt ? Date.parse(sessionPausedAt) : null;
  const state = plan && startAt !== null ? timerState(plan, startAt, pausedAtMs ?? now) : null;
  const running = !sessionPausedAt && !!state && !state.done;
  useWakeLock(running);
  useEffect(() => {
    onRunningChange?.(running);
    return () => onRunningChange?.(false);
  }, [running, onRunningChange]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [running]);
  useEffect(() => () => cancel.current?.(), []);
  useEffect(() => {
    if (sessionPausedAt && startAt !== null && timerPausedAt.current === null) {
      const paused = pausedAtMs ?? Date.now();
      timerPausedAt.current = paused;
      cancel.current?.();
      cancel.current = null;
      setNow(paused);
      return;
    }
    if (!sessionPausedAt && timerPausedAt.current !== null) {
      const paused = timerPausedAt.current;
      timerPausedAt.current = null;
      if (startAt === null || !plan) return;
      const resumedAt = Date.now();
      const resumedStartAt = resumeTimerStartAt(startAt, paused, resumedAt);
      cancel.current?.();
      cancel.current = scheduleBeeps(futureTimerBeeps(plan, resumedStartAt, resumedAt));
      setStartAt(resumedStartAt);
      setNow(resumedAt);
    }
  }, [sessionPausedAt, pausedAtMs, plan, startAt]);

  if (!plan) return null;
  function start() {
    if (!plan || sessionPausedAt) return;
    unlockSound();
    cancel.current?.();
    const at = Date.now();
    cancel.current = scheduleBeeps(timerBeeps(plan, at));
    setStartAt(at);
    setNow(at);
  }
  function stop() {
    cancel.current?.();
    cancel.current = null;
    timerPausedAt.current = null;
    setStartAt(null);
    setNow(0);
  }
  const what = sets > 1
    ? fmt(t.timerIntervals, { reps: sets, on: plan.workSeconds, off: restSeconds })
    : spokenDuration(plan.workSeconds);
  const phase = state && !state.done ? state.phase : null;
  const label = phase
    ? phase.kind === "ready" ? t.timerReady
      : phase.kind === "recover" ? fmt(t.timerRecover, { n: phase.rep, total: plan.reps })
        : plan.modality === "INTERVALS" ? fmt(t.timerWork, { n: phase.rep, total: plan.reps })
          : plan.modality === "TIME" ? t.timerGo : t.timerHold
    : "";
  const big = state && !state.done
    ? (state.remaining >= 60
      ? `${Math.floor(state.remaining / 60)}:${String(state.remaining % 60).padStart(2, "0")}`
      : String(state.remaining))
    : null;
  const field = (id: string, value: number, min: number, max: number, setter: (n: number) => void, label: string) =>
    <label className="block text-sm font-semibold" htmlFor={id}>
      {label}
      <input id={id} type="number" inputMode="numeric" min={min} max={max} step={1} value={value}
        disabled={running || !!sessionPausedAt}
        className={fieldClass}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (e.target.value !== "" && Number.isFinite(n)) {
            cancel.current?.();
            cancel.current = null;
            setStartAt(null);
            setter(Math.max(min, Math.min(max, Math.round(n))));
          }
        }} />
    </label>;

  return (
    <section aria-label={t.timerLabel} className="mt-4 rounded-2xl border border-line bg-surface-2 p-4">
      {!running && !sessionPausedAt && <div className="mb-4 grid grid-cols-3 gap-3">
        {field(`${fieldPrefix}-timer-prepare`, preparationSeconds, 0, 120, setPreparationSeconds,
          fr ? "Préparation (s)" : "Get ready (s)")}
        {field(`${fieldPrefix}-timer-sets`, sets, 1, 100, setSets, fr ? "Séries à faire" : "Sets to run")}
        {field(`${fieldPrefix}-timer-rest`, restSeconds, 0, 3600, setRestSeconds,
          fr ? "Repos (s)" : "Rest (s)")}
      </div>}
      {big !== null ? (
        <div className="text-center">
          <p className="text-sm font-bold uppercase tracking-[0.12em] text-accent" aria-live="polite">{sessionPausedAt ? t.paused : label}</p>
          <p className="mt-1 leblond-number text-6xl text-ink" role="timer" aria-live="off">{big}</p>
          {phase && phase.kind !== "ready" ? <p className="mt-1 text-xs text-ink-2">
            {fr ? "Série" : "Set"} {phase.rep} / {plan.reps}
          </p> : null}
          <button type="button" onClick={stop} className={buttonClass("secondary", "md", "mt-3")}>
            <IconStop /> {t.timerStop}
          </button>
        </div>
      ) : sessionPausedAt ? (
        <p className="text-sm font-bold text-ink-2" role="status">{t.paused}</p>
      ) : state?.done ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-base font-black text-accent" role="status"><IconCheck /> {t.timerDone}</p>
            <button type="button" onClick={start} className={buttonClass("secondary", "md")}><IconAgain /> {t.timerAgain}</button>
          </div>
          <p className="text-xs text-ink-2">{fr
            ? "Le chrono n'enregistre pas automatiquement les séries. Valide les séries effectuées ci-dessous."
            : "Timer runs do not automatically log sets. Record completed sets below."}</p>
        </div>
      ) : (
        <>
          <button type="button" onClick={start} className={buttonClass("primary", "xl", "w-full")}>
            <IconPlay /> {fmt(t.timerStart, { what })}
          </button>
          <p className="mt-2 text-xs text-ink-2">{sound
            ? (fr ? "Préparation silencieuse, trois bips avant le départ, puis signaux effort/repos/fin."
              : "Quiet preparation, three countdown ticks, then work/rest/end cues.")
            : t.timerSilent}</p>
          {sound && ios ? <p className="mt-1 text-xs text-ink-3">{t.iosSilent}</p> : null}
        </>
      )}
    </section>
  );
}
