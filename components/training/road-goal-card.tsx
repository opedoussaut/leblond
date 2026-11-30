import Link from "next/link";
import { Flag } from "lucide-react";
import { ToneIcon } from "@/components/ui/hero-figure";
import { IconNext } from "@/components/ui/icons";
import { linkClass } from "@/components/ui/button";
import type { Milestone, MilestoneView } from "@/lib/analytics/road-to-6a";
import { formatDate } from "@/lib/format";
import { fmt, type Locale } from "@/lib/i18n";
import { roadDictionary } from "@/lib/i18n/road-to-6a";
import { ROAD_WEEKS } from "@/lib/training/road-to-6a/programme";

/** Road to 6A at a glance (Aujourd'hui, Progrès): status, week, target date and best reach. Figures come from milestoneView. */
export function RoadGoalCard({ locale, summary }: { locale: Locale; summary: { milestone: Milestone; view: MilestoneView } }) {
  const d = roadDictionary(locale);
  const { milestone: m, view: v } = summary;
  const week = v.week < 1 ? fmt(d.weekBefore, { date: formatDate(m.startsOn + "T12:00:00", locale, { day: "numeric", month: "long" }) })
    : v.week <= ROAD_WEEKS ? fmt(d.week, { n: v.week }) : fmt(d.weekBeyond, { n: v.week });
  const deadline = formatDate(m.targetOn + "T12:00:00", locale, { day: "numeric", month: "short" });
  return <section aria-labelledby="road-card" className="leblond-premium-surface flex items-start gap-3 p-5">
    <ToneIcon icon={Flag} tone="gold" />
    <div className="min-w-0 flex-1 text-sm">
      <h2 id="road-card" className="font-semibold text-ink">{d.card} · {m.grade} · {d.status[v.status]}</h2>
      <p className="mt-1 text-ink-2">{week} · {d.deadline} {deadline}
        {v.status === "IN_PROGRESS" || v.status === "TO_START" ? ` · ${v.daysToTarget === 1 ? d.dayLeft : fmt(d.daysLeft, { n: v.daysToTarget })}` : ""}</p>
      {v.bestReach ? <p className="mt-1 text-ink-2">{d.bestReach} : {v.bestReach.pct} % ({d.estimate})</p> : null}
      <p className="mt-2"><Link href="/train/road-to-6a" className={linkClass}>{d.cardOpen} <IconNext /></Link></p>
    </div>
  </section>;
}
