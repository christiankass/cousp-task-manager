"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useState } from "react";
import { ApiError, api, formatDate } from "@/lib/api";
import { Pager, Stat, fieldLabel, useA, type AuditEntry, type AuditSummary, type LoginEntry } from "@/lib/admin";
import { Card, Field, Pill, UserSelect, useDirectory } from "@/lib/coordination";
import { useI18n } from "@/lib/i18n";
import { DownloadButton } from "@/lib/lot4";

type Tab = "overview" | "journal" | "logins";

const errorText = (e: unknown) => (e instanceof ApiError ? [e.message, ...Object.values(e.body.errors ?? {}).flat()].join(" ") : String(e));

/** Construit la chaîne de requête en ignorant les filtres vides. */
function toQuery(values: Record<string, string | number | boolean>) {
  const q = new URLSearchParams();
  Object.entries(values).forEach(([k, v]) => v !== "" && v !== false && q.set(k, v === true ? "1" : String(v)));
  return q.toString();
}

/** Menu « Audit et sécurité » (§5, §8.4, §29.2). */
export default function AuditPage() {
  const { a } = useA();
  const [tab, setTab] = useState<Tab>("overview");
  const [journalPreset, setJournalPreset] = useState<{ sensitive?: boolean }>({});

  const tabs: [Tab, string][] = [
    ["overview", a("tabOverview")],
    ["journal", a("tabJournal")],
    ["logins", a("tabLogins")],
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{a("auditTitle")}</h1>
        <p className="text-sm text-slate-600">{a("auditIntro")}</p>
      </div>

      <div className="flex gap-1 border-b border-slate-200">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm ${tab === key ? "border-[var(--brand)] font-semibold text-[var(--brand)]" : "border-transparent text-slate-600 hover:text-slate-900"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <Overview
          onSeeSensitive={() => {
            setJournalPreset({ sensitive: true });
            setTab("journal");
          }}
          onSeeFailures={() => setTab("logins")}
        />
      )}
      {tab === "journal" && <Journal preset={journalPreset} />}
      {tab === "logins" && <Logins />}
    </div>
  );
}

/* ---------------- Vue d'ensemble ---------------- */

