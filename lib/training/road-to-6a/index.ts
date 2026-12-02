import type { Localized } from "../catalogue";
import { TEMPLATE_VERSION, type Block, type ExerciseSnapshot, type Modality } from "../session-templates";
import { AWAY_EXERCISE_BY_ID, type AwayExercise } from "../away/exercises";
import { hipVersion } from "../away";
import type { AwayLoad } from "../away/sessions";
import { ROAD_EXERCISE_BY_ID, type RoadExercise } from "./exercises";
import type { HomeEquipment } from "./equipment";
import { LEVELS, ROAD_SESSIONS, ROAD_SESSION_BY_KEY, type Dose, type Level, type RoadItem, type RoadSession } from "./sessions";

export * from "./equipment";
export * from "./exercises";
export * from "./sessions";

/* ── Keys ──────────────────────────────────────────────────────────────── */

/** Snapshot key of an exercise of a started séance: "r6a:<séance>@<level>:<position>". */
export const ROAD_KEY_PREFIX = "r6a:";
export const roadSnapshotKey = (session: string, level: Level, position: number) => `${ROAD_KEY_PREFIX}${session}@${level}:${position}`;

/** The séance and level an exercise snapshot was copied from, or null. */
export function roadSessionOf(key: string | undefined | null): { key: string; level: Level } | null {
  const m = /^r6a:([a-z0-9-]+)@([123]):\d+$/.exec(key ?? "");
  return m && ROAD_SESSION_BY_KEY.has(m[1]) ? { key: m[1], level: Number(m[2]) as Level } : null;
}

/** A programme séance reference stored in a plan ("r6a:<séance>:<level>"). */
export const planSessionRef = (key: string, level: Level) => `${ROAD_KEY_PREFIX}${key}:${level}`;
export function parsePlanSessionRef(ref: string | undefined | null): { key: string; level: Level } | null {
  const m = /^r6a:([a-z0-9-]+):([123])$/.exec(ref ?? "");
  return m && ROAD_SESSION_BY_KEY.has(m[1]) ? { key: m[1], level: Number(m[2]) as Level } : null;
}

/* ── Doses and length ──────────────────────────────────────────────────── */

export const doseAt = (d: Dose | undefined, level: Level): number | undefined =>
  d === undefined ? undefined : typeof d === "number" ? d : d[level - 1];

/** Items done at this level (sets > 0). */
export function itemsAt(s: RoadSession, level: Level): Array<{ block: Block; item: RoadItem }> {
  return s.sections.flatMap((sec) => sec.items.filter((item) => (doseAt(item.sets, level) ?? 0) > 0).map((item) => ({ block: sec.block, item })));
}

/** The planned length of a séance at a level: the sum of its items' booked minutes. */
export function sessionMinutes(s: RoadSession, level: Level): number {
  return itemsAt(s, level).reduce((sum, { item }) => sum + (doseAt(item.minutes, level) ?? 0), 0);
}

/* ── Exercises and equipment ───────────────────────────────────────────── */

type AnyExercise = { kind: "road"; e: RoadExercise } | { kind: "away"; e: AwayExercise };

export function exerciseById(id: string): AnyExercise {
  const road = ROAD_EXERCISE_BY_ID.get(id);
  if (road) return { kind: "road", e: road };
  const away = AWAY_EXERCISE_BY_ID.get(id);
  if (away) return { kind: "away", e: away };
  throw new Error("Unknown Road to 6A exercise " + id);
}

/** Equipment a home séance needs at this level (wall séances need the gym only). */
export function sessionEquipment(s: RoadSession, level: Level = 1): HomeEquipment[] {
  const all = new Set<HomeEquipment>();
  for (const { item } of itemsAt(s, level)) {
    const x = exerciseById(item.id);
    const need: readonly HomeEquipment[] = x.kind === "road" ? x.e.equipment
      : x.e.equipment.some((q) => q === "LONG_BAND" || q === "MINI_BAND") ? ["BANDS"] : [];
    need.forEach((q) => all.add(q));
  }
  return [...all];
}

/** The equipment of a séance the climber does not have (empty list = they have everything). */
export function missingEquipment(s: RoadSession, have: readonly HomeEquipment[], level: Level = 1): HomeEquipment[] {
  return sessionEquipment(s, level).filter((q) => !have.includes(q));
}

const join = (parts: Localized[]): Localized | undefined => parts.length
  ? { fr: parts.map((p) => p.fr).join(" "), en: parts.map((p) => p.en).join(" ") } : undefined;
