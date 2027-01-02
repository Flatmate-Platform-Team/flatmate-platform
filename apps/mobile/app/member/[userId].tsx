import { useLazyRail } from "../../lib/use-lazy-rail";
import { momentMediaUrl } from "../../lib/auth";
import { Skeleton } from "../../components/skeleton";
import { useCallback, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { AppFrame, Eyebrow, palette, ui } from "../../components/app-ui";
import { mobileApiRequest } from "../../lib/auth";
type Moment = {
  id: string;
  mediaType: "PHOTO" | "VIDEO";
  mediaUrl: string;
  caption: string;
  createdAt: string;
  owner: { displayName: string };
};
export default function MemberMoments() {
  const router = useRouter();
  const rail = useLazyRail(230 + 12);
  const p = useLocalSearchParams<{ userId?: string; name?: string }>();
  const id = Array.isArray(p.userId) ? p.userId[0] : (p.userId ?? "");
  const name = Array.isArray(p.name) ? p.name[0] : (p.name ?? "Flatmate");
  const [list, setList] = useState<Moment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const r = await mobileApiRequest<{ moments: Moment[] }>(
        `/moments/profile/${encodeURIComponent(id)}`,
      );
      setList(r.moments);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load shared Moments.");
    } finally {
      setLoading(false);
    }
  }, [id]);
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );
  return (
    <AppFrame active="Discover">
      <View style={{ gap: 5 }}>
        <Eyebrow>FLATMATE PROFILE</Eyebrow>
        <Text style={ui.heading}>{name.split(" ")[0]}'s Moments</Text>
        <Text style={ui.subheading}>Recent Moments shared with an audience you may see.</Text>
      </View>
      {loading ? <Skeleton shape="card" label="Loading member Moments" /> : null}
      {error ? (
        <Pressable onPress={() => void refresh()}>
          <Text accessibilityRole="alert" style={s.error}>
            {error} · Try again
          </Text>
        </Pressable>
      ) : null}
      {!loading && !error && !list.length ? (
        <View style={s.empty}>
          <Text style={s.title}>No shared Moments</Text>
          <Text style={ui.muted}>This person hasn’t shared a recent Moment with you.</Text>
        </View>
      ) : null}
      <ScrollView horizontal {...rail.scrollProps} contentContainerStyle={{ gap: 12 }}>
        {list.map((m, i) => (
          <Pressable
            key={m.id}
            onPress={() => router.push(`/stories?momentId=${encodeURIComponent(m.id)}`)}
            style={s.card}
          >
            {m.mediaType === "PHOTO" ? (
              <Image
                source={i < rail.until ? { uri: momentMediaUrl(m.mediaUrl) } : undefined}
                resizeMode="cover"
                style={s.media}
              />
            ) : (
              <View style={[s.media, s.video]}>
                <Text style={s.title}>▶ Video Moment</Text>
              </View>
            )}
            <Text numberOfLines={2} style={s.caption}>
              {m.caption || "A glimpse of everyday life."}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </AppFrame>
  );
}
const s = StyleSheet.create({
  card: {
    width: 230,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 17,
    backgroundColor: palette.card,
  },
  media: { width: 230, height: 300, backgroundColor: "#202024" },
  video: { alignItems: "center", justifyContent: "center" },
  caption: { padding: 11, color: palette.white, fontSize: 11 },
  empty: {
    alignItems: "center",
    gap: 8,
    padding: 20,
    borderRadius: 17,
    backgroundColor: palette.card,
  },
  title: { color: palette.white, fontSize: 14, fontWeight: "900" },
  error: { color: palette.danger, fontSize: 11 },
});
