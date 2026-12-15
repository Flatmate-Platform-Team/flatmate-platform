import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { AppFrame, Eyebrow, SectionTitle, palette, ui } from "../components/app-ui";
import { mobileApiRequest } from "../lib/auth";

type Person = { id: string; displayName: string; city: string | null; avatarUrl: string | null };
type Conversation = {
  matchId: string;
  person: Person;
  lastMessage: { body: string; createdAt: string } | null;
};
type Message = {
  id: string;
  matchId: string;
  senderId: string;
  senderName: string;
  body: string;
  createdAt: string;
  isMine: boolean;
};

export default function Messages() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const loadInbox = useCallback(async () => {
    const result = await mobileApiRequest<{ conversations: Conversation[] }>("/messages");
    setConversations(result.conversations);
    return result.conversations;
  }, []);

  const loadHistory = useCallback(async (matchId: string) => {
    const result = await mobileApiRequest<{ messages: Message[] }>(
      `/messages/${encodeURIComponent(matchId)}`,
    );
    setMessages(result.messages);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    loadInbox()
      .catch((reason: unknown) => {
        if (active)
          setError(reason instanceof Error ? reason.message : "Could not load your messages.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadInbox]);

  useEffect(() => {
    if (!selected) return;
    let active = true;
    const refresh = () =>
      loadHistory(selected.matchId).catch((reason: unknown) => {
        if (active)
          setError(
            reason instanceof Error ? reason.message : "Could not refresh this conversation.",
          );
      });
    void refresh();
    const timer = setInterval(() => {
      void refresh();
    }, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [loadHistory, selected]);

  async function sendMessage() {
    if (!selected || !draft.trim() || sending) return;
    const body = draft.trim();
    setSending(true);
    setError("");
    try {
      const result = await mobileApiRequest<{ message: Message }>(
        `/messages/${encodeURIComponent(selected.matchId)}`,
        {
          method: "POST",
          body: JSON.stringify({ body }),
        },
      );
      setMessages((current) => [...current, result.message]);
      setDraft("");
      void loadInbox().catch(() => undefined);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not send the message.");
    } finally {
      setSending(false);
    }
  }

  return (
    <AppFrame active="Messages">
      <View style={styles.heading}>
        <Eyebrow>YOUR CONNECTIONS</Eyebrow>
        <Text style={ui.heading}>
          {selected ? selected.person.displayName : "Messages & matches"}
        </Text>
        <Text style={ui.subheading}>
          {selected
            ? selected.person.city || "Your mutual match"
            : "Conversations with people you have matched with."}
        </Text>
      </View>

      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}

      {selected ? (
        <View style={styles.card}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setSelected(null);
              setMessages([]);
              setError("");
            }}
            style={styles.back}
          >
            <Text style={styles.backText}>← All conversations</Text>
          </Pressable>
          <View style={styles.chatHead}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {selected.person.displayName.trim().charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{selected.person.displayName}</Text>
              <Text style={ui.muted}>{selected.person.city || "Matched flatmate"}</Text>
            </View>
            <Text style={styles.match}>MATCH</Text>
          </View>
          <ScrollView
            style={styles.history}
            contentContainerStyle={styles.historyContent}
            nestedScrollEnabled
            showsVerticalScrollIndicator
          >
            {!messages.length ? (
              <Text style={ui.muted}>Say hello and start the conversation.</Text>
            ) : (
              messages.map((item) => {
                return (
                  <View
                    key={item.id}
                    style={[styles.bubble, item.isMine ? styles.outgoing : styles.incoming]}
                  >
                    <Text style={styles.bubbleText}>{item.body}</Text>
                    <Text style={styles.time}>
                      {new Date(item.createdAt).toLocaleTimeString("en-IN", {
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </Text>
                  </View>
                );
              })
            )}
          </ScrollView>
          <View style={styles.composer}>
            <TextInput
              accessibilityLabel="Write a message"
              accessibilityHint="Messages are limited to 2,000 characters"
              multiline
              maxLength={2000}
              placeholder="Write a message…"
              placeholderTextColor={palette.muted}
              value={draft}
              onChangeText={setDraft}
              onSubmitEditing={() => void sendMessage()}
              style={styles.input}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send message"
              disabled={!draft.trim() || sending}
              onPress={() => void sendMessage()}
              style={[styles.send, (!draft.trim() || sending) && styles.disabled]}
            >
              {sending ? (
                <ActivityIndicator color={palette.white} size="small" />
              ) : (
                <Text style={styles.sendText}>↑</Text>
              )}
            </Pressable>
          </View>
          <Text style={styles.note}>Only your mutual match can see this conversation.</Text>
        </View>
      ) : (
        <View>
          <SectionTitle
            title="Conversations"
            action={loading ? "Loading…" : `${conversations.length} chats`}
          />
          {loading ? (
            <View style={styles.loading}>
              <ActivityIndicator color={palette.blueLight} />
              <Text style={ui.muted}>Loading conversations…</Text>
            </View>
          ) : null}
          {!loading && !error && conversations.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>♡</Text>
              <Text style={styles.emptyTitle}>No conversations yet</Text>
              <Text style={ui.muted}>
                When you and another flatmate like each other, your match will appear here.
              </Text>
            </View>
          ) : null}
          {conversations.map((conversation) => (
            <Pressable
              key={conversation.matchId}
              accessibilityRole="button"
              accessibilityLabel={`Open conversation with ${conversation.person.displayName}`}
              onPress={() => {
                setSelected(conversation);
                setError("");
              }}
              style={styles.thread}
            >
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {conversation.person.displayName.trim().charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={styles.threadBody}>
                <View style={styles.threadTop}>
                  <Text style={styles.name}>{conversation.person.displayName}</Text>
                  <Text style={styles.time}>
                    {conversation.lastMessage
                      ? new Date(conversation.lastMessage.createdAt).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                        })
                      : "New"}
                  </Text>
                </View>
                <Text style={styles.city}>{conversation.person.city || "Matched flatmate"}</Text>
                <Text numberOfLines={1} style={styles.preview}>
                  {conversation.lastMessage?.body || "Start a conversation"}
                </Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          ))}
        </View>
      )}
    </AppFrame>
  );
}

const styles = StyleSheet.create({
  heading: { gap: 5 },
  error: {
    padding: 12,
    borderRadius: 12,
    overflow: "hidden",
    color: "#FFAAA2",
    backgroundColor: "rgba(255,90,80,0.1)",
    fontSize: 12,
    lineHeight: 18,
  },
  card: {
    gap: 14,
    padding: 15,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 20,
    backgroundColor: palette.card,
  },
  back: { alignSelf: "flex-start", paddingVertical: 4 },
  backText: { color: palette.blueLight, fontSize: 12, fontWeight: "800" },
  chatHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingBottom: 13,
    borderBottomWidth: 1,
    borderBottomColor: palette.line,
  },
  avatar: {
    width: 46,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(135,152,255,0.55)",
    borderRadius: 23,
    backgroundColor: "#20243A",
  },
  avatarText: { color: palette.white, fontSize: 17, fontWeight: "900" },
  name: { color: palette.white, fontSize: 13, fontWeight: "800" },
  match: { color: palette.yellow, fontSize: 9, fontWeight: "900", letterSpacing: 1 },
  history: { minHeight: 210, maxHeight: 420 },
  historyContent: { flexGrow: 1, gap: 10, justifyContent: "flex-end", paddingVertical: 5 },
  bubble: { maxWidth: "86%", gap: 5, padding: 12, borderRadius: 15 },
  incoming: { alignSelf: "flex-start", backgroundColor: "#29292E", borderBottomLeftRadius: 4 },
  outgoing: { alignSelf: "flex-end", backgroundColor: palette.blue, borderBottomRightRadius: 4 },
  bubbleText: { color: palette.white, fontSize: 13, lineHeight: 19 },
  time: { color: "rgba(255,255,255,0.65)", fontSize: 9 },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    padding: 6,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 15,
    backgroundColor: "#101011",
  },
  input: {
    flex: 1,
    maxHeight: 100,
    paddingHorizontal: 10,
    paddingVertical: 10,
    color: palette.white,
    fontSize: 13,
  },
  send: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: palette.blue,
  },
  disabled: { opacity: 0.5 },
  sendText: { color: palette.white, fontSize: 22, fontWeight: "900" },
  note: { color: palette.muted, fontSize: 10, textAlign: "center" },
  loading: { minHeight: 140, alignItems: "center", justifyContent: "center", gap: 10 },
  empty: {
    alignItems: "center",
    gap: 8,
    padding: 24,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 20,
    backgroundColor: palette.card,
  },
  emptyIcon: { color: palette.blueLight, fontSize: 34 },
  emptyTitle: { color: palette.white, fontSize: 16, fontWeight: "900" },
  thread: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: palette.line,
  },
  threadBody: { flex: 1, gap: 3 },
  threadTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  city: { color: palette.blueLight, fontSize: 10 },
  preview: { color: palette.muted, fontSize: 11 },
  chevron: { color: palette.muted, fontSize: 25 },
});