const line = (label: Localized, text: Localized): Localized => ({ fr: `${label.fr} : ${text.fr}`, en: `${label.en}: ${text.en}` });
const NO_GEAR: Localized = { fr: "Sans le matériel", en: "Without the equipment" };
const INSTEAD: Localized = { fr: "Matériel absent, remplacé par", en: "Equipment missing, replaced by" };
const EASIER: Localized = { fr: "Plus facile", en: "Easier" };
const HIP_EASIER: Localized = { fr: "Version adaptée à ton test des hanches", en: "Version matched to your hip test" };
const NO_BAND: Localized = { fr: "Sans élastique : fais le même mouvement à vide, lentement.", en: "Without a band: do the same movement unloaded, slowly." };

export type RowOptions = { locale: "fr" | "en"; hipStage: number | null; equipment: readonly HomeEquipment[] };

function modalityOf(m: Modality, seconds: number | undefined): Modality {
  if (m !== "TIME") return m;
  return seconds !== undefined && seconds >= 60 && seconds % 60 === 0 ? "TIME" : "HOLD";
}

/**
 * The training_session_exercises rows (without ids) of a Road to 6A séance at a
 * level, for this climber: missing home equipment swaps to the fallback
 * exercise (or says what to do without it), hip-demanding mobility exercises
 * follow the hip test exactly as in Away Training.
 */
export function roadExerciseRows(s: RoadSession, level: Level, opts: RowOptions) {
  return itemsAt(s, level).map(({ block, item }, position) => {
    let x = exerciseById(item.id);
    const notes: Localized[] = [];
    if (x.kind === "road" && x.e.equipment.some((q) => !opts.equipment.includes(q))) {
      if (x.e.fallback) {
        const original = x.e;
        x = exerciseById(x.e.fallback);
        notes.push(line(INSTEAD, { fr: x.e.name.fr + " (au lieu de " + original.name.fr + ")", en: x.e.name.en + " (instead of " + original.name.en + ")" }));
      } else if (x.e.without) notes.push(line(NO_GEAR, x.e.without));
    }
    let name = x.e.name[opts.locale];
    if (x.kind === "away") {
      const e = x.e;
      const v = hipVersion(e, opts.hipStage);
      if (v === "EASIER") { notes.push(line(HIP_EASIER, e.hip!.easier)); name += opts.locale === "fr" ? " (version adaptée)" : " (adapted)"; }
      else if (e.hip) notes.push(line(EASIER, e.hip.easier));
      if (e.alternative) notes.push(e.alternative);
      if (e.equipment.some((q) => q === "LONG_BAND" || q === "MINI_BAND") && !opts.equipment.includes("BANDS")) notes.push(NO_BAND);
    }
    const reps = doseAt(item.reps, level);
    const seconds = doseAt(item.seconds, level);
    const sets = doseAt(item.sets, level)!;
    const rest = doseAt(item.rest, level) ?? 0;
    const cue = item.note ?? x.e.cue;
    const adaptation = join(notes);
    const road = x.kind === "road" ? x.e : null;
    const instructions: ExerciseSnapshot = {
      version: TEMPLATE_VERSION,
      key: roadSnapshotKey(s.key, level, position),
      summary: x.e.summary,
      steps: [...x.e.steps],
      intensity: cue,
      ...(x.e.safety ? { safety: x.e.safety } : {}),
      ...(adaptation ? { adaptation } : {}),
      ...(road?.edgeMm ? { edgeMm: road.edgeMm } : {}),
      ...(road?.perHand ? { perHand: true } : {}),
      ...(x.e.illustration ? { illustration: x.e.illustration } : {}),
      minutes: doseAt(item.minutes, level),
    };
    return {
      position, block, method_id: item.method ?? s.method, name: name.slice(0, 120), instructions,
      modality: modalityOf(x.e.modality, seconds),
      target_sets: sets, target_reps: reps ?? null, target_seconds: seconds ?? null,
      rest_seconds: rest > 0 ? rest : null, intensity: cue[opts.locale].slice(0, 160),
    };
  });
}

/** The title a started séance gets ("Continuité facile en voie · Road to 6A"). Never a duration. */
export const roadTitle = (s: RoadSession, locale: "fr" | "en") => `${s.title[locale]} · Road to 6A`;

/* ── Level rule ────────────────────────────────────────────────────────── */