function Overview({ onSeeSensitive, onSeeFailures }: { onSeeSensitive: () => void; onSeeFailures: () => void }) {
  const { locale } = useI18n();
  const { a } = useA();
  const [days, setDays] = useState(30);
  const [summary, setSummary] = useState<AuditSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    api<AuditSummary>(`audit/summary?days=${days}`)
      .then((r) => setSummary(r.data))
      .catch((e) => setError(errorText(e)));
  }, [days]);

  const s = summary;
  const mfaPct = s && s.mfa.privileged ? Math.round((s.mfa.protected * 100) / s.mfa.privileged) : 100;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm">
        <span className="text-slate-600">{a("period")}</span>
        <select className="input w-auto" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          {[1, 7, 30, 90].map((d) => (
            <option key={d} value={d}>
              {a(`last${d}` as "last1")}
            </option>
          ))}
        </select>
      </div>

      {error && <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {s && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Stat label={a("loginsOk")} value={s.logins.succeeded} tone="text-emerald-700" />
            <Stat label={a("loginsFailed")} value={s.logins.failed} tone={s.logins.failed ? "text-red-700" : ""} />
            <Stat label={a("activeUsers")} value={s.logins.active_users} />
            <Stat label={a("actionsCount")} value={s.actions} />
            <Stat label={a("sensitiveCount")} value={s.sensitive_actions} tone="text-orange-700" />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card title={a("mfaCoverage")}>
              <div className="flex items-center gap-3">
                <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full ${mfaPct === 100 ? "bg-emerald-500" : "bg-amber-500"}`} style={{ width: `${mfaPct}%` }} />
                </div>
                <span className="text-sm font-semibold">
                  {s.mfa.protected} / {s.mfa.privileged}
                </span>
              </div>
              {s.mfa.unprotected.length === 0 ? (
                <p className="mt-2 text-sm text-emerald-700">{a("mfaAllProtected")}</p>
              ) : (
                <p className="mt-2 text-sm text-slate-700">
                  {a("mfaUnprotected")} <span className="font-medium">{s.mfa.unprotected.map((u) => u.name).join(", ")}</span>
                </p>
              )}
            </Card>

            <Card
              title={a("failedAccounts")}
              actions={
                s.failed_by_account.length > 0 && (
                  <button type="button" className="text-sm text-[var(--brand)] hover:underline" onClick={onSeeFailures}>
                    {a("seeAll")}
                  </button>
                )
              }
            >
              {s.failed_by_account.length === 0 ? (
                <p className="text-sm text-slate-500">{a("noFailures")}</p>
              ) : (
                <>
                  <p className="mb-2 text-xs text-slate-500">{a("failedAccountsHint")}</p>
                  <ul className="divide-y divide-slate-100 text-sm">
                    {s.failed_by_account.map((f) => (
                      <li key={f.email} className="flex items-center justify-between gap-2 py-1.5">
                        <span className="break-all">{f.email}</span>
                        <span className="whitespace-nowrap text-xs text-slate-500">
                          <Pill tone={f.total >= 5 ? "red" : "amber"}>
                            {f.total} {a(f.total > 1 ? "attempts" : "attempt")}
                          </Pill>{" "}
                          {a("lastAttempt")} {formatDate(f.last_at, locale)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Card>
          </div>

          <Card
            title={a("recentSensitive")}
            actions={
              <button type="button" className="text-sm text-[var(--brand)] hover:underline" onClick={onSeeSensitive}>
                {a("seeAll")}
              </button>
            }
          >
            <p className="mb-2 text-xs text-slate-500">{a("recentSensitiveHint")}</p>
            {s.recent_sensitive.length === 0 ? <p className="text-sm text-slate-500">{a("noLogs")}</p> : <LogTable logs={s.recent_sensitive} compact />}
          </Card>
        </>
      )}
    </div>
  );
}

/* ---------------- Journal des actions ---------------- */

function Journal({ preset }: { preset: { sensitive?: boolean } }) {
  const { a } = useA();
  const { users } = useDirectory();
  const [modules, setModules] = useState<{ module: string; label: string; total: number }[]>([]);
  const [filters, setFilters] = useState({ q: "", module: "", user_id: "", from: "", to: "", sensitive: !!preset.sensitive });
  const [page, setPage] = useState(1);
  const [logs, setLogs] = useState<AuditEntry[] | null>(null);
  const [last, setLast] = useState(1);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ module: string; label: string; total: number }[]>("audit/modules").then((r) => setModules(r.data)).catch(() => undefined);
  }, []);

  const query = useMemo(() => toQuery(filters), [filters]);

  useEffect(() => {
    setError(null);
    const timer = setTimeout(
      () =>
        api<AuditEntry[]>(`audit/logs?${query}&page=${page}`)
          .then((r) => {
            setLogs(r.data);
            setLast(r.meta?.pagination?.last_page ?? 1);
          })
          .catch((e) => setError(errorText(e))),
      250,
    );
    return () => clearTimeout(timer);
  }, [query, page]);

  const update = (patch: Partial<typeof filters>) => {
    setFilters({ ...filters, ...patch });
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={a("search")}>
            <input className="input" value={filters.q} placeholder={a("journalSearchPlaceholder")} onChange={(e) => update({ q: e.target.value })} />
          </Field>
          <Field label={a("module")}>
            <select className="input" value={filters.module} onChange={(e) => update({ module: e.target.value })}>
              <option value="">{a("allModules")}</option>
              {modules.map((m) => (
                <option key={m.module} value={m.module}>
                  {m.label} ({m.total})
                </option>
              ))}
            </select>
          </Field>
          <Field label={a("person")}>
            <UserSelect value={filters.user_id} onChange={(v) => update({ user_id: v })} users={users} emptyLabel={a("allPeople")} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={a("from")}>
              <input type="date" className="input" value={filters.from} onChange={(e) => update({ from: e.target.value })} />
            </Field>
            <Field label={a("to")}>
              <input type="date" className="input" value={filters.to} onChange={(e) => update({ to: e.target.value })} />
            </Field>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={filters.sensitive} onChange={(e) => update({ sensitive: e.target.checked })} />
            {a("onlySensitive")}
          </label>
          <DownloadButton path={`audit/logs?${query}&format=xlsx`} label={a("exportXlsx")} />
        </div>
      </Card>

      {error && <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <Card>
        {!logs ? <p className="text-sm text-slate-500">…</p> : logs.length === 0 ? <p className="py-6 text-center text-sm text-slate-500">{a("noLogs")}</p> : <LogTable logs={logs} />}
        <Pager page={page} last={last} onChange={setPage} />
      </Card>
    </div>
  );
}

/** Valeur lisible d'un détail (oui/non, listes, objets). */
function show(value: unknown, yes: string, no: string): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? yes : no;
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function LogTable({ logs, compact = false }: { logs: AuditEntry[]; compact?: boolean }) {
  const { locale } = useI18n();
  const { a } = useA();
  const [open, setOpen] = useState<string | null>(null);
  const yes = locale === "en" ? "yes" : "oui";
  const no = locale === "en" ? "no" : "non";

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-slate-500">
          <tr>
            <th className="py-2 pr-3">{a("date")}</th>
            <th className="py-2 pr-3">{a("person")}</th>
            <th className="py-2 pr-3">{a("action")}</th>
            <th className="py-2 pr-3">{a("element")}</th>
            {!compact && <th className="py-2 pr-3">{a("device")}</th>}
            <th className="py-2" />
          </tr>
        </thead>
        <tbody>
          {logs.map((log) => {
            const keys = Array.from(new Set([...Object.keys(log.old_values ?? {}), ...Object.keys(log.new_values ?? {})]));
            const isOpen = open === log.id;
            return (
              <Fragment key={log.id}>
                <tr className="border-t border-slate-100 align-top">
                  <td className="whitespace-nowrap py-2 pr-3">{formatDate(log.created_at, locale)}</td>
                  <td className="py-2 pr-3">{log.user?.name ?? <span className="text-slate-400">{a("system")}</span>}</td>
                  <td className="py-2 pr-3">
                    <span className="font-medium">{log.action_label}</span> {log.sensitive && <Pill tone="amber">{a("sensitive")}</Pill>}
                  </td>
                  <td className="py-2 pr-3">
                    {log.entity_type_label && <span className="text-xs text-slate-500">{log.entity_type_label} </span>}
                    {log.entity_type === "task" && log.entity_id ? (
                      <Link href={`/taches/${log.entity_id}`} className="text-[var(--brand)] hover:underline">
                        {log.entity_label ?? a("openTask")}
                      </Link>
                    ) : (
                      log.entity_label
                    )}
                  </td>
                  {!compact && (
                    <td className="py-2 pr-3 text-xs text-slate-500">
                      {log.device}
                      {log.ip_address && <div>{log.ip_address}</div>}
                    </td>
                  )}
                  <td className="py-2 text-right">
                    {keys.length > 0 && (
                      <button type="button" className="text-xs text-[var(--brand)] hover:underline" onClick={() => setOpen(isOpen ? null : log.id)}>
                        {a("details")} {isOpen ? "▴" : "▾"}
                      </button>
                    )}
                  </td>
                </tr>
                {isOpen && (
                  <tr className="bg-slate-50">
                    <td colSpan={compact ? 5 : 6} className="px-3 py-2">
                      <table className="text-xs">
                        <thead className="text-slate-500">
                          <tr>
                            <th className="pr-4 text-left" />
                            <th className="pr-4 text-left">{a("before")}</th>
                            <th className="text-left">{a("after")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {keys.map((k) => (
                            <tr key={k}>
                              <td className="pr-4 text-slate-500">{fieldLabel(k, locale)}</td>
                              <td className="max-w-xs break-all pr-4 text-slate-500">{show(log.old_values?.[k], yes, no)}</td>
                              <td className="max-w-md break-all">{show(log.new_values?.[k], yes, no)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ---------------- Connexions ---------------- */

function Logins() {
  const { locale } = useI18n();
  const { a } = useA();
  const [filters, setFilters] = useState({ q: "", status: "", from: "", to: "" });
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<LoginEntry[] | null>(null);
  const [last, setLast] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const query = useMemo(() => toQuery({ ...filters, page }), [filters, page]);

  useEffect(() => {
    setError(null);
    const timer = setTimeout(
      () =>
        api<LoginEntry[]>(`audit/logins?${query}`)
          .then((r) => {
            setRows(r.data);
            setLast(r.meta?.pagination?.last_page ?? 1);
          })
          .catch((e) => setError(errorText(e))),
      250,
    );
    return () => clearTimeout(timer);
  }, [query]);

  const update = (patch: Partial<typeof filters>) => {
    setFilters({ ...filters, ...patch });
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={a("email")}>
            <input className="input" value={filters.q} onChange={(e) => update({ q: e.target.value })} />
          </Field>
          <Field label={a("result")}>
            <select className="input" value={filters.status} onChange={(e) => update({ status: e.target.value })}>
              <option value="">{a("allResults")}</option>
              <option value="succeeded">{a("succeeded")}</option>
              <option value="failed">{a("failed")}</option>
            </select>
          </Field>
          <Field label={a("from")}>
            <input type="date" className="input" value={filters.from} onChange={(e) => update({ from: e.target.value })} />
          </Field>
          <Field label={a("to")}>
            <input type="date" className="input" value={filters.to} onChange={(e) => update({ to: e.target.value })} />
          </Field>
        </div>
      </Card>

      {error && <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <Card>
        {!rows ? (
          <p className="text-sm text-slate-500">…</p>
        ) : rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">{a("noLogins")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-slate-500">
                <tr>
                  <th className="py-2 pr-3">{a("date")}</th>
                  <th className="py-2 pr-3">{a("person")}</th>
                  <th className="py-2 pr-3">{a("result")}</th>
                  <th className="py-2 pr-3">{a("device")}</th>
                  <th className="py-2 pr-3">{a("ip")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100 align-top">
                    <td className="whitespace-nowrap py-2 pr-3">{formatDate(r.created_at, locale)}</td>
                    <td className="py-2 pr-3">
                      {r.user?.name && <div className="font-medium">{r.user.name}</div>}
                      <div className="break-all text-xs text-slate-500">{r.email}</div>
                    </td>
                    <td className="py-2 pr-3">
                      {r.succeeded ? <Pill tone="green">{a("succeeded")}</Pill> : <Pill tone="red">{a("failed")}</Pill>}
                      {r.failure_reason_label && <div className="mt-1 text-xs text-slate-600">{r.failure_reason_label}</div>}
                    </td>
                    <td className="py-2 pr-3 text-xs text-slate-600">{r.device ?? "—"}</td>
                    <td className="py-2 pr-3 font-mono text-xs text-slate-500">{r.ip_address ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} last={last} onChange={setPage} />
      </Card>
    </div>
  );
}
