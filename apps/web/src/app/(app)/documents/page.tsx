"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { StatusBadge } from "@/components/TaskBadges";
import { ApiError, api, formatDate } from "@/lib/api";
import { FileIcon, Pager, formatSize, useA, type DocCategory, type DocumentItem } from "@/lib/admin";
import { Card, Field, UnitSelect, useDirectory } from "@/lib/coordination";
import { useI18n } from "@/lib/i18n";
import { DownloadButton } from "@/lib/lot4";

const CATEGORIES: DocCategory[] = ["pdf", "word", "excel", "presentation", "image", "archive", "other"];
const EMPTY = { q: "", category: "", organization_unit_id: "", task_type: "", from: "", to: "", mine: false };

/** Menu « Documents » : espace documentaire de l'institution (Module 6). */
export default function DocumentsPage() {
  const { locale } = useI18n();
  const { a, ax } = useA();
  const { units } = useDirectory();
  const [filters, setFilters] = useState(EMPTY);
  const [page, setPage] = useState(1);
  const [docs, setDocs] = useState<DocumentItem[] | null>(null);
  const [meta, setMeta] = useState({ total: 0, size: 0, last: 1 });
  const [error, setError] = useState<string | null>(null);

  const query = useMemo(() => {
    const q = new URLSearchParams({ page: String(page) });
    Object.entries(filters).forEach(([k, v]) => v && q.set(k, v === true ? "1" : String(v)));
    return q.toString();
  }, [filters, page]);

  useEffect(() => {
    setError(null);
    const timer = setTimeout(
      () =>
        api<DocumentItem[]>(`documents?${query}`)
          .then((r) => {
            setDocs(r.data);
            const m = r.meta as { pagination?: { last_page: number }; summary?: { total: number; total_size: number } };
            setMeta({ total: m.summary?.total ?? 0, size: m.summary?.total_size ?? 0, last: m.pagination?.last_page ?? 1 });
          })
          .catch((e) => setError(e instanceof ApiError ? [e.message, ...Object.values(e.body.errors ?? {}).flat()].join(" ") : String(e))),
      250,
    );
    return () => clearTimeout(timer);
  }, [query]);

  const update = (patch: Partial<typeof EMPTY>) => {
    setFilters({ ...filters, ...patch });
    setPage(1);
  };
  const filtered = JSON.stringify(filters) !== JSON.stringify(EMPTY);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{a("docsTitle")}</h1>
        <p className="text-sm text-slate-600">{a("docsIntro")}</p>
      </div>

      <Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={a("search")} className="lg:col-span-2">
            <input className="input" value={filters.q} placeholder={a("docsSearchPlaceholder")} onChange={(e) => update({ q: e.target.value })} />
          </Field>
          <Field label={a("fileType")}>
            <select className="input" value={filters.category} onChange={(e) => update({ category: e.target.value })}>
              <option value="">{a("allFileTypes")}</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {ax(`cat_${c}`)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={a("unit")}>
            <UnitSelect value={filters.organization_unit_id} onChange={(v) => update({ organization_unit_id: v })} units={units} emptyLabel={a("allUnits")} />
          </Field>
          <Field label={a("taskType")}>
            <select className="input" value={filters.task_type} onChange={(e) => update({ task_type: e.target.value })}>
              <option value="">{a("allTaskTypes")}</option>
              <option value="administrative">{a("tt_administrative")}</option>
              <option value="operational">{a("tt_operational")}</option>
            </select>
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
            <input type="checkbox" checked={filters.mine} onChange={(e) => update({ mine: e.target.checked })} />
            {a("onlyMine")}
          </label>
          <div className="flex items-center gap-3">
            {docs && (
              <span className="text-slate-600">
                <strong>{meta.total}</strong> {a("docsCount")} · {formatSize(meta.size, locale)} {a("docsSize")}
              </span>
            )}
            {filtered && (
              <button type="button" className="text-[var(--brand)] hover:underline" onClick={() => update(EMPTY)}>
                {a("reset")}
              </button>
            )}
          </div>
        </div>
      </Card>

      {error && <p className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <Card>
        {!docs ? (
          <p className="text-sm text-slate-500">…</p>
        ) : docs.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">{a("noDocs")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-slate-500">
                <tr>
                  <th className="py-2 pr-3">{a("file")}</th>
                  <th className="py-2 pr-3">{a("task")}</th>
                  <th className="py-2 pr-3">{a("uploadedBy")}</th>
                  <th className="py-2 pr-3">{a("uploadedAt")}</th>
                  <th className="py-2 pr-3 text-right">{a("size")}</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {docs.map((d) => (
                  <tr key={d.id} className="border-t border-slate-100 align-top">
                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-2">
                        <FileIcon category={d.category} />
                        <span className="break-words font-medium [overflow-wrap:anywhere]">{d.file_name}</span>
                      </div>
                    </td>
                    <td className="py-2 pr-3">
                      <Link href={`/taches/${d.task.id}`} className="font-mono text-xs text-[var(--brand)] hover:underline">
                        {d.task.reference}
                      </Link>
                      <div className="max-w-xs truncate" title={d.task.title}>
                        {d.task.title}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-slate-500">
                        <StatusBadge status={d.task.status} />
                        {d.task.organization_unit?.name}
                      </div>
                    </td>
                    <td className="py-2 pr-3">{d.uploaded_by?.name ?? "—"}</td>
                    <td className="whitespace-nowrap py-2 pr-3">{formatDate(d.created_at, locale)}</td>
                    <td className="whitespace-nowrap py-2 pr-3 text-right">{formatSize(d.file_size, locale)}</td>
                    <td className="py-2 text-right">
                      <DownloadButton path={`tasks/${d.task.id}/attachments/${d.id}`} label={a("download")} className="btn-secondary text-xs" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager page={page} last={meta.last} onChange={setPage} />
      </Card>
    </div>
  );
}
