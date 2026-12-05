import { Stack, router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Button, Chip, SelectField, colors, styles, type Option } from "@/components/ui";
import { ApiError, api, inDays, loadPeople, parseDayInput, type OrganizationUnit, type Task } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useSession } from "@/lib/session";

/** Arborescence des structures → liste à plat, la structure parente en indication. */
function flatten(units: OrganizationUnit[], parent?: string): Option[] {
  return units.flatMap((u) => [{ value: u.id, label: u.name, hint: parent }, ...flatten(u.children ?? [], u.name)]);
}

type DueChoice = "none" | "0" | "1" | "3" | "7" | "other";

/** Création d'une tâche depuis le téléphone, avec son responsable et ses collaborateurs. */
export default function NewTaskScreen() {
  const { me } = useSession();
  const { t, tx, locale } = useI18n();
  const [units, setUnits] = useState<Option[]>([]);
  const [people, setPeople] = useState<Option[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [expectedResult, setExpectedResult] = useState("");
  const [unitId, setUnitId] = useState(me?.user.units?.find((u) => u.is_primary)?.id ?? me?.user.units?.[0]?.id ?? "");
  const [taskType, setTaskType] = useState<"administrative" | "operational">("administrative");
  const [priority, setPriority] = useState<Task["priority"]>("normal");
  const [due, setDue] = useState<DueChoice>("none");
  const [otherDate, setOtherDate] = useState("");
  const [responsible, setResponsible] = useState(me?.user.id ?? "");
  const [collaborators, setCollaborators] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<OrganizationUnit[]>("organization-units?tree=1", { locale })
      .then((r) => setUnits(flatten(r.data)))
      .catch(() => setUnits((me?.user.units ?? []).map((u) => ({ value: u.id, label: u.name }))));
    loadPeople(locale)
      .then((list) => setPeople(list.map((p) => ({ value: p.id, label: p.name, hint: p.units?.map((u) => u.name).join(", ") || p.email }))))
      // Sans droit de consulter les utilisateurs, on ne peut créer une tâche que pour soi-même.
      .catch(() => me && setPeople([{ value: me.user.id, label: me.user.name }]));
  }, [locale, me]);

  const nameOf = useMemo(() => Object.fromEntries(people.map((p) => [p.value, p.label])), [people]);
  const collaboratorOptions = people.filter((p) => p.value !== responsible && !collaborators.includes(p.value));

  const dueDate = (): Date | null | "invalid" => {
    if (due === "none") return null;
    if (due === "other") return parseDayInput(otherDate) ?? "invalid";
    return inDays(Number(due));
  };

  const save = async () => {
    const local: Record<string, string> = {};
    if (!title.trim()) local.title = t("required");
    if (!unitId) local.organization_unit_id = t("required");
    if (!responsible) local.assignees = t("required");
    const dueAt = dueDate();
    if (dueAt === "invalid") local.due_at = t("invalidDate");
    setErrors(local);
    setMessage(null);
    if (Object.keys(local).length > 0 || dueAt === "invalid") return;

    setSaving(true);
    try {
      const r = await api<Task>("tasks", {
        method: "POST",
        locale,
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || undefined,
          expected_result: expectedResult.trim() || undefined,
          organization_unit_id: unitId,
          task_type: taskType,
          priority,
          due_at: dueAt ? dueAt.toISOString() : undefined,
          assignees: [
            { user_id: responsible, role: "responsible" },
            ...collaborators.filter((c) => c !== responsible).map((user_id) => ({ user_id, role: "collaborator" })),
          ],
        }),
      });
      router.replace(`/tache/${r.data.id}`);
    } catch (e) {
      if (e instanceof ApiError) {
        const fieldErrors = Object.fromEntries(
          Object.entries(e.body.errors ?? {}).map(([key, list]) => [key.split(".")[0], list.join(" ")]),
        );
        setErrors(fieldErrors);
        setMessage(e.message);
      } else {
        setMessage(t("networkError"));
      }
    } finally {
      setSaving(false);
    }
  };

  const fieldError = (key: string) => (errors[key] ? <Text style={[styles.error, { fontSize: 12, marginTop: 4 }]}>{errors[key]}</Text> : null);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen options={{ title: t("newTask") }} />
      <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {message && <Text style={styles.error}>{message}</Text>}

        <View style={[styles.card, { gap: 12 }]}>
          <View>
            <Text style={styles.label}>{t("title")} *</Text>
            <TextInput style={[styles.input, errors.title ? { borderColor: colors.red } : null]} value={title} onChangeText={setTitle} maxLength={255} />
            {fieldError("title")}
          </View>
          <View>
            <Text style={styles.label}>{t("description")}</Text>
            <TextInput style={[styles.input, { minHeight: 70, textAlignVertical: "top" }]} value={description} onChangeText={setDescription} multiline />
          </View>
          <View>
            <Text style={styles.label}>{t("expectedResult")}</Text>
            <TextInput style={styles.input} value={expectedResult} onChangeText={setExpectedResult} />
          </View>
          <SelectField label={`${t("unit")} *`} value={unitId} options={units} onChange={setUnitId} error={errors.organization_unit_id} />
        </View>

        <View style={[styles.card, { gap: 12 }]}>
          <View>
            <Text style={styles.label}>{t("type")}</Text>
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              {(["administrative", "operational"] as const).map((v) => (
                <Chip key={v} label={tx(`t_${v}`)} selected={taskType === v} onPress={() => setTaskType(v)} />
              ))}
            </View>
          </View>
          <View>
            <Text style={styles.label}>{t("priority")}</Text>
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              {(["low", "normal", "high", "critical"] as const).map((v) => (
                <Chip key={v} label={tx(`p_${v}`)} selected={priority === v} onPress={() => setPriority(v)} />
              ))}
            </View>
          </View>
          <View>
            <Text style={styles.label}>{t("dueAt")}</Text>
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              {(
                [
                  ["none", t("noDueDate")],
                  ["0", t("today")],
                  ["1", t("tomorrow")],
                  ["3", t("in3days")],
                  ["7", t("in1week")],
                  ["other", t("otherDate")],
                ] as [DueChoice, string][]
              ).map(([v, label]) => (
                <Chip key={v} label={label} selected={due === v} onPress={() => setDue(v)} />
              ))}
            </View>
            {due === "other" && (
              <TextInput
                style={[styles.input, { marginTop: 8 }, errors.due_at ? { borderColor: colors.red } : null]}
                placeholder={t("dateFormat")}
                value={otherDate}
                onChangeText={setOtherDate}
                keyboardType="numbers-and-punctuation"
                maxLength={10}
              />
            )}
            {fieldError("due_at")}
          </View>
        </View>

        <View style={[styles.card, { gap: 12 }]}>
          <SelectField label={`${t("responsible")} *`} value={responsible} options={people} onChange={setResponsible} error={errors.assignees} />
          <View>
            <Text style={styles.label}>{t("collaborators")}</Text>
            {collaborators.map((id) => (
              <View key={id} style={[styles.row, { paddingVertical: 6 }]}>
                <Text style={{ color: colors.text, flexShrink: 1 }}>{nameOf[id] ?? id}</Text>
                <Pressable accessibilityRole="button" onPress={() => setCollaborators(collaborators.filter((c) => c !== id))} hitSlop={8}>
                  <Text style={{ color: colors.red, fontWeight: "600" }}>{t("remove")}</Text>
                </Pressable>
              </View>
            ))}
            {collaboratorOptions.length > 0 && (
              <SelectField
                label=""
                value=""
                placeholder={`+ ${t("addCollaborator")}`}
                options={collaboratorOptions}
                onChange={(id) => setCollaborators([...collaborators, id])}
              />
            )}
          </View>
        </View>

        <Button title={t("createTask")} onPress={save} loading={saving} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
