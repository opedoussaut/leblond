import type { Localized } from "../catalogue";
import type { PhaseKind } from "../plans";
import type { CatalogueProgramme } from "../programme-catalogue";
import { planSessionRef, sessionMinutes } from "./index";
import { ROAD_SESSION_BY_KEY, type Level } from "./sessions";

/**
 * The Road to 6A programme: 12 weeks (extensible to 24), in two weekly
 * configurations that share the same phases and week numbers, so the climber
 * can move from A (one climbing séance a week, the start) to B (two, the target)
 * without losing their week.
 *
 *  weeks 1      Départ        BASELINE-6A, then the reconstruction séances
 *  weeks 2–4    Reconstruction  conti, technique, light finger work, mobility
 *  weeks 5–7    Résistance    one-lap intervals, intermittent no-hangs
 *  week  8      lighter week  conti, technique, mobility only
 *  weeks 9–11   Transfert     goal routes, double laps
 *  week  12     Attempts      6a attempts with full recovery
 *
 * The lighter week 8 and the attempt week 12 are LEBLOND's own proposal (the
 * finger cycle in Lattice's example works 3 weeks on, 1 lighter). Hard séances
 * never fall on consecutive days in either configuration.
 */

export const ROAD_PROGRAMME_IDS = { A: "road-to-6a-1x", B: "road-to-6a-2x" } as const;
export type RoadConfig = keyof typeof ROAD_PROGRAMME_IDS;
export const isRoadProgramme = (id: string | null | undefined) => id === ROAD_PROGRAMME_IDS.A || id === ROAD_PROGRAMME_IDS.B;

/** Main programme length and the planning limit, in weeks. */
export const ROAD_WEEKS = 12;
export const ROAD_HORIZON_WEEKS = 24;

type Slot = { day: number; key: string; level: Level; optional?: boolean };
type RoadPhase = { kind: PhaseKind; weeks: number; level: Level; name: Localized; objective: Localized; A: Slot[]; B: Slot[] };

const L = (fr: string, en: string): Localized => ({ fr, en });
const at = (day: number, key: string, level: Level, optional = false): Slot => ({ day, key, level, ...(optional ? { optional } : {}) });

/** Day 0 is Monday. */
export const ROAD_PHASES: readonly RoadPhase[] = [
  {
    kind: "BASE", weeks: 1, level: 1, name: L("Départ", "Start"),
    objective: L("Faire l’évaluation de référence et reprendre la voie sans forcer.", "Do the reference assessment and get back on routes without forcing."),
    A: [at(0, "mobilite-03", 1), at(2, "force-01", 1), at(5, "baseline-6a", 1)],
    B: [at(0, "mobilite-03", 1), at(1, "voie-conti-01", 1), at(3, "force-01", 1), at(5, "baseline-6a", 1)],
  },
  {
    kind: "BASE", weeks: 3, level: 1, name: L("Reconstruction", "Rebuild"),
    objective: L("Enchaîner 3 longueurs faciles d’affilée avec une congestion de 4 sur 10 au plus.", "Climb 3 easy laps in a row with pump at 4 out of 10 at most."),
    A: [at(0, "mobilite-03", 1), at(2, "force-01", 1), at(5, "voie-conti-01", 1)],
    B: [at(0, "mobilite-03", 1), at(1, "voie-conti-01", 1), at(3, "force-01", 1), at(5, "voie-tech-01", 1)],
  },
  {
    kind: "BUILD", weeks: 3, level: 2, name: L("Résistance", "Power endurance"),
    objective: L("Les mêmes intervalles avec une longueur de plus, ou plus longue, à congestion égale.", "The same intervals with one more lap, or a longer one, at equal pump."),
    A: [at(0, "mobilite-03", 2), at(2, "resi-02", 2), at(5, "voie-resi-01", 2)],
    B: [at(0, "mobilite-03", 2), at(1, "voie-conti-01", 2), at(3, "force-01", 1), at(5, "voie-resi-01", 2)],
  },
  {
    kind: "DELOAD", weeks: 1, level: 1, name: L("Semaine allégée", "Lighter week"),
    objective: L("Récupérer : fatigue et douleurs revenues à l’habituel.", "Recover: fatigue and aches back to usual."),
    A: [at(0, "mobilite-03", 1), at(5, "voie-tech-01", 1)],
    B: [at(0, "mobilite-03", 1), at(1, "voie-tech-01", 1), at(5, "voie-conti-01", 1)],
  },
  {
    kind: "BUILD", weeks: 3, level: 3, name: L("Transfert", "Transfer"),
    objective: L("Le point atteint sur les voies de la cotation objectif monte.", "The point reached on target-grade routes rises."),
    A: [at(0, "mobilite-03", 3), at(2, "force-01", 2), at(5, "voie-projet-6a", 3)],
    B: [at(0, "mobilite-03", 3), at(1, "voie-tech-01", 3), at(3, "force-01", 1, true), at(5, "voie-projet-6a", 3)],
  },
  {
    kind: "PERFORMANCE", weeks: 1, level: 3, name: L("Essais", "Attempts"),
    objective: L("Essayer le 6a reposé ; sinon, identifier ce qui limite encore.", "Try the 6a rested; otherwise, find what still limits you."),
    A: [at(0, "mobilite-03", 1), at(5, "voie-projet-6a", 3)],
    B: [at(0, "mobilite-03", 1), at(1, "voie-conti-01", 1), at(5, "voie-projet-6a", 3)],
  },
];

