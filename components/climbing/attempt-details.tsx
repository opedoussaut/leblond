"use client";

import { useState, useTransition } from "react";
import { updateRouteAscent, type RouteAscentRow } from "@/lib/actions/routes";
import { STOP_REASONS, isClean, type StopReason } from "@/lib/climbing/routes";
import { fmt, type Locale } from "@/lib/i18n";
import { roadDictionary } from "@/lib/i18n/road-to-6a";
import { buttonClass, linkClass } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";

type Details = Pick<RouteAscentRow, "pump" | "reached_pct" | "stop_reason" | "moves">;

/** One line of the attempt details ("pump 7/10 · 60% reached · Pump"), or "" when nothing was noted. */
export function attemptSummary(locale: Locale, a: Details): string {
  const d = roadDictionary(locale);
  return [
    a.pump !== null ? fmt(d.pumpShort, { n: a.pump }) : null,
    a.reached_pct !== null ? fmt(d.reachedShort, { n: a.reached_pct }) : null,
    a.stop_reason ? d.stops[a.stop_reason as StopReason] : null,
    a.moves !== null ? fmt(d.movesShort, { n: a.moves }) : null,
  ].filter(Boolean).join(" · ");
}

/**
 * Pump (0–10), point reached (%), why the climber stopped and the number of
 * moves on a logged line: optional, estimates, edited after the fact. A clean
 * line only takes pump and moves (it was climbed to the top).
 */
export function AttemptDetails({ locale, ascent, onSaved }: {
  locale: Locale; ascent: RouteAscentRow & Details; onSaved: (patch: Details) => void;
}) {
  const d = roadDictionary(locale);
  const clean = isClean(ascent.result);
  const [open, setOpen] = useState(false);
  const [pump, setPump] = useState<number | null>(ascent.pump);
  const [reached, setReached] = useState<string>(ascent.reached_pct?.toString() ?? "");
  const [stop, setStop] = useState<StopReason | null>((ascent.stop_reason as StopReason | null) ?? null);
  const [moves, setMoves] = useState<string>(ascent.moves?.toString() ?? "");
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  const summary = attemptSummary(locale, ascent);
  const toInt = (v: string, lo: number, hi: number) => {
    const n = Number.parseInt(v, 10);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null;
  };

  function save() {
    const patch: Details = {
      pump, reached_pct: clean ? null : toInt(reached, 0, 100), stop_reason: clean ? null : stop, moves: toInt(moves, 1, 300),
    };
    setError(false);
    start(async () => {
      const r = await updateRouteAscent({ id: ascent.id, pump: patch.pump, reachedPct: patch.reached_pct, stopReason: patch.stop_reason as StopReason | null, moves: patch.moves });
      if (!r.ok) { setError(true); return; }
      onSaved(patch);
      setOpen(false);
    });
  }

  if (!open) {
    return <>
      {summary ? <span className="mt-1 block text-xs text-ink-2">{summary}</span> : null}
      <button type="button" onClick={() => setOpen(true)} className={cn(linkClass, "mt-1 mr-3 text-xs")}>{d.details}</button>
    </>;
  }

  return <fieldset className="mt-2 space-y-3 rounded-xl border border-line bg-surface-2 p-3">
    <legend className="px-1 text-xs font-bold">{d.details}</legend>
    <p className="text-xs text-ink-3">{d.detailsHint}</p>
    <div>
      <span className="block text-xs font-semibold" id={`pump-${ascent.id}`}>{d.pump} <span className="font-normal text-ink-3">({d.pumpHint})</span></span>
      <div role="group" aria-labelledby={`pump-${ascent.id}`} className="mt-1 grid grid-cols-6 gap-1 sm:grid-cols-11">
        {Array.from({ length: 11 }, (_, n) => <button key={n} type="button" aria-pressed={pump === n} onClick={() => setPump(pump === n ? null : n)}
          className={cn("leblond-number min-h-11 rounded-lg border text-sm", pump === n ? "border-accent bg-accent text-accent-ink" : "border-line bg-surface")}>{n}</button>)}
      </div>
    </div>
    {clean ? null : <>
      <label className="block text-xs font-semibold">{d.reached} <span className="font-normal text-ink-3">({d.reachedHint})</span>
        <input type="number" inputMode="numeric" min={0} max={100} step={5} value={reached} onChange={(e) => setReached(e.target.value)}
          className="mt-1 block min-h-11 w-28 rounded-xl border border-line bg-surface px-2 text-sm" />
      </label>
      <div>
        <span className="block text-xs font-semibold" id={`stop-${ascent.id}`}>{d.stopReason}</span>
        <div role="group" aria-labelledby={`stop-${ascent.id}`} className="mt-1 flex flex-wrap gap-1">
          {STOP_REASONS.map((s) => <button key={s} type="button" aria-pressed={stop === s} onClick={() => setStop(stop === s ? null : s)}
            className={cn("min-h-11 rounded-full border px-3 text-xs font-semibold", stop === s ? "border-accent bg-accent text-accent-ink" : "border-line bg-surface")}>{d.stops[s]}</button>)}
        </div>
      </div>
    </>}
    <label className="block text-xs font-semibold">{d.moves}
      <input type="number" inputMode="numeric" min={1} max={300} value={moves} onChange={(e) => setMoves(e.target.value)}
        className="mt-1 block min-h-11 w-28 rounded-xl border border-line bg-surface px-2 text-sm" />
    </label>
    <div className="flex gap-2">
      <button type="button" disabled={pending} onClick={save} className={buttonClass("primary", "sm")}>{d.save}</button>
      <button type="button" onClick={() => setOpen(false)} className={buttonClass("ghost", "sm")}>×</button>
    </div>
    {error ? <p role="alert" className="text-xs font-semibold text-danger">{d.errors.unknown}</p> : null}
  </fieldset>;
}
