import { cn } from "@/components/ui/cn";

/**
 * One dot per séance of a day (up to three of a kind, then a dot and the
 * count): filled for done, hollow for planned, warning-coloured for missed.
 * Decorative: the caller gives screen readers the counts in words.
 * `inverted`: on a selected (accent) background.
 */
export function DayDots({ done, planned, missed, inverted = false }: { done: number; planned: number; missed: number; inverted?: boolean }) {
  const kinds = [
    { n: done, cls: inverted ? "bg-white" : "bg-accent" },
    { n: planned, cls: inverted ? "border-2 border-white" : "border-2 border-accent" },
    { n: missed, cls: inverted ? "bg-white ring-2 ring-warn" : "bg-warn" },
  ].filter((k) => k.n > 0);
  if (!kinds.length) return null;
  return <span aria-hidden="true" className="mt-1 flex min-h-2 flex-wrap items-center justify-center gap-0.5">
    {kinds.map((k, i) => k.n > 3
      ? <span key={i} className="flex items-center gap-0.5"><span className={cn("size-2 rounded-full", k.cls)} />
        <span className={cn("text-[10px] font-bold leading-none", inverted ? "text-white" : "text-ink-2")}>{k.n}</span></span>
      : Array.from({ length: k.n }, (_, j) => <span key={i + "-" + j} className={cn("size-2 rounded-full", k.cls)} />))}
  </span>;
}