/** The phase (and its index) covering a programme week (1-based); past the end, the last one. */
export function roadPhaseAt(week: number): { phase: RoadPhase; index: number } {
  let end = 0;
  for (const [index, phase] of ROAD_PHASES.entries()) {
    end += phase.weeks;
    if (week <= end) return { phase, index };
  }
  return { phase: ROAD_PHASES[ROAD_PHASES.length - 1], index: ROAD_PHASES.length - 1 };
}

/** The slots of a week in a configuration. */
export const roadWeekSlots = (week: number, config: RoadConfig) => roadPhaseAt(week).phase[config];

const SOURCE = { label: "Lattice Training — What is endurance training in climbing?", url: "https://latticetraining.com/blog/what-is-endurance-training-in-climbing" };

function programme(config: RoadConfig): CatalogueProgramme {
  const two = config === "B";
  return {
    id: ROAD_PROGRAMME_IDS[config],
    title: two
      ? { fr: "Road to 6A — 2 séances de grimpe", en: "Road to 6A — 2 climbing séances" }
      : { fr: "Road to 6A — 1 séance de grimpe", en: "Road to 6A — 1 climbing séance" },
    summary: two
      ? { fr: "Conti et technique en voie, puis résistance et essais sur l’objectif : 12 semaines vers un 6a sur enrouleur, deux séances de grimpe par semaine.", en: "Route continuity and technique, then power endurance and goal attempts: 12 weeks towards a 6a on auto-belay, two climbing séances a week." }
      : { fr: "La configuration de départ : une séance de voie, une de force ou de rési à la maison et une de mobilité par semaine, 12 semaines vers un 6a sur enrouleur.", en: "The starting configuration: one route séance, one home strength or endurance séance and one mobility séance a week, 12 weeks towards a 6a on auto-belay." },
    goal: { fr: "Réussir un 6a sur enrouleur, sans chute ni repos", en: "Climb a 6a on auto-belay, with no fall and no rest" },
    level: "BEGINNER", levelMax: "INTERMEDIATE", discipline: "ROUTE",
    source: SOURCE,
    phases: ROAD_PHASES.map((p) => ({
      name: p.name, kind: p.kind, weeks: p.weeks, objective: p.objective,
      sessions: p[config].map((slot) => {
        const s = ROAD_SESSION_BY_KEY.get(slot.key)!;
        return {
          day: slot.day, methodId: s.method, minutes: sessionMinutes(s, slot.level),
          place: s.place, title: s.title, sessionRef: planSessionRef(s.key, slot.level),
          notes: { fr: `${s.code} · ${s.summary.fr}`, en: `${s.code} · ${s.summary.en}` },
          ...(slot.optional ? { optional: true } : {}),
        };
      }),
    })),
  };
}

export const ROAD_PROGRAMMES: readonly CatalogueProgramme[] = [programme("A"), programme("B")];

/** Which configuration a saved plan is, from its programme séances (null when it is not a Road to 6A plan). */
export function roadConfigOf(plan: { phases?: readonly { sessions: readonly { sessionRef?: string; place?: string }[] }[]; sessions: readonly { sessionRef?: string; place?: string }[] }): RoadConfig | null {
  const phases = plan.phases && plan.phases.length > 0 ? plan.phases : [{ sessions: plan.sessions }];
  const refs = phases.flatMap((p) => p.sessions).filter((s) => s.sessionRef?.startsWith("r6a:"));
  if (refs.length === 0) return null;
  const climbs = Math.max(...phases.map((p) => p.sessions.filter((s) => s.sessionRef?.startsWith("r6a:") && s.place === "ROUTE_GYM").length));
  return climbs >= 2 ? "B" : "A";
}
