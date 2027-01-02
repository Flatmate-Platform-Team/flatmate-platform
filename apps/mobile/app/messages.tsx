import { Skeleton } from "../components/skeleton";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import type { Conversation } from "@flatmate/shared";
import { LazyCard, AppFrame, Eyebrow, palette, ui } from "../components/app-ui";
import { MessageAvatar } from "../components/message-avatar";
import { mobileApiRequest } from "../lib/auth";
import { useActivePolling } from "../lib/use-active-polling";

function timestamp(value: string) {
  const date = new Date(value);
  return date.toLocaleDateString() === new Date().toLocaleDateString()
    ? date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : date.toLocaleDateString([], { month: "short", day: "numeric" });
}

export default function Messages() {
  const router = useRouter();
  const [items, setItems] = useState<Conversation[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const refresh = useCallback(async () => {
    try {
      const result = await mobileApiRequest<{ conversations: Conversation[] }>("/messages");
      setItems(result.conversations);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load conversations.");
    } finally {
      setLoading(false);
    }
  }, [attempt]);
  useActivePolling(refresh, 10000);
  const filtered = items.filter((item) =>
    (item.person.displayName + " " + (item.lastMessage?.body ?? ""))
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );

  return (
    <AppFrame active="Messages">
      <View style={styles.heading}>
        <Eyebrow>YOUR CONNECTIONS</Eyebrow>
        <Text style={ui.heading}>Messages & matches</Text>
        <Text style={ui.subheading}>Your conversations with mutual matches.</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.title}>Conversations</Text>
        <TextInput
          accessibilityLabel="Search conversations"
          placeholder="Search conversations"
          placeholderTextColor={palette.muted}
          value={search}
          onChangeText={setSearch}
          style={styles.search}
        />
        {loading && <Skeleton shape="people" label="Loading conversations" />}
        {error ? (
          <View>
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
            <Pressable accessibilityRole="button" onPress={() => setAttempt((n) => n + 1)}>
              <Text style={styles.link}>Retry</Text>
            </Pressable>
          </View>
        ) : null}
        {!loading && !error && !filtered.length && (
          <View style={styles.empty}>
            <Text style={styles.title}>{search ? "No search results" : "No matches yet"}</Text>
            <Text style={ui.muted}>
              {search
                ? "Try another name or message."
                : "When you both like each other, your conversation will appear here."}
            </Text>
            {!search && (
              <Pressable accessibilityRole="button" onPress={() => router.push("/discover")}>
                <Text style={styles.link}>Explore flatmates ↗</Text>
              </Pressable>
            )}
          </View>
        )}
        {filtered.map((item) => (
          <LazyCard key={item.matchId}>
            {(visible) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  "Open conversation with " +
                  item.person.displayName +
                  ", " +
                  item.unreadCount +
                  " unread"
                }
                onPress={() =>
                  router.push({ pathname: "/conversation", params: { matchId: item.matchId } })
                }
                style={styles.row}
              >
                <MessageAvatar
                  name={item.person.displayName}
                  url={visible ? item.person.avatarUrl : null}
                />
                <View style={styles.rowBody}>
                  <Text style={styles.name}>{item.person.displayName}</Text>
                  <Text numberOfLines={1} style={ui.muted}>
                    {item.lastMessage?.body ?? "Start a conversation"}
                  </Text>
                </View>
                <View style={styles.meta}>
                  <Text style={styles.time}>
                    {timestamp(item.lastMessage?.createdAt ?? item.matchedAt)}
                  </Text>
                  {item.unreadCount > 0 && <Text style={styles.badge}>{item.unreadCount}</Text>}
                </View>
              </Pressable>
            )}
          </LazyCard>
        ))}
      </View>
    </AppFrame>
  );
}

const styles = StyleSheet.create({
  heading: { gap: 5 },
  card: {
    padding: 16,
    gap: 12,
    borderRadius: 22,
    backgroundColor: palette.card,
    borderWidth: 1,
    borderColor: palette.line,
  },
  title: { color: palette.white, fontSize: 18, fontWeight: "800" },
  search: {
    backgroundColor: "#101011",
    color: palette.white,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: palette.line,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: palette.line,
  },
  rowBody: { flex: 1, gap: 4 },
  name: { color: palette.white, fontWeight: "800", fontSize: 15 },
  meta: { alignItems: "flex-end", gap: 6 },
  time: { color: palette.muted, fontSize: 11 },
  badge: {
    color: palette.white,
    backgroundColor: palette.blue,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    fontWeight: "800",
  },
  empty: { gap: 10, paddingVertical: 18 },
  error: { color: palette.danger },
  link: { color: palette.blueLight, fontWeight: "800", paddingVertical: 8 },
});
