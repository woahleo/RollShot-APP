"use client";
import Link from "next/link";

/** Shown when a page fails to load, instead of a blank screen. */
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="wrap" style={{ maxWidth: 560, paddingTop: 64, paddingBottom: 64 }}>
      <h1>Something went wrong</h1>
      <p className="lede">That didn&apos;t load. It&apos;s usually a blip, so try once more.</p>
      <div className="row" style={{ gap: 10, marginTop: 20 }}>
        <button className="btn solid" onClick={() => reset()}>Try again</button>
        <Link className="btn" href="/support">Get help</Link>
      </div>
    </main>
  );
}
