import type { Localized } from "../catalogue";
import type { SessionCategory } from "../coach-sessions";
import type { Block } from "../session-templates";
import type { AwayLoad } from "../away/sessions";

/**
 * The Road to 6A séances: route séances on auto-belays, home séances on the
 * no-hang device and the bar, and the reference séance. Each one trains one
 * named quality, kept apart: aerobic capacity (CONTI), intermittent finger
 * endurance and recovery between hard sections, sustained power endurance
 * (RÉSI), maximum finger strength, movement economy. Permanent, generic content in the code; the dose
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
 *  - Conti: low-intensity volume, pump at most 4/10 (Lattice, "What is endurance
 *    training in climbing", 2023); aerobic capacity first in a cycle (Lattice,
 *    "Training series: endurance", 2019). On auto-belays, where traversing and
 *    downclimbing are not allowed, it takes the form of timed lap-density blocks.
 *    Forearm oxidative capacity separates and predicts climbing levels (Fryer et
 *    al. 2015, 2016); the doses are ours.
 *  - Aerobic intervals: one lap on, as long off, pump 5–6/10, never to failure
 *    (Lattice 2023, aerobic power). Shaking out speeds grip recovery (Baláš et al. 2016).
 *  - Rési: two or three linked laps near onsight level, 8–10 min rest, only after
 *    the aerobic base (BMC / Lattice, "How to train for sport climbing").
 *  - Fingers: near-maximal 10 s lifts for strength, 7 s on / 3 s off repeaters for
 *    intermittent endurance (López-Rivera & González-Badillo 2012, 2019; Medernach
 *    et al. 2015; Devise et al. 2022, all on hangboards), long light 7:3 blocks
 *    for forearm aerobic work. Loads are a share of MAX10, the heaviest 10 s
 *    one-hand lift. No study covers no-hang devices: their dosing is ours.
 *  - Antagonists year round, a short block (Lattice, "How to structure your training", 2023).
 *    Generic conditioning transfers little to climbing (Hermans et al. 2017), so
 *    it stays short.
 */

export type RoadCategory = "CONTI" | "INTERMITTENT" | "RESI" | "FORCE" | "TECHNIQUE" | "MOBILITY" | "ASSESSMENT";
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
  /** Atlas method of this item when it is not the séance's (antagonists in a finger séance). */
  method?: string;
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
  /** Atlas method of the séance's exercises (an item may name its own): what it counts as in history and charts. */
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
/** Every wall séance ends with aerobic laps: CONTI at every climb. */
const CONTI_FINISH = i("conti-blocks", 1, { seconds: 420, rest: 0, minutes: 8,
  note: L("Pour finir : 7 minutes de longueurs faciles enchaînées, congestion 3 sur 10 au plus.", "To finish: 7 minutes of easy linked laps, pump 3 out of 10 at most.") });
const ROUTE_COOLDOWN: RoadSection = { block: "COOLDOWN", items: [
  i("forearm-stretch", 2, { seconds: 30, rest: 15, minutes: 3 }),
  i("legs-up-breathing", 1, { seconds: 150, rest: 0, minutes: 3 }),
] };
const ANTAGONISTS = (minutes: number) => [
  i("dips", 2, { reps: [6, 6, 8], rest: 90, minutes, method: "strength-conditioning" }),
  i("band-external-rotation-free", 2, { reps: 12, rest: 45, minutes: 3, method: "strength-conditioning" }),
];

