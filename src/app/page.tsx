import Logo from "@/components/Logo";
import Link from "next/link";
import SignedInAs from "@/components/SignedInAs";
import { accountLabel } from "@/lib/account";
import { getMe } from "@/lib/supabase/server";
import { MIN_PHOTOS, photoUrl, proPath } from "@/lib/types";
import { type ProRow } from "@/components/ProCard";
import Feed, { buildFeed, type FeedShot } from "@/components/Feed";
import ClientHome from "@/components/home/ClientHome";
import ProHome from "@/components/home/ProHome";
import HeroSlides, { type Slide } from "@/components/HeroSlides";

const STEPS = [
  { when: "First", title: "Pick your creator", body: "Browse by city, style and price. Every page has their real work and what each package costs." },
  { when: "Then", title: "Pick an open day", body: "Their free days are on a calendar. Tap one and send the request." },
  { when: "They reply", title: "They confirm", body: "Chat opens up and you settle the spot and the time between you." },
  { when: "Shoot day", title: "Shoot, then share", body: "If it rains, move the shoot for free." },
];

export default async function Home({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const { deleted } = await searchParams;
  const { supabase, user, profile } = await getMe();
  // Signed in: your own home feed, different for car owners and creators.
  if (user && profile) {
    return profile.role === "pro"
      ? <ProHome supabase={supabase} userId={user.id} profile={profile} />
      : <ClientHome supabase={supabase} userId={user.id} profile={profile} />;
  }
  const label = await accountLabel(supabase, profile);
  const { data } = await supabase
    .from("pros")
    .select("*, profiles(name, avatar), packages(*)")
    .gte("photo_count", MIN_PHOTOS)
    .order("updated_at", { ascending: false })
    .limit(24);
  const featured = (data ?? []) as ProRow[];
  const { data: shotRows } = await supabase
    .from("shoot_posts")
    .select("*, pro:pros(kind, handle, profiles(name, avatar))")
    .eq("hidden_by_owner", false)
    .order("created_at", { ascending: false })
    .limit(24);
  const shots = (shotRows ?? []) as unknown as FeedShot[];
  // Real shoots first; until there are enough, creators' portfolio shots fill the feed.
  const feed = buildFeed(shots, featured, 9);
  // The hero cycles through creators' photos in a random order, so a different creator's work shows
  // every few seconds. Creators are shuffled, then their photos are dealt out in turns so the same
  // creator never shows twice in a row (unless they're the only one).
  const slides = heroSlides(featured, shots);
  const cover = slides.length > 0;

  return (
    <main>
      <section className="wrap hero">
        {deleted && <p className="notice" style={{ margin: "16px 0" }}>Your account was deleted.</p>}
        <figure className={`hero-photo${cover ? "" : " no-photo"}`}>
          <HeroSlides slides={slides} />
          <h1 className="hero-title">Get your car shot</h1>
        </figure>
        <div className="hero-text">
          <p className="lede">Photographers and videographers who shoot cars, listed by city with their prices and the days they&rsquo;re free. Find one whose work you like and book the day.</p>
          {user ? (
            <SignedInAs profile={profile} label={label} email={user.email ?? ""} wanted={null} />
          ) : (
            <div className="row">
              <Link className="btn ice" href="/signup?role=client">Book a creator</Link>
              <Link className="btn" href="/signup?role=pro">Join as a creator</Link>
            </div>
          )}
          <p className="cities">Open in Miami, Los Angeles, New York, Houston, Atlanta and more.</p>
        </div>
      </section>

      {feed.length > 0 && (
        <section className="wrap section" id="feed">
          <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
            <h2 style={{ margin: 0 }}>Fresh off the street</h2>
            <Link className="small" href="/book">See everyone</Link>
          </div>
          <p className="lede" style={{ margin: "8px 0 0" }}>
            {shots.length ? "One post per creator: their latest shoot on Rollshot, or the best shot from their portfolio." : "One photo per creator, the best from their portfolio. Tap one to see the rest."}
          </p>
          <Feed items={feed} />
          <div className="row" style={{ justifyContent: "center", marginTop: 24 }}>
            <Link className="btn" href="/book">See all creators</Link>
          </div>
        </section>
      )}

      <section className="wrap section">
        <h2 style={{ marginTop: 0 }}>How it works</h2>
        <p className="small muted" style={{ margin: 0 }}>One booking, start to finish.</p>
        <ol className="sheet">
          {STEPS.map((s) => (
            <li key={s.title}>
              <span className="sheet-when">{s.when}</span>
              <div>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="band">
        <div className="wrap band-inner">
          <div>
            <h2>Got a camera and a free Saturday?</h2>
            <p>Put up your packages and the days you can shoot. Car owners near you book a day, and your phone number stays yours until you accept.</p>
          </div>
          {!user && <Link className="btn ice" href="/signup?role=pro">Join as a creator</Link>}
        </div>
      </section>

      <footer className="wrap foot small">
        <div>
          <span className="logo"><Logo /></span>
          <p className="muted" style={{ margin: "6px 0 0" }}>Car photo and video creators across the US.</p>
        </div>
        <nav className="foot-links">
          <Link href="/book">Creators</Link>
          <Link href="/requests">Requests</Link>
          <Link href="/signup?role=pro">Shoot for Rollshot</Link>
        </nav>
      </footer>
    </main>
  );
}

function shuffle<T>(a: T[]) {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
}

/** Up to 16 photos from creators' portfolios and posted shoots, in a random order, one creator at a time. */
function heroSlides(pros: ProRow[], shots: FeedShot[], max = 16): Slide[] {
  const byPro = new Map<string, Slide[]>();
  for (const p of pros) {
    const href = proPath(p);
    const list = p.photos.map((ph) => ({ src: photoUrl(ph), name: p.profiles?.name ?? "a Rollshot creator", city: p.city, href }));
    byPro.set(p.id, list);
  }
  for (const s of shots) {
    const list = byPro.get(s.pro_id) ?? [];
    for (const ph of s.photos) list.push({ src: photoUrl(ph), name: s.pro?.profiles?.name ?? "a Rollshot creator", city: s.city, href: `/shot/${s.id}` });
    byPro.set(s.pro_id, list);
  }
  const queues = shuffle([...byPro.values()].filter((l) => l.length)).map((l) => shuffle(l));
  const out: Slide[] = [];
  const seen = new Set<string>();
  while (out.length < max && queues.some((q) => q.length)) {
    for (const q of queues) {
      const next = q.shift();
      if (next && !seen.has(next.src)) { seen.add(next.src); out.push(next); }
      if (out.length >= max) break;
    }
  }
  return out;
}
