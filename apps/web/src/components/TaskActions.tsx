"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ApiError, api, formatDate, type OrganizationUnit, type Task, type User } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { DownloadButton } from "@/lib/lot4";
import { useTA } from "@/lib/taskActionsI18n";

/** Envoie une action sur la tâche ; renvoie true si elle a réussi (le message est affiché par la page). */
export type TaskAction = (path: string, method: string, body?: object) => Promise<boolean>;

const field = "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm";

/** ISO → valeur d'un champ datetime-local, à l'heure locale du navigateur. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const toIso = (local: string) => (local ? new Date(local).toISOString() : null);

function flatten(units: OrganizationUnit[], depth = 0): { unit: OrganizationUnit; depth: number }[] {
  return units.flatMap((u) => [{ unit: u, depth }, ...flatten(u.children ?? [], depth + 1)]);
}

/**
 * Personnes que l'on peut mettre sur la tâche : tous les utilisateurs actifs si l'on a le droit
 * de les voir, sinon les membres de la structure de la tâche (cas d'un agent qui délègue).
 */
function usePeople(unitId: string | undefined, enabled: boolean) {
  const [people, setPeople] = useState<User[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    api<User[]>("users?per_page=100&status=active")
      .then((r) => setPeople(r.data))
      .catch(() =>
        unitId
          ? api<User[]>(`organization-units/${unitId}/members?per_page=100`)
              .then((r) => setPeople(r.data))
              .catch(() => setPeople([]))
          : setPeople([]),
      );
  }, [unitId, enabled]);
  return people;
}

/* ---------- Documents joints ---------- */

type Attachment = {
  id: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  uploaded_by: { id: string; name: string };
  created_at: string;
};

