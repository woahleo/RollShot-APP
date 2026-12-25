import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** Search engines can read the public pages; the signed-in ones have nothing for them. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api/", "/auth/", "/messages", "/settings", "/notifications", "/me", "/pro", "/shoots", "/crew", "/onboarding", "/u/"],
    }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
