"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { OverdueBadge, PriorityLabel, StatusBadge } from "@/components/TaskBadges";
import { api, type Task, type TaskStatus } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useL, type LKey } from "@/lib/lot4";

const COLUMNS: TaskStatus[] = ["todo", "in_progress", "on_hold", "submitted", "rejected", "validated"];
const DOT: Record<TaskStatus, string> = {
  todo: "border-l-slate-400",
  in_progress: "border-l-blue-500",
  on_hold: "border-l-amber-500",
  submitted: "border-l-violet-500",
  validated: "border-l-emerald-500",
  rejected: "border-l-orange-500",
};
const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Charge les tâches de la vue demandée, par pages de 100 (au plus `maxPages` pages). */
async function loadTasks(params: URLSearchParams, maxPages: number): Promise<{ tasks: Task[]; truncated: boolean }> {
  const all: Task[] = [];
  for (let page = 1; page <= maxPages; page++) {
    params.set("page", String(page));
    const r = await api<Task[]>(`tasks?${params}`);
    all.push(...r.data);
    const last = r.meta?.pagination?.last_page ?? 1;
    if (page >= last) return { tasks: all, truncated: false };
  }
  return { tasks: all, truncated: true };
}

/** Échelles du calendrier demandées par le cahier des charges (§ 4.4). */
type Scale = "day" | "week" | "month" | "quarter" | "year";
const SCALES: Scale[] = ["day", "week", "month", "quarter", "year"];
const SCALE_LABEL: Record<Scale, LKey> = {
  day: "scaleDay",
  week: "scaleWeek",
  month: "scaleMonth",
  quarter: "scaleQuarter",
  year: "scaleYear",
};
/** Nom utilisé dans l'adresse (?echelle=…), pour pouvoir partager ou garder un lien. */
const SCALE_SLUG: Record<Scale, string> = { day: "jour", week: "semaine", month: "mois", quarter: "trimestre", year: "annee" };

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
/** Lundi de la semaine qui contient `d`. */
const startOfWeek = (d: Date) => addDays(startOfDay(d), -((d.getDay() + 6) % 7));

/** Début (inclus) et fin (exclue) de la période affichée. */
function periodOf(scale: Scale, anchor: Date): { start: Date; end: Date } {
  const y = anchor.getFullYear();
  const m = anchor.getMonth();
  switch (scale) {
    case "day":
      return { start: startOfDay(anchor), end: addDays(startOfDay(anchor), 1) };
    case "week": {
      const start = startOfWeek(anchor);
      return { start, end: addDays(start, 7) };
    }
    case "month":
      return { start: new Date(y, m, 1), end: new Date(y, m + 1, 1) };
    case "quarter": {
      const q = Math.floor(m / 3) * 3;
      return { start: new Date(y, q, 1), end: new Date(y, q + 3, 1) };
    }
    case "year":
      return { start: new Date(y, 0, 1), end: new Date(y + 1, 0, 1) };
  }
}

/** Avance ou recule d'une période entière. */
function shift(scale: Scale, anchor: Date, dir: 1 | -1): Date {
  const { start } = periodOf(scale, anchor);
  switch (scale) {
    case "day":
      return addDays(start, dir);
    case "week":
      return addDays(start, 7 * dir);
    case "month":
      return new Date(start.getFullYear(), start.getMonth() + dir, 1);
    case "quarter":
      return new Date(start.getFullYear(), start.getMonth() + 3 * dir, 1);
    case "year":
      return new Date(start.getFullYear() + dir, 0, 1);
  }
}

