"use client";

import type { ReactNode } from "react";
import { useI18n } from "@/lib/i18n";
import { LanguageSwitch } from "@/components/LanguageSwitch";

/** Cadre commun des pages accessibles sans être connecté. */
export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-xl font-bold text-[var(--brand)]">{t("appName")}</h1>
          <LanguageSwitch />
        </div>
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold">{title}</h2>
          {children}
        </div>
      </div>
    </main>
  );
}

export const inputClass = "w-full rounded-md border border-slate-300 px-3 py-2 focus:border-[var(--brand)] focus:outline-none";
export const primaryButton = "w-full rounded-md bg-[var(--brand)] py-2 font-medium text-white disabled:opacity-60";
