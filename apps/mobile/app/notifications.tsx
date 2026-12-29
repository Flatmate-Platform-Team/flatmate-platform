import { Skeleton } from "../components/skeleton";
import { DeviceAlerts } from "../components/device-alerts";
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import type { Socket } from "socket.io-client";
import { AppFrame, Eyebrow, palette, ui } from "../components/app-ui";
import { connectNotifications, mobileApiRequest } from "../lib/auth";
type Notice = {
  id: string;
  type: string;
  message: string;
  momentId: string | null;
  createdAt: string;
  readAt: string | null;
  actor?: { displayName: string };
};
export default function Notifications() {
  const router = useRouter();
  const [items, setItems] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [live, setLive] = useState("Connecting live updates…");
  const refresh = useCallback(async () => {
    try {
      const r = await mobileApiRequest<{ notifications: Notice[] }>("/notifications");
      setItems(r.notifications);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );
  useEffect(() => {
    let socket: Socket | undefined;
    let alive = true;
    connectNotifications()
      .then((s) => {
        if (!alive) {
          s.disconnect();
          return;
        }
        socket = s;
        s.on("connect", () => setLive("Live updates on"));
        s.on("connect_error", () => setLive("Live updates unavailable"));
        s.on("notification", (n: Notice) =>
          setItems((a) => [n, ...a.filter((x) => x.id !== n.id)].slice(0, 100)),
        );
      })
      .catch(() => setLive("Live updates unavailable · notifications still refresh"));
    return () => {
      alive = false;
      socket?.disconnect();
    };
  }, []);
  async function open(n: Notice) {
    if (!n.readAt) {
      await mobileApiRequest(`/notifications/${encodeURIComponent(n.id)}/read`, {
        method: "PATCH",
      }).catch(() => undefined);
      setItems((a) =>
        a.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)),
      );
    }
    if (n.momentId) router.push(`/stories?momentId=${encodeURIComponent(n.momentId)}`);
    else router.push("/household");
  }
  return (
    <AppFrame active="Discover">
      <View style={{ gap: 6 }}>
        <Eyebrow>YOUR UPDATES</Eyebrow>
        <Text style={ui.heading}>Little things, worth a look.</Text>
        <Text style={ui.subheading}>{live}</Text>
      </View>
      <DeviceAlerts />
      {loading ? <Skeleton shape="people" label="Loading notifications" /> : null}
      {error ? (
        <Pressable onPress={() => void refresh()}>
          <Text accessibilityRole="alert" style={s.error}>
            {error} · Retry
          </Text>
        </Pressable>
      ) : null}
      {!loading && !error && !items.length ? (
        <View style={s.empty}>
          <Text style={s.title}>You’re all caught up</Text>
          <Text style={ui.muted}>
            Reactions, private replies, and connection requests appear here.
          </Text>
        </View>
      ) : null}
      {items.map((n) => (
        <Pressable key={n.id} onPress={() => void open(n)} style={[s.row, !n.readAt && s.unread]}>
          <View style={s.avatar}>
            <Text style={s.initial}>{n.actor?.displayName?.[0]?.toUpperCase() ?? "✦"}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.message}>
              <Text style={{ fontWeight: "900" }}>{n.actor?.displayName ?? "Someone"} </Text>
              {n.message}
            </Text>
            <Text style={s.time}>{new Date(n.createdAt).toLocaleString()}</Text>
          </View>
          {!n.readAt ? <View style={s.dot} /> : null}
        </Pressable>
      ))}
    </AppFrame>
  );
}
const s = StyleSheet.create({
  row: {
    minHeight: 68,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    padding: 12,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 16,
    backgroundColor: palette.card,
  },
  unread: { borderColor: "rgba(135,152,255,.4)" },
  avatar: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: "#25263A",
  },
  initial: { color: palette.blueLight, fontWeight: "900" },
  message: { color: palette.white, fontSize: 11, lineHeight: 16 },
  time: { marginTop: 5, color: palette.muted, fontSize: 9 },
  dot: { width: 8, height: 8, borderRadius: 5, backgroundColor: palette.yellow },
  empty: {
    alignItems: "center",
    gap: 7,
    padding: 20,
    backgroundColor: palette.card,
    borderRadius: 16,
  },
  title: { color: palette.white, fontWeight: "900" },
  error: { color: palette.danger, fontSize: 11 },
});
