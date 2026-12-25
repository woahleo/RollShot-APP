"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export type AdminReport = {
  id: string; kind: "user" | "message" | "shot" | "request"; target_id: string; reason: string;
  note: string | null; excerpt: string | null; created_at: string;
  reporter_id: string | null; reporter_name: string | null;
  about_id: string | null; about_name: string | null; about_role: string | null;
};

const REASON: Record<string, string> = {
  harassment: "Rude or harassing", inappropriate: "Inappropriate", spam: "Spam",
  scam: "Scam", stolen: "Not their work", other: "Something else",
};
const KIND: Record<string, string> = { user: "Account", message: "Message", shot: "Shoot post", request: "Request" };

/** Reports people sent from "Report or block". Newest first; a dismissed one drops off the list. */
export default function AdminReports({ reports: initial }: { reports: AdminReport[] }) {
  const router = useRouter();
  const [reports, setReports] = useState(initial);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");

  async function act(r: AdminReport, fn: "resolve_report" | "admin_remove_post") {
    setBusy(r.id); setMsg("");
    const supabase = createClient();
    const { error } = fn === "resolve_report"
      ? await supabase.rpc("resolve_report", { p_report: r.id })
      : await supabase.rpc("admin_remove_post", { p_post: r.target_id });
    setBusy("");
    if (error) return setMsg(error.message);
    setReports((list) => list.filter((x) => (fn === "resolve_report" ? x.id !== r.id : !(x.kind === "shot" && x.target_id === r.target_id))));
    setMsg(fn === "resolve_report" ? "Report dismissed." : "Post removed.");
    router.refresh();
  }

  return (
    <section style={{ marginTop: 28 }}>
      <h2 style={{ margin: 0 }}>Reports{reports.length ? ` (${reports.length})` : ""}</h2>
      {msg && <p className="notice" role="status" style={{ marginTop: 12 }}>{msg}</p>}
      {reports.length === 0 ? (
        <p className="muted" style={{ marginTop: 10 }}>Nothing waiting. Reports from people show up here and on your phone.</p>
      ) : (
        <div style={{ display: "grid", gap: 12, marginTop: 14 }}>
          {reports.map((r) => {
            const person = r.about_id ? (r.about_role === "pro" ? `/p/${r.about_id}` : `/u/${r.about_id}`) : null;
            return (
              <article key={r.id} className="card" style={{ display: "grid", gap: 8 }}>
                <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
                  <b>{REASON[r.reason] ?? r.reason} · {KIND[r.kind] ?? r.kind}</b>
                  <span className="small muted">{new Date(r.created_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>
                </div>
                <span className="small muted">
                  About {person ? <Link href={person}>{r.about_name ?? "someone"}</Link> : "a deleted account"} · reported by {r.reporter_name ?? "a deleted account"}
                </span>
                {r.excerpt && <p className="small" style={{ margin: 0 }}>&ldquo;{r.excerpt}&rdquo;</p>}
                {r.note && <p className="small" style={{ margin: 0 }}><span className="muted">Their note:</span> {r.note}</p>}
                <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                  {r.kind === "shot" && <Link className="btn small" href={`/shot/${r.target_id}`}>Open post</Link>}
                  {r.kind === "shot" && <button className="btn small" disabled={busy === r.id} onClick={() => act(r, "admin_remove_post")}>Remove post</button>}
                  <button className="btn small" disabled={busy === r.id} onClick={() => act(r, "resolve_report")}>Dismiss</button>
                </div>
              </article>
            );
          })}
          <p className="small muted" style={{ margin: 0 }}>To remove an account, find it in the list below and delete it.</p>
        </div>
      )}
    </section>
  );
}