export default function PlanningPage() {
  const { tx, locale } = useI18n();
  const { l } = useL();
  const [view, setView] = useState<"calendar" | "kanban">("calendar");
  const [scale, setScale] = useState<Scale>("month");
  const [mine, setMine] = useState(false);
  const [anchor, setAnchor] = useState(() => startOfDay(new Date()));
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [truncated, setTruncated] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const q = new URLSearchParams(window.location.search);
    if (q.get("vue") === "kanban") setView("kanban");
    const found = SCALES.find((s) => SCALE_SLUG[s] === q.get("echelle"));
    if (found) setScale(found);
  }, []);

  const changeScale = (s: Scale) => {
    setScale(s);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("echelle", SCALE_SLUG[s]);
      window.history.replaceState(null, "", url);
    }
  };
  const openDay = (d: Date) => {
    setAnchor(startOfDay(d));
    changeScale("day");
  };
  const openMonth = (d: Date) => {
    setAnchor(new Date(d.getFullYear(), d.getMonth(), 1));
    changeScale("month");
  };

  const { start, end } = periodOf(scale, anchor);
  const startMs = start.getTime();
  const endMs = end.getTime();

  useEffect(() => {
    setTasks(null);
    setTruncated(false);
    const q = new URLSearchParams({ per_page: "100", sort: "due_at" });
    if (mine) q.set("assignee", "me");
    let maxPages = 5;
    if (view === "calendar") {
      q.set("due_from", new Date(startMs).toISOString());
      q.set("due_to", new Date(endMs - 1).toISOString());
      // Un trimestre ou une année contiennent beaucoup plus d'échéances qu'un mois.
      if (endMs - startMs > 40 * 86_400_000) maxPages = 20;
    }
    let cancelled = false;
    loadTasks(q, maxPages)
      .then((r) => {
        if (cancelled) return;
        setTasks(r.tasks);
        setTruncated(view === "calendar" && r.truncated);
      })
      .catch(() => !cancelled && setTasks([]));
    return () => {
      cancelled = true;
    };
  }, [view, startMs, endMs, mine]);

  const fmtLocale = locale === "en" ? "en-GB" : "fr-FR";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{l("planningTitle")}</h1>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />
            {l("onlyMine")}
          </label>
          <div className="inline-flex overflow-hidden rounded-md border border-slate-300 bg-white">
            {(["calendar", "kanban"] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`px-3 py-1.5 ${view === v ? "bg-[var(--brand)] text-white" : "text-slate-700 hover:bg-slate-100"}`}
              >
                {l(v)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {view === "calendar" ? (
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-3">
            <h2 className="text-lg font-semibold first-letter:uppercase">{periodTitle(scale, start, end, locale, fmtLocale, l)}</h2>
            <div className="flex flex-wrap items-center gap-2">
              <div role="group" aria-label={l("calendar")} className="inline-flex overflow-hidden rounded-md border border-slate-300 bg-white text-sm">
                {SCALES.map((s) => (
                  <button
                    key={s}
                    onClick={() => changeScale(s)}
                    aria-pressed={scale === s}
                    className={`px-3 py-1.5 ${scale === s ? "bg-slate-800 text-white" : "text-slate-700 hover:bg-slate-100"}`}
                  >
                    {l(SCALE_LABEL[s])}
                  </button>
                ))}
              </div>
              <button className="btn-secondary" onClick={() => setAnchor(shift(scale, anchor, -1))}>
                ‹ {l("prev")}
              </button>
              <button className="btn-secondary" onClick={() => setAnchor(startOfDay(new Date()))}>
                {l("today")}
              </button>
              <button className="btn-secondary" onClick={() => setAnchor(shift(scale, anchor, 1))}>
                {l("next")} ›
              </button>
            </div>
          </div>
          {truncated && <p className="border-b border-amber-200 bg-amber-50 p-2 text-sm text-amber-800">{l("calendarTruncated")}</p>}
          {scale === "day" && <DayView tasks={tasks} fmtLocale={fmtLocale} />}
          {scale === "week" && <WeekView start={start} tasks={tasks} fmtLocale={fmtLocale} onDay={openDay} />}
          {scale === "month" && <MonthView month={start} tasks={tasks} fmtLocale={fmtLocale} onDay={openDay} />}
          {scale === "quarter" && <QuarterView start={start} tasks={tasks} fmtLocale={fmtLocale} onDay={openDay} onMonth={openMonth} />}
          {scale === "year" && <YearView year={start.getFullYear()} tasks={tasks} fmtLocale={fmtLocale} onDay={openDay} onMonth={openMonth} />}
          {tasks === null && <p className="p-3 text-sm text-slate-500">…</p>}
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-slate-500">{l("kanbanHint")}</p>
          <div className="grid gap-3 overflow-x-auto pb-2 md:grid-cols-3 xl:grid-cols-6">
            {COLUMNS.map((status) => {
              const items = (tasks ?? []).filter((t) => t.status === status);
              return (
                <section key={status} className="flex min-w-56 flex-col rounded-xl bg-slate-100 p-2">
                  <h2 className="mb-2 flex items-center justify-between px-1 text-sm font-semibold text-slate-700">
                    {tx(`s_${status}`)}
                    <span className="rounded-full bg-white px-2 text-xs text-slate-500">{items.length}</span>
                  </h2>
                  <div className="space-y-2">
                    {tasks === null ? (
                      <p className="px-1 text-xs text-slate-400">…</p>
                    ) : items.length === 0 ? (
                      <p className="px-1 text-xs text-slate-400">{l("emptyColumn")}</p>
                    ) : (
                      items.map((task) => <TaskCard key={task.id} task={task} fmtLocale={fmtLocale} showDate />)
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/** Titre de la période : « samedi 5 décembre 2026 », « Semaine du 30 nov. au 6 déc. 2026 », « 4e trimestre 2026 »… */
function periodTitle(scale: Scale, start: Date, end: Date, locale: string, fmtLocale: string, l: (k: LKey) => string): string {
  switch (scale) {
    case "day":
      return start.toLocaleDateString(fmtLocale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    case "week": {
      const last = addDays(end, -1);
      const a = start.toLocaleDateString(fmtLocale, { day: "numeric", month: "short" });
      const b = last.toLocaleDateString(fmtLocale, { day: "numeric", month: "short", year: "numeric" });
      return `${l("weekFrom")} ${a} ${l("weekTo")} ${b}`;
    }
    case "month":
      return start.toLocaleDateString(fmtLocale, { month: "long", year: "numeric" });
    case "quarter": {
      const n = Math.floor(start.getMonth() / 3) + 1;
      const y = start.getFullYear();
      if (locale === "en") return `Q${n} ${y}`;
      return `${n === 1 ? "1er" : `${n}e`} trimestre ${y}`;
    }
    case "year":
      return String(start.getFullYear());
  }
}

function useByDay(tasks: Task[] | null) {
  return useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of tasks ?? []) {
      if (!t.due_at) continue;
      const k = dayKey(new Date(t.due_at));
      map.set(k, [...(map.get(k) ?? []), t]);
    }
    return map;
  }, [tasks]);
}

const chipColor = (t: Task) =>
  t.is_overdue ? "bg-red-50 text-red-800" : t.status === "validated" ? "bg-emerald-50 text-emerald-900" : "bg-slate-50 text-slate-800";

function TaskChip({ task, time, fmtLocale }: { task: Task; time?: boolean; fmtLocale?: string }) {
  return (
    <Link
      href={`/taches/${task.id}`}
      title={task.title}
      className={`block truncate rounded border-l-4 px-1.5 py-0.5 text-xs hover:bg-slate-100 ${DOT[task.status]} ${chipColor(task)}`}
    >
      {time && task.due_at && (
        <span className="mr-1 tabular-nums opacity-70">{new Date(task.due_at).toLocaleTimeString(fmtLocale, { hour: "2-digit", minute: "2-digit" })}</span>
      )}
      {task.title}
    </Link>
  );
}

function TaskCard({ task, fmtLocale, showDate, showStatus }: { task: Task; fmtLocale: string; showDate?: boolean; showStatus?: boolean }) {
  const { l } = useL();
  return (
    <Link
      href={`/taches/${task.id}`}
      className={`block rounded-lg border border-l-4 border-slate-200 bg-white p-2 text-sm shadow-sm hover:border-[var(--brand)] ${DOT[task.status]}`}
    >
      <div className="font-medium leading-snug">{task.title}</div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
        {showStatus && <StatusBadge status={task.status} />}
        <PriorityLabel priority={task.priority} />
        <span>
          {task.due_at
            ? showDate
              ? new Date(task.due_at).toLocaleDateString(fmtLocale, { day: "2-digit", month: "short" })
              : new Date(task.due_at).toLocaleTimeString(fmtLocale, { hour: "2-digit", minute: "2-digit" })
            : l("noDueDate")}
        </span>
        {task.is_overdue && <OverdueBadge />}
      </div>
      <div className="mt-1 truncate text-xs text-slate-500">
        {task.assignees?.find((a) => a.role === "responsible")?.name} · {task.organization_unit?.name}
      </div>
    </Link>
  );
}

/** Vue jour : toutes les échéances du jour, avec l'heure, le statut et le responsable. */
function DayView({ tasks, fmtLocale }: { tasks: Task[] | null; fmtLocale: string }) {
  const { l } = useL();
  if (tasks === null) return null;
  const sorted = [...tasks].filter((t) => t.due_at).sort((a, b) => (a.due_at! < b.due_at! ? -1 : 1));
  if (sorted.length === 0) return <p className="p-6 text-center text-sm text-slate-500">{l("dayEmpty")}</p>;
  return (
    <div className="grid gap-2 p-3 md:grid-cols-2 xl:grid-cols-3">
      {sorted.map((t) => (
        <TaskCard key={t.id} task={t} fmtLocale={fmtLocale} showStatus />
      ))}
    </div>
  );
}

function DayNumber({ d, onDay, today }: { d: Date; onDay: (d: Date) => void; today: boolean }) {
  return (
    <button
      onClick={() => onDay(d)}
      className={`rounded-full px-1.5 py-0.5 text-xs hover:bg-slate-200 ${today ? "bg-[var(--brand)] font-bold text-white hover:bg-[var(--brand)]" : ""}`}
    >
      {d.getDate()}
    </button>
  );
}

/** Vue semaine : sept colonnes du lundi au dimanche, toutes les tâches affichées avec leur heure. */
function WeekView({ start, tasks, fmtLocale, onDay }: { start: Date; tasks: Task[] | null; fmtLocale: string; onDay: (d: Date) => void }) {
  const byDay = useByDay(tasks);
  const todayKey = dayKey(new Date());
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-[52rem] grid-cols-7">
        {days.map((d) => {
          const k = dayKey(d);
          const items = byDay.get(k) ?? [];
          return (
            <div key={k} className="min-h-64 border-r border-slate-100 p-1.5">
              <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-1 text-xs font-medium uppercase text-slate-500">
                <span>{d.toLocaleDateString(fmtLocale, { weekday: "short" })}</span>
                <DayNumber d={d} onDay={onDay} today={k === todayKey} />
              </div>
              <div className="space-y-1">
                {items.map((t) => (
                  <TaskChip key={t.id} task={t} time fmtLocale={fmtLocale} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Vue mois : grille du lundi au dimanche couvrant tout le mois. */
function MonthView({ month, tasks, fmtLocale, onDay }: { month: Date; tasks: Task[] | null; fmtLocale: string; onDay: (d: Date) => void }) {
  const { l } = useL();
  const byDay = useByDay(tasks);
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const gridStart = startOfWeek(first);
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = Math.ceil(((first.getDay() + 6) % 7 + daysInMonth) / 7) * 7;
  const days = Array.from({ length: cells }, (_, i) => addDays(gridStart, i));
  const weekdayNames = days.slice(0, 7).map((d) => d.toLocaleDateString(fmtLocale, { weekday: "short" }));
  const todayKey = dayKey(new Date());

  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-[44rem] grid-cols-7">
        {weekdayNames.map((n) => (
          <div key={n} className="border-b border-slate-200 p-2 text-center text-xs font-medium uppercase text-slate-500">
            {n}
          </div>
        ))}
        {days.map((d) => {
          const k = dayKey(d);
          const items = byDay.get(k) ?? [];
          const inMonth = d.getMonth() === month.getMonth();
          return (
            <div key={k} className={`min-h-28 border-b border-r border-slate-100 p-1.5 ${inMonth ? "" : "bg-slate-50 text-slate-400"}`}>
              <div className="mb-1 text-right">
                <DayNumber d={d} onDay={onDay} today={k === todayKey} />
              </div>
              <div className="space-y-1">
                {items.slice(0, 3).map((t) => (
                  <TaskChip key={t.id} task={t} />
                ))}
                {items.length > 3 && (
                  <button onClick={() => onDay(d)} className="px-1 text-xs text-[var(--brand)] hover:underline">
                    +{items.length - 3} {l("more")}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MonthHeader({ month, items, fmtLocale, onMonth }: { month: Date; items: Task[]; fmtLocale: string; onMonth: (d: Date) => void }) {
  const { l } = useL();
  const overdue = items.filter((t) => t.is_overdue).length;
  return (
    <div className="mb-2 flex flex-wrap items-baseline justify-between gap-1">
      <button onClick={() => onMonth(month)} className="font-semibold capitalize text-slate-800 hover:text-[var(--brand)] hover:underline">
        {month.toLocaleDateString(fmtLocale, { month: "long" })}
      </button>
      <span className="text-xs text-slate-500">
        {items.length} {l("tasksCount")}
        {overdue > 0 && <span className="ml-1 font-medium text-red-700">· {overdue} {l("overdueCount")}</span>}
      </span>
    </div>
  );
}

/** Vue trimestre : les trois mois côte à côte, échéances listées jour par jour. */
function QuarterView({
  start,
  tasks,
  fmtLocale,
  onDay,
  onMonth,
}: {
  start: Date;
  tasks: Task[] | null;
  fmtLocale: string;
  onDay: (d: Date) => void;
  onMonth: (d: Date) => void;
}) {
  const months = [0, 1, 2].map((i) => new Date(start.getFullYear(), start.getMonth() + i, 1));
  const byDay = useByDay(tasks);
  return (
    <div className="grid gap-3 p-3 lg:grid-cols-3">
      {months.map((m) => {
        const days = Array.from({ length: new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate() }, (_, i) => new Date(m.getFullYear(), m.getMonth(), i + 1));
        const withTasks = days.filter((d) => byDay.has(dayKey(d)));
        const items = withTasks.flatMap((d) => byDay.get(dayKey(d)) ?? []);
        return (
          <section key={m.getMonth()} className="rounded-lg border border-slate-200 p-2">
            <MonthHeader month={m} items={items} fmtLocale={fmtLocale} onMonth={onMonth} />
            {tasks !== null && withTasks.length === 0 && <p className="text-xs text-slate-400">—</p>}
            <div className="space-y-2">
              {withTasks.map((d) => (
                <div key={dayKey(d)} className="flex gap-2">
                  <button
                    onClick={() => onDay(d)}
                    className="w-12 shrink-0 self-start py-0.5 text-left text-xs font-medium tabular-nums text-slate-500 hover:text-[var(--brand)] hover:underline"
                  >
                    {d.toLocaleDateString(fmtLocale, { weekday: "short", day: "2-digit" })}
                  </button>
                  <div className="min-w-0 flex-1 space-y-1">
                    {(byDay.get(dayKey(d)) ?? []).map((t) => (
                      <TaskChip key={t.id} task={t} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/** Vue année : douze petits calendriers ; la couleur d'un jour indique le nombre d'échéances. */
function YearView({
  year,
  tasks,
  fmtLocale,
  onDay,
  onMonth,
}: {
  year: number;
  tasks: Task[] | null;
  fmtLocale: string;
  onDay: (d: Date) => void;
  onMonth: (d: Date) => void;
}) {
  const { l } = useL();
  const byDay = useByDay(tasks);
  const todayKey = dayKey(new Date());
  const weekdayLetters = Array.from({ length: 7 }, (_, i) => addDays(new Date(2024, 0, 1), i).toLocaleDateString(fmtLocale, { weekday: "narrow" }));
  return (
    <div className="space-y-2 p-3">
      <p className="text-xs text-slate-500">{l("openDayHint")}</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 12 }, (_, mi) => {
          const m = new Date(year, mi, 1);
          const daysInMonth = new Date(year, mi + 1, 0).getDate();
          const offset = (m.getDay() + 6) % 7;
          const items = Array.from({ length: daysInMonth }, (_, i) => byDay.get(dayKey(new Date(year, mi, i + 1))) ?? []).flat();
          return (
            <section key={mi} className="rounded-lg border border-slate-200 p-2">
              <MonthHeader month={m} items={items} fmtLocale={fmtLocale} onMonth={onMonth} />
              <div className="grid grid-cols-7 gap-0.5 text-center text-[11px]">
                {weekdayLetters.map((w, i) => (
                  <div key={i} className="text-slate-400">
                    {w}
                  </div>
                ))}
                {Array.from({ length: offset }, (_, i) => (
                  <div key={`e${i}`} />
                ))}
                {Array.from({ length: daysInMonth }, (_, i) => {
                  const d = new Date(year, mi, i + 1);
                  const k = dayKey(d);
                  const dayItems = byDay.get(k) ?? [];
                  const n = dayItems.length;
                  const late = dayItems.some((t) => t.is_overdue);
                  const shade =
                    n === 0 ? "text-slate-600 hover:bg-slate-100" : n === 1 ? "bg-sky-100 text-sky-900" : n <= 3 ? "bg-sky-300 text-sky-950" : "bg-sky-600 text-white";
                  return (
                    <button
                      key={k}
                      onClick={() => onDay(d)}
                      title={n > 0 ? `${n} ${l("tasksCount")}${late ? ` · ${l("overdueCount")}` : ""}` : undefined}
                      className={`rounded py-0.5 tabular-nums ${shade} ${late ? "ring-2 ring-red-500" : ""} ${k === todayKey ? "font-bold underline" : ""}`}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
