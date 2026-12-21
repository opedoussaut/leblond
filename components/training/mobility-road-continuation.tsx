import type { Locale } from "@/lib/i18n";
import { continuationSessions, continuationTitle } from "@/lib/training/mobility-rebuild/continuation";

/**
 * Week 13–24 planning reference only: not a player or an automated clinical progression.
 * The current 12-week scheduled programme remains the only executable Rebuild cycle.
 */
export function MobilityRoadContinuation({locale,clinicalReviewOn}:{
  locale:Locale;clinicalReviewOn:string|null;
}) {
  const fr=locale!=="en";
  return <section className="space-y-4" aria-labelledby="mobility-continuation-title">
    <h2 id="mobility-continuation-title" className="text-xl font-bold">
      {fr?"Semaines 13–24 · Consolidation vers le niveau 1":"Weeks 13–24 · Consolidation toward Level 1"}
    </h2>
    <p className="text-sm text-ink-2">{fr
      ?"Deux séances de 60 à 90 minutes par semaine. Contenu prévisionnel, sans création automatique de séances. Les durées comprennent les repos. Aucune amplitude n'est forcée."
      :"Two 60–90-minute sessions per week. Planned content only; sessions are not created automatically. Durations include rests. Never force any restricted range."}</p>
    {!clinicalReviewOn ? <p role="alert" className="rounded-xl border border-danger/40 bg-danger/5 p-3 text-sm text-danger">
      {fr
        ?"Avis clinique non documenté : ces séances ne doivent pas être considérées comme validées ou prêtes à démarrer. Faire évaluer le rachis et la butée de hanche avant toute progression."
        :"Clinical review not documented: these sessions are not cleared or ready to start. Have spinal stiffness and the hip block assessed before progressing."}
    </p> : <p className="text-xs text-ink-2">{fr
      ?"Avis clinique déclaré : vérifier que les restrictions consignées restent compatibles avec chaque exercice. L'application n'émet aucune autorisation médicale."
      :"Clinical review self-reported: check that its documented restrictions permit each exercise. The app does not issue medical clearance."}</p>}
    <div className="grid gap-3 md:grid-cols-2">
      {Array.from({length:12},(_,i)=>13+i).map(week=> <article key={week} className="rounded-2xl border border-line bg-surface p-4">
        <h3 className="text-base font-bold">{fr?"Semaine":"Week"} {week}</h3>
        {week%4===0?<p className="mt-1 text-xs text-ink-3">{fr
          ?"Semaine de consolidation : réduire les répétitions si nécessaire."
          :"Consolidation week: reduce repetitions as needed."}</p>:null}
        <div className="mt-3 space-y-3">{continuationSessions(week).map(session=>
          <details key={session.letter} className="rounded-xl border border-line p-3">
            <summary className="cursor-pointer text-sm font-semibold">
              {session.letter} · {continuationTitle(session,locale)} · {session.minutes} min
            </summary>
            <ol className="mt-3 space-y-3">{session.blocks.map(b=>
              <li key={b.key} className="text-sm">
                <p className="font-semibold">{b.title[fr?"fr":"en"]} · {b.minutes} min</p>
                <p className="mt-0.5 text-ink-2">{b.instruction[fr?"fr":"en"]}</p>
                <p className="mt-0.5 text-xs text-ink-3">
                  {fr?"Alternative":"Alternative"} : {b.alternative[fr?"fr":"en"]}
                </p>
              </li>)}
            </ol>
          </details>)}</div>
      </article>)}
    </div>
    <p className="text-xs text-ink-3">{fr
      ?"Il s'agit de contenu d'entraînement et non d'une prescription médicale. Pas de manipulations de colonne, de rotations forcées ni d'exercices qui atteignent une butée douloureuse."
      :"This is training content, not a medical prescription. No spinal manipulation, forced rotation or movement into a painful mechanical stop."}</p>
  </section>;
}
