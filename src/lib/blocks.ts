import type { SupabaseClient } from "@supabase/supabase-js";

/** Ids of the people the signed-in person has blocked. Empty when signed out. */
export async function blockedIds(supabase: SupabaseClient, userId: string | null | undefined): Promise<Set<string>> {
  if (!userId) return new Set();
  const { data } = await supabase.from("blocks").select("blocked_id").eq("blocker_id", userId);
  return new Set(((data ?? []) as { blocked_id: string }[]).map((b) => b.blocked_id));
}
