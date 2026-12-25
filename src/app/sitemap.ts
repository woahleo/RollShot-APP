import type { MetadataRoute } from "next";
import { createClient } from "@/lib/supabase/server";
import { SITE_URL } from "@/lib/site";
import { MIN_PHOTOS } from "@/lib/types";

export const revalidate = 3600;

/** The public pages, plus every creator who can be booked and the newest shoot posts. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const fixed: MetadataRoute.Sitemap = ["", "/book", "/requests", "/support", "/terms", "/privacy", "/copyright"].map((p) => ({
    url: `${SITE_URL}${p}`,
    changeFrequency: p === "" || p === "/book" ? "daily" : "monthly",
    priority: p === "" ? 1 : p === "/book" ? 0.9 : 0.4,
  }));
  try {
    const supabase = await createClient();
    const [{ data: pros }, { data: shots }] = await Promise.all([
      supabase.from("pros").select("id, handle, updated_at").gte("photo_count", MIN_PHOTOS).order("updated_at", { ascending: false }).limit(1000),
      supabase.from("shoot_posts").select("id, created_at").eq("hidden_by_owner", false).order("created_at", { ascending: false }).limit(500),
    ]);
    return [
      ...fixed,
      ...((pros ?? []) as { id: string; handle: string | null; updated_at: string }[]).map((p) => ({ url: `${SITE_URL}/p/${p.handle ?? p.id}`, lastModified: p.updated_at, priority: 0.8 })),
      ...((shots ?? []) as { id: string; created_at: string }[]).map((s) => ({ url: `${SITE_URL}/shot/${s.id}`, lastModified: s.created_at, priority: 0.5 })),
    ];
  } catch {
    return fixed;
  }
}