export const ROAD_SESSIONS: readonly RoadSession[] = [
  {
    key: "baseline-6a", code: "BASELINE-6A", category: "ASSESSMENT", pickerCategory: "ENDURANCE", method: "easy-volume",
    place: "ROUTE_GYM", load: "MODERATE", fingers: false, rpeMax: 8, range: [75, 90],
    title: L("Évaluation en voie (référence 6a)", "Route assessment (6a reference)"),
    summary: L("Un test de continuité, puis des voies jusqu’à la cotation objectif, chacune notée : congestion, point atteint, cause de l’arrêt.", "A continuity probe, then routes up to the target grade, each noted: pump, point reached, reason for stopping."),
    why: L("Le test de continuité dit si la congestion vient tôt même en facile (la conti limite) ; les voies de référence disent où tu en es sur l’objectif.", "The probe tells whether pump comes early even on easy ground (aerobic capacity limits you); the reference routes tell where you stand on the goal."),
    sections: [
      { block: "WARMUP", items: [CHECK, JOINTS(5), i("warmup-laps", 1, { reps: 4, rest: 150, minutes: 15 })] },
      { block: "MAIN", items: [
        i("conti-probe", 1, { reps: 8, rest: 480, minutes: 22 }),
        i("baseline-laps", 1, { reps: 3, rest: 420, minutes: 30 }),
        i("easy-laps", 1, { reps: 2, rest: 0, minutes: 6,
          note: L("Deux longueurs très faciles pour finir, bras relâchés.", "Two very easy laps to finish, arms loose.") }),
      ] },
      ROUTE_COOLDOWN,
    ],
  },
  {
    key: "voie-conti-01", code: "VOIE-CONTI-01", category: "CONTI", pickerCategory: "ENDURANCE", method: "easy-volume",
    place: "ROUTE_GYM", load: "MODERATE", fingers: false, rpeMax: 5, range: [50, 70],
    title: L("Continuité en voie : blocs de longueurs", "Route continuity: lap-density blocks"),
    summary: L("Des blocs chronométrés de longueurs faciles enchaînées, avec une consigne de pieds, de hanche ou de repos à chaque longueur.", "Timed blocks of easy linked laps, with a foot, hip or rest focus on every lap."),
    why: L("La conti vient en premier : elle retarde la congestion et aide à récupérer entre les passages durs. Elle se construit avec du volume facile et régulier.", "Aerobic capacity comes first: it delays the pump and helps recovery between hard sections. It is built with easy, regular volume."),
    sections: [
      { block: "WARMUP", items: [CHECK, JOINTS(5), i("warmup-laps", 1, { reps: 3, rest: 120, minutes: 10 })] },
      { block: "MAIN", items: [
        i("conti-blocks", [2, 3, 2], { seconds: [720, 720, 1200], rest: [240, 240, 300], minutes: [28, 44, 45] }),
      ] },
      ROUTE_COOLDOWN,
    ],
  },
  {
    // Key kept from the first version (where this content was already its levels 1–2), so past levels carry over.
    key: "voie-resi-01", code: "VOIE-INTER-01", category: "INTERMITTENT", pickerCategory: "ENDURANCE", method: "easy-volume",
    place: "ROUTE_GYM", load: "MODERATE", fingers: true, rpeMax: 6, range: [65, 90],
    title: L("Intervalles aérobies en voie", "Aerobic route intervals"),
    summary: L("Une longueur soutenue, autant de repos au sol, répétée : récupérer vite entre deux passages durs.", "One sustained lap, as long resting on the ground, repeated: recover fast between two hard sections."),
    why: L("Tenir deux tiers de voie puis lâcher, c’est souvent une récupération trop lente : ces intervalles l’entraînent sans aller à l’échec.", "Holding two thirds of a route then letting go is often recovery that is too slow: these intervals train it without going to failure."),
    sections: [
      { block: "WARMUP", items: [CHECK, JOINTS(5), i("warmup-laps", 1, { reps: 3, rest: 120, minutes: 10 })] },
      { block: "MAIN", items: [
        i("interval-laps", [2, 3, 3], { reps: 4, rest: 240, minutes: [36, 56, 50] }),
        CONTI_FINISH,
      ] },
      ROUTE_COOLDOWN,
    ],
  },
  {
    key: "voie-resi-02", code: "VOIE-RESI-02", category: "RESI", pickerCategory: "ENDURANCE", method: "four-by-four",
    place: "ROUTE_GYM", load: "HARD", fingers: true, rpeMax: 8, range: [70, 90],
    title: L("Résistance en voie : longueurs liées", "Route power endurance: linked laps"),
    summary: L("Deux ou trois longueurs d’affilée sur une voie soutenue : plus long que l’objectif, pour tenir quand les avant-bras sont pleins.", "Two or three laps in a row on a sustained route: longer than the goal, to keep going when the forearms are full."),
    why: L("Sur la base aérobie, la résistance apprend à finir la voie congestionné ; elle progresse vite, en quelques semaines.", "On top of the aerobic base, power endurance teaches you to finish the route pumped; it improves fast, within a few weeks."),
    sections: [
      { block: "WARMUP", items: [CHECK, JOINTS(5), i("warmup-laps", 1, { reps: 5, rest: 150, minutes: 18 })] },
      { block: "MAIN", items: [
        i("double-laps", [3, 4, 3], { reps: [2, 2, 3], rest: [540, 540, 600], minutes: [33, 47, 43] }),
        CONTI_FINISH,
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
      ROUTE_COOLDOWN,
    ],
  },
  {
    key: "voie-projet-6a", code: "VOIE-PROJET-6A", category: "RESI", pickerCategory: "ENDURANCE", method: "four-by-four",
    place: "ROUTE_GYM", load: "HARD", fingers: true, rpeMax: 8, range: [70, 90],
    title: L("Travail de l’objectif 6a", "Working the 6a goal"),
    summary: L("Peu d’essais, de qualité, sur des voies proches de la cotation visée, avec de vrais repos, puis des longueurs faciles.", "A few quality attempts on routes near the target grade, with real rests, then easy laps."),
    why: L("Se rapprocher de la cotation objectif et repérer précisément la section qui limite.", "Get closer to the target grade and find exactly which section limits you."),
    sections: [
      { block: "WARMUP", items: [CHECK, JOINTS(), i("warmup-laps", 1, { reps: [5, 6, 6], rest: 150, minutes: [18, 20, 20] })] },
      { block: "MAIN", items: [i("project-attempts", 1, { reps: [3, 3, 4], rest: 540, minutes: [32, 32, 40] }), CONTI_FINISH] },
      ROUTE_COOLDOWN,
    ],
  },
  {
    key: "conti-doigts-01", code: "CONTI-DOIGTS-01", category: "CONTI", pickerCategory: "FINGERS", method: "repeaters",
    place: "HOME", load: "MODERATE", fingers: false, rpeMax: 5, range: [28, 45],
    title: L("Continuité des avant-bras au no-hang", "Forearm aerobic work on the no-hang"),
    summary: L("Des blocs de plusieurs minutes de 7 s / 3 s à charge légère, une main puis l’autre : la conti des avant-bras sans mur.", "Blocks of several minutes of 7 s / 3 s at a light load, one hand then the other: forearm aerobic work without a wall."),
    why: L("Avec une seule séance de grimpe par semaine, c’est ici que les avant-bras font leur volume aérobie ; elle remplace la deuxième séance de grimpe.", "With one climbing séance a week, this is where the forearms get their aerobic volume; it stands in for the second climbing séance."),
    sections: [
      { block: "WARMUP", items: [i("finger-warmup", 1, { seconds: 300, rest: 0, minutes: 6 })] },
      { block: "MAIN", items: [
        i("nohang-aerobic", [3, 4, 3], { reps: [24, 24, 36], seconds: 7, rest: 0, minutes: [24, 32, 36] }),
      ] },
    ],
  },
  {
    key: "force-01", code: "FORCE-01", category: "FORCE", pickerCategory: "STRENGTH", method: "max-hangs",
    place: "HOME", load: "HARD", fingers: true, rpeMax: 8, range: [30, 42],
    title: L("Force des doigts (entretien)", "Finger strength (maintenance)"),
    summary: L("No-hang lourd 10 s sur 20 mm, une main puis l’autre, puis tractions et antagonistes courts.", "Heavy 10 s no-hangs on 20 mm, one hand then the other, then short pull-ups and antagonists."),
    why: L("Plus tes doigts sont forts, moins chaque prise coûte : la congestion arrive plus tard. Une séance courte par semaine suffit à l’entretenir.", "The stronger your fingers, the less each hold costs: pump comes later. One short séance a week is enough to maintain it."),
    sections: [
      { block: "WARMUP", items: [
        i("finger-warmup", 1, { seconds: 360, rest: 0, minutes: 7 }),
        i("nohang-short", 1, { seconds: 10, rest: 60, minutes: 4,
          note: L("Montée en charge : 3 tirages à environ 40, 60 puis 80 % de ton MAX10, par main.", "Ramp-up: 3 lifts at about 40, 60 then 80% of your MAX10, per hand.") }),
      ] },
      { block: "MAIN", items: [
        i("nohang-short", [3, 4, 5], { seconds: 10, rest: 150, minutes: [8, 11, 13] }),
        i("pull-up", 2, { reps: [4, 5, 5], rest: 150, minutes: 5, method: "strength-conditioning" }),
        ...ANTAGONISTS(4),
      ] },
      { block: "COOLDOWN", items: [i("forearm-stretch", 2, { seconds: 30, rest: 15, minutes: 3 })] },
    ],
  },
  {
    key: "resi-02", code: "RESI-02", category: "INTERMITTENT", pickerCategory: "FINGERS", method: "repeaters",
    place: "HOME", load: "HARD", fingers: true, rpeMax: 8, range: [30, 45],
    title: L("Endurance intermittente des doigts", "Intermittent finger endurance"),
    summary: L("No-hang intermittent 7 s / 3 s sur 20 mm à charge moyenne, une main puis l’autre, puis antagonistes courts.", "Intermittent 7 s / 3 s no-hangs on 20 mm at a moderate load, one hand then the other, then short antagonists."),
    why: L("Tenir des prises dures les unes après les autres avec de courts relâchements, comme sur une voie longue.", "Hold hard holds one after the other with short releases, as on a long route."),
    sections: [
      { block: "WARMUP", items: [
        i("finger-warmup", 1, { seconds: 420, rest: 0, minutes: 8 }),
        i("nohang-short", 1, { seconds: 10, rest: 60, minutes: 3,
          note: L("Série d’approche, charge légère : préparer, pas fatiguer.", "Approach set, light load: prepare, not tire.") }),
      ] },
      { block: "MAIN", items: [
        i("nohang-repeaters", [3, 4, 5], { reps: 6, seconds: 7, rest: 180, minutes: [10, 13, 16] }),
        ...ANTAGONISTS(5),
      ] },
      { block: "COOLDOWN", items: [i("forearm-stretch", 2, { seconds: 30, rest: 15, minutes: 3 })] },
    ],
  },
  {
    key: "mobilite-03", code: "MOBILITÉ-03", category: "MOBILITY", pickerCategory: "MOBILITY", method: "mobility",
    place: "HOME", load: "LIGHT", fingers: false, rpeMax: 6, range: [15, 22],
    title: L("Mobilité des hanches pour la voie", "Hip mobility for routes"),
    summary: L("Six exercices de hanche, de pied haut et de cheville, chacun relié à un geste de voie : un complément court.", "Six hip, high-foot and ankle exercises, each tied to a route movement: a short add-on."),
    why: L("Une hanche qui tourne et un pied qui monte, c’est plus de poids sur les jambes et moins sur les bras.", "A hip that turns and a foot that goes high put more weight on the legs and less on the arms."),
    sections: [
      { block: "WARMUP", items: [i("quadruped-hip-circles", 1, { reps: 6, rest: 0, minutes: 2 })] },
      { block: "MAIN", items: [
        i("ninety-ninety-lift", 2, { reps: 6, rest: 30, minutes: 3,
          note: L("Pour la voie : tourner le genou vers le mur et poser le pied de côté.", "For routes: turn the knee into the wall and place the foot sideways.") }),
        i("high-knee-hold", [2, 3, 3], { reps: 5, rest: 30, minutes: [3, 4, 4],
          note: L("Pour la voie : monter le pied sans s’aider des mains.", "For routes: lift the foot without help from the hands.") }),
        i("wall-high-step", [2, 3, 3], { reps: 6, rest: 30, minutes: [3, 4, 4],
          note: L("Pour la voie : pied haut, puis pousser dessus.", "For routes: high foot, then push on it.") }),
        i("rock-over-lunge", 2, { reps: 6, rest: 30, minutes: 3,
          note: L("Pour la voie : transférer tout le poids sur le pied avant de lever la main.", "For routes: shift all your weight onto the foot before moving the hand.") }),
        i("knee-to-wall", 2, { reps: 10, rest: 20, minutes: 2,
          note: L("Pour la voie : talon bas sur les adhérences.", "For routes: heel down on smears.") }),
        i("butterfly", 2, { seconds: 30, rest: 20, minutes: 2,
          note: L("Pour la voie : écarter les genoux pour rapprocher le bassin du mur.", "For routes: open the knees to bring the hips close to the wall.") }),
      ] },
    ],
  },
];

export const ROAD_SESSION_BY_KEY: ReadonlyMap<string, RoadSession> = new Map(ROAD_SESSIONS.map((s) => [s.key, s]));
