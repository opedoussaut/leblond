import type { Locale } from "@/lib/i18n";

const fr = {
  title: "Mobilité · Objectif niveau 1",
  subtitle: "24 semaines de suivi fonctionnel, en complément des séances Reconquête mobilité déjà en place.",
  legacy: "Les séances de Reconquête mobilité durent actuellement 12 semaines. Cette feuille de route de 24 semaines ne crée pas de nouvelles séances automatiquement et ne modifie pas les garde-fous du programme existant.",
  clinical: "En cas de blocage mécanique de la hanche ou de rigidité rachidienne importante, faire vérifier les mouvements et la progression par un professionnel de santé. Ne jamais forcer une butée, le cou ou la colonne.",
  week: "Semaine",
  current: "Semaine actuelle",
  review: "Bilan hebdomadaire",
  reviewHint: "Chaque fin de semaine : note la hauteur de pose de pied confortable, les différences droite/gauche, l’équilibre, la qualité des mouvements, les symptômes et la récupération. Répète les mesures dans les mêmes conditions. L'historique est enregistré dans le bilan mobilité existant, pas dans cette feuille de route.",
  reviewAction: "Ouvrir le bilan mobilité",
  sessionAction: "Voir les séances existantes",
  calendar: "24 bilans hebdomadaires",
  consolidation: "Semaine de consolidation : diminuer le volume si nécessaire, observer la récupération et ne pas augmenter l'amplitude forcée.",
  levelOne: "Le niveau 1 est fonctionnel et individuel : qualité de pose des pieds, contrôle, équilibre, force et récupération. Aucun angle articulaire ou contact de la tête au sol n’est imposé.",
  stages: [
    ["Stabiliser", "Définir les positions soutenues et le point de départ. Rester dans les amplitudes confortables."],
    ["Contrôler", "Rendre les petits mouvements plus fluides, précis et reproductibles."],
    ["Renforcer", "Améliorer le lever de chaise, le maintien debout et le transfert de poids."],
    ["Transférer", "Travailler la pose précise du pied sur des supports bas et stables."],
    ["Consolider", "Répéter les gestes utiles sans compensation ni aggravation des symptômes."],
    ["Évaluer", "Comparer les résultats à la première semaine et décider des objectifs suivants avec le professionnel."],
  ] as const,
  checks: ["Pose de pied confortable (cm / chaque côté)", "Contrôle de hanche (petite amplitude)", "Équilibre avec appui (s / chaque côté)", "Lever de chaise standardisé", "Symptômes et récupération le lendemain"] as const,
};
const en: typeof fr = {
  title: "Mobility · Road to Level 1",
  subtitle: "24 weeks of functional monitoring alongside the existing Mobility Rebuild sessions.",
  legacy: "The existing Mobility Rebuild sessions currently cover 12 weeks. This 24-week roadmap does not automatically create extra sessions or change the current programme's safety gates.",
  clinical: "With a mechanical-feeling hip block or substantial spinal rigidity, have the movements and progression reviewed by a clinician. Never force a joint block, the neck or the spine.",
  week: "Week",
  current: "Current week",
  review: "Weekly assessment",
  reviewHint: "At the end of each week: record comfortable foot-placement height, right/left differences, balance, movement quality, symptoms and recovery. Use the same conditions each time. The existing mobility assessment saves the history; this roadmap does not store a separate weekly form.",
  reviewAction: "Open mobility assessment",
  sessionAction: "View existing sessions",
  calendar: "24 weekly checkpoints",
  consolidation: "Consolidation week: reduce volume if needed, review recovery and do not force additional range.",
  levelOne: "Level 1 is functional and individual: precise foot placement, control, balance, strength and recovery. No prescribed hip angle or head-to-floor target.",
  stages: [
    ["Establish", "Choose supported positions and baseline measures. Remain in comfortable ranges."],
    ["Control", "Make small movements smoother, more precise and reproducible."],
    ["Strengthen", "Improve chair rises, standing control and weight transfer."],
    ["Transfer", "Practise accurate foot placement on low, stable supports."],
    ["Consolidate", "Repeat useful movement without compensation or worsening symptoms."],
    ["Review", "Compare against the first week and decide next steps with a clinician."],
  ] as typeof fr.stages,
  checks: ["Comfortable foot placement (cm / each side)", "Hip control (small range)", "Supported balance (seconds / each side)", "Standardized chair rises", "Symptoms and next-day recovery"] as typeof fr.checks,
};
export function mobilityRoadDictionary(locale: Locale) {
  return locale === "en" ? en : fr;
}