function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / 1024 / 1024).toFixed(1)} Mo`;
}

export function AttachmentsSection({ taskId, canAttach, onChange }: { taskId: string; canAttach: boolean; onChange?: () => void }) {
  const ta = useTA();
  const { locale } = useI18n();
  const [items, setItems] = useState<Attachment[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const load = () => {
    api<Attachment[]>(`tasks/${taskId}/attachments`)
      .then((r) => setItems(r.data))
      .catch(() => setItems([]));
  };
  useEffect(load, [taskId]);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.append("file", file);
    try {
      await api(`tasks/${taskId}/attachments`, { method: "POST", body: form });
      load();
      onChange?.();
    } catch (err) {
      if (err instanceof ApiError) {
        const details = err.body?.errors ? Object.values(err.body.errors).flat().join(" ") : "";
        setError(`${err.body?.message ?? ""} ${details}`.trim());
      } else {
        setError(String(err));
      }
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-semibold">{ta("documents")}</h2>
        {canAttach && (
          <>
            <input
              ref={input}
              type="file"
              className="hidden"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.jpg,.jpeg,.png,.zip"
              onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
            />
            <button type="button" disabled={busy} onClick={() => input.current?.click()} className="btn-secondary disabled:opacity-60">
              {busy ? ta("uploading") : `+ ${ta("addDocument")}`}
            </button>
          </>
        )}
      </div>
      {error && <p className="mb-2 rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}
      {items.length === 0 ? (
        <p className="text-sm text-slate-500">{ta("noDocuments")}</p>
      ) : (
        <ul className="divide-y divide-slate-100 text-sm">
          {items.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="min-w-0">
                <div className="truncate font-medium">📎 {a.file_name}</div>
                <div className="text-xs text-slate-500">
                  {humanSize(a.file_size)} · {ta("uploadedBy")} {a.uploaded_by.name} · {formatDate(a.created_at, locale)}
                </div>
              </div>
              <DownloadButton path={`tasks/${taskId}/attachments/${a.id}`} label={ta("download")} className="btn-secondary" />
            </li>
          ))}
        </ul>
      )}
      {canAttach && <p className="mt-2 text-xs text-slate-400">{ta("allowedFiles")}</p>}
    </section>
  );
}

/* ---------- Gestion : modifier, reporter, déléguer, transférer, collaborateurs ---------- */

type Panel = "edit" | "postpone" | "delegate" | "transfer" | "collaborator" | null;

export function TaskManagePanel({ task, act }: { task: Task; act: TaskAction }) {
  const ta = useTA();
  const [panel, setPanel] = useState<Panel>(null);
  const canUpdate = !!task.can?.update;
  const canDelegate = !!task.can?.delegate;
  const people = usePeople(task.organization_unit?.id, canUpdate || canDelegate);
  const [units, setUnits] = useState<{ unit: OrganizationUnit; depth: number }[]>([]);

  useEffect(() => {
    if (panel === "transfer" && units.length === 0) {
      api<OrganizationUnit[]>("organization-units?tree=1").then((r) => setUnits(flatten(r.data)));
    }
  }, [panel, units.length]);

  if (!canUpdate && !canDelegate && !task.can?.create_subtask) return null;

  const onTask = new Set(task.assignees?.map((a) => a.user_id));
  const responsibleId = task.assignees?.find((a) => a.role === "responsible")?.user_id;

  const toggle = (p: Panel) => setPanel(panel === p ? null : p);
  const close = (ok: boolean) => ok && setPanel(null);

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-slate-700">{ta("manage")}</h2>
      <div className="flex flex-wrap gap-2">
        {canUpdate && (
          <>
            <TabButton active={panel === "edit"} onClick={() => toggle("edit")}>
              ✏️ {ta("edit")}
            </TabButton>
            <TabButton active={panel === "postpone"} onClick={() => toggle("postpone")}>
              📅 {ta("postpone")}
            </TabButton>
            <TabButton active={panel === "collaborator"} onClick={() => toggle("collaborator")}>
              👥 {ta("addCollaborator")}
            </TabButton>
          </>
        )}
        {canDelegate && (
          <TabButton active={panel === "delegate"} onClick={() => toggle("delegate")}>
            🤝 {ta("delegate")}
          </TabButton>
        )}
        {canUpdate && (
          <TabButton active={panel === "transfer"} onClick={() => toggle("transfer")}>
            🔀 {ta("transfer")}
          </TabButton>
        )}
        {task.can?.create_subtask && (
          <Link href={`/taches/nouvelle?parent=${task.id}`} className="btn-secondary">
            ➕ {ta("addSubtask")}
          </Link>
        )}
      </div>

      {panel === "edit" && <EditForm task={task} act={act} onClose={close} />}

      {panel === "postpone" && <PostponeForm task={task} act={act} onClose={close} />}

      {panel === "collaborator" && (
        <PersonForm
          title={ta("addCollaborator")}
          people={people}
          exclude={onTask}
          submitLabel={ta("addCollaborator")}
          onSubmit={(userId) => act("assignments", "POST", { user_id: userId, role: "collaborator" }).then(close)}
        />
      )}

      {panel === "delegate" && (
        <PersonForm
          title={ta("delegateTitle")}
          hint={ta("delegateHint")}
          people={people}
          exclude={new Set(responsibleId ? [responsibleId] : [])}
          submitLabel={ta("delegate")}
          onSubmit={(userId) => act("assignments", "POST", { user_id: userId, role: "responsible" }).then(close)}
        />
      )}

      {panel === "transfer" && <TransferForm task={task} units={units} act={act} onClose={close} />}
    </section>
  );
}

/** Liste des collaborateurs, avec possibilité d'en retirer pour un gestionnaire. */
export function CollaboratorList({ task, act }: { task: Task; act: TaskAction }) {
  const ta = useTA();
  const { t } = useI18n();
  const collaborators = task.assignees?.filter((a) => a.role === "collaborator") ?? [];
  if (collaborators.length === 0) return null;
  return (
    <div className="flex justify-between gap-3">
      <span className="text-slate-500">{t("collaborators")}</span>
      <ul className="space-y-0.5 text-right">
        {collaborators.map((c) => (
          <li key={c.assignment_id}>
            {c.name}
            {task.can?.update && (
              <button
                type="button"
                title={ta("remove")}
                onClick={() => window.confirm(ta("removeConfirm")) && act(`assignments/${c.assignment_id}`, "DELETE")}
                className="ml-2 text-xs text-slate-400 hover:text-red-600"
              >
                ✕
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={active ? "btn" : "btn-secondary"}>
      {children}
    </button>
  );
}

function FormShell({ title, hint, onSubmit, children }: { title: string; hint?: string; onSubmit: () => void; children: React.ReactNode }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm"
    >
      <h3 className="font-semibold">{title}</h3>
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
      {children}
    </form>
  );
}

function EditForm({ task, act, onClose }: { task: Task; act: TaskAction; onClose: (ok: boolean) => void }) {
  const ta = useTA();
  const { t: label, tx } = useI18n();
  const [form, setForm] = useState({
    title: task.title,
    description: task.description ?? "",
    expected_result: task.expected_result ?? "",
    task_type: task.task_type,
    priority: task.priority,
    start_at: toLocalInput(task.start_at),
  });
  return (
    <FormShell
      title={ta("editTitle")}
      onSubmit={() =>
        act("", "PUT", {
          ...form,
          description: form.description || null,
          expected_result: form.expected_result || null,
          start_at: toIso(form.start_at),
        }).then(onClose)
      }
    >
      <label className="block">
        <span className="mb-1 block text-slate-600">{label("title")} *</span>
        <input required className={field} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
      </label>
      <label className="block">
        <span className="mb-1 block text-slate-600">{label("description")}</span>
        <textarea rows={3} className={field} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
      </label>
      <label className="block">
        <span className="mb-1 block text-slate-600">{label("expectedResult")}</span>
        <input className={field} value={form.expected_result} onChange={(e) => setForm({ ...form, expected_result: e.target.value })} />
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className="mb-1 block text-slate-600">{label("type")}</span>
          <select className={field} value={form.task_type} onChange={(e) => setForm({ ...form, task_type: e.target.value as Task["task_type"] })}>
            {["administrative", "operational"].map((v) => (
              <option key={v} value={v}>
                {tx(`t_${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-slate-600">{label("priority")}</span>
          <select className={field} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as Task["priority"] })}>
            {["low", "normal", "high", "critical"].map((v) => (
              <option key={v} value={v}>
                {tx(`p_${v}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-slate-600">{label("startAt")}</span>
          <input type="datetime-local" className={field} value={form.start_at} onChange={(e) => setForm({ ...form, start_at: e.target.value })} />
        </label>
      </div>
      <button className="btn">{label("save")}</button>
    </FormShell>
  );
}

function PostponeForm({ task, act, onClose }: { task: Task; act: TaskAction; onClose: (ok: boolean) => void }) {
  const ta = useTA();
  const { t } = useI18n();
  const [due, setDue] = useState(toLocalInput(task.due_at));
  const [reason, setReason] = useState("");
  const reasonRequired = !!task.due_at;
  return (
    <FormShell title={ta("postpone")} onSubmit={() => act("", "PUT", { due_at: toIso(due), due_at_reason: reason || undefined }).then(onClose)}>
      <label className="block">
        <span className="mb-1 block text-slate-600">{ta("newDueAt")} *</span>
        <input required type="datetime-local" className={field} value={due} onChange={(e) => setDue(e.target.value)} />
      </label>
      <label className="block">
        <span className="mb-1 block text-slate-600">{ta("postponeReason")}</span>
        <textarea required={reasonRequired} rows={2} className={field} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      <button className="btn">{t("save")}</button>
    </FormShell>
  );
}

function TransferForm({
  task,
  units,
  act,
  onClose,
}: {
  task: Task;
  units: { unit: OrganizationUnit; depth: number }[];
  act: TaskAction;
  onClose: (ok: boolean) => void;
}) {
  const ta = useTA();
  const [unitId, setUnitId] = useState("");
  const [reason, setReason] = useState("");
  return (
    <FormShell
      title={ta("transferTitle")}
      onSubmit={() => act("", "PUT", { organization_unit_id: unitId, transfer_reason: reason || undefined }).then(onClose)}
    >
      <label className="block">
        <span className="mb-1 block text-slate-600">{ta("targetUnit")} *</span>
        <select required className={field} value={unitId} onChange={(e) => setUnitId(e.target.value)}>
          <option value="">{ta("choose")}</option>
          {units
            .filter(({ unit }) => unit.id !== task.organization_unit?.id)
            .map(({ unit, depth }) => (
              <option key={unit.id} value={unit.id}>
                {"  ".repeat(depth)}
                {unit.name}
              </option>
            ))}
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block text-slate-600">{ta("transferReason")}</span>
        <textarea rows={2} className={field} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      <button className="btn">{ta("transfer")}</button>
    </FormShell>
  );
}

function PersonForm({
  title,
  hint,
  people,
  exclude,
  submitLabel,
  onSubmit,
}: {
  title: string;
  hint?: string;
  people: User[] | null;
  exclude: Set<string | undefined>;
  submitLabel: string;
  onSubmit: (userId: string) => void;
}) {
  const ta = useTA();
  const { t } = useI18n();
  const [userId, setUserId] = useState("");
  const choices = (people ?? []).filter((p) => !exclude.has(p.id));
  return (
    <FormShell title={title} hint={hint} onSubmit={() => userId && onSubmit(userId)}>
      {people === null ? (
        <p className="text-slate-500">{t("loading")}</p>
      ) : choices.length === 0 ? (
        <p className="text-slate-500">{ta("noPeople")}</p>
      ) : (
        <>
          <select required className={field} value={userId} onChange={(e) => setUserId(e.target.value)}>
            <option value="">{ta("choose")}</option>
            {choices.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button className="btn">{submitLabel}</button>
        </>
      )}
    </FormShell>
  );
}
