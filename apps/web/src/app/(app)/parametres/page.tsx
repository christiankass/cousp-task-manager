"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useMe } from "@/components/MeProvider";
import { ApiError, api, formatDate } from "@/lib/api";
import { useA, type InstitutionSettingsData } from "@/lib/admin";
import { Card, Field } from "@/lib/coordination";
import { useI18n } from "@/lib/i18n";

const FALLBACK_ZONES = ["Africa/Kinshasa", "Africa/Lubumbashi", "Africa/Lagos", "Africa/Johannesburg", "Africa/Nairobi", "Europe/Paris", "Europe/Brussels", "UTC"];

function timeZones(current: string): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
  const zones = intl.supportedValuesOf?.("timeZone") ?? FALLBACK_ZONES;
  return zones.includes(current) ? zones : [current, ...zones];
}

/** Menu « Paramètres » : réglages de l'institution active (réservé à l'administrateur institutionnel). */
export default function SettingsPage() {
  const me = useMe();
  const { locale } = useI18n();
  const { a } = useA();
  const [data, setData] = useState<InstitutionSettingsData | null>(null);
  const [form, setForm] = useState<{ institution: InstitutionSettingsData["institution"]; settings: InstitutionSettingsData["settings"] } | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const load = (d: InstitutionSettingsData) => {
    setData(d);
    setForm({ institution: { ...d.institution, description: d.institution.description ?? "" }, settings: { ...d.settings } });
  };

  useEffect(() => {
    api<InstitutionSettingsData>("settings")
      .then((r) => load(r.data))
      .catch((e) => setMessage({ ok: false, text: e instanceof ApiError ? e.message : String(e) }));
  }, []);

  const zones = useMemo(() => timeZones(form?.institution.timezone ?? "UTC"), [form?.institution.timezone]);

  if (!data || !form) {
    return message ? <p className="rounded bg-red-50 p-3 text-sm text-red-700">{message.text}</p> : <p className="text-slate-500">…</p>;
  }

  const inst = form.institution;
  const set = form.settings;
  const limits = data.limits;
  const setInst = (patch: Partial<typeof inst>) => setForm({ ...form, institution: { ...inst, ...patch } });
  const setSet = (patch: Partial<typeof set>) => setForm({ ...form, settings: { ...set, ...patch } });
  const selfWarning = set.mfa_enforce_privileged && !data.settings.mfa_enforce_privileged && !me.security?.mfa_enabled;

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    setMessage(null);
    try {
      const r = await api<InstitutionSettingsData>("settings", {
        method: "PUT",
        body: JSON.stringify({
          institution: { name: inst.name, description: inst.description || null, timezone: inst.timezone, default_language: inst.default_language },
          settings: set,
        }),
      });
      load(r.data);
      setMessage({ ok: true, text: a("saved") });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.body.errors ?? {});
        setMessage({ ok: false, text: err.message });
      } else {
        setMessage({ ok: false, text: String(err) });
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="max-w-3xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{a("settingsTitle")}</h1>
        <p className="text-sm text-slate-600">{a("settingsIntro")}</p>
        {data.updated_at && (
          <p className="mt-1 text-xs text-slate-500">
            {a("lastChange")} : {formatDate(data.updated_at, locale)}
            {data.updated_by && ` ${a("by")} ${data.updated_by.name}`}
          </p>
        )}
      </div>

      <Card title={a("identity")}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={a("instName")} error={errors["institution.name"]}>
            <input className="input" required minLength={2} maxLength={190} value={inst.name} onChange={(e) => setInst({ name: e.target.value })} />
          </Field>
          <Field label={a("instCode")}>
            <input className="input bg-slate-50 text-slate-500" value={inst.code} disabled title={a("instCodeHint")} />
          </Field>
          <Field label={a("instDescription")} error={errors["institution.description"]} className="sm:col-span-2">
            <textarea className="input" rows={2} maxLength={2000} value={inst.description ?? ""} onChange={(e) => setInst({ description: e.target.value })} />
          </Field>
          <Field label={a("timezone")} error={errors["institution.timezone"]}>
            <select className="input" value={inst.timezone} onChange={(e) => setInst({ timezone: e.target.value })}>
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-slate-500">{a("timezoneHint")}</span>
          </Field>
          <Field label={a("language")} error={errors["institution.default_language"]}>
            <select className="input" value={inst.default_language} onChange={(e) => setInst({ default_language: e.target.value as "fr" | "en" })}>
              <option value="fr">{a("lang_fr")}</option>
              <option value="en">{a("lang_en")}</option>
            </select>
          </Field>
        </div>
      </Card>

      <Card title={a("notifTitle")}>
        <div className="space-y-4">
          <div>
            <label className={`flex items-center gap-2 text-sm ${limits.mail_available ? "" : "text-slate-400"}`}>
              <input type="checkbox" disabled={!limits.mail_available} checked={set.mail_notifications} onChange={(e) => setSet({ mail_notifications: e.target.checked })} />
              {a("mailNotif")}
            </label>
            {!limits.mail_available && <p className="ml-6 mt-1 text-xs text-amber-700">{a("mailUnavailable")}</p>}
          </div>
          <Field label={a("dueSoon")} error={errors["settings.due_soon_hours"]}>
            <input
              type="number"
              className="input w-32"
              min={1}
              max={limits.due_soon_hours_max}
              value={set.due_soon_hours}
              onChange={(e) => setSet({ due_soon_hours: Number(e.target.value) })}
            />
            <span className="mt-1 block text-xs text-slate-500">{a("dueSoonHint")}</span>
          </Field>
        </div>
      </Card>

      <Card title={a("securityTitle")}>
        <label className={`flex items-start gap-2 text-sm ${limits.mfa_forced_by_server ? "text-slate-400" : ""}`}>
          <input
            type="checkbox"
            className="mt-1"
            disabled={limits.mfa_forced_by_server}
            checked={set.mfa_enforce_privileged}
            onChange={(e) => setSet({ mfa_enforce_privileged: e.target.checked })}
          />
          <span>
            {a("mfaEnforce")}
            <span className="mt-1 block text-xs text-slate-500">{limits.mfa_forced_by_server ? a("mfaForced") : a("mfaEnforceHint")}</span>
          </span>
        </label>
        {selfWarning && <p className="mt-2 rounded bg-amber-50 p-2 text-sm text-amber-800">{a("mfaSelfWarning")}</p>}
      </Card>

      <Card title={a("docsSettings")}>
        <Field label={a("maxSize")} error={errors["settings.attachments_max_mb"]}>
          <input
            type="number"
            className="input w-32"
            min={1}
            max={limits.attachments_max_mb}
            value={set.attachments_max_mb}
            onChange={(e) => setSet({ attachments_max_mb: Number(e.target.value) })}
          />
          <span className="mt-1 block text-xs text-slate-500">{a("maxSizeHint", { max: limits.attachments_max_mb })}</span>
        </Field>
      </Card>

      <div className="flex items-center gap-3">
        <button type="submit" className="btn disabled:opacity-60" disabled={saving}>
          {saving ? a("saving") : a("save")}
        </button>
        {message && <span className={`text-sm ${message.ok ? "text-emerald-700" : "text-red-700"}`}>{message.text}</span>}
      </div>
    </form>
  );
}
