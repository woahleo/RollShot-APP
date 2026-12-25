import type { SupabaseClient } from "@supabase/supabase-js";
import { buildFeed, type FeedPro, type FeedShot } from "@/components/Feed";
import { MIN_PHOTOS } from "@/lib/types";
import { blockedIds } from "@/lib/blocks";

/** The shared feed: newest shoots, then creators' cover photos. One post per creator. */
export async function loadFeed(supabase: SupabaseClient, { size = 9, skipPro, viewer }: { size?: number; skipPro?: string; viewer?: string } = {}) {
  const [{ data: proRows }, { data: shotRows }, hidden] = await Promise.all([
    supabase
      .from("pros")
      .select("*, profiles(name, avatar), packages(*)")
      .gte("photo_count", MIN_PHOTOS)
      .order("updated_at", { ascending: false })
      .limit(24),
    supabase
      .from("shoot_posts")
      .select("*, pro:pros(kind, handle, profiles(name, avatar))")
      .eq("hidden_by_owner", false)
      .order("created_at", { ascending: false })
      .limit(24),
    blockedIds(supabase, viewer),
  ]);
  let pros = (proRows ?? []) as FeedPro[];
  let shots = (shotRows ?? []) as unknown as FeedShot[];
  if (skipPro) {
    pros = pros.filter((p) => p.id !== skipPro);
    shots = shots.filter((s) => s.pro_id !== skipPro);
  }
  if (hidden.size) { // people the viewer blocked
    pros = pros.filter((p) => !hidden.has(p.id));
    shots = shots.filter((s) => !hidden.has(s.pro_id));
  }
  return { pros, shots, items: buildFeed(shots, pros, size) };
}
