"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Role } from "@/lib/types";
import AvatarUpload from "@/components/AvatarUpload";
import SignOutForm from "@/components/SignOutForm";

type Props = { userId: string; email: string; name: string; role: Role; label: string; photos: string[]; avatar: string | null; carPhotos?: string[]; blocked?: { id: string; name: string }[] };

export default function Settings({ userId, email, name: initialName, role, label, photos, avatar, carPhotos = [], blocked = [] }: Props) {
  const router = useRouter();
  const supabase = createClient();
  const [name, setName] = useState(initialName);
  const [msg, setMsg] = useState("");
  const [confirmSwitch, setConfirmSwitch] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState("");
  const [busy, setBusy] = useState(false);
  const other: Role = role === "pro" ? "client" : "pro";
  const otherLabel = other === "pro" ? "creator" : "car owner";

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.from("profiles").update({ name: name.trim() }).eq("id", userId);
    setMsg(error ? error.message : "Name saved.");
    router.refresh();
  }

  async function unblock(id: string) {
    const { error } = await supabase.from("blocks").delete().eq("blocked_id", id);
    if (error) return setMsg(error.message);
    router.refresh();
  }

  async function switchRole() {
    setBusy(true);
    const { error } = await supabase.rpc("switch_role", { p_role: other });
    setBusy(false);
    if (error) return setMsg(error.message);
    // Only once the switch went through: a failed switch must not cost them their photos.
    if (other === "client" && photos.length) await supabase.storage.from("portfolio").remove(photos);
    router.replace(other === "pro" ? "/pro/edit" : "/book");
    router.refresh();
  }

  async function deleteAccount() {
    setBusy(true);
    const { error } = await supabase.rpc("delete_my_account");
    if (error) { setBusy(false); return setMsg(error.message); }
    // The account is gone; now clear its files. (Doing this first lost the photos when the delete failed.)
    const files = new Set<string>([...photos, ...carPhotos, ...(avatar ? [avatar] : [])]);
    const { data: listed } = await supabase.storage.from("portfolio").list(userId, { limit: 1000 });
    listed?.forEach((f) => f.id && files.add(`${userId}/${f.name}`));
    if (files.size) await supabase.storage.from("portfolio").remove([...files]);
    await supabase.auth.signOut();
    router.replace("/?deleted=1");
    router.refresh();
  }

  return (
    <div style={{ display: "grid", gap: 20 }}>
      {msg && <p className="notice">{msg}</p>}

      <form className="card" onSubmit={saveName}>
        <h3>Account</h3>
        <AvatarUpload userId={userId} name={initialName} avatar={avatar} />
        <label className="field"><span>Email</span><input value={email} disabled /></label>
        <label className="field"><span>Name</span><input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <button className="btn solid">Save name</button>
      </form>

      <div className="card" style={{ display: "grid", gap: 10 }}>
        <h3 style={{ margin: 0 }}>Account type</h3>
        <p style={{ margin: 0 }}>This account is a <span className="badge">{label}</span></p>
        {!confirmSwitch ? (
          <button className="btn" style={{ justifySelf: "start" }} onClick={() => setConfirmSwitch(true)}>Switch to {otherLabel}</button>
        ) : (
          <div className="notice" style={{ display: "grid", gap: 10 }}>
            {other === "client" ? (
              <span>Switching to a car owner removes your creator profile, photos, packages, open dates, and the bookings and chats clients made with you. This can&apos;t be undone.</span>
            ) : (
              <span>Switching to a creator cancels any shoots you requested as a car owner. Your garage stays saved. You&apos;ll set up your creator profile next.</span>
            )}
            <div className="row">
              <button className="btn solid" disabled={busy} onClick={switchRole}>Yes, switch to {otherLabel}</button>
              <button className="btn" onClick={() => setConfirmSwitch(false)}>Cancel</button>
            </div>
          </div>
        )}
      </div>

      <div className="card" style={{ display: "grid", gap: 10 }}>
        <h3 style={{ margin: 0 }}>Tour</h3>
        <p className="small muted" style={{ margin: 0 }}>A one-minute look at how Rollshot works.</p>
        <button type="button" className="btn" style={{ justifySelf: "start" }} onClick={() => window.dispatchEvent(new Event("rs-tour"))}>Take the tour again</button>
      </div>

      {blocked.length > 0 && (
        <div className="card" style={{ display: "grid", gap: 10 }}>
          <h3 style={{ margin: 0 }}>Blocked people</h3>
          {blocked.map((b) => (
            <div key={b.id} className="row" style={{ justifyContent: "space-between" }}>
              <span>{b.name}</span>
              <button type="button" className="btn small" onClick={() => unblock(b.id)}>Unblock</button>
            </div>
          ))}
        </div>
      )}

      <div className="card" style={{ display: "grid", gap: 10 }}>
        <h3 style={{ margin: 0 }}>Help</h3>
        <p className="small muted" style={{ margin: 0 }}>Questions, a problem with a shoot, or someone to report.</p>
        <Link className="btn" style={{ justifySelf: "start" }} href="/support">Get help</Link>
      </div>

      <SignOutForm className="card">
        <h3>Sign out</h3>
        <button className="btn" type="submit">Sign out</button>
      </SignOutForm>

      <div className="card" style={{ display: "grid", gap: 10, borderColor: "var(--bad)" }}>
        <h3 style={{ margin: 0 }}>Delete account</h3>
        <p className="small muted" style={{ margin: 0 }}>
          Permanently deletes your account, profile, {role === "pro" ? "photos, packages, " : "garage, "}bookings and messages. Type DELETE to confirm.
        </p>
        <input value={confirmDelete} onChange={(e) => setConfirmDelete(e.target.value)} placeholder="DELETE" aria-label="Type DELETE to confirm" />
        <button className="btn" style={{ justifySelf: "start", color: "var(--bad)", borderColor: "var(--bad)" }} disabled={busy || confirmDelete !== "DELETE"} onClick={deleteAccount}>
          Delete my account
        </button>
      </div>
    </div>
  );
}
