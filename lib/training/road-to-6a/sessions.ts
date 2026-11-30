import type { Localized } from "../catalogue";
import type { SessionCategory } from "../coach-sessions";
import type { Block } from "../session-templates";
import type { AwayLoad } from "../away/sessions";

/**
 * The Road to 6A séances: four route séances on auto-belays, three home séances
 * and the reference séance. Permanent, generic content in the code; the dose
 * adapts through three levels (1 = reconstruction, 2 = résistance, 3 = transfer)
 * and the climber's own equipment, never through anyone's personal data.
 *
 * Each item names an exercise of ./exercises (Road to 6A) or of Away Training.
 * A dose is one value for every level, or [level 1, level 2, level 3]; sets 0 =
 * not done at that level. `minutes` books the item's time, rests included, so a
 * séance's length is the sum of its items (checked by the unit tests).
 *
 * Methods and their sources (summarised in our own words; doses below are our
 * own, conservative starting points, not a validated prescription):
 *  - Conti: ARC and long intervals at RPE 2/10 (Lattice, "What is endurance
 *    training in climbing", 2023); aerobic capacity first in a cycle (Lattice,
 *    "Training series: endurance", 2019).
 *  - Rési courte: 1 min on / 1 min off at RPE 4/10, never near failure (Lattice 2023).
 *  - Rési longue: double route laps near onsight level, 10 min rest (BMC / Lattice,
 *    "How to train for sport climbing").
 *  - Fingers: build to the working load over a few sets, raise it in small steps
 *    only when every rep is clean, 7 s on / 3 s off repeaters (Lattice, "How to
 *    manage finger strength for climbers", 2022). No source covers no-hangs: their
 *    dosing is ours and never copied from hangboard loads.
 *  - Antagonists year round, 5–8 reps (Lattice, "How to structure your training", 2023).
 */

export type RoadCategory = "CONTI" | "RESI" | "FORCE" | "TECHNIQUE" | "MOBILITY" | "ASSESSMENT";
export type Level = 1 | 2 | 3;
export const LEVELS: readonly Level[] = [1, 2, 3];
export type Dose = number | readonly [number, number, number];

export type RoadItem = {
  id: string;
  sets: Dose;
  reps?: Dose;
  seconds?: Dose;
  /** Rest between sets, seconds. */
  rest: Dose;
  /** Minutes booked for the item, rests included. */
  minutes: Dose;
  /** Replaces the exercise's cue as the intensity line. */
  note?: Localized;
};

export type RoadSection = { block: Block; items: readonly RoadItem[] };

export type RoadSession = {
  /** Stable key (never renamed): VOIE-CONTI-01 is "voie-conti-01". */
  key: string;
  /** The spec's code, shown on the card. */
  code: string;
  category: RoadCategory;
  /** The existing search category of the séance picker (no second taxonomy). */
  pickerCategory: SessionCategory;
  /** Atlas method of every exercise: what the séance counts as in history and charts. */
  method: string;
  place: "ROUTE_GYM" | "HOME";
  /** How hard it is on the body (Away Training's scale): HARD séances are never stacked. */
  load: AwayLoad;
  /** Hard on the fingers: two such days are never consecutive. */
  fingers: boolean;
  /** Highest séance RPE (1–10) that still counts as tolerated, for the level rule. */
  rpeMax: number;
  /** Planned length range shown to the climber (minutes). */
  range: readonly [number, number];
  title: Localized;
  summary: Localized;
  /** Why this séance, in one line: shown as "the reason" next to the next séance. */
  why: Localized;
  sections: readonly RoadSection[];
};

const L = (fr: string, en: string): Localized => ({ fr, en });
const i = (id: string, sets: Dose, d: Omit<RoadItem, "id" | "sets">): RoadItem => ({ id, sets, ...d });

const CHECK = i("autobelay-check", 1, { rest: 0, minutes: 2 });
const JOINTS = (minutes = 6) => i("joint-circles", 1, { seconds: (minutes - 1) * 60, rest: 0, minutes });
const FLUSH = i("easy-laps", 1, { reps: 2, rest: 0, minutes: 8,
  note: L("Deux longueurs très faciles pour finir, bras relâchés.", "Two very easy laps to finish, arms loose.") });
const ROUTE_COOLDOWN: RoadSection = { block: "COOLDOWN", items: [
  i("forearm-stretch", 2, { seconds: 30, rest: 15, minutes: 3 }),
  i("kneeling-lat-stretch", 2, { seconds: 30, rest: 15, minutes: 3 }),
  i("legs-up-breathing", 1, { seconds: 150, rest: 0, minutes: 3 }),
] };

