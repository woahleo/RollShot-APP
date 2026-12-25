import Link from "next/link";

export const metadata = { title: "Not found · Rollshot" };

export default function NotFound() {
  return (
    <main className="wrap" style={{ maxWidth: 560, paddingTop: 64, paddingBottom: 64 }}>
      <h1>That page isn&apos;t here</h1>
      <p className="lede">The link may be old, or the page may have been removed.</p>
      <div className="row" style={{ gap: 10, marginTop: 20 }}>
        <Link className="btn solid" href="/">Go home</Link>
        <Link className="btn" href="/book">Find a creator</Link>
      </div>
    </main>
  );
}
