import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type WeeklyReview = Database["public"]["Tables"]["mobility_road_reviews"]["Row"];

/** RLS enforces ownership; the enrolment ID scopes the 24-week record. */
export async function loadRoadReviews(supabase: ServerSupabase, enrollmentId: string): Promise<WeeklyReview[]> {
  const { data, error } = await supabase.from("mobility_road_reviews")
    .select("*").eq("enrollment_id",enrollmentId).order("week",{ascending:true}).limit(24);
  if (error) throw new Error("Unable to load weekly mobility assessments");
  return data ?? [];
}