export const ROAD_SESSIONS: readonly RoadSession[] = [
  {
    key: "baseline-6a", code: "BASELINE-6A", category: "ASSESSMENT", pickerCategory: "ENDURANCE", method: "easy-volume",
    place: "ROUTE_GYM", load: "MODERATE", fingers: false, rpeMax: 8, range: [75, 90],
    title: L("Évaluation en voie (référence 6a)", "Route assessment (6a reference)"),
    summary: L("Des voies jusqu’à la cotation objectif, chacune notée : congestion, point atteint, cause de l’arrêt.", "Routes up to the target grade, each noted: pump, point reached, reason for stopping."),
    why: L("Une première observation pour ajuster les séances suivantes ; il en faudra d’autres pour conclure.", "A first observation to tune the next séances; more will be needed before drawing conclusions."),
    sections: [
      { block: "WARMUP", items: [CHECK, JOINTS(), i("warmup-laps", 1, { reps: 5, rest: 150, minutes: 20 })] },
      { block: "MAIN", items: [i("baseline-laps", 1, { reps: 3, rest: 420, minutes: 30 }), FLUSH] },
      ROUTE_COOLDOWN,
    ],
  },
  {
    key: "voie-conti-01", code: "VOIE-CONTI-01", category: "CONTI", pickerCategory: "ENDURANCE", method: "easy-volume",
    place: "ROUTE_GYM", load: "MODERATE", fingers: false, rpeMax: 5, range: [75, 90],
    title: L("Continuité facile en voie", "Easy route continuity"),
    summary: L("Des longueurs faciles enchaînées par blocs : l’endurance de base qui tient jusqu’en haut des voies longues.", "Easy laps in back-to-back bouts: the aerobic base that lasts to the top of long routes."),
    why: L("La conti vient en premier : elle retarde la congestion et aide à récupérer entre les passages durs.", "Aerobic work comes first: it delays the pump and helps recovery between hard sections."),
    sections: [
      { block: "WARMUP", items: [CHECK, JOINTS(), i("warmup-laps", 1, { reps: 4, rest: 150, minutes: 15 })] },
      { block: "MAIN", items: [
        i("easy-laps", [3, 4, 5], { reps: [2, 3, 3], rest: 180, minutes: [38, 45, 50] }),
        i("rest-shake", 1, { reps: 2, rest: 120, minutes: 8 }),
      ] },
      ROUTE_COOLDOWN,
    ],
  },
  {
    key: "voie-resi-01", code: "VOIE-RESI-01", category: "RESI", pickerCategory: "ENDURANCE", method: "four-by-four",
    place: "ROUTE_GYM", load: "HARD", fingers: true, rpeMax: 7, range: [75, 90],
    title: L("Résistance progressive en voie", "Progressive route power endurance"),
    summary: L("Intervalles d’une longueur, puis doubles longueurs : tenir quand les avant-bras se remplissent.", "One-lap intervals, then double laps: keep going as the forearms fill up."),
    why: L("Quand les avant-bras lâchent à mi-voie, la résistance est l’hypothèse prioritaire à travailler.", "When the forearms give out mid-route, power endurance is the first hypothesis to work on."),
    sections: [
      { block: "WARMUP", items: [CHECK, JOINTS(), i("warmup-laps", 1, { reps: 5, rest: 150, minutes: 20 })] },
      { block: "MAIN", items: [
        i("interval-laps", [1, 1, 0], { reps: [6, 8, 0], rest: [120, 90, 0], minutes: [30, 36, 0] }),
        i("double-laps", [0, 0, 2], { reps: [0, 0, 2], rest: [0, 0, 600], minutes: [0, 0, 36] }),
        FLUSH,
      ] },
      ROUTE_COOLDOWN,
    ],
  },
  {
    key: "voie-tech-01", code: "VOIE-TECH-01", category: "TECHNIQUE", pickerCategory: "TECHNIQUE", method: "technique",
    place: "ROUTE_GYM", load: "LIGHT", fingers: false, rpeMax: 5, range: [60, 75],
    title: L("Économie gestuelle en voie", "Route movement economy"),
    summary: L("Pieds précis, bras tendus, bassin, repos et respiration : dépenser moins de force par mouvement.", "Precise feet, straight arms, hips, rests and breathing: spend less strength per move."),
    why: L("Chaque mouvement économisé, c’est de la force gardée pour le haut de la voie.", "Every move saved is strength kept for the top of the route."),
    sections: [
      { block: "WARMUP", items: [CHECK, JOINTS(), i("warmup-laps", 1, { reps: 4, rest: 120, minutes: 12 })] },
      { block: "MAIN", items: [
        i("silent-feet", 1, { reps: 3, rest: 120, minutes: 10 }),
        i("straight-arms", 1, { reps: 3, rest: 120, minutes: 10 }),
        i("rest-shake", 1, { reps: 2, rest: 120, minutes: 8 }),
        i("same-route-compare", 1, { reps: 2, rest: 300, minutes: [10, 12, 14] }),
      ] },
      { block: "COOLDOWN", items: [
        i("forearm-stretch", 2, { seconds: 30, rest: 15, minutes: 3 }),
        i("legs-up-breathing", 1, { seconds: 150, rest: 0, minutes: 3 }),
      ] },
    ],
  },
  {
    key: "voie-projet-6a", code: "VOIE-PROJET-6A", category: "RESI", pickerCategory: "ENDURANCE", method: "four-by-four",
    place: "ROUTE_GYM", load: "HARD", fingers: true, rpeMax: 8, range: [75, 90],
    title: L("Travail de l’objectif 6a", "Working the 6a goal"),
    summary: L("Peu d’essais, de qualité, sur des voies proches de la cotation visée, avec de vrais repos.", "A few quality attempts on routes near the target grade, with real rests."),
    why: L("Se rapprocher de la cotation objectif et repérer précisément la section qui limite.", "Get closer to the target grade and find exactly which section limits you."),
    sections: [
      { block: "WARMUP", items: [CHECK, JOINTS(), i("warmup-laps", 1, { reps: [5, 6, 6], rest: 150, minutes: [18, 20, 20] })] },
      { block: "MAIN", items: [i("project-attempts", 1, { reps: [3, 3, 4], rest: 540, minutes: [32, 32, 40] }), FLUSH] },
      ROUTE_COOLDOWN,
    ],
  },
  {
    key: "force-01", code: "FORCE-01", category: "FORCE", pickerCategory: "STRENGTH", method: "strength-conditioning",
    place: "HOME", load: "HARD", fingers: true, rpeMax: 7, range: [60, 70],
    title: L("Force spécifique grimpeur", "Climbing-specific strength"),
    summary: L("Tractions, tirage, no-hang court sur 20 mm, antagonistes, épaules et gainage.", "Pull-ups, rows, short no-hangs on 20 mm, antagonists, shoulders and core."),
    why: L("De la force en réserve rend chaque prise de la voie moins coûteuse.", "Strength in reserve makes every hold on the route cost less."),
    sections: [
      { block: "WARMUP", items: [
        JOINTS(5),
        i("scapular-push-up", 2, { reps: 8, rest: 30, minutes: 3 }),
        i("finger-warmup", 1, { seconds: 300, rest: 0, minutes: 6 }),
      ] },
      { block: "MAIN", items: [
        i("pull-up", [3, 3, 4], { reps: [4, 5, 5], rest: 150, minutes: [9, 9, 12] }),
        i("nohang-short", [3, 4, 4], { seconds: 10, rest: 120, minutes: [10, 12, 12] }),
        i("pulley-row", 3, { reps: 8, rest: 90, minutes: 7 }),
        i("dips", [2, 3, 3], { reps: [6, 6, 8], rest: 90, minutes: [5, 6, 6] }),
        i("band-external-rotation-free", 2, { reps: 12, rest: 45, minutes: 4 }),
        i("scap-pull-up", 2, { reps: 6, rest: 60, minutes: 4 }),
        i("hollow-hold", 3, { seconds: 20, rest: 40, minutes: 4 }),
      ] },
      { block: "COOLDOWN", items: [i("forearm-stretch", 2, { seconds: 30, rest: 15, minutes: 3 })] },
    ],
  },
  {
    key: "resi-02", code: "RESI-02", category: "RESI", pickerCategory: "FINGERS", method: "repeaters",
    place: "HOME", load: "HARD", fingers: true, rpeMax: 7, range: [60, 70],
    title: L("Résistance des avant-bras", "Forearm endurance"),
    summary: L("No-hang intermittent 7 s / 3 s sur 20 mm, puis tirage léger, épaules et tronc.", "Intermittent 7 s / 3 s no-hangs on 20 mm, then light pulling, shoulders and trunk."),
    why: L("Habituer les fléchisseurs des doigts à des contractions répétées, comme sur une voie longue.", "Get the finger flexors used to repeated contractions, as on a long route."),
    sections: [
      { block: "WARMUP", items: [
        JOINTS(5),
        i("finger-warmup", 1, { seconds: 420, rest: 0, minutes: 8 }),
        i("nohang-short", 2, { seconds: 10, rest: 90, minutes: 5,
          note: L("Séries d’approche, charge légère : préparer, pas fatiguer.", "Approach sets, light load: prepare, not tire.") }),
      ] },
      { block: "MAIN", items: [
        i("nohang-repeaters", [2, 2, 3], { reps: 6, seconds: 60, rest: 240, minutes: [16, 16, 20] }),
        i("band-pull-apart", 2, { reps: 15, rest: 45, minutes: 4 }),
        i("pulley-row", 2, { reps: 12, rest: 60, minutes: 5, note: L("Charge légère, mouvement fluide.", "Light load, smooth movement.") }),
        i("band-face-pull-free", 2, { reps: 12, rest: 45, minutes: 4 }),
        i("dead-bug", 2, { reps: 8, rest: 30, minutes: 4 }),
        i("side-plank", 2, { seconds: 20, rest: 30, minutes: 4 }),
      ] },
      { block: "COOLDOWN", items: [
        i("forearm-stretch", 2, { seconds: 30, rest: 15, minutes: 3 }),
        i("kneeling-lat-stretch", 2, { seconds: 30, rest: 15, minutes: 3 }),
      ] },
    ],
  },
  {
    key: "mobilite-03", code: "MOBILITÉ-03", category: "MOBILITY", pickerCategory: "MOBILITY", method: "mobility",
    place: "HOME", load: "LIGHT", fingers: false, rpeMax: 6, range: [55, 65],
    title: L("Mobilité fonctionnelle pour la voie", "Functional mobility for routes"),
    summary: L("Hanches, adducteurs, pied haut, cheville, bassin : chaque exercice relié à un geste de voie.", "Hips, adductors, high foot, ankle, pelvis: each exercise tied to a route movement."),
    why: L("Une hanche qui tourne et un pied qui monte, c’est plus de poids sur les jambes et moins sur les bras.", "A hip that turns and a foot that goes high put more weight on the legs and less on the arms."),
    sections: [
      { block: "WARMUP", items: [
        i("cat-cow", 2, { reps: 8, rest: 20, minutes: 4 }),
        i("thoracic-rotation", 2, { reps: 6, rest: 20, minutes: 3 }),
        i("quadruped-hip-circles", 2, { reps: 6, rest: 20, minutes: 4 }),
      ] },
      { block: "MAIN", items: [
        i("ninety-ninety-lift", 2, { reps: 6, rest: 40, minutes: 5,
          note: L("Pour la voie : tourner le genou vers le mur et poser le pied de côté.", "For routes: turn the knee into the wall and place the foot sideways.") }),
        i("butterfly", 2, { seconds: 30, rest: 20, minutes: 4,
          note: L("Pour la voie : écarter les genoux pour rapprocher le bassin du mur.", "For routes: open the knees to bring the hips close to the wall.") }),
        i("side-lying-adductor", 2, { reps: 10, rest: 30, minutes: 4 }),
        i("high-knee-hold", [2, 3, 3], { reps: 5, rest: 40, minutes: [5, 6, 6],
          note: L("Pour la voie : monter le pied sans s’aider des mains.", "For routes: lift the foot without help from the hands.") }),
        i("wall-high-step", [2, 3, 3], { reps: 6, rest: 40, minutes: [5, 6, 6],
          note: L("Pour la voie : pied haut, puis pousser dessus.", "For routes: high foot, then push on it.") }),
        i("rock-over-lunge", 2, { reps: 6, rest: 40, minutes: 5,
          note: L("Pour la voie : transférer tout le poids sur le pied avant de lever la main.", "For routes: shift all your weight onto the foot before moving the hand.") }),
        i("lateral-foot-placement", 2, { reps: 6, rest: 30, minutes: 4 }),
        i("knee-to-wall", 2, { reps: 10, rest: 20, minutes: 4,
          note: L("Pour la voie : talon bas sur les adhérences.", "For routes: heel down on smears.") }),
        i("hip-airplane", 2, { reps: 4, rest: 40, minutes: 4,
          note: L("Pour la voie : garder le bassin stable sur un seul pied.", "For routes: keep the pelvis steady on one foot.") }),
        i("balance-reach", 2, { reps: 6, rest: 30, minutes: 4 }),
      ] },
      { block: "COOLDOWN", items: [i("legs-up-breathing", 1, { seconds: 180, rest: 0, minutes: 4 })] },
    ],
  },
];

export const ROAD_SESSION_BY_KEY: ReadonlyMap<string, RoadSession> = new Map(ROAD_SESSIONS.map((s) => [s.key, s]));
