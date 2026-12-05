import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { Badge, Empty, Loading, colors, missionColors, styles } from "@/components/ui";
import { api, formatDate, type Mission } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

/** Missions dont je suis chef ou membre. */
export default function MissionsScreen() {
  const { t, locale } = useI18n();
  const [missions, setMissions] = useState<Mission[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api<Mission[]>("missions?mine=1&per_page=100", { locale });
      setMissions(r.data);
    } catch {
      setMissions([]);
    }
  }, [locale]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (missions === null) return <Loading />;

  return (
    <FlatList
      style={styles.screen}
      data={missions}
      keyExtractor={(m) => m.id}
      contentContainerStyle={styles.content}
      ListEmptyComponent={<Empty text={t("noMissions")} />}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
      renderItem={({ item }) => (
        <Pressable onPress={() => router.push(`/mission/${item.id}`)} style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]}>
          <View style={styles.row}>
            <Text style={styles.ref}>{item.reference}</Text>
            <Badge label={item.status_label} color={missionColors[item.status]} />
          </View>
          <Text style={styles.title} numberOfLines={2}>
            {item.title}
          </Text>
          <Text style={[styles.meta, { marginTop: 4 }]}>📍 {item.destination}</Text>
          <Text style={styles.meta}>
            {formatDate(item.departure_at, locale)} → {formatDate(item.return_at, locale)}
          </Text>
          {item.leader && (
            <Text style={[styles.meta, { color: colors.text }]}>
              {t("leader")} : {item.leader.name}
            </Text>
          )}
        </Pressable>
      )}
    />
  );
}
