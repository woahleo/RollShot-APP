"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

const REASONS: [string, string][] = [
  ["harassment", "Rude or harassing"],
  ["inappropriate", "Inappropriate photos or words"],
  ["spam", "Spam"],
  ["scam", "Scam or asking for money off the app"],
  ["stolen", "Not their photos or car"],
  ["other", "Something else"],
];

type Props = {
  /** What is being reported. */
  kind: "user" | "message" | "shot" | "request";
  targetId: string;
  /** The person behind it, for Block. */
  userId: string;
  name: string;
  blocked: boolean;
  /** Where to go after blocking, when staying on the page makes no sense. */
  after?: string;
  /** Short word for the thing in the heading: "post", "request". */
  what?: string;
  /** Used in place of the first name where the name isn't shown: "this owner". */
  label?: string;
};

/** A quiet "Report or block" control. Reports go to the Rollshot team; a block is instant. */
export default function ReportBlock({ kind, targetId, userId, name, blocked, after, what, label }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const first = label ?? (name.split(" ")[0] || "this person");
  const First = first.charAt(0).toUpperCase() + first.slice(1);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    const { error } = await createClient().rpc("report", { p_kind: kind, p_target: targetId, p_reason: reason, p_note: note });
    setBusy(false);
    if (error) return setError(error.message);
    setSent(true);
  }

  async function toggleBlock() {
    setBusy(true); setError("");
    const supabase = createClient();
    const { error } = blocked
      ? await supabase.from("blocks").delete().eq("blocked_id", userId)
      : await supabase.from("blocks").upsert({ blocked_id: userId }, { onConflict: "blocker_id,blocked_id", ignoreDuplicates: true });
    setBusy(false);
    if (error) return setError(error.message);
    if (!blocked && after) router.replace(after);
    router.refresh();
  }

  if (!open) {
    return (
      <button type="button" className="flag-open" onClick={() => setOpen(true)}>
        {blocked ? `You blocked ${first}` : "Report or block"}
      </button>
    );
  }
  return (
    <div className="card flag" role="group" aria-label="Report or block">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <b>{sent ? "Thanks, we got it" : `Report ${what ? `this ${what}` : first}`}</b>
        <button type="button" className="flag-open" onClick={() => setOpen(false)}>Close</button>
      </div>
      {sent ? (
        <p className="small muted" style={{ margin: 0 }}>We look at every report within 24 hours and remove what breaks the <Link href="/terms">rules</Link>.</p>
      ) : (
        <form onSubmit={send} style={{ display: "grid", gap: 10 }}>
          <label className="field" style={{ margin: 0 }}>
            <span>What&apos;s wrong?</span>
            <select required value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="" disabled>Pick one</option>
              {REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="field" style={{ margin: 0 }}>
            <span>Anything we should know (optional)</span>
            <textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <button className="btn solid" style={{ justifySelf: "start" }} disabled={busy || !reason}>Send report</button>
        </form>
      )}
      <div className="flag-block">
        <span className="small muted">
          {blocked
            ? `${First} is blocked. They can't message or book you, and you don't see them in lists.`
            : `Blocking ${first} stops messages, bookings and offers between you, and hides them from your lists.`}
        </span>
        <button type="button" className="btn small" disabled={busy} onClick={toggleBlock}>{blocked ? `Unblock ${first}` : `Block ${first}`}</button>
      </div>
      {error && <p className="error" style={{ margin: 0 }}>{error}</p>}
    </div>
  );
}
