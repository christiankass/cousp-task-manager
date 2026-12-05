import * as Location from "expo-location";
import { Stack, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { Badge, Button, Loading, colors, missionColors, styles } from "@/components/ui";
import { ApiError, api, formatDate, type MissionDetail, type MissionLocation } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

const mapUrl = (l: MissionLocation) => `https://www.openstreetmap.org/?mlat=${l.latitude}&mlon=${l.longitude}#map=16/${l.latitude}/${l.longitude}`;

function LocationLine({ location }: { location: MissionLocation }) {
  const { t, locale } = useI18n();
  return (
    <View style={{ gap: 2 }}>
      <Text style={{ color: colors.text }}>
        📍 {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
        {location.accuracy != null ? ` (${t("accuracy")} ± ${location.accuracy} m)` : ""}
      </Text>
      {location.captured_at && <Text style={styles.meta}>{formatDate(location.captured_at, locale)}</Text>}
      <Pressable accessibilityRole="link" onPress={() => Linking.openURL(mapUrl(location))}>
        <Text style={{ color: colors.primary, fontWeight: "600" }}>{t("openMap")}</Text>
      </Pressable>
    </View>
  );
}

/** Fiche mission : informations, équipe, rapport du chef de mission avec position facultative. */
export default function MissionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useI18n();
  const [mission, setMission] = useState<MissionDetail | null>(null);
  const [report, setReport] = useState("");
  const [shareLocation, setShareLocation] = useState(false);
  const [location, setLocation] = useState<MissionLocation | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<MissionDetail>(`missions/${id}`, { locale });
      setMission(r.data);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t("networkError"));
    }
  }, [id, locale, t]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  /** La position n'est relevée qu'après un geste explicite et l'autorisation du téléphone. */
  const locate = async () => {
    setLocating(true);
    setLocationError(null);
    setLocation(null);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setShareLocation(false);
        setLocationError(t("locationDenied"));
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setLocation({
        latitude: Number(position.coords.latitude.toFixed(6)),
        longitude: Number(position.coords.longitude.toFixed(6)),
        accuracy: position.coords.accuracy != null ? Math.round(position.coords.accuracy) : null,
        captured_at: new Date(position.timestamp).toISOString(),
      });
    } catch {
      setLocationError(t("locationUnavailable"));
    } finally {
      setLocating(false);
    }
  };

  const toggleLocation = (on: boolean) => {
    setShareLocation(on);
    if (on) locate();
    else {
      setLocation(null);
      setLocationError(null);
    }
  };

  const send = async () => {
    setSending(true);
    setError(null);
    try {
      await api(`missions/${id}/report`, {
        method: "POST",
        locale,
        body: JSON.stringify({ report: report.trim(), ...(shareLocation && location ? { location } : {}) }),
      });
      setReport("");
      setShareLocation(false);
      setLocation(null);
      Alert.alert(t("reportSent"));
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.details : t("networkError"));
    } finally {
      setSending(false);
    }
  };

  if (!mission) return error ? <Text style={[styles.error, { padding: 16 }]}>{error}</Text> : <Loading />;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen options={{ title: mission.reference }} />
      <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <View style={{ alignSelf: "flex-start" }}>
            <Badge label={mission.status_label} color={missionColors[mission.status]} />
          </View>
          <Text style={[styles.h1, { marginTop: 8 }]}>{mission.title}</Text>
          <Text style={[styles.meta, { marginTop: 8 }]}>
            {t("destination")} : {mission.destination}
          </Text>
          <Text style={styles.meta}>
            {t("period")} : {formatDate(mission.departure_at, locale)} → {formatDate(mission.return_at, locale)}
          </Text>
          {mission.leader && (
            <Text style={styles.meta}>
              {t("leader")} : {mission.leader.name}
            </Text>
          )}
          {mission.health_event && (
            <Text style={styles.meta}>
              {t("healthEvent")} : {mission.health_event.reference} · {mission.health_event.title}
            </Text>
          )}
          <Text style={[styles.label, { marginTop: 10 }]}>{t("objectives")}</Text>
          <Text style={{ color: colors.text }}>{mission.objectives}</Text>
          {mission.task && (
            <Pressable onPress={() => router.push(`/tache/${mission.task!.id}`)} style={{ marginTop: 10 }}>
              <Text style={{ color: colors.primary, fontWeight: "600" }}>→ {mission.task.reference}</Text>
            </Pressable>
          )}
        </View>

        <Text style={styles.h2}>
          {t("team")} ({mission.members.length + 1})
        </Text>
        <View style={[styles.card, { gap: 6 }]}>
          {mission.leader && (
            <View style={styles.row}>
              <Text style={{ color: colors.text }}>{mission.leader.name}</Text>
              <Text style={styles.meta}>{t("leader")}</Text>
            </View>
          )}
          {mission.members.map((m) => (
            <View key={m.id} style={styles.row}>
              <Text style={{ color: colors.text, flexShrink: 1 }}>{m.user?.name}</Text>
              {m.assignment ? <Text style={styles.meta}>{m.assignment}</Text> : null}
            </View>
          ))}
        </View>

        <Text style={styles.h2}>{t("missionReport")}</Text>
        {mission.report ? (
          <View style={[styles.card, { gap: 8 }]}>
            <Text style={{ color: colors.text }}>{mission.report}</Text>
            <Text style={styles.meta}>{formatDate(mission.report_submitted_at, locale)}</Text>
            {mission.report_location && <LocationLine location={mission.report_location} />}
          </View>
        ) : (
          !mission.can.report && <Text style={styles.meta}>{t("onlyLeaderReports")}</Text>
        )}

        {mission.can.report && (
          <View style={[styles.card, { gap: 10 }]}>
            <TextInput
              style={[styles.input, { minHeight: 140, textAlignVertical: "top" }]}
              placeholder={t("reportPlaceholder")}
              value={report}
              onChangeText={setReport}
              multiline
            />

            <View style={styles.row}>
              <Text style={{ color: colors.text, fontWeight: "600", flexShrink: 1 }}>{t("shareLocation")}</Text>
              <Switch value={shareLocation} onValueChange={toggleLocation} trackColor={{ true: colors.primary }} />
            </View>
            <Text style={styles.meta}>{t("shareLocationHint")}</Text>
            {locating && <Text style={styles.meta}>{t("locating")}</Text>}
            {locationError && <Text style={[styles.error, { fontSize: 13 }]}>{locationError}</Text>}
            {shareLocation && location && (
              <View style={{ gap: 4 }}>
                <Text style={[styles.meta, { color: colors.green, fontWeight: "600" }]}>✓ {t("locationReady")}</Text>
                <LocationLine location={location} />
              </View>
            )}

            {error && <Text style={styles.error}>{error}</Text>}
            <Button title={t("sendReport")} onPress={send} loading={sending} disabled={!report.trim() || locating} />
            <Text style={styles.meta}>{t("reportHint")}</Text>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
