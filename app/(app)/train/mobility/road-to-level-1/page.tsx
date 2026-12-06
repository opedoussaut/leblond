import Link from "next/link";
import { requireViewer } from "@/lib/auth/viewer";
import { loadRebuild } from "@/lib/data/mobility-rebuild";
import { getI18n } from "@/lib/i18n/server";
import { mobilityRoadDictionary } from "@/lib/i18n/mobility-road";
import { roadCurrentWeek, roadWeeks } from "@/lib/training/mobility-rebuild/roadmap";
import { PageHeader } from "@/components/ui/card";
import { buttonClass, linkClass } from "@/components/ui/button";
import { PAGE_ICONS } from "@/components/layout/nav-icons";
import { IconBack, IconNext } from "@/components/ui/icons";

export const metadata = { title: "LEBLOND — Mobility Road to Level 1" };

export default async function MobilityRoadPage() {
  const viewer = await requireViewer();
  const { locale } = await getI18n(viewer.profile.preferred_language);
  const t = mobilityRoadDictionary(locale);
  const rebuild = await loadRebuild(viewer.supabase);
  const startedOn = rebuild?.enrollment.startedOn ?? null;
  const weeks = startedOn ? roadWeeks(startedOn) : [];
  const current = startedOn && rebuild ? roadCurrentWeek(startedOn, rebuild.today) : 0;

  return <div className="space-y-6">
    <Link href="/train/mobility/rebuild" className={linkClass}><IconBack /> {t.sessionAction}</Link>
    <PageHeader icon={<PAGE_ICONS.mobility />} title={t.title} subtitle={t.subtitle} />
    <section className="leblond-premium-surface space-y-3 p-5 sm:p-6">
      <p className="text-sm text-ink-2">{t.legacy}</p>
      <p className="text-sm text-ink-2">{t.levelOne}</p>
      <p className="text-sm font-semibold text-danger">{t.clinical}</p>
      <div className="flex flex-wrap gap-3">
        <Link href="/train/mobility/battery" className={buttonClass("primary", "md")}>{t.reviewAction} <IconNext /></Link>
        <Link href="/train/mobility/rebuild" className={buttonClass("secondary", "md")}>{t.sessionAction} <IconNext /></Link>
      </div>
    </section>
    <section className="space-y-3">
      <h2 className="text-lg font-bold">{t.review}</h2>
      <p className="text-sm text-ink-2">{t.reviewHint}</p>
      <ul className="list-disc space-y-1 pl-5 text-sm text-ink-2">{t.checks.map((check) => <li key={check}>{check}</li>)}</ul>
    </section>
    <section className="space-y-3">
      <h2 className="text-lg font-bold">{t.calendar}{current >= 1 && current <= 24 ? ` · ${t.current}: ${current}` : ""}</h2>
      {!startedOn ? <p className="text-sm text-ink-2">{t.legacy}</p> : <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {weeks.map((w) => {
          const [name, detail] = t.stages[w.stage - 1]!;
          const due = rebuild ? w.assessmentFrom <= rebuild.today : false;
          return <li key={w.week} className={`rounded-2xl border p-4 ${w.week === current ? "border-accent bg-surface-2" : "border-line bg-surface"}`}>
            <p className="text-xs font-bold uppercase tracking-wider text-ink-3">{t.week} {w.week} · {w.endsOn}</p>
            <h3 className="mt-1 text-base font-semibold">{name}</h3>
            <p className="mt-1 text-sm text-ink-2">{detail}</p>
            {w.consolidation ? <p className="mt-2 text-xs text-ink-2">{t.consolidation}</p> : null}
            {due ? <Link href="/train/mobility/battery" className="mt-3 inline-block text-sm font-semibold text-accent">{t.reviewAction}</Link> : null}
          </li>;
        })}
      </ol>}
    </section>
  </div>;
}
