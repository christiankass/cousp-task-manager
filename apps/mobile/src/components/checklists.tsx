import { useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Button, Chip, colors, styles } from "@/components/ui";
import { ApiError, api, type Person } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

type ChecklistItem = { id: string; title: string; is_completed: boolean; completed_by: { name: string } | null };
type Checklist = { id: string; title: string; is_required: boolean; total: number; completed: number; items: ChecklistItem[] };

/** Listes de contrôle de la tâche : cocher, ajouter des éléments ou une liste. */
export function Checklists({ taskId, canEdit, canManage }: { taskId: string; canEdit: boolean; canManage: boolean }) {
  const { t, locale } = useI18n();
  const [lists, setLists] = useState<Checklist[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [newItem, setNewItem] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [required, setRequired] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Checklist[]>(`tasks/${taskId}/checklists`, { locale })
      .then((r) => setLists(r.data))
      .catch(() => setLists([]));
  }, [taskId, locale]);

  const send = async (path: string, method: string, body?: object) => {
    setBusy(true);
    setError(null);
    try {
      const r = await api<Checklist[]>(`tasks/${taskId}/${path}`, { method, locale, body: body ? JSON.stringify(body) : undefined });
      setLists(r.data);
      return true;
    } catch (e) {
      setError(e instanceof ApiError ? e.details : t("networkError"));
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (lists.length === 0 && !canEdit) return null;

  return (
    <>
      <Text style={styles.h2}>{t("checklists")}</Text>
      {lists.map((list) => (
        <View key={list.id} style={[styles.card, { gap: 8 }]}>
          <View style={styles.row}>
            <Text style={{ color: colors.text, fontWeight: "600", flexShrink: 1 }}>{list.title}</Text>
            <Text style={styles.meta}>
              {list.completed}/{list.total}
            </Text>
          </View>
          {list.is_required && <Text style={{ color: colors.amber, fontSize: 12, fontWeight: "600" }}>{t("checklistRequired")}</Text>}
          {list.items.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: item.is_completed, disabled: !canEdit }}
              disabled={!canEdit || busy}
              onPress={() => send(`checklist-items/${item.id}`, "PATCH", { is_completed: !item.is_completed })}
              style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 }}
            >
              <View
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 6,
                  borderWidth: 2,
                  borderColor: item.is_completed ? colors.green : colors.muted,
                  backgroundColor: item.is_completed ? colors.green : "transparent",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {item.is_completed && <Text style={{ color: "#fff", fontWeight: "700", fontSize: 13 }}>✓</Text>}
              </View>
              <View style={{ flexShrink: 1 }}>
                <Text style={[{ color: colors.text }, item.is_completed && { color: colors.muted, textDecorationLine: "line-through" }]}>{item.title}</Text>
                {item.completed_by && <Text style={[styles.meta, { fontSize: 11 }]}>{item.completed_by.name}</Text>}
              </View>
            </Pressable>
          ))}
          {canEdit && (
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder={t("addItem")}
                value={newItem[list.id] ?? ""}
                onChangeText={(v) => setNewItem((s) => ({ ...s, [list.id]: v }))}
              />
              <Button
                title="+"
                variant="secondary"
                disabled={!(newItem[list.id] ?? "").trim()}
                onPress={async () => {
                  if (await send(`checklists/${list.id}/items`, "POST", { title: newItem[list.id] })) setNewItem((s) => ({ ...s, [list.id]: "" }));
                }}
              />
            </View>
          )}
        </View>
      ))}
      {error && <Text style={styles.error}>{error}</Text>}
      {canEdit && !adding && <Button title={`+ ${t("addChecklist")}`} variant="secondary" onPress={() => setAdding(true)} />}
      {canEdit && adding && (
        <View style={[styles.card, { gap: 8 }]}>
          <TextInput style={styles.input} placeholder={t("checklistTitle")} value={title} onChangeText={setTitle} autoFocus />
          {canManage && (
            <View style={{ flexDirection: "row" }}>
              <Chip label={t("checklistRequired")} selected={required} onPress={() => setRequired(!required)} />
            </View>
          )}
          <Button
            title={t("create")}
            disabled={!title.trim()}
            loading={busy}
            onPress={async () => {
              if (await send("checklists", "POST", { title, is_required: required })) {
                setTitle("");
                setRequired(false);
                setAdding(false);
              }
            }}
          />
          <Button title={t("cancel")} variant="secondary" onPress={() => setAdding(false)} />
        </View>
      )}
    </>
  );
}

/** Suggestions « @ » : personnes qui voient la tâche, filtrées par ce qui suit le dernier @ tapé. */
export function useMentions(taskId: string, text: string) {
  const { locale } = useI18n();
  const [picked, setPicked] = useState<Person[]>([]);
  const [suggestions, setSuggestions] = useState<Person[]>([]);
  const match = /(^|\s)@([^\s@]{0,30})$/.exec(text);
  const query = match ? match[2] : null;

  useEffect(() => {
    if (query === null) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      api<Person[]>(`tasks/${taskId}/mentionable?search=${encodeURIComponent(query)}`, { locale })
        .then((r) => setSuggestions(r.data))
        .catch(() => setSuggestions([]));
    }, 200);
    return () => clearTimeout(timer);
  }, [query, taskId, locale]);

  /** Remplace le « @début » par « @Nom » et retient la personne. */
  const choose = (p: Person): string => {
    setPicked((list) => (list.some((x) => x.id === p.id) ? list : [...list, p]));
    setSuggestions([]);
    return text.replace(/@([^\s@]{0,30})$/, `@${p.name} `);
  };

  const ids = (content: string) => picked.filter((p) => content.includes(`@${p.name}`)).map((p) => p.id);
  const reset = () => setPicked([]);

  return { suggestions: query === null ? [] : suggestions, choose, ids, reset };
}

export function MentionSuggestions({ people, onPick }: { people: Person[]; onPick: (p: Person) => void }) {
  if (people.length === 0) return null;
  return (
    <View style={[styles.card, { paddingVertical: 4 }]}>
      {people.map((p) => (
        <Pressable key={p.id} onPress={() => onPick(p)} style={{ paddingVertical: 8 }}>
          <Text style={{ color: colors.primary, fontWeight: "600" }}>@{p.name}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Texte d'un commentaire, avec les « @Nom » mentionnés mis en évidence. */
export function CommentBody({ content, mentions }: { content: string; mentions?: { name: string }[] }) {
  const names = (mentions ?? []).map((m) => `@${m.name}`).sort((a, b) => b.length - a.length);
  if (names.length === 0) return <Text style={{ color: colors.text, marginTop: 4 }}>{content}</Text>;
  const escaped = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const parts = content.split(new RegExp(`(${escaped.join("|")})`, "g"));
  return (
    <Text style={{ color: colors.text, marginTop: 4 }}>
      {parts.map((p, i) =>
        names.includes(p) ? (
          <Text key={i} style={{ color: colors.primary, fontWeight: "700" }}>
            {p}
          </Text>
        ) : (
          p
        ),
      )}
    </Text>
  );
}
