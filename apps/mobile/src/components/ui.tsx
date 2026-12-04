import { useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View, type ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { Mission, Task } from "@/lib/api";
import { formatDate } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

export const colors = {
  primary: "#0F4C81",
  bg: "#F1F5F9",
  card: "#FFFFFF",
  text: "#0F172A",
  muted: "#64748B",
  border: "#E2E8F0",
  red: "#DC2626",
  green: "#16A34A",
  amber: "#D97706",
};

const statusColors: Record<Task["status"], string> = {
  todo: "#64748B",
  in_progress: "#2563EB",
  on_hold: "#D97706",
  submitted: "#7C3AED",
  validated: "#16A34A",
  rejected: "#DC2626",
};

export const missionColors: Record<Mission["status"], string> = {
  planned: "#64748B",
  in_progress: "#2563EB",
  report_submitted: "#7C3AED",
  completed: "#16A34A",
};

export function Button({
  title,
  onPress,
  variant = "primary",
  disabled,
  loading,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "danger";
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
}) {
  const bg = variant === "primary" ? colors.primary : variant === "danger" ? colors.red : colors.card;
  const fg = variant === "secondary" ? colors.primary : "#fff";
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
        variant === "secondary" && { borderWidth: 1, borderColor: colors.primary },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Badge({ label, color }: { label: string; color: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: color + "1A" }]}>
      <Text style={[styles.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

export function StatusBadge({ status }: { status: Task["status"] }) {
  const { tx } = useI18n();
  return <Badge label={tx(`s_${status}`)} color={statusColors[status]} />;
}

export function TaskRow({ task, onPress }: { task: Task; onPress: () => void }) {
  const { t, tx, locale } = useI18n();
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]}>
      <View style={styles.row}>
        <Text style={styles.ref}>{task.reference}</Text>
        <StatusBadge status={task.status} />
      </View>
      <Text style={styles.title} numberOfLines={2}>
        {task.title}
      </Text>
      <View style={[styles.row, { marginTop: 6 }]}>
        <Text style={[styles.meta, task.is_overdue && { color: colors.red, fontWeight: "600" }]}>
          {t("dueAt")} : {formatDate(task.due_at, locale)}
          {task.is_overdue ? ` · ${t("overdue")}` : ""}
        </Text>
        {(task.priority === "high" || task.priority === "critical") && (
          <Badge label={tx(`p_${task.priority}`)} color={task.priority === "critical" ? colors.red : colors.amber} />
        )}
      </View>
    </Pressable>
  );
}

export function Loading() {
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={colors.primary} />
    </View>
  );
}

export function Empty({ text }: { text: string }) {
  return <Text style={[styles.meta, { textAlign: "center", padding: 24 }]}>{text}</Text>;
}

/** Petite pastille sélectionnable (choix rapide). */
export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && { backgroundColor: colors.primary, borderColor: colors.primary }]}
    >
      <Text style={{ color: selected ? "#fff" : colors.text, fontWeight: "600", fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

export type Option = { value: string; label: string; hint?: string };

/** Champ de sélection : ouvre une liste plein écran avec recherche. */
export function SelectField({
  label,
  value,
  options,
  onChange,
  placeholder,
  error,
}: {
  label: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string | null;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selected = options.find((o) => o.value === value);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => `${o.label} ${o.hint ?? ""}`.toLowerCase().includes(q)) : options;
  }, [options, query]);

  return (
    <View>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={[styles.input, styles.row, error ? { borderColor: colors.red } : null]}>
        <Text style={{ color: selected ? colors.text : colors.muted, fontSize: 15, flexShrink: 1 }} numberOfLines={1}>
          {selected?.label ?? placeholder ?? t("choose")}
        </Text>
        <Text style={{ color: colors.muted }}>▾</Text>
      </Pressable>
      {error ? <Text style={[styles.error, { fontSize: 12, marginTop: 4 }]}>{error}</Text> : null}
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={styles.screen}>
          <View style={[styles.row, { padding: 16, paddingBottom: 8 }]}>
            <Text style={styles.h2}>{label || placeholder}</Text>
            <Pressable accessibilityRole="button" onPress={() => setOpen(false)} hitSlop={12}>
              <Text style={{ color: colors.primary, fontWeight: "600", fontSize: 15 }}>{t("cancel")}</Text>
            </Pressable>
          </View>
          {options.length > 8 && (
            <TextInput style={[styles.input, { marginHorizontal: 16 }]} placeholder={t("search")} value={query} onChangeText={setQuery} autoFocus />
          )}
          <FlatList
            data={filtered}
            keyExtractor={(o) => o.value}
            contentContainerStyle={{ padding: 16, gap: 8 }}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Empty text={t("noResult")} />}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  onChange(item.value);
                  setQuery("");
                  setOpen(false);
                }}
                style={[styles.card, item.value === value && { borderColor: colors.primary, borderWidth: 2 }]}
              >
                <Text style={{ color: colors.text, fontSize: 15 }}>{item.label}</Text>
                {item.hint ? <Text style={styles.meta}>{item.hint}</Text> : null}
              </Pressable>
            )}
          />
        </SafeAreaView>
      </Modal>
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  card: { backgroundColor: colors.card, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  ref: { fontSize: 12, color: colors.muted, fontWeight: "600" },
  title: { fontSize: 16, fontWeight: "600", color: colors.text, marginTop: 4 },
  meta: { fontSize: 13, color: colors.muted, flexShrink: 1 },
  h1: { fontSize: 22, fontWeight: "700", color: colors.text },
  h2: { fontSize: 17, fontWeight: "700", color: colors.text, marginTop: 8 },
  label: { fontSize: 13, color: colors.muted, marginBottom: 4 },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.text,
  },
  button: { borderRadius: 10, paddingVertical: 12, paddingHorizontal: 16, alignItems: "center", justifyContent: "center", minHeight: 46 },
  buttonText: { fontSize: 15, fontWeight: "600" },
  badge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { fontSize: 12, fontWeight: "600" },
  error: { color: colors.red, fontSize: 14 },
  chip: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
});
