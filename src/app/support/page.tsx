import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = { title: "Help · Rollshot", description: "Get help with Rollshot, report a problem, or delete your account." };

export default function Support() {
  return (
    <main className="wrap legal">
      <h1>Help</h1>
      <p className="lede">Stuck, or something looks wrong? Here&apos;s how to sort it out.</p>

      <h2>Contact us</h2>
      {LEGAL.support ? (
        <p>
          Email <a href={`mailto:${LEGAL.support}?subject=${encodeURIComponent("Rollshot help")}`}>{LEGAL.support}</a>. A person reads every message, and we answer within two days.
        </p>
      ) : (
        <p>Send us a message from the email on your account and a person will answer within two days.</p>
      )}

      <h2>Report a person, a post or a message</h2>
      <p>
        Open their page, the post or the chat and tap <b>Report or block</b>. Reports go straight to the Rollshot team. We look at each one within 24 hours and remove anything that breaks the <Link href="/terms">terms</Link>, along with the account behind it when that&apos;s called for.
      </p>

      <h2>Block someone</h2>
      <p>
        The same <b>Report or block</b> link has a Block button. Once you block someone they can&apos;t message you, book you or send you offers, and you stop seeing them in lists. You can undo it from <Link href="/settings">Settings</Link>.
      </p>

      <h2>Cancel or move a shoot</h2>
      <p>Open <Link href="/shoots">Shoots</Link>, find the booking, and pick Rain check to move it or Cancel to call it off. Rain checks are free.</p>

      <h2>Delete your account</h2>
      <p>
        Go to <Link href="/settings">Settings</Link> and scroll to Delete account. It removes your profile, photos, bookings and messages for good. If you can&apos;t sign in, email us from the address on the account and we&apos;ll delete it for you.
      </p>

      <h2>Photos used without permission</h2>
      <p>See the <Link href="/copyright">copyright policy</Link> for how to send a takedown notice.</p>

      <p className="small muted" style={{ marginTop: 32 }}>
        <Link href="/terms">Terms</Link> · <Link href="/privacy">Privacy</Link> · <Link href="/copyright">Copyright</Link>
      </p>
    </main>
  );
}
