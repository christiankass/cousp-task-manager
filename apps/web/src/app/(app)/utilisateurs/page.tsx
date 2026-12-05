"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError, type OrganizationUnit, type User } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { can, useMe } from "@/components/MeProvider";
import { ROLE_LABELS, useAuthText } from "@/lib/authI18n";
import { inputClass } from "@/components/AuthCard";

type Member = User & { invitation_pending?: boolean };

function flatten(units: OrganizationUnit[], depth = 0): { unit: OrganizationUnit; depth: number }[] {
  return units.flatMap((u) => [{ unit: u, depth }, ...flatten(u.children ?? [], depth + 1)]);
}

const errorText = (e: unknown, fallback: string) =>
  e instanceof ApiError ? (e.body?.errors ? Object.values(e.body.errors).flat().join(" ") : e.message) : fallback;

export default function UsersPage() {
  const { t } = useI18n();
  const { a } = useAuthText();
  const me = useMe();
  const canManage = can(me, "users.manage");
  const [users, setUsers] = useState<Member[] | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    api<Member[]>("users?per_page=100").then((r) => setUsers(r.data));
  }, []);

  useEffect(load, [load]);

  async function resend(user: Member) {
    setBusyId(user.id);
    setNotice(null);
    try {
      await api(`users/${user.id}/invitation`, { method: "POST" });
      setNotice(`${a("resent")} ${user.email}`);
    } catch (e) {
      setNotice(errorText(e, a("failed")));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("users")}</h1>
        {canManage && !showForm && (
          <button onClick={() => setShowForm(true)} className="rounded-md bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white">
            + {a("invite")}
          </button>
        )}
      </div>

      {showForm && (
        <InviteForm
          onCancel={() => setShowForm(false)}
          onDone={(email) => {
            setShowForm(false);
            setNotice(`${a("invitedTo")} ${email}`);
            load();
          }}
        />
      )}

      {notice && <p className="mb-4 rounded bg-blue-50 p-2 text-sm text-blue-800">{notice}</p>}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="p-3">{t("name")}</th>
              <th className="p-3">{t("email")}</th>
              <th className="p-3">{t("units")}</th>
              <th className="p-3">{t("roles")}</th>
              <th className="p-3">{a("status")}</th>
            </tr>
          </thead>
          <tbody>
            {users === null ? (
              <tr><td className="p-3" colSpan={5}>{t("loading")}</td></tr>
            ) : (
              users.map((u) => (
                <tr key={u.id} className="border-t border-slate-100">
                  <td className="p-3 font-medium">{u.name}</td>
                  <td className="p-3 text-slate-600">{u.email}</td>
                  <td className="p-3">{u.units?.map((x) => x.name).join(", ")}</td>
                  <td className="p-3">{u.roles?.map((x) => x.name).join(", ")}</td>
                  <td className="p-3">
                    {u.invitation_pending ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">{a("pending")}</span>
                        {canManage && (
                          <button
                            disabled={busyId === u.id}
                            onClick={() => resend(u)}
                            className="text-xs text-[var(--brand)] hover:underline disabled:opacity-60"
                          >
                            {busyId === u.id ? a("sending") : a("resend")}
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className={`rounded-full px-2 py-0.5 text-xs ${u.status === "active" ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-600"}`}>
                        {u.status === "active" ? a("active") : a("suspended")}
                      </span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function InviteForm({ onCancel, onDone }: { onCancel: () => void; onDone: (email: string) => void }) {
  const { a, locale } = useAuthText();
  const { t } = useI18n();
  const me = useMe();
  const [units, setUnits] = useState<{ unit: OrganizationUnit; depth: number }[]>([]);
  const [form, setForm] = useState({ name: "", email: "", phone: "", preferred_language: locale, organization_unit_id: "", role_code: "agent" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<OrganizationUnit[]>("organization-units?tree=1").then((r) => setUnits(flatten(r.data))).catch(() => setUnits([]));
  }, []);

  // Seuls les comptes qui gèrent les paramètres peuvent créer un administrateur institutionnel.
  const roles = Object.keys(ROLE_LABELS).filter((code) => code !== "institution_admin" || can(me, "settings.manage"));
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [key]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("users", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          phone: form.phone || undefined,
          organization_unit_id: form.organization_unit_id || undefined,
          role_code: form.role_code || undefined,
        }),
      });
      onDone(form.email);
    } catch (err) {
      setError(errorText(err, a("failed")));
    } finally {
      setBusy(false);
    }
  }

  const field = (label: string, input: React.ReactNode) => (
    <label className="block text-sm">
      <span className="mb-1 block text-slate-600">{label}</span>
      {input}
    </label>
  );

  return (
    <form onSubmit={submit} className="mb-6 space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <div>
        <h2 className="text-lg font-semibold">{a("inviteTitle")}</h2>
        <p className="text-sm text-slate-600">{a("inviteHint")}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {field(a("fullName"), <input required maxLength={150} value={form.name} onChange={set("name")} className={inputClass} />)}
        {field(t("email"), <input required type="email" maxLength={190} value={form.email} onChange={set("email")} className={inputClass} />)}
        {field(a("phone"), <input maxLength={30} value={form.phone} onChange={set("phone")} className={inputClass} />)}
        {field(
          a("language"),
          <select value={form.preferred_language} onChange={set("preferred_language")} className={inputClass}>
            <option value="fr">Français</option>
            <option value="en">English</option>
          </select>,
        )}
        {field(
          a("unit"),
          <select value={form.organization_unit_id} onChange={set("organization_unit_id")} className={inputClass}>
            <option value="">{a("none")}</option>
            {units.map(({ unit, depth }) => (
              <option key={unit.id} value={unit.id}>{"  ".repeat(depth) + unit.name}</option>
            ))}
          </select>,
        )}
        {field(
          a("role"),
          <select value={form.role_code} onChange={set("role_code")} className={inputClass}>
            <option value="">{a("none")}</option>
            {roles.map((code) => (
              <option key={code} value={code}>{ROLE_LABELS[code][locale === "en" ? "en" : "fr"]}</option>
            ))}
          </select>,
        )}
      </div>
      {error && <p className="rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}
      <div className="flex gap-3">
        <button disabled={busy} className="rounded-md bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
          {busy ? a("sending") : a("sendInvite")}
        </button>
        <button type="button" onClick={onCancel} className="rounded-md border border-slate-300 px-4 py-2 text-sm">
          {a("cancel")}
        </button>
      </div>
    </form>
  );
}
