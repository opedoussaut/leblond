import type { Localized } from "../catalogue";
import type { Modality } from "../session-templates";
import type { IllustrationId } from "../illustrations";
import type { HomeEquipment } from "./equipment";

/**
 * Exercises of the Road to 6A séances that LEBLOND did not have yet: route laps
 * on auto-belays, movement-economy drills, no-hang finger work and home strength
 * with a bar, dip bars, kettlebells and a pulley. Everything else (warm-up,
 * mobility, core, shoulders, stretches) is reused from Away Training
 * (lib/training/away/exercises.ts), never copied.
 *
 * Generic content only: loads are described relative to the climber ("a load you
 * could hold about twice as long"), never as one person's numbers.
 *
 * Auto-belay séances: complete laps only (climb to the top, let the device lower
 * you, unclip). Never traverse into another lane, never downclimb to make a bout
 * longer, never rest hanging on the device. The gym's own briefing always wins.
 */

export type RoadExercise = {
  id: string;
  name: Localized;
  modality: Modality;
  /** Reps (or laps) counted per hand (left then right): the set logger asks which hand. */
  perHand?: boolean;
  summary: Localized;
  steps: readonly Localized[];
  /** How to do it well: the default intensity line. */
  cue: Localized;
  safety?: Localized;
  /** Equipment it needs (none = bodyweight, or the gym for wall exercises). */
  equipment: readonly HomeEquipment[];
  /** Exercise used instead when the equipment is missing (an id of this file or of Away Training). */
  fallback?: string;
  /** What to do without the equipment when there is no fallback exercise. */
  without?: Localized;
  /** Planned edge in mm (no-hangs): the set logger pre-fills it. */
  edgeMm?: number;
  /** Done at the climbing gym, on auto-belays. */
  wall?: boolean;
  /** One of LEBLOND's exercise pictures. */
  illustration?: IllustrationId;
};

const L = (fr: string, en: string): Localized => ({ fr, en });

export const AUTOBELAY_SAFE = L(
  "Suis les consignes de la salle. Vérifie ton attache avant chaque longueur, laisse l’enrouleur te redescendre, ne traverse jamais vers un autre couloir et ne te repose pas suspendu au système.",
  "Follow the gym’s rules. Check your clip before every lap, let the auto-belay lower you, never traverse into another lane and never rest hanging on the device.",
);
export const FINGER_SAFE = L(
  "Douleur localisée dans un doigt, perte de force qui persiste, engourdissement ou fourmillements : arrête l’exercice. Si ça ne passe pas, fais-toi examiner.",
  "Localised finger pain, strength loss that persists, numbness or tingling: stop the exercise. If it does not settle, get it checked.",
);
const QUALITY_STOP = L(
  "Arrête la série dès que le mouvement se dégrade (pieds qui ripent, bras tendus impossibles) : la qualité compte plus que le volume.",
  "Stop the set as soon as movement quality drops (feet skating, no straight arms left): quality matters more than volume.",
);
const SHOULDER_SAFE = L(
  "Épaules basses et engagées, amplitude sans douleur. Une douleur vive à l’épaule ou au coude : arrête.",
  "Shoulders down and engaged, pain-free range. Sharp shoulder or elbow pain: stop.",
);

