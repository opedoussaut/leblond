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
    id: "conti-blocks", modality: "TIME", equipment: [], wall: true,
    name: L("Blocs de longueurs enchaînées (conti)", "Lap-density blocks (aerobic)"),
    summary: L("Pendant tout le bloc, une longueur facile après l’autre : la redescente est la seule pause. La base qui fait tenir jusqu’en haut.", "For the whole block, one easy lap after another: the lower is the only rest. The base that lasts to the top."),
    steps: [
      L("Voies 3 à 4 niveaux sous l’objectif (5a à 5b pour un 6a). Si la salle est pleine, alterne 2 ou 3 couloirs de même niveau.", "Routes 3–4 grades below the goal (5a–5b for a 6a). When the gym is busy, rotate 2 or 3 lanes of the same grade."),
      L("Lance le chrono du bloc ; dès que tu es redescendu et raccroché, repars.", "Start the block timer; as soon as you are lowered and clipped in again, go again."),
      L("Une consigne par longueur, à tour de rôle : pieds silencieux ; bras tendus, hanche tournée vers le mur ; un repos secoué prévu (3 longues expirations par main, bras sous le cœur).", "One focus per lap, in turn: silent feet; straight arms, hip turned into the wall; one planned shake-out (3 slow breaths per hand, arm below heart level)."),
      L("Note en fin de bloc le nombre de longueurs et ta congestion de 0 à 10.", "At the end of the block, note the laps and your pump from 0 to 10."),
    ],
    cue: L("Congestion 4 sur 10 au plus en fin de bloc ; au-dessus, baisse d’un demi-niveau pour la suite.", "Pump at most 4 out of 10 at the end of a block; above that, drop half a grade for the rest of it."),
    safety: AUTOBELAY_SAFE,
  },
  {
    id: "conti-probe", modality: "ROUTES", equipment: [], wall: true,
    name: L("Test de continuité", "Continuity probe"),
    summary: L("Des longueurs enchaînées sur une même voie facile jusqu’à une congestion de 6 sur 10 : ce que tes avant-bras tiennent en aérobie.", "Laps linked on one easy route until pump reaches 6 out of 10: what your forearms sustain aerobically."),
    steps: [
      L("Une voie 3 niveaux sous l’objectif (5b pour un 6a), la même à chaque bilan si elle est encore là.", "One route 3 grades below the goal (5b for a 6a), the same one at each assessment if it is still up."),
      L("Enchaîne les longueurs, la redescente comme seule pause.", "Link laps, with the lower as the only rest."),
      L("Après chaque longueur, note ta congestion. Arrête à 6 sur 10, à 8 longueurs ou à 20 minutes.", "After each lap, note your pump. Stop at 6 out of 10, at 8 laps or at 20 minutes."),
      L("Note le nombre de longueurs : c’est le chiffre à comparer d’un bilan à l’autre.", "Note the number of laps: that is the figure to compare between assessments."),
    ],
    cue: L("Rythme régulier et facile ; ce n’est pas un test à l’échec.", "Steady, easy pace; this is not a test to failure."),
    safety: AUTOBELAY_SAFE,
  },
  {
    id: "interval-laps", modality: "INTERVALS", equipment: [], wall: true,
    name: L("Intervalles aérobies : une longueur, autant de repos", "Aerobic intervals: one lap on, as long off"),
    summary: L("Une longueur soutenue, puis au sol aussi longtemps qu’elle a duré : récupérer vite entre deux passages durs.", "One sustained lap, then on the ground for as long as it took: recover fast between two hard sections."),
    steps: [
      L("Voies 2 à 3 niveaux sous l’objectif (5b à 5c pour un 6a), la même ou deux voies proches.", "Routes 2–3 grades below the goal (5b–5c for a 6a), the same one or two similar ones."),
      L("Grimpe la longueur à rythme régulier ; au sol, repose-toi le temps qu’a duré la longueur (au niveau 3, les trois quarts), en secouant les bras.", "Climb the lap at a steady pace; on the ground, rest as long as the lap took (three quarters of it at level 3), shaking out."),
      L("Une série = le nombre de longueurs prévu ; une chute ou une congestion au-dessus de 7 sur 10 termine la série.", "A set = the planned number of laps; a fall or pump above 7 out of 10 ends the set."),
      L("Note les longueurs propres et ta congestion à la dernière.", "Note the clean laps and your pump on the last one."),
    ],
    cue: L("Congestion 5 à 6 sur 10 à la dernière longueur de la série ; jamais jusqu’à l’échec.", "Pump 5–6 out of 10 on the last lap of a set; never to failure."),
    safety: QUALITY_STOP,
  },
  {
    id: "double-laps", modality: "ROUTES", equipment: [], wall: true,
    name: L("Longueurs liées (rési)", "Linked laps (power endurance)"),
    summary: L("Deux ou trois longueurs d’affilée sur une voie soutenue : une voie plus longue que ton objectif, pour tenir quand les avant-bras sont pleins.", "Two or three laps in a row on a sustained route: a route longer than your goal, to keep going when the forearms are full."),
    steps: [
      L("Voie 1 à 2 niveaux sous l’objectif (5c à 5c+ pour un 6a), que tu grimpes proprement.", "A route 1–2 grades below the goal (5c–5c+ for a 6a) that you climb cleanly."),
      L("Grimpe-la, laisse-toi redescendre, raccroche-toi et repars aussitôt, pour le nombre de longueurs prévu.", "Climb it, be lowered, clip back in and go again at once, for the planned number of laps."),
      L("Termine la série dès que les pieds ripent ou que la technique lâche ; lâcher est sans risque sur l’enrouleur, ne reste jamais suspendu au système.", "End the set as soon as the feet skate or technique breaks; letting go is safe on the auto-belay, never hang on the device."),
      L("Repos complet de 8 à 10 minutes ; note les longueurs faites, où la congestion t’a arrêté et ta congestion.", "Rest fully for 8–10 minutes; note the laps done, where the pump stopped you and your pump."),
    ],
    cue: L("Congestion 7 à 8 sur 10 en fin de série ; la technique reste propre.", "Pump 7–8 out of 10 at the end of a set; technique stays clean."),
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
    id: "finger-warmup", modality: "TIME", equipment: [],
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
    name: L("No-hang lourd sur réglette de 20 mm", "Heavy no-hang on a 20 mm edge"),
    summary: L("Tirer une charge lourde depuis le sol sur une réglette, en semi-arquée, 10 secondes par main : entretenir la force maximale des doigts.", "Lift a heavy load from the floor on an edge, half crimp, 10 seconds per hand: maintain maximum finger strength."),
    steps: [
      L("Charge posée au sol, réglette de 20 mm, préhension semi-arquée (pas d’arqué complet).", "Load on the floor, 20 mm edge, half crimp (no full crimp)."),
      L("Ton repère, MAX10 : la charge la plus lourde que tu décolles 10 s d’une main. À la première séance, monte par paliers de 2 kg pour le trouver, et note-le.", "Your reference, MAX10: the heaviest load you lift for 10 s with one hand. In the first séance, build up in 2 kg steps to find it, and note it."),
      L("Séries de travail à 85–90 % de MAX10, une main puis l’autre, après 3 montées en charge (environ 40, 60 et 80 %).", "Working sets at 85–90% of MAX10, one hand then the other, after 3 ramp-up lifts (about 40, 60 and 80%)."),
      L("Si tu tiens ton kettlebell le plus lourd plus de 13 s, passe sur la réglette de 12 mm ou réduis à 7 s.", "If you hold your heaviest kettlebell longer than 13 s, move to the 12 mm edge or shorten to 7 s."),
      L("Décolle sans à-coup, tiens, repose doucement. Toutes les séries propres à effort 8 deux séances de suite : +1 kg.", "Lift smoothly, hold, set down gently. All sets clean at effort 8 two séances in a row: +1 kg."),
    ],
    cue: L("Une charge que tu tiendrais 12 à 13 s ; effort 8 sur 10.", "A load you could hold 12–13 s; effort 8 out of 10."),
    safety: FINGER_SAFE, without: L("Sans no-hang ni réglette : saute cet exercice et garde le reste.", "Without a no-hang device or edge: skip this exercise and keep the rest."),
  },
  {
    id: "nohang-repeaters", illustration: "no-hang-pin", modality: "INTERVALS", perHand: true, equipment: ["NO_HANG", "EDGE_20"], edgeMm: 20,
    name: L("No-hang intermittent 7 s / 3 s", "Intermittent no-hang 7 s / 3 s"),
    summary: L("Contractions répétées des fléchisseurs à charge moyenne : 7 secondes de tirage, 3 secondes de relâche, six fois.", "Repeated flexor contractions at a moderate load: 7 seconds pulling, 3 seconds release, six times."),
    steps: [
      L("Réglette de 20 mm, semi-arquée, environ 60–65 % de ton MAX10.", "20 mm edge, half crimp, about 60–65% of your MAX10."),
      L("Une série = 6 répétitions de 7 s de tirage et 3 s de relâche (le minuteur bipe), puis l’autre main.", "One set = 6 reps of 7 s pulling and 3 s release (the timer beeps), then the other hand."),
      L("Environ 3 minutes entre deux séries de la même main.", "About 3 minutes between two sets of the same hand."),
      L("Toutes les séries à 6 sur 6 à effort 8 au plus, deux séances de suite : +1 à 2 kg.", "All sets 6 out of 6 at effort 8 at most, two séances in a row: +1–2 kg."),
    ],
    cue: L("Effort 7 à 8 sur 10 à la dernière répétition, 2 en réserve ; jamais jusqu’à l’échec.", "Effort 7–8 out of 10 on the last rep, 2 in reserve; never to failure."),
    safety: FINGER_SAFE, without: L("Sans no-hang ni réglette : saute cet exercice et garde le reste.", "Without a no-hang device or edge: skip this exercise and keep the rest."),
  },
  {
    id: "nohang-aerobic", illustration: "no-hang-pin", modality: "INTERVALS", perHand: true, equipment: ["NO_HANG", "EDGE_20"], edgeMm: 20,
    name: L("No-hang léger et long (conti des avant-bras)", "Light, long no-hang (forearm aerobic)"),
    summary: L("Des blocs de plusieurs minutes de 7 s de tirage / 3 s de relâche, à charge légère : la continuité des avant-bras, à la maison.", "Blocks of several minutes of 7 s pulling / 3 s release at a light load: forearm aerobic work, at home."),
    steps: [
      L("Réglette de 20 mm, une main, environ 30–40 % de ton MAX10 (par exemple 8 à 10 kg pour un MAX10 de 25 kg).", "20 mm edge, one hand, about 30–40% of your MAX10 (e.g. 8–10 kg for a MAX10 of 25 kg)."),
      L("Un bloc = tirage 7 s, relâche 3 s, sans t’arrêter, au rythme du minuteur ; puis l’autre main pendant que la première se repose.", "One block = 7 s lift, 3 s release, without stopping, to the timer; then the other hand while the first one rests."),
      L("Alterne main ouverte et semi-arquée d’un bloc à l’autre.", "Alternate open hand and half crimp from one block to the next."),
      L("Allonge d’abord les blocs ; ensuite seulement +1 kg, quand tous restent à congestion 3 sur 10 deux séances de suite. Un sac avec des bouteilles d’eau fait les petits paliers.", "Lengthen the blocks first; only then +1 kg, once all of them stay at pump 3 out of 10 two séances in a row. A bag with water bottles makes the small steps."),
    ],
    cue: L("Congestion 3 sur 10 au plus, aucune brûlure ; au-dessus de 4, allège.", "Pump 3 out of 10 at most, no burning; above 4, go lighter."),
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
      L("Trop dur : un élastique sous les pieds ou les genoux pour t’aider (la version du dessin).", "Too hard: a band under your feet or knees to assist (the version in the drawing)."),
    ],
    cue: L("Garde 2 répétitions en réserve à chaque série.", "Keep 2 reps in reserve every set."),
    safety: SHOULDER_SAFE,
  },
  {
    id: "scap-pull-up", illustration: "scapular-pull-up", modality: "REPS", equipment: ["PULL_UP_BAR"], fallback: "prone-ytw",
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
