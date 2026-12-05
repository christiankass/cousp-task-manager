"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import type { NotificationChannel, NotificationPreferences } from "@/lib/notificationPreferences";

const texts = {
  fr: {
    title: "Choisir mes notifications",
    intro: "Cochez ce que vous voulez recevoir, et comment. Vos choix sont enregistrés tout de suite et ne concernent que vous.",
    back: "Retour aux notifications",
    type: "Je veux être prévenu(e)…",
    saved: "Enregistré",
    locked: "Toujours affichée",
    unavailable: "Non disponible pour le moment",
    mailOff: "Les e-mails sont désactivés pour toute l'institution par l'administrateur.",
    pushOff: "Les notifications sur téléphone ne sont pas activées sur ce serveur.",
    all: "Tout",
  },
  en: {
    title: "Choose my notifications",
    intro: "Tick what you want to receive, and how. Your choices are saved immediately and only apply to you.",
    back: "Back to notifications",
    type: "Notify me…",
    saved: "Saved",
    locked: "Always shown",
    unavailable: "Not available at the moment",
    mailOff: "Emails are turned off for the whole institution by the administrator.",
    pushOff: "Phone notifications are not enabled on this server.",
    all: "All",
  },
} as const;

export default function NotificationPreferencesPage() {
  const { locale } = useI18n();
  const l = texts[locale];
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    api<NotificationPreferences>("notification-preferences").then((r) => setPrefs(r.data));
  }, [locale]);

  async function save(changes: Record<string, Partial<Record<NotificationChannel, boolean>>>) {
    setStatus(null);
    try {
      const r = await api<NotificationPreferences>("notification-preferences", { method: "PUT", body: JSON.stringify({ preferences: changes }) });
      setPrefs(r.data);
      setStatus({ ok: true, text: l.saved });
    } catch (e) {
      setStatus({ ok: false, text: e instanceof ApiError ? e.message : String(e) });
    }
  }

  if (!prefs) return <p className="text-slate-500">…</p>;

  const available = Object.fromEntries(prefs.channels.map((c) => [c.key, c.available])) as Record<NotificationChannel, boolean>;
  const toggleColumn = (channel: NotificationChannel, value: boolean) =>
    save(Object.fromEntries(prefs.types.filter((t) => !t.locked.includes(channel)).map((t) => [t.type, { [channel]: value }])));

  return (
    <div className="max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{l.title}</h1>
        <Link href="/notifications" className="btn-secondary">
          {l.back}
        </Link>
      </div>
      <p className="text-sm text-slate-600">{l.intro}</p>
      {!available.email && <p className="rounded bg-amber-50 p-2 text-sm text-amber-800">{l.mailOff}</p>}
      {!available.push && <p className="rounded bg-slate-50 p-2 text-sm text-slate-600">{l.pushOff}</p>}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-600">
            <tr>
              <th className="p-3 font-medium">{l.type}</th>
              {prefs.channels.map((c) => {
                const allOn = prefs.types.every((t) => t.channels[c.key]);
                return (
                  <th key={c.key} className="w-36 p-3 text-center font-medium">
                    <div>{c.label}</div>
                    {c.available && (
                      <label className="mt-1 inline-flex items-center gap-1 text-xs font-normal text-slate-500">
                        <input type="checkbox" checked={allOn} onChange={(e) => toggleColumn(c.key, e.target.checked)} />
                        {l.all}
                      </label>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {prefs.types.map((t) => (
              <tr key={t.type}>
                <td className="p-3">
                  <div className="font-medium">{t.label}</div>
                  {t.description && <div className="text-xs text-slate-500">{t.description}</div>}
                </td>
                {prefs.channels.map((c) => {
                  const locked = t.locked.includes(c.key);
                  return (
                    <td key={c.key} className="p-3 text-center">
                      <input
                        type="checkbox"
                        aria-label={`${t.label} : ${c.label}`}
                        title={locked ? l.locked : !c.available ? l.unavailable : undefined}
                        className="h-4 w-4 accent-blue-700"
                        checked={t.channels[c.key] && c.available}
                        disabled={locked || !c.available}
                        onChange={(e) => save({ [t.type]: { [c.key]: e.target.checked } })}
                      />
                      {locked && <div className="text-[11px] text-slate-400">{l.locked}</div>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {status && <p className={`text-sm ${status.ok ? "text-emerald-700" : "text-red-600"}`}>{status.text}</p>}
    </div>
  );
}
