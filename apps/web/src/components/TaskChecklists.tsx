"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError, api, formatDate } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useTA } from "@/lib/taskActionsI18n";

export type ChecklistItem = {
  id: string;
  title: string;
  is_completed: boolean;
  completed_by: { id: string; name: string } | null;
  completed_at: string | null;
};
export type Checklist = { id: string; title: string; is_required: boolean; total: number; completed: number; items: ChecklistItem[] };

function errorText(err: unknown): string {
  if (err instanceof ApiError) {
    const details = err.body?.errors ? Object.values(err.body.errors).flat().join(" ") : "";
    return `${err.body?.message ?? ""} ${details}`.trim();
  }
  return String(err);
}

/**
 * Listes de contrôle de la tâche. canEdit : créer des listes et cocher ;
 * canManage : rendre une liste obligatoire (bloque la soumission tant qu'elle n'est pas cochée).
 */
export function ChecklistsSection({
  taskId,
  canEdit,
  canManage,
  onChange,
}: {
  taskId: string;
  canEdit: boolean;
  canManage: boolean;
  onChange?: () => void;
}) {
  const ta = useTA();
  const { locale } = useI18n();
  const [lists, setLists] = useState<Checklist[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [required, setRequired] = useState(false);
  const [newItems, setNewItems] = useState<Record<string, string>>({});

  useEffect(() => {
    api<Checklist[]>(`tasks/${taskId}/checklists`)
      .then((r) => setLists(r.data))
      .catch(() => setLists([]));
  }, [taskId]);

  async function send(path: string, method: string, body?: object): Promise<boolean> {
    setError(null);
    try {
      const r = await api<Checklist[]>(`tasks/${taskId}/${path}`, { method, body: body ? JSON.stringify(body) : undefined });
      setLists(r.data);
      onChange?.();
      return true;
    } catch (err) {
      setError(errorText(err));
      return false;
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-semibold">{ta("checklists")}</h2>
        {canEdit && !adding && (
          <button type="button" onClick={() => setAdding(true)} className="btn-secondary">
            + {ta("addChecklist")}
          </button>
        )}
      </div>
      {error && <p className="mb-2 rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}

      {adding && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!title.trim()) return;
            if (await send("checklists", "POST", { title, is_required: required })) {
              setTitle("");
              setRequired(false);
              setAdding(false);
            }
          }}
          className="mb-4 space-y-2 rounded-lg bg-slate-50 p-3 text-sm"
        >
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={ta("checklistTitle")}
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          {canManage && (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} />
              {ta("checklistRequired")}
            </label>
          )}
          <div className="flex gap-2">
            <button className="btn">{ta("create")}</button>
            <button type="button" onClick={() => setAdding(false)} className="btn-secondary">
              {ta("cancel")}
            </button>
          </div>
        </form>
      )}

      {lists.length === 0 && !adding ? (
        <p className="text-sm text-slate-500">{ta("noChecklists")}</p>
      ) : (
        <div className="space-y-4">
          {lists.map((list) => {
            const pct = list.total ? Math.round((list.completed / list.total) * 100) : 0;
            const removable = canEdit && (!list.is_required || canManage);
            return (
              <div key={list.id} className="text-sm">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-medium">
                    {list.title}
                    {list.is_required && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-normal text-amber-800">{ta("required")}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-500">
                    <span>
                      {list.completed}/{list.total}
                    </span>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => send(`checklists/${list.id}`, "PUT", { is_required: !list.is_required })}
                        className="text-[var(--brand)] hover:underline"
                      >
                        {list.is_required ? ta("makeOptional") : ta("makeRequired")}
                      </button>
                    )}
                    {removable && (
                      <button
                        type="button"
                        onClick={() => window.confirm(ta("deleteChecklistConfirm")) && send(`checklists/${list.id}`, "DELETE")}
                        className="text-red-700 hover:underline"
                      >
                        {ta("remove")}
                      </button>
                    )}
                  </div>
                </div>
                <div className="mb-2 h-1.5 rounded bg-slate-100">
                  <div className="h-1.5 rounded bg-emerald-600" style={{ width: `${pct}%` }} />
                </div>
                <ul className="space-y-1">
                  {list.items.map((item) => (
                    <li key={item.id} className="group flex items-start gap-2">
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={item.is_completed}
                        disabled={!canEdit}
                        aria-label={item.title}
                        onChange={(e) => send(`checklist-items/${item.id}`, "PATCH", { is_completed: e.target.checked })}
                      />
                      <div className="min-w-0 flex-1">
                        <span className={item.is_completed ? "text-slate-400 line-through" : ""}>{item.title}</span>
                        {item.completed_by && (
                          <span className="ml-2 text-xs text-slate-400">
                            {item.completed_by.name} · {formatDate(item.completed_at, locale)}
                          </span>
                        )}
                      </div>
                      {removable && (
                        <button
                          type="button"
                          onClick={() => send(`checklist-items/${item.id}`, "DELETE")}
                          className="text-xs text-slate-400 opacity-0 hover:text-red-700 group-hover:opacity-100"
                          aria-label={ta("remove")}
                        >
                          ✕
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
                {canEdit && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const value = (newItems[list.id] ?? "").trim();
                      if (value && (await send(`checklists/${list.id}/items`, "POST", { title: value }))) {
                        setNewItems((s) => ({ ...s, [list.id]: "" }));
                      }
                    }}
                    className="mt-1 flex gap-2"
                  >
                    <input
                      value={newItems[list.id] ?? ""}
                      onChange={(e) => setNewItems((s) => ({ ...s, [list.id]: e.target.value }))}
                      placeholder={`+ ${ta("addItem")}`}
                      className="flex-1 rounded-md border border-transparent px-2 py-1 text-sm hover:border-slate-200 focus:border-slate-300"
                    />
                  </form>
                )}
              </div>
            );
          })}
        </div>
      )}
      {canManage && <p className="mt-3 text-xs text-slate-400">{ta("requiredHint")}</p>}
    </section>
  );
}

