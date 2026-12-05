import { useEffect, useState } from "react";
import { Switch, Text, View } from "react-native";
import { colors, styles } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

type Channel = "in_app" | "email" | "push";
type Preferences = {
  channels: { key: Channel; label: string; available: boolean }[];
  types: { type: string; label: string; description: string | null; locked: Channel[]; channels: Record<Channel, boolean> }[];
};

/** « Mes notifications » : pour chaque type, les canaux voulus (application, e-mail, téléphone). */
export function NotificationSettings() {
  const { t, locale } = useI18n();
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Preferences>("notification-preferences", { locale })
      .then((r) => setPrefs(r.data))
      .catch((e) => setError(e instanceof ApiError ? e.details : String(e)));
  }, [locale]);

  const toggle = async (type: string, channel: Channel, value: boolean) => {
    setError(null);
    // Affichage immédiat, puis confirmation par le serveur.
    setPrefs((p) => p && { ...p, types: p.types.map((x) => (x.type === type ? { ...x, channels: { ...x.channels, [channel]: value } } : x)) });
    try {
      const r = await api<Preferences>("notification-preferences", {
        method: "PUT",
        locale,
        body: JSON.stringify({ preferences: { [type]: { [channel]: value } } }),
      });
      setPrefs(r.data);
    } catch (e) {
      setError(e instanceof ApiError ? e.details : String(e));
      setPrefs((p) => p && { ...p, types: p.types.map((x) => (x.type === type ? { ...x, channels: { ...x.channels, [channel]: !value } } : x)) });
    }
  };

  if (!prefs) return error ? <Text style={styles.error}>{error}</Text> : null;
  const channels = prefs.channels.filter((c) => c.available);

  return (
    <View style={{ gap: 10 }}>
      <Text style={styles.h2}>{t("myNotifications")}</Text>
      <Text style={styles.meta}>{t("myNotificationsHint")}</Text>
      {!prefs.channels.find((c) => c.key === "email")?.available && <Text style={styles.meta}>{t("notifMailOff")}</Text>}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {prefs.types.map((type) => (
        <View key={type.type} style={styles.card}>
          <Text style={{ fontSize: 15, fontWeight: "600", color: colors.text }}>{type.label}</Text>
          {type.description ? <Text style={[styles.meta, { marginTop: 2 }]}>{type.description}</Text> : null}
          {channels.map((c) => {
            const locked = type.locked.includes(c.key);
            return (
              <View key={c.key} style={[styles.row, { marginTop: 8 }]}>
                <Text style={{ color: colors.text, fontSize: 14 }}>
                  {c.label}
                  {locked ? <Text style={styles.meta}>{` · ${t("notifLocked")}`}</Text> : null}
                </Text>
                <Switch
                  accessibilityLabel={`${type.label} : ${c.label}`}
                  value={type.channels[c.key]}
                  disabled={locked}
                  onValueChange={(v) => toggle(type.type, c.key, v)}
                  trackColor={{ true: colors.primary }}
                />
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}
