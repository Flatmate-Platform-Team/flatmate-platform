import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { randomUUID } from "expo-crypto";
import {
  mergeMessages,
  type ChatMessage,
  type MessagePage,
  type MessagePerson,
} from "@flatmate/shared";
import { AppFrame, palette, ui } from "../components/app-ui";
import { MessageAvatar } from "../components/message-avatar";
import { mobileApiRequest } from "../lib/auth";
import { useActivePolling } from "../lib/use-active-polling";

export default function ConversationScreen() {
  const { matchId } = useLocalSearchParams<{ matchId: string }>();
  const router = useRouter();
  const [person, setPerson] = useState<MessagePerson | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [olderLoading, setOlderLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const first = useRef(true);
  const nearBottom = useRef(true);
  const list = useRef<FlatList<ChatMessage>>(null);
  const pending = useRef<{ body: string; id: string } | null>(null);
  const path = "/messages/" + encodeURIComponent(matchId ?? "");

  const refresh = useCallback(async () => {
    if (!matchId) {
      setError("This conversation is unavailable.");
      setLoading(false);
      return;
    }
    try {
      const result = await mobileApiRequest<MessagePage>(path);
      setPerson(result.person);
      setMessages((current) => mergeMessages(current, result.messages));
      if (first.current) {
        setCursor(result.nextCursor);
        first.current = false;
      }
      if (!failed) setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not refresh this conversation.");
    } finally {
      setLoading(false);
    }
  }, [matchId, path, failed, attempt]);
  useActivePolling(refresh, 8000);

  async function older() {
    if (!cursor || olderLoading) return;
    setOlderLoading(true);
    nearBottom.current = false;
    try {
      const result = await mobileApiRequest<MessagePage>(
        path + "?before=" + encodeURIComponent(cursor),
      );
      setMessages((current) => mergeMessages(current, result.messages));
      setCursor(result.nextCursor);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load older messages.");
    } finally {
      setOlderLoading(false);
    }
  }

  async function send() {
    const body = draft.trim();
    if (!body || sending || !matchId) return;
    if (pending.current?.body !== body) pending.current = { body, id: randomUUID() };
    const clientId = pending.current.id;
    setSending(true);
    setFailed(false);
    setError("");
    try {
      const result = await mobileApiRequest<{ message: ChatMessage }>(path, {
        method: "POST",
        body: JSON.stringify({ body, clientId }),
      });
      nearBottom.current = true;
      setMessages((current) => mergeMessages(current, [result.message]));
      setDraft("");
      pending.current = null;
    } catch (reason) {
      setFailed(true);
      setError(reason instanceof Error ? reason.message : "Could not send your message.");
    } finally {
      setSending(false);
    }
  }

  return (
    <AppFrame active="Messages" scrollable={false}>
      <KeyboardAvoidingView
        style={styles.page}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable
          accessibilityRole="button"
          onPress={() => router.replace("/messages")}
          style={styles.back}
        >
          <Text style={styles.link}>← Conversations</Text>
        </Pressable>
        {person && (
          <View style={styles.head}>
            <MessageAvatar name={person.displayName} url={person.avatarUrl} />
            <View style={styles.headText}>
              <Text style={styles.name}>{person.displayName}</Text>
              <Text style={ui.muted}>{person.city ?? "Mutual match"}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="View match"
              onPress={() => router.push({ pathname: "/match", params: { matchId } })}
            >
              <Text style={styles.match}>VIEW MATCH</Text>
            </Pressable>
          </View>
        )}
        {loading ? (
          <ActivityIndicator color={palette.blueLight} />
        ) : (
          <FlatList
            ref={list}
            data={messages}
            keyExtractor={(item) => item.id}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
            onScroll={(event) => {
              const { contentSize, contentOffset, layoutMeasurement } = event.nativeEvent;
              nearBottom.current =
                contentSize.height - contentOffset.y - layoutMeasurement.height < 80;
            }}
            scrollEventThrottle={100}
            onContentSizeChange={() => {
              if (nearBottom.current) list.current?.scrollToEnd({ animated: false });
            }}
            ListHeaderComponent={
              cursor ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void older()}
                  disabled={olderLoading}
                  style={styles.back}
                >
                  <Text style={styles.link}>
                    {olderLoading ? "Loading…" : "Load older messages"}
                  </Text>
                </Pressable>
              ) : undefined
            }
            ListEmptyComponent={<Text style={ui.muted}>Say hello to start the conversation.</Text>}
            renderItem={({ item }) => (
              <View style={[styles.bubble, item.isMine ? styles.outgoing : styles.incoming]}>
                <Text style={styles.body}>{item.body}</Text>
                <Text style={styles.time}>{new Date(item.createdAt).toLocaleString()}</Text>
              </View>
            )}
          />
        )}
        {error ? (
          <View>
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
            {!failed && (
              <Pressable accessibilityRole="button" onPress={() => setAttempt((n) => n + 1)}>
                <Text style={styles.link}>Retry</Text>
              </Pressable>
            )}
          </View>
        ) : null}
        <View style={styles.composer}>
          <TextInput
            accessibilityLabel="Write a message"
            placeholder="Write a message…"
            placeholderTextColor={palette.muted}
            multiline
            maxLength={2000}
            editable={!sending}
            value={draft}
            onChangeText={(value) => {
              setDraft(value);
              setFailed(false);
            }}
            style={styles.input}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={failed ? "Retry sending" : "Send message"}
            disabled={!draft.trim() || sending}
            onPress={() => void send()}
            style={styles.send}
          >
            {sending ? (
              <ActivityIndicator color={palette.white} />
            ) : (
              <Text style={styles.name}>{failed ? "Retry" : "Send"}</Text>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </AppFrame>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, gap: 10, paddingVertical: 10 },
  back: { paddingVertical: 8 },
  link: { color: palette.blueLight, fontWeight: "800" },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 18,
    backgroundColor: palette.card,
  },
  headText: { flex: 1, gap: 3 },
  name: { color: palette.white, fontWeight: "800", fontSize: 16 },
  match: { color: palette.yellow, fontSize: 10, fontWeight: "900" },
  list: { flex: 1 },
  listContent: { flexGrow: 1, justifyContent: "flex-end", gap: 10, paddingVertical: 12 },
  bubble: { maxWidth: "85%", padding: 12, borderRadius: 16, gap: 5 },
  outgoing: { alignSelf: "flex-end", backgroundColor: palette.blue },
  incoming: { alignSelf: "flex-start", backgroundColor: "#27272A" },
  body: { color: palette.white, fontSize: 15, lineHeight: 21 },
  time: { color: "#D4D4D8", fontSize: 10 },
  error: { color: palette.danger, fontSize: 13 },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    backgroundColor: palette.card,
    borderRadius: 16,
    padding: 8,
  },
  input: {
    flex: 1,
    maxHeight: 110,
    color: palette.white,
    paddingHorizontal: 8,
    paddingVertical: 10,
    fontSize: 15,
  },
  send: { backgroundColor: palette.blue, borderRadius: 12, padding: 12 },
});
