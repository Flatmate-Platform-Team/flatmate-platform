import { LazyCard } from "../components/app-ui";
import { momentMediaUrl } from "../lib/auth";
import { Skeleton } from "../components/skeleton";
import { useCallback, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { AppFrame, Eyebrow, palette, ui } from "../components/app-ui";
import { mobileApiRequest } from "../lib/auth";
type Memory = {
  id: string;
  mediaType: "PHOTO" | "VIDEO";
  mediaUrl: string;
  owner: { displayName: string };
  caption: string;
  expired: boolean;
};
export default function Memories() {
  const router = useRouter();
  const [items, setItems] = useState<Memory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [working, setWorking] = useState("");
  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const r = await mobileApiRequest<{ moments: Memory[] }>("/moments/memories");
      setItems(r.moments);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load Memories.");
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );
  async function remove(id: string) {
    setWorking(id);
    try {
      await mobileApiRequest(`/moments/${encodeURIComponent(id)}/save`, { method: "DELETE" });
      setItems((a) => a.filter((m) => m.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not remove memory.");
    } finally {
      setWorking("");
    }
  }
  return (
    <AppFrame active="Profile">
      <View style={{ gap: 6 }}>
        <Eyebrow>ONLY YOU CAN SEE THESE</Eyebrow>
        <Text style={ui.heading}>Private Memories</Text>
        <Text style={ui.subheading}>
          Saved Moments stay here after their 24-hour story expires.
        </Text>
      </View>
      {loading ? <Skeleton shape="card" label="Loading memories" /> : null}
      {error ? (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      ) : null}
      {!loading && !error && !items.length ? (
        <View style={s.empty}>
          <Text style={s.title}>Your collection is empty</Text>
          <Text style={ui.muted}>Save your own Moment or one that allows saving.</Text>
        </View>
      ) : null}
      {items.map((m) => (
        <LazyCard key={m.id} style={s.card}>
          {(visible) => (
            <>
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  router.push(`/stories?momentId=${encodeURIComponent(m.id)}&memory=true`)
                }
                style={s.media}
              >
                {m.mediaType === "PHOTO" ? (
                  <Image
                    source={visible ? { uri: momentMediaUrl(m.mediaUrl) } : undefined}
                    resizeMode="cover"
                    style={StyleSheet.absoluteFill}
                  />
                ) : (
                  <Text style={s.video}>▶ Video Moment</Text>
                )}
                {m.expired ? <Text style={s.expired}>EXPIRED · PRIVATE</Text> : null}
              </Pressable>
              <View style={s.copy}>
                <Text style={s.name}>{m.owner.displayName}</Text>
                <Text numberOfLines={2} style={ui.muted}>
                  {m.caption || "A moment worth keeping."}
                </Text>
                <Pressable disabled={working === m.id} onPress={() => void remove(m.id)}>
                  <Text style={s.remove}>
                    {working === m.id ? "Removing…" : "Remove from Memories"}
                  </Text>
                </Pressable>
              </View>
            </>
          )}
        </LazyCard>
      ))}
    </AppFrame>
  );
}
const s = StyleSheet.create({
  card: {
    overflow: "hidden",
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 18,
    backgroundColor: palette.card,
  },
  media: {
    height: 280,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#202024",
  },
  video: { color: palette.white },
  expired: {
    position: "absolute",
    top: 10,
    left: 10,
    padding: 6,
    color: palette.yellow,
    backgroundColor: "rgba(0,0,0,.7)",
    fontSize: 8,
    fontWeight: "900",
  },
  copy: { gap: 7, padding: 13 },
  name: { color: palette.white, fontSize: 12, fontWeight: "900" },
  remove: { paddingVertical: 7, color: palette.danger, fontSize: 10, fontWeight: "900" },
  error: { color: palette.danger },
  empty: {
    alignItems: "center",
    gap: 7,
    padding: 22,
    borderRadius: 18,
    backgroundColor: palette.card,
  },
  title: { color: palette.white, fontWeight: "900" },
});
