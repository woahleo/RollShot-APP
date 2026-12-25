import Logo from "@/components/Logo";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import ThemeToggle from "@/components/ThemeToggle";
import ChatBubble from "@/components/ChatBubble";
import Tour from "@/components/Tour";
import AppBridge from "@/components/AppBridge";
import { headers } from "next/headers";
import { isApp } from "@/lib/app";
import NavLinks from "@/components/NavLinks";
import AccountMenu from "@/components/AccountMenu";
import Bell from "@/components/Bell";
import { getMe } from "@/lib/supabase/server";
import { accountLabel } from "@/lib/account";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://roll-shot-app.vercel.app");
const DESCRIPTION = "Book car photo and video creators in cities across the US. Real portfolios, real open dates, no back and forth.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Rollshot",
  description: DESCRIPTION,
  openGraph: { siteName: "Rollshot", type: "website", title: "Rollshot · Get your car shot", description: DESCRIPTION },
  twitter: { card: "summary_large_image", title: "Rollshot · Get your car shot", description: DESCRIPTION },
  appleWebApp: { capable: true, title: "Rollshot", statusBarStyle: "black-translucent" },
  icons: { apple: "/apple-touch-icon.png" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#07090c", viewportFit: "cover" };

// The tour starts on its own only for accounts made after it shipped; anyone can replay it from Settings.
const TOUR_SINCE = "2026-11-05";

const themeScript = `try{var t=localStorage.getItem("rs-theme");if(t)document.documentElement.dataset.rs=t}catch(e){}`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user, profile } = await getMe();
  const inApp = isApp((await headers()).get("user-agent"));
  const [label, admin] = await Promise.all([
    accountLabel(supabase, profile),
    user ? supabase.rpc("is_admin").then((r) => r.data === true, () => false) : Promise.resolve(false),
  ]);
  // Two or three links at most; everything else lives in the account menu.
  const links =
    profile?.role === "pro"
      ? [{ href: "/pro", label: "Dashboard" }, { href: "/crew", label: "Crew" }, { href: "/requests", label: "Requests" }]
      : profile?.role === "client"
        ? [{ href: "/book", label: "Creators" }, { href: "/requests", label: "Requests" }, { href: "/shoots", label: "Shoots" }, { href: "/me", label: "Garage" }]
        : [{ href: "/book", label: "Creators" }, { href: "/requests", label: "Requests" }];
  return (
    <html lang="en" data-rs="dark" className={inApp ? "in-app" : undefined} suppressHydrationWarning>
      <head>
        <link rel="preload" href="/fonts/archivo-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/archivo-italic-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <header className="top">
          <div className="wrap">
            <Link href="/" className="logo" aria-label="Rollshot home"><Logo /></Link>
            <NavLinks links={links} />
            <div className="top-right">
              {user ? (
                <>
                  {profile && <Bell userId={user.id} />}
                  <AccountMenu name={profile?.name ?? ""} label={label ?? ""} avatar={profile?.avatar} admin={admin} />
                </>
              ) : (
                <>
                  <ThemeToggle />
                  <Link href="/signup" className="btn solid small">Sign in</Link>
                </>
              )}
            </div>
          </div>
        </header>
        {children}
        <footer className="site-foot">
          <div className="wrap">
            <span>© {new Date().getFullYear()} Rollshot</span>
            <Link href="/terms">Terms</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/copyright">Copyright</Link>
          </div>
        </footer>
        {user && <ChatBubble userId={user.id} />}
        {inApp && user && profile && <AppBridge />}
        {user && (profile?.role === "client" || profile?.role === "pro") && (
          <Tour userId={user.id} role={profile.role} name={profile.name} auto={!user.user_metadata?.tour_done && user.created_at >= TOUR_SINCE} />
        )}
      </body>
    </html>
  );
}