/** A completed séance of the programme, as the rules read it. */
export type RoadDone = { key: string; level: Level; date: string; rpe: number | null; pain: number | null; status: "COMPLETED" | "INTERRUPTED" };

export const LEVEL_RULES = {
  /** Tolerated séances in a row at a level before the next level opens. */
  toleratedToStep: 2,
  /** Pain (0–10) above this makes a séance not tolerated. */
  painMax: 2,
} as const;

/** Was this séance tolerated: completed, pain at most 2/10, RPE within the séance's ceiling. */
export function tolerated(d: RoadDone, s: Pick<RoadSession, "rpeMax">): boolean {
  return d.status === "COMPLETED" && (d.pain ?? 0) <= LEVEL_RULES.painMax && (d.rpe === null || d.rpe <= s.rpeMax);
}

/**
 * The level to do a séance at: the programme's phase level, but a harder level
 * only opens after `toleratedToStep` tolerated séances in a row at the level
 * below; a séance that was not tolerated keeps (or brings back) the lower level.
 * Never two levels up at once.
 */
export function levelFor(key: string, phaseLevel: Level, history: readonly RoadDone[]): { level: Level; held: boolean } {
  const s = ROAD_SESSION_BY_KEY.get(key);
  if (!s) return { level: phaseLevel, held: false };
  const mine = history.filter((h) => h.key === key).sort((a, b) => a.date.localeCompare(b.date));
  if (mine.length === 0) return { level: 1, held: phaseLevel > 1 };
  const last = mine[mine.length - 1];
  let opened: Level = last.level;
  if (!tolerated(last, s)) opened = Math.max(1, last.level - (last.level > 1 && (last.pain ?? 0) > LEVEL_RULES.painMax ? 1 : 0)) as Level;
  else {
    const streak = mine.slice().reverse().findIndex((h) => h.level !== last.level || !tolerated(h, s));
    const run = streak === -1 ? mine.length : streak;
    if (run >= LEVEL_RULES.toleratedToStep && last.level < 3) opened = (last.level + 1) as Level;
  }
  const level = Math.min(phaseLevel, opened) as Level;
  return { level, held: level < phaseLevel };
}

/* ── Recovery ──────────────────────────────────────────────────────────── */

/** A recent day of work: its strain and whether it was hard on the fingers. */
export type RecentDay = { date: string; strain: AwayLoad; fingers: boolean };

const addDays = (date: string, days: number) => {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export type RoadRecovery = { status: "OK" | "SWAP"; reason: "HARD_FINGERS_YESTERDAY" | "HARD_FINGERS_TODAY" | "HARD_YESTERDAY" | "LOAD_HIGH" | null };

/**
 * Hard finger days are never stacked: a séance hard on the fingers is swapped
 * when the climber already had a hard finger day yesterday or today (a hard
 * bouldering or strength session counts). A hard séance after any hard day is
 * swapped too, and so is any hard séance while the finger load ratio is high.
 */
export function roadRecovery(s: Pick<RoadSession, "load" | "fingers">, recent: readonly RecentDay[], today: string, loadRatio: number | null = null): RoadRecovery {
  if (s.load !== "HARD") return { status: "OK", reason: null };
  const on = (date: string) => recent.filter((r) => r.date === date);
  if (s.fingers && on(today).some((r) => r.strain === "HARD" && r.fingers)) return { status: "SWAP", reason: "HARD_FINGERS_TODAY" };
  if (s.fingers && on(addDays(today, -1)).some((r) => r.strain === "HARD" && r.fingers)) return { status: "SWAP", reason: "HARD_FINGERS_YESTERDAY" };
  if (on(addDays(today, -1)).some((r) => r.strain === "HARD")) return { status: "SWAP", reason: "HARD_YESTERDAY" };
  if (loadRatio !== null && loadRatio > LOAD_LIMITS.high) return { status: "SWAP", reason: "LOAD_HIGH" };
  return { status: "OK", reason: null };
}

/** Acute:chronic band of lib/analytics/training-load (Gabbett 2016): above `high`, hold; above `danger`, lighten. */
export const LOAD_LIMITS = { high: 1.3, danger: 1.5 } as const;

/** What replaces a hard séance on a recovery day: route continuity at the gym, mobility at home. */
export function swapFor(s: Pick<RoadSession, "place">): RoadSession {
  return ROAD_SESSION_BY_KEY.get(s.place === "ROUTE_GYM" ? "voie-tech-01" : "mobilite-03")!;
}

export { LEVELS, ROAD_SESSIONS, ROAD_SESSION_BY_KEY };
