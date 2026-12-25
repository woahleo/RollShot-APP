"use client";
import { useRef, type ReactNode } from "react";
import { forgetPushOnSignOut } from "@/lib/appPush";

/** The sign-out form. It first unlinks this device's alerts from the account, then signs out. */
export default function SignOutForm({ children, className }: { children: ReactNode; className?: string }) {
  const done = useRef(false);
  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    if (done.current) return;
    e.preventDefault();
    const form = e.currentTarget;
    done.current = true;
    // Never let a slow or failed unlink keep someone signed in.
    await Promise.race([forgetPushOnSignOut().catch(() => {}), new Promise((r) => setTimeout(r, 2500))]);
    form.submit();
  }
  return <form action="/auth/signout" method="post" className={className} onSubmit={onSubmit}>{children}</form>;
}
