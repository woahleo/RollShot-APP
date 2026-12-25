/** The site's public address, with no trailing slash. Set NEXT_PUBLIC_SITE_URL in Vercel to change it. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://www.rollshotapp.com").replace(/\/+$/, "");

/**
 * A path on this site that is safe to send someone to after sign-in, or "" when it isn't one.
 * Stops links like /\\evil.example, which browsers read as another site.
 */
export function safeNext(next: string | null | undefined, origin: string): string {
  if (!next || !/^\/(?![/\\])/.test(next) || /[\\\u0000-\u001f\u007f]/.test(next)) return "";
  try {
    return new URL(next, origin).origin === new URL(origin).origin ? next : "";
  } catch {
    return "";
  }
}
