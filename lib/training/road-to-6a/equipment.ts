/**
 * Home training equipment the climber declares in their profile
 * (profiles.home_equipment, plus the heaviest kettlebell). Home séances only
 * prescribe what is there; a missing piece swaps to its fallback exercise.
 * Mirrors the check constraint of supabase/migrations/20261208000000_road_to_6a.sql.
 */
export const HOME_EQUIPMENT = [
  "PULL_UP_BAR", "DIP_BARS", "KETTLEBELL", "BANDS", "PULLEY", "NO_HANG", "EDGE_20", "EDGE_12",
  "HANGBOARD", "CAMPUS_BOARD", "HOME_WALL",
] as const;
export type HomeEquipment = (typeof HOME_EQUIPMENT)[number];

export const isHomeEquipment = (v: string): v is HomeEquipment => (HOME_EQUIPMENT as readonly string[]).includes(v);

/** The stored list, keeping known values only (a value removed later never breaks a profile). */
export function equipmentOf(stored: readonly string[] | null | undefined): HomeEquipment[] {
  return (stored ?? []).filter(isHomeEquipment);
}
