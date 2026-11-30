import { z } from "zod";
import { FRENCH_ROUTE_GRADES } from "@/lib/grading/route-grades";
import { outdoorDetailsShape, outdoorSiteSchema } from "./outdoor-projects";
import { WALL_ANGLES } from "./types";

/**
 * Route (sport / roped) climbing vocabulary. Deliberately separate from the
 * bouldering model: French sport grades only, no colour circuits, no Font.
 */
export const ROUTE_STYLES = ["LEAD", "TOPROPE", "AUTOBELAY"] as const;
export type RouteStyle = (typeof ROUTE_STYLES)[number];

/** Clean ascents first; ordered from "best" to "did not top". */
export const ROUTE_RESULTS = ["ONSIGHT", "FLASH", "REDPOINT", "TOP_WITH_REST", "ATTEMPT"] as const;
export type RouteResult = (typeof ROUTE_RESULTS)[number];

export const CLEAN_RESULTS: readonly RouteResult[] = ["ONSIGHT", "FLASH", "REDPOINT"];
export const isClean = (r: RouteResult) => CLEAN_RESULTS.includes(r);
export const isTopped = (r: RouteResult) => r !== "ATTEMPT";
/** Onsight and flash only exist on the first ascent of a route. */
export const isFirstGoOnly = (r: RouteResult) => r === "ONSIGHT" || r === "FLASH";

/** Why a climb stopped short (self-reported): forearm pump, fingers opening, technique, fear, pain, breath, other. */
export const STOP_REASONS = ["PUMP", "FINGERS_OPENING", "TECHNIQUE", "FEAR", "PAIN", "BREATH", "OTHER"] as const;
export type StopReason = (typeof STOP_REASONS)[number];

/**
 * Optional details of an attempt, for route progress (Road to 6A): pump felt at
 * the end (0–10), the share of the route climbed (estimate, %), why it stopped
 * and the number of moves when counted. All self-reported estimates.
 */
export const attemptDetailsShape = {
  pump: z.number().int().min(0).max(10).nullable().optional(),
  reachedPct: z.number().int().min(0).max(100).nullable().optional(),
  stopReason: z.enum(STOP_REASONS).nullable().optional(),
  moves: z.number().int().min(1).max(300).nullable().optional(),
};

export function routeGradeIndex(grade: string): number {
  return (FRENCH_ROUTE_GRADES as readonly string[]).indexOf(grade);
}

export const logRouteAscentSchema = z.object({
  sessionId: z.guid(),
  clientId: z.guid(),
  grade: z.enum(FRENCH_ROUTE_GRADES),
  style: z.enum(ROUTE_STYLES),
  result: z.enum(ROUTE_RESULTS),
  falls: z.number().int().min(0).max(50).nullable(),
  routeName: z.string().trim().max(120),
  wallAngle: z.enum(WALL_ANGLES),
  routeProjectId: z.guid().nullable().optional(),
  /** The gym's own colour when it grades routes by colour; `grade` is then the climber's French equivalent. */
  nativeGrade: z.string().min(1).max(20).nullable().optional(),
  /** Goes it took (each line). Onsight / flash are single-try by definition. */
  tries: z.number().int().min(1).max(100).default(1),
  /** Comment on the climb. */
  notes: z.string().trim().max(2000).default(""),
  /** Extra lines of the same grade/style/result logged in one tap (one id each, for idempotency). */
  extraClientIds: z.array(z.guid()).max(29).default([]),
  /** Keep this route as a project (creates it from the name, or "Projet <grade>"). Single line only. */
  asProject: z.boolean().default(false),
  ...attemptDetailsShape,
}).strict()
  .refine((v) => !isClean(v.result) || !v.falls, "A clean ascent has no falls")
  .refine((v) => !isFirstGoOnly(v.result) || v.tries === 1, "Onsight and flash are first-go results")
  .refine((v) => !v.asProject || v.extraClientIds.length === 0, "A project is a single route");
export type LogRouteAscentInput = z.infer<typeof logRouteAscentSchema>;

/** Everything about a logged route line that can be corrected afterwards. */
export const updateRouteAscentSchema = z.object({
  id: z.guid(),
  notes: z.string().trim().max(2000).optional(),
  tries: z.number().int().min(1).max(100).optional(),
  routeName: z.string().trim().max(120).optional(),
  grade: z.enum(FRENCH_ROUTE_GRADES).optional(),
  style: z.enum(ROUTE_STYLES).optional(),
  result: z.enum(ROUTE_RESULTS).optional(),
  falls: z.number().int().min(0).max(50).nullable().optional(),
  wallAngle: z.enum(WALL_ANGLES).optional(),
  sector: z.string().trim().max(120).optional(),
  beta: z.string().trim().max(2000).optional(),
  topoRef: z.string().trim().max(160).optional(),
  /** Link to the original topo / guide page (https), never a copy of it. */
  topoUrl: z.union([z.string().trim().max(500).regex(/^https:\/\/\S+$/), z.literal("")]).optional(),
  ...attemptDetailsShape,
}).strict()
  .refine((v) => !v.result || !isClean(v.result) || !v.falls, "A clean ascent has no falls")
  .refine((v) => !v.result || !isFirstGoOnly(v.result) || v.tries === undefined || v.tries === 1, "Onsight and flash are first-go results");
export type UpdateRouteAscentInput = z.input<typeof updateRouteAscentSchema>;

/** Case- and accent-insensitive key used to recognise the same named route. */
export function routeKey(name: string): string {
  return name.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/* ── Route projects ─────────────────────────────────────────────────────── */
export const ROUTE_PROJECT_STATUSES = ["ACTIVE", "SENT", "ABANDONED"] as const;
export type RouteProjectStatus = (typeof ROUTE_PROJECT_STATUSES)[number];

/** French route grade as entered, stored lowercase ("6B+" → "6b+"), never converted. */
const routeGrade = z.string().trim().transform((g) => g.toLowerCase()).pipe(z.enum(FRENCH_ROUTE_GRADES));

/**
 * A route project in a gym (gymId) or outdoors: an existing outdoor site
 * (gymId) or a new one (site.newSite), with sector, angle, beta and topo.
 */
export const createRouteProjectSchema = z.object({
  gymId: z.guid().optional(),
  site: outdoorSiteSchema.optional(),
  routeName: z.string().trim().min(1).max(120),
  grade: routeGrade,
  goalStyle: z.enum(ROUTE_STYLES),
  notes: z.string().trim().max(2000),
  ...outdoorDetailsShape,
}).strict().refine((v) => Boolean(v.gymId) !== Boolean(v.site), { path: ["gymId"] });

export const updateRouteProjectSchema = z.object({
  id: z.guid(),
  routeName: z.string().trim().min(1).max(120).optional(),
  grade: routeGrade,
  goalStyle: z.enum(ROUTE_STYLES),
  status: z.enum(ROUTE_PROJECT_STATUSES),
  notes: z.string().trim().max(2000),
  sector: outdoorDetailsShape.sector.optional(),
  wallAngle: z.enum(WALL_ANGLES).optional(),
  beta: outdoorDetailsShape.beta.optional(),
  topoRef: outdoorDetailsShape.topoRef.optional(),
  topoUrl: outdoorDetailsShape.topoUrl.optional(),
}).strict();

/**
 * Does this ascent complete a project? It must be clean, and in the project's
 * goal style — a lead ascent also satisfies a top-rope or auto-belay goal.
 */
export function completesProject(result: RouteResult, style: RouteStyle, goal: RouteStyle): boolean {
  return isClean(result) && (style === goal || style === "LEAD");
}