export const ROAD_EXERCISES: readonly RoadExercise[] = [
  /* ── At the wall (auto-belays) ───────────────────────────────────────── */
  {
    id: "autobelay-check", modality: "FREE", equipment: [], wall: true,
    name: L("Avant de grimper : enrouleurs", "Before climbing: auto-belays"),
    summary: L("Les règles de la salle et la vérification de l’attache, avant la première longueur.", "The gym’s rules and the clip check, before the first lap."),
    steps: [
      L("Revois les consignes de sécurité de la salle si besoin (vidéo ou briefing).", "Go over the gym’s safety rules if needed (video or briefing)."),
      L("Avant chaque longueur : mousqueton fermé et verrouillé sur le pontet, sangle libre.", "Before every lap: carabiner closed and locked on the belay loop, strap free."),
      L("Zone sous le couloir dégagée, personne dans ta ligne.", "Area under the lane clear, nobody in your line."),
      L("En haut, lâche et laisse-toi redescendre ; décroche-toi au sol.", "At the top, let go and be lowered; unclip on the ground."),
    ],
    cue: L("Une longueur = du sol au sommet de ton couloir, sans traversée.", "One lap = ground to the top of your lane, no traversing."),
    safety: AUTOBELAY_SAFE,
  },
  {
    id: "warmup-laps", modality: "ROUTES", equipment: [], wall: true,
    name: L("Longueurs d’échauffement", "Warm-up laps"),
    summary: L("Des voies très faciles puis un peu moins, pour monter en température sans « bouteille ».", "Very easy routes, then slightly harder, to warm up without getting pumped."),
    steps: [
      L("Commence 4 à 5 niveaux sous ton max, en grimpant lentement.", "Start 4–5 grades below your max, climbing slowly."),
      L("Monte d’un niveau toutes les une ou deux longueurs.", "Go up one grade every one or two laps."),
      L("Repose-toi 2 à 3 minutes au sol entre les longueurs, secoue les bras.", "Rest 2–3 minutes on the ground between laps, shake out."),
    ],
    cue: L("Effort 2 à 3 sur 10, congestion presque nulle.", "Effort 2–3 out of 10, almost no pump."),
    safety: AUTOBELAY_SAFE,
  },
  {
    id: "easy-laps", modality: "ROUTES", equipment: [], wall: true,
    name: L("Longueurs faciles enchaînées (conti)", "Easy laps back to back (aerobic)"),
    summary: L("Grimper longtemps sans s’asphyxier : la base d’endurance qui manque en fin de voie.", "Climb for a long time without flaming out: the aerobic base that runs out late on a route."),
    steps: [
      L("Choisis des voies 3 à 4 niveaux sous ton max, que tu enchaînes sans hésiter.", "Pick routes 3–4 grades below your max that you climb without hesitating."),
      L("Enchaîne les longueurs du bloc l’une après l’autre : redescente, tu te raccroches tout de suite, c’est ta seule pause.", "Climb the laps of a bout one after the other: lowered, clip back in at once, the lower is your only rest."),
      L("Relâche les mains à chaque bonne prise, souffle, pieds précis.", "Relax your hands on every good hold, breathe out, precise feet."),
    ],
    cue: L("Effort 2 à 3 sur 10 ; congestion 3 sur 10 au plus. La dernière longueur doit ressembler à la première.", "Effort 2–3 out of 10; pump 3 out of 10 at most. The last lap should feel like the first."),
    safety: AUTOBELAY_SAFE,
  },
  {
    id: "interval-laps", modality: "INTERVALS", equipment: [], wall: true,
    name: L("Intervalles : une longueur, une pause (rési courte)", "Intervals: one lap on, one rest (short power endurance)"),
    summary: L("Une longueur soutenue, puis 1 à 2 minutes au sol, répétées : la tolérance à la congestion qui monte.", "One sustained lap, then 1–2 minutes on the ground, repeated: tolerance to building pump."),
    steps: [
      L("Choisis une voie 2 niveaux sous ton max, la même ou deux voies proches.", "Pick a route 2 grades below your max, the same one or two similar ones."),
      L("Grimpe la longueur à un rythme régulier, sans t’arrêter longtemps.", "Climb the lap at a steady pace, without long stops."),
      L("Au sol : 1 à 2 minutes de pause, bras relâchés, puis la suivante.", "On the ground: 1–2 minutes of rest, arms loose, then the next one."),
      L("Note ta congestion à la fin de chaque longueur.", "Note your pump at the end of each lap."),
    ],
    cue: L("Effort 4 sur 10 au début ; congestion qui monte mais jamais proche de l’échec.", "Effort 4 out of 10 at the start; pump that builds but never close to failure."),
    safety: QUALITY_STOP,
  },
  {
    id: "double-laps", modality: "ROUTES", equipment: [], wall: true,
    name: L("Doubles longueurs (rési longue)", "Double laps (long power endurance)"),
    summary: L("Une voie soutenue, redescente, et tout de suite une deuxième fois : la fin de voie, à l’entraînement.", "A sustained route, lowered, then straight back up again: the end of a route, in training."),
    steps: [
      L("Choisis une voie connue proche de ton niveau à vue, ou juste en dessous.", "Pick a route you know near your onsight level, or just below."),
      L("Grimpe-la, laisse-toi redescendre, raccroche-toi et repars aussitôt.", "Climb it, be lowered, clip back in and go again at once."),
      L("Repos complet de 10 minutes au moins entre deux doubles longueurs.", "Rest fully for at least 10 minutes between double laps."),
    ],
    cue: L("Effort 7 sur 10 ; la deuxième longueur peut ne pas sortir, la technique doit rester propre.", "Effort 7 out of 10; the second lap may not go, technique must stay clean."),
    safety: QUALITY_STOP,
  },
  {
    id: "project-attempts", modality: "ROUTES", equipment: [], wall: true,
    name: L("Essais sur les voies objectif", "Attempts on goal routes"),
    summary: L("Peu d’essais, de bonne qualité, sur des voies proches de la cotation visée.", "A few quality attempts on routes near the target grade."),
    steps: [
      L("Choisis une ou deux voies proches de ta cotation objectif, au profil de ta salle principale.", "Pick one or two routes near your target grade, with the profile of your main gym."),
      L("Avant l’essai, lis la voie depuis le sol : repos possibles, passages durs.", "Before the attempt, read the route from the ground: rests, hard sections."),
      L("Après l’essai, note jusqu’où tu es allé, ta congestion et ce qui t’a arrêté.", "After the attempt, note how far you got, your pump and what stopped you."),
      L("Repos complet de 8 à 10 minutes entre deux essais.", "Rest fully for 8–10 minutes between attempts."),
    ],
    cue: L("Effort maximal mais contrôlé ; arrête avant que les essais deviennent brouillons.", "Maximal but controlled effort; stop before attempts get sloppy."),
    safety: QUALITY_STOP,
  },
  {
    id: "baseline-laps", modality: "ROUTES", equipment: [], wall: true,
    name: L("Longueurs de référence", "Reference laps"),
    summary: L("Des voies de plus en plus dures jusqu’à la cotation objectif, chacune notée en détail.", "Routes of rising difficulty up to the target grade, each noted in detail."),
    steps: [
      L("Après l’échauffement, grimpe une voie 2 niveaux sous l’objectif, puis 1 niveau, puis la cotation objectif.", "After the warm-up, climb a route 2 grades below the goal, then 1 grade, then the target grade."),
      L("Pour chaque voie : cotation, réussite ou point atteint, congestion de 0 à 10, cause de l’arrêt, douleur éventuelle.", "For each route: grade, success or point reached, pump from 0 to 10, reason for stopping, any pain."),
      L("Repos complet de 6 à 8 minutes entre deux voies.", "Rest fully for 6–8 minutes between routes."),
    ],
    cue: L("Une observation, pas un test maximal : arrête sur douleur ou si la technique s’effondre.", "An observation, not a max test: stop on pain or if technique falls apart."),
    safety: AUTOBELAY_SAFE,
  },
  {
    id: "silent-feet", modality: "ROUTES", equipment: [], wall: true,
    name: L("Pieds silencieux", "Silent feet"),
    summary: L("Poser chaque pied précisément, sans bruit, et le laisser en place.", "Place each foot precisely, silently, and leave it there."),
    steps: [
      L("Sur une voie facile, regarde la prise de pied jusqu’à ce que le pied soit posé.", "On an easy route, watch the foothold until your foot is on it."),
      L("Aucun bruit, aucun réajustement : si ça claque, recommence le mouvement.", "No noise, no readjusting: if it slaps, redo the move."),
    ],
    cue: L("Effort 2 sur 10 ; toute l’attention sur les pieds.", "Effort 2 out of 10; all attention on the feet."),
  },
  {
    id: "straight-arms", modality: "ROUTES", equipment: [], wall: true,
    name: L("Bras tendus, le bassin qui travaille", "Straight arms, hips doing the work"),
    summary: L("Grimper bras tendus quand c’est possible, en poussant sur les jambes et en tournant le bassin.", "Climb with straight arms whenever possible, pushing with the legs and turning the hips."),
    steps: [
      L("Entre deux prises, laisse les bras tendus et monte en poussant sur les pieds.", "Between holds, keep your arms straight and rise by pushing on your feet."),
      L("Tourne la hanche vers le mur côté main qui va chercher la prise.", "Turn the hip into the wall on the side of the reaching hand."),
      L("Transfère le poids d’un pied sur l’autre avant de bouger la main.", "Shift your weight from one foot to the other before moving the hand."),
    ],
    cue: L("Effort 2 à 3 sur 10 ; amplitude de hanche confortable, jamais forcée.", "Effort 2–3 out of 10; comfortable hip range, never forced."),
  },
  {
    id: "rest-shake", modality: "ROUTES", equipment: [], wall: true,
    name: L("Repos sur le mur et respiration", "Resting on the wall and breathing"),
    summary: L("Trouver les positions de repos, secouer une main puis l’autre, souffler.", "Find the resting positions, shake one hand then the other, breathe out."),
    steps: [
      L("Repère depuis le sol 2 ou 3 endroits où te reposer (bonne prise, pieds solides).", "From the ground, spot 2 or 3 places to rest (good hold, solid feet)."),
      L("Arrivé au repos : bras tendu, secoue l’autre main en dessous du cœur, 3 longues expirations, puis change.", "At the rest: straight arm, shake the other hand below heart level, 3 long breaths out, then switch."),
      L("Repars quand la congestion a baissé, pas quand tu y penses.", "Go on when the pump has dropped, not when you think of it."),
    ],
    cue: L("Relâche la prise au minimum qui tient ; expire longuement.", "Grip the hold as lightly as holds you; breathe out slowly."),
  },
  {
    id: "same-route-compare", modality: "ROUTES", equipment: [], wall: true,
    name: L("Même voie, deux fois", "Same route, twice"),
    summary: L("Grimper deux fois une même voie : la deuxième avec moins d’effort.", "Climb the same route twice: the second time with less effort."),
    steps: [
      L("Première longueur normale ; note l’effort ressenti de 0 à 10.", "First lap as usual; note the effort from 0 to 10."),
      L("Après 5 minutes, refais-la en cherchant moins de mouvements parasites, plus de bras tendus, plus de repos.", "After 5 minutes, climb it again with fewer wasted moves, more straight arms, more rests."),
      L("Compare les deux notes d’effort.", "Compare the two effort scores."),
    ],
    cue: L("Effort 3 sur 10 ; le but est d’économiser, pas d’aller vite.", "Effort 3 out of 10; the aim is to save energy, not to be fast."),
  },

  /* ── Home: fingers ───────────────────────────────────────────────────── */
  {
    id: "finger-warmup", illustration: "forearm-stretch", modality: "TIME", equipment: [],
    name: L("Échauffement des doigts et des poignets", "Finger and wrist warm-up"),
    summary: L("Préparer progressivement doigts et avant-bras avant toute charge.", "Prepare fingers and forearms gradually before any load."),
    steps: [
      L("Cercles de poignets, puis poings fermés / doigts écartés, 20 fois.", "Wrist circles, then fists / fingers spread, 20 times."),
      L("Étirements doux des fléchisseurs et des extenseurs.", "Gentle flexor and extensor stretches."),
      L("Quelques tirages très légers, en augmentant peu à peu.", "A few very light pulls, increasing little by little."),
    ],
    cue: L("Aucune douleur ; les doigts doivent être chauds avant la première série.", "No pain; fingers should be warm before the first set."),
    safety: FINGER_SAFE,
  },
  {
    id: "nohang-short", illustration: "no-hang-pin", modality: "HOLD", perHand: true, equipment: ["NO_HANG", "EDGE_20"], edgeMm: 20,
    name: L("No-hang sur réglette de 20 mm", "No-hang on a 20 mm edge"),
    summary: L("Tirer une charge depuis le sol sur une réglette, en semi-arquée, quelques secondes par main.", "Lift a load from the floor on an edge, half crimp, a few seconds per hand."),
    steps: [
      L("Charge posée au sol, réglette de 20 mm, préhension semi-arquée (pas d’arqué complet).", "Load on the floor, 20 mm edge, half crimp (no full crimp)."),
      L("Monte la charge en 2 ou 3 séries d’approche avant la charge de travail.", "Build up the load over 2 or 3 warm-up sets before the working load."),
      L("Décolle la charge sans à-coup et tiens ; repose-la doucement.", "Lift the load smoothly and hold; set it down gently."),
    ],
    cue: L("Une charge que tu tiendrais environ deux fois plus longtemps ; effort 6 sur 10.", "A load you could hold about twice as long; effort 6 out of 10."),
    safety: FINGER_SAFE, without: L("Sans no-hang ni réglette : saute cet exercice et garde le reste.", "Without a no-hang device or edge: skip this exercise and keep the rest."),
  },
  {
    id: "nohang-repeaters", illustration: "no-hang-pin", modality: "HOLD", perHand: true, equipment: ["NO_HANG", "EDGE_20"], edgeMm: 20,
    name: L("No-hang intermittent 7 s / 3 s", "Intermittent no-hang 7 s / 3 s"),
    summary: L("Contractions répétées des fléchisseurs : 7 secondes de tirage, 3 secondes de relâche.", "Repeated flexor contractions: 7 seconds pulling, 3 seconds release."),
    steps: [
      L("Charge légère, réglette de 20 mm, semi-arquée.", "Light load, 20 mm edge, half crimp."),
      L("Une série = 6 répétitions de 7 s de tirage et 3 s de relâche, puis l’autre main.", "One set = 6 reps of 7 s pulling and 3 s release, then the other hand."),
      L("Note la charge et l’effort ressenti ; la même charge doit rester propre jusqu’au bout.", "Note the load and the effort; the same load must stay clean to the end."),
    ],
    cue: L("Effort 5 à 6 sur 10 à la dernière répétition ; jamais jusqu’à l’échec.", "Effort 5–6 out of 10 on the last rep; never to failure."),
    safety: FINGER_SAFE, without: L("Sans no-hang ni réglette : saute cet exercice et garde le reste.", "Without a no-hang device or edge: skip this exercise and keep the rest."),
  },

  /* ── Home: pulling and pushing ───────────────────────────────────────── */
  {
    id: "pull-up", illustration: "easy-pull-up", modality: "REPS", equipment: ["PULL_UP_BAR"], fallback: "band-overhead-pulldown",
    name: L("Tractions contrôlées", "Controlled pull-ups"),
    summary: L("Tractions lentes, épaules engagées, descente contrôlée.", "Slow pull-ups, shoulders engaged, controlled descent."),
    steps: [
      L("Pars bras tendus, épaules basses (pas suspendu « dans les épaules »).", "Start with straight arms, shoulders down (not hanging in the shoulders)."),
      L("Monte jusqu’au menton à la barre, descends en 3 secondes.", "Pull until your chin is at the bar, lower in 3 seconds."),
      L("Trop dur : un élastique sous les pieds ou les genoux pour t’aider.", "Too hard: a band under your feet or knees to assist."),
    ],
    cue: L("Garde 2 répétitions en réserve à chaque série.", "Keep 2 reps in reserve every set."),
    safety: SHOULDER_SAFE,
  },
  {
    id: "scap-pull-up", illustration: "passive-hang-feet", modality: "REPS", equipment: ["PULL_UP_BAR"], fallback: "prone-ytw",
    name: L("Tractions scapulaires", "Scapular pull-ups"),
    summary: L("Suspendu bras tendus, monter et descendre seulement avec les omoplates.", "Hanging with straight arms, move only the shoulder blades up and down."),
    steps: [
      L("Suspends-toi bras tendus, pieds au sol si besoin pour alléger.", "Hang with straight arms, feet on the floor if needed to lighten."),
      L("Abaisse les épaules (tu montes de quelques centimètres), tiens 2 s, relâche lentement.", "Pull the shoulders down (you rise a few centimetres), hold 2 s, release slowly."),
    ],
    cue: L("Bras toujours tendus ; mouvement court et contrôlé.", "Arms always straight; short, controlled movement."),
    safety: SHOULDER_SAFE,
  },
  {
    id: "pulley-row", modality: "REPS", equipment: ["PULLEY"], fallback: "band-seated-row",
    name: L("Tirage horizontal à la poulie", "Pulley row"),
    summary: L("Tirer vers le bas du ventre, omoplates serrées, sans tricher avec le dos.", "Pull to the lower belly, shoulder blades squeezed, no cheating with the back."),
    steps: [
      L("Buste droit, genoux légèrement fléchis.", "Upright torso, knees slightly bent."),
      L("Tire coudes près du corps, serre les omoplates 1 s, reviens en 2 s.", "Pull with elbows close to the body, squeeze the shoulder blades 1 s, return in 2 s."),
    ],
    cue: L("Charge modérée ; 2 répétitions en réserve.", "Moderate load; 2 reps in reserve."),
    safety: SHOULDER_SAFE,
  },
  {
    id: "kb-row", modality: "REPS", equipment: ["KETTLEBELL"], fallback: "band-one-arm-row",
    name: L("Rowing unilatéral au kettlebell", "One-arm kettlebell row"),
    summary: L("Tirage d’un bras, appui sur l’autre main, dos plat.", "One-arm row, the other hand braced, flat back."),
    steps: [
      L("Main libre et genou en appui sur un support stable, dos plat.", "Free hand and knee braced on a stable support, flat back."),
      L("Tire le kettlebell vers la hanche, descends lentement ; puis l’autre côté.", "Row the kettlebell to the hip, lower slowly; then the other side."),
    ],
    cue: L("Le plus lourd que tu tiens proprement, 2 répétitions en réserve.", "The heaviest you can move cleanly, 2 reps in reserve."),
    safety: SHOULDER_SAFE,
  },
  {
    id: "dips", illustration: "parallel-bar-dips", modality: "REPS", equipment: ["DIP_BARS"], fallback: "push-up",
    name: L("Dips aux barres (amplitude contrôlée)", "Bar dips (controlled range)"),
    summary: L("Pousser vers le haut, descente partielle : le travail antagoniste des épaules et des triceps.", "Press up, partial descent: antagonist work for shoulders and triceps."),
    steps: [
      L("Bras tendus, épaules basses, buste légèrement penché.", "Straight arms, shoulders down, torso slightly forward."),
      L("Descends jusqu’à environ 90° aux coudes, pas plus bas, puis remonte.", "Lower to about 90° at the elbows, no lower, then press up."),
      L("Trop dur : pieds au sol devant toi pour alléger.", "Too hard: feet on the floor in front of you to lighten."),
    ],
    cue: L("5 à 8 répétitions propres ; aucune douleur à l’avant de l’épaule.", "5–8 clean reps; no pain at the front of the shoulder."),
    safety: SHOULDER_SAFE,
  },
  {
    id: "kb-press", modality: "REPS", equipment: ["KETTLEBELL"], fallback: "pike-push-up",
    name: L("Développé d’un bras au kettlebell", "One-arm kettlebell press"),
    summary: L("Pousser au-dessus de la tête, gainé, un bras puis l’autre.", "Press overhead, braced, one arm then the other."),
    steps: [
      L("Debout, fessiers et abdos serrés, kettlebell à l’épaule.", "Standing, glutes and abs tight, kettlebell at the shoulder."),
      L("Pousse vers le plafond sans cambrer, redescends lentement.", "Press to the ceiling without arching, lower slowly."),
    ],
    cue: L("Charge légère à modérée ; 2 répétitions en réserve.", "Light to moderate load; 2 reps in reserve."),
    safety: SHOULDER_SAFE,
  },
  {
    id: "kb-goblet-squat", modality: "REPS", equipment: ["KETTLEBELL"], fallback: "band-squat",
    name: L("Squat gobelet", "Goblet squat"),
    summary: L("Squat tenu devant la poitrine, à la profondeur confortable.", "Squat holding the bell at the chest, to a comfortable depth."),
    steps: [
      L("Pieds largeur d’épaules, kettlebell contre la poitrine.", "Feet shoulder-width, kettlebell against the chest."),
      L("Descends aussi bas que tes hanches le permettent sans douleur, remonte.", "Go as low as your hips allow without pain, stand up."),
    ],
    cue: L("Amplitude confortable, jamais forcée ; dos neutre.", "Comfortable range, never forced; neutral back."),
  },
];

export const ROAD_EXERCISE_BY_ID: ReadonlyMap<string, RoadExercise> = new Map(ROAD_EXERCISES.map((e) => [e.id, e]));
