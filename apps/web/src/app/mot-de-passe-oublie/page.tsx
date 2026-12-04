"use client";

import { useState } from "react";
import Link from "next/link";
import { postPublic, useAuthText } from "@/lib/authI18n";
import { AuthCard, inputClass, primaryButton } from "@/components/AuthCard";

export default function ForgotPasswordPage() {
  const { a, locale } = useAuthText();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await postPublic("forgot", { email }, locale);
    setBusy(false);
    if (result.ok) setSent(result.message);
    else setError(result.error);
  }

  return (
    <AuthCard title={a("forgotTitle")}>
      {sent ? (
        <>
          <p className="rounded bg-green-50 p-2 text-sm text-green-800">{sent}</p>
          <p className="text-sm text-slate-600">{a("checkMailbox")}</p>
        </>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <p className="text-sm text-slate-600">{a("forgotHint")}</p>
          <input type="email" required autoFocus autoComplete="email" aria-label="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
          {error && <p className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}
          <button disabled={busy} className={primaryButton}>{busy ? a("sending") : a("sendLink")}</button>
        </form>
      )}
      <Link href="/login" className="block text-center text-sm text-slate-600 hover:underline">‹ {a("backToLogin")}</Link>
    </AuthCard>
  );
}