/* ---------- Commentaires avec mentions « @ » ---------- */

export type TaskComment = {
  id: string;
  content: string;
  author: { name: string };
  mentions?: { id: string; name: string }[];
  created_at: string;
};

type Person = { id: string; name: string };

/** Met en évidence les « @Nom » des personnes mentionnées. */
export function CommentText({ comment }: { comment: TaskComment }) {
  const names = (comment.mentions ?? []).map((m) => `@${m.name}`).sort((a, b) => b.length - a.length);
  if (names.length === 0) return <p className="whitespace-pre-wrap">{comment.content}</p>;
  const escaped = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const parts = comment.content.split(new RegExp(`(${escaped.join("|")})`, "g"));
  return (
    <p className="whitespace-pre-wrap">
      {parts.map((p, i) =>
        names.includes(p) ? (
          <span key={i} className="rounded bg-blue-100 px-0.5 font-medium text-blue-800">
            {p}
          </span>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </p>
  );
}

export function CommentsSection({ taskId, comments, onPosted }: { taskId: string; comments: TaskComment[]; onPosted: () => void }) {
  const { t, locale } = useI18n();
  const ta = useTA();
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<Person[]>([]);
  const [query, setQuery] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<Person[]>([]);
  const [active, setActive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (query === null) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      api<Person[]>(`tasks/${taskId}/mentionable?search=${encodeURIComponent(query)}`)
        .then((r) => {
          setSuggestions(r.data);
          setActive(0);
        })
        .catch(() => setSuggestions([]));
    }, 150);
    return () => clearTimeout(timer);
  }, [query, taskId]);

  function onType(value: string, caret: number) {
    setText(value);
    const match = /(^|\s)@([^\s@]{0,30})$/.exec(value.slice(0, caret));
    setQuery(match ? match[2] : null);
  }

  function choose(p: Person) {
    const el = box.current;
    const caret = el?.selectionStart ?? text.length;
    const before = text.slice(0, caret).replace(/@([^\s@]{0,30})$/, `@${p.name} `);
    const next = before + text.slice(caret);
    setText(next);
    setPicked((list) => (list.some((x) => x.id === p.id) ? list : [...list, p]));
    setQuery(null);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(before.length, before.length);
    });
  }

  async function submit() {
    if (!text.trim()) return;
    setError(null);
    const mentions = picked.filter((p) => text.includes(`@${p.name}`)).map((p) => p.id);
    try {
      await api(`tasks/${taskId}/comments`, { method: "POST", body: JSON.stringify({ content: text, mentions }) });
      setText("");
      setPicked([]);
      onPosted();
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="mb-3 font-semibold">{t("comments")}</h2>
      <ul className="space-y-3">
        {comments.map((c) => (
          <li key={c.id} className="rounded-lg bg-slate-50 p-3 text-sm">
            <div className="mb-1 text-xs text-slate-500">
              <strong className="text-slate-700">{c.author.name}</strong> · {formatDate(c.created_at, locale)}
            </div>
            <CommentText comment={c} />
          </li>
        ))}
      </ul>
      {error && <p className="mt-2 rounded bg-red-50 p-2 text-sm text-red-700">{error}</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="relative mt-3 flex items-start gap-2"
      >
        <div className="relative flex-1">
          <textarea
            ref={box}
            rows={2}
            value={text}
            onChange={(e) => onType(e.target.value, e.target.selectionStart)}
            onKeyDown={(e) => {
              if (query !== null && suggestions.length > 0) {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActive((a) => (a + 1) % suggestions.length);
                  return;
                }
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActive((a) => (a - 1 + suggestions.length) % suggestions.length);
                  return;
                }
                if (e.key === "Enter" || e.key === "Tab") {
                  e.preventDefault();
                  choose(suggestions[active]);
                  return;
                }
                if (e.key === "Escape") {
                  setQuery(null);
                  return;
                }
              }
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder={`${t("addComment")} — ${ta("mentionHint")}`}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          {query !== null && suggestions.length > 0 && (
            <ul role="listbox" className="absolute bottom-full left-0 z-10 mb-1 w-64 rounded-md border border-slate-200 bg-white py-1 text-sm shadow-lg">
              {suggestions.map((p, i) => (
                <li key={p.id} role="option" aria-selected={i === active}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      choose(p);
                    }}
                    className={`block w-full px-3 py-1.5 text-left ${i === active ? "bg-blue-50 text-blue-800" : "hover:bg-slate-50"}`}
                  >
                    @{p.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button className="btn">{t("send")}</button>
      </form>
    </section>
  );
}
