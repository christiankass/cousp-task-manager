"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { postPublic, useAuthText } from "@/lib/authI18n";
import { AuthCard, inputClass, primaryButton } from "@/components/AuthCard";

/** Choix du mot de passe : après « mot de passe oublié » (reset) ou à l'activation d'un compte invité (invitation). */
export function ChoosePasswordForm({ mode }: { mode: "reset" | "invitation" }) {
  const { a, locale } = useAuthText();
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const email = params.get("email") ?? "";
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const title = mode === "reset" ? a("resetTitle") : a("activateTitle");

  if (!token || !email) {
    return (
      <AuthCard title={title}>
        <p className="rounded bg-amber-50 p-2 text-sm text-amber-800">{a("badLink")}</p>
        <Link href="/mot-de-passe-oublie" className="block text-sm text-[var(--brand)] hover:underline">{a("requestNewLink")}</Link>
      </AuthCard>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirmation) return setError(a("mismatch"));
    setBusy(true);
    setError(null);
    const result = await postPublic(mode, { email, token, password, password_confirmation: confirmation }, locale);
    setBusy(false);
    if (result.ok) setDone(result.message);
    else setError(result.error);
  }

  if (done) {
    return (
      <AuthCard title={title}>
        <p className="rounded bg-green-50 p-2 text-sm text-green-800">{done}</p>
        <Link href="/login" className={`${primaryButton} block text-center`}>{a("goToLogin")}</Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title={title}>
      <form onSubmit={submit} className="space-y-4">
        {mode === "invitation" && <p className="text-sm text-slate-600">{a("activateHint")}</p>}
        <p className="text-sm text-slate-600">
          <span className="font-medium">{email}</span>
        </p>
        <label className="block text-sm">
          <span className="mb-1 block text-slate-600">{a("newPassword")}</span>
          <input type="password" autoComplete="new-password" required minLength={10} value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-slate-600">{a("confirmPassword")}</span>
          <input type="password" autoComplete="new-password" required value={confirmation} onChange={(e) => setConfirmation(e.target.value)} className={inputClass} />
        </label>
        <p className="text-xs text-slate-500">{a("passwordRules")}</p>
        {error && <p className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}
        <button disabled={busy} className={primaryButton}>{busy ? a("sending") : mode === "reset" ? a("save") : a("activate")}</button>
        {mode === "reset" && (
          <Link href="/login" className="block text-center text-sm text-slate-600 hover:underline">‹ {a("backToLogin")}</Link>
        )}
      </form>
    </AuthCard>
  );
}
