import { useKeyboardHeight } from "../lib/use-keyboard";
import { Platform } from "react-native";
import { avatarSrc } from "../lib/avatar";
import { momentMediaUrl } from "../lib/auth";
import { Skeleton } from "../components/skeleton";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Image,
  PanResponder,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { VideoView, useVideoPlayer } from "expo-video";
import { mobileApiRequest } from "../lib/auth";
type Moment = {
  id: string;
  ownerId: string;
  owner: { id: string; displayName: string; profile?: { avatarUrl?: string | null } | null };
  mediaType: "PHOTO" | "VIDEO";
  mediaUrl: string;
  caption: string;
  overlayText: string | null;
  sticker: string | null;
  filter: string;
  audience: string;
  allowSaving: boolean;
  createdAt: string;
  expiresAt: string;
  viewedByMe: boolean;
  myReaction?: string | null;
  relationship: string;
  replyCount?: number;
  viewCount?: number;
};
type Reply = { id: string; body: string; sender: { displayName: string } };
const emojis = ["❤️", "😂", "😍", "👏", "🔥", "🥹", "✨"];
const SLIDE = 7000;
export default function Stories() {
  const keyboard = useKeyboardHeight();
  const router = useRouter();
  const q = useLocalSearchParams<{ momentId?: string; memory?: string; mine?: string }>();
  const start = Array.isArray(q.momentId) ? q.momentId[0] : q.momentId;
  const isMemory = q.memory === "true";
  const mine = q.mine === "1" && !isMemory;
  const [list, setList] = useState<Moment[]>([]);
  const [index, setIndex] = useState(0);
  const [me, setMe] = useState("");
  const [pendingIds, setPendingIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [reply, setReply] = useState("");
  const [repliesLoading, setRepliesLoading] = useState(false);
  const [replies, setReplies] = useState<Reply[]>([]);
  const [replyOpen, setReplyOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [friendState, setFriendState] = useState("NONE");
  const [analytics, setAnalytics] = useState<{ views: number; privateReplies: number } | null>(
    null,
  );
  const paused = useRef(false);
  paused.current = replyOpen || reportOpen;
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [feed, own, user, requests] = await Promise.all([
        mine ? { moments: [] } : mobileApiRequest<{ moments: Moment[] }>("/moments/feed"),
        mobileApiRequest<{ moments: Moment[] }>("/moments/mine"),
        mobileApiRequest<{ user: { id: string } }>("/auth/mobile/me"),
        mine
          ? { outgoing: [] }
          : mobileApiRequest<{ outgoing: { user: { id: string } }[] }>("/friends/requests"),
      ]);
      let rows = [
        ...new Map([...feed.moments, ...own.moments].map((m) => [m.id, m])).values(),
      ].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
      if (mine)
        rows = rows.filter(
          (m) => m.ownerId === user.user.id && Date.parse(m.expiresAt) > Date.now(),
        );
      if (isMemory && start) {
        const memory = await mobileApiRequest<{ moment: Moment }>(
          `/moments/${encodeURIComponent(start)}/memory`,
        );
        rows = [memory.moment];
      }
      setList(rows);
      setMe(user.user.id);
      setPendingIds(requests.outgoing.map((r) => r.user.id));
      const i = rows.findIndex((m) => m.id === start);
      setIndex(i < 0 ? 0 : i);
      setFriendState("NONE");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load Moments.");
    } finally {
      setLoading(false);
    }
  }, [isMemory, start, mine]);
  useEffect(() => {
    void load();
  }, [load]);
  const moment = list[index];
  const owner = Boolean(moment && moment.ownerId === me);
  const next = useCallback(() => {
    if (index + 1 >= list.length) {
      router.back();
      return;
    }
    setIndex((i) => i + 1);
  }, [index, list.length, router]);
  const prev = useCallback(() => {
    if (index > 0 && (isMemory || Date.parse(list[index - 1].expiresAt) > Date.now()))
      setIndex(index - 1);
  }, [list, index, isMemory]);
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dy) > 18 && Math.abs(g.dy) > Math.abs(g.dx) * 1.2,
      onPanResponderRelease: (_, g) => {
        if (g.dy > 70) router.back();
      },
    }),
  ).current;
  useEffect(() => {
    if (!moment) return;
    setElapsed(0);
    setSaved(isMemory);
    setReplies([]);
    setReplyOpen(false);
    setReportOpen(false);
    setAnalytics(null);
    setNotice("");
    setFriendState(
      moment.relationship === "FRIENDS"
        ? "FRIENDS"
        : pendingIds.includes(moment.ownerId)
          ? "PENDING"
          : "NONE",
    );
    if (!owner)
      void mobileApiRequest(`/moments/${encodeURIComponent(moment.id)}/views`, {
        method: "POST",
      }).catch(() => undefined);
    if (!mine)
      void mobileApiRequest<{ moment: Moment }>(
        `/moments/${encodeURIComponent(moment.id)}${isMemory ? "/memory" : ""}`,
      )
        .then((r) => setList((items) => items.map((m) => (m.id === moment.id ? r.moment : m))))
        .catch(() => undefined);
    if (owner)
      void mobileApiRequest<{ views: number; privateReplies: number }>(
        `/moments/${encodeURIComponent(moment.id)}/analytics`,
      )
        .then(setAnalytics)
        .catch(() => undefined);
    const expiry = isMemory
      ? undefined
      : setTimeout(next, Math.max(0, Date.parse(moment.expiresAt) - Date.now()));
    if (moment.mediaType === "VIDEO") return () => clearTimeout(expiry);
    const t = setInterval(
      () =>
        setElapsed((v) => {
          if (paused.current) return v;
          const n = v + 250;
          if (n >= SLIDE) {
            setTimeout(next, 0);
            return SLIDE;
          }
          return n;
        }),
      250,
    );
    return () => {
      clearInterval(t);
      clearTimeout(expiry);
    };
  }, [moment?.id, index, owner, isMemory, mine, next, pendingIds]);
  const act = async (path: string, method = "POST", body?: object) => {
    if (!moment) return;
    setBusy(true);
    setNotice("");
    try {
      const result = await mobileApiRequest<any>(
        `/moments/${encodeURIComponent(moment.id)}${path}`,
        { method, ...(body ? { body: JSON.stringify(body) } : {}) },
      );
      return result;
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Could not complete that action.");
    } finally {
      setBusy(false);
    }
  };
  const react = async (emoji: string) => {
    if (moment?.myReaction === emoji) {
      const result = await act("/reactions", "DELETE");
      if (result)
        setList((a) => a.map((m) => (m.id === moment.id ? { ...m, myReaction: null } : m)));
    } else {
      const result = await act("/reactions", "POST", { emoji });
      if (result) {
        setList((a) => a.map((m) => (m.id === moment.id ? { ...m, myReaction: emoji } : m)));
        setNotice("Reaction sent privately.");
      }
    }
  };
  async function openReplies() {
    if (!moment) return;
    setReplyOpen(true);
    setRepliesLoading(true);
    try {
      const r = await mobileApiRequest<{ replies: Reply[] }>(
        `/moments/${encodeURIComponent(moment.id)}/replies`,
      );
      setReplies(r.replies);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Could not load replies.");
    } finally {
      setRepliesLoading(false);
    }
  }
  async function sendReply() {
    if (!moment || !reply.trim()) return;
    const r = await act("/replies", "POST", { body: reply.trim() });
    if (r?.reply) {
      setReplies((a) => [...a, r.reply]);
      setReply("");
      setNotice("Private reply sent.");
    }
  }
  const requestFriend = async () => {
    if (!moment) return;
    setBusy(true);
    try {
      const r = await mobileApiRequest<{ status: string }>(
        `/friends/${encodeURIComponent(moment.ownerId)}/request`,
        { method: "POST" },
      );
      setFriendState(r.status);
      setNotice(r.status === "ACCEPTED" ? "You are now friends." : "Friend request sent.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Could not send request.");
    } finally {
      setBusy(false);
    }
  };
  const block = () => {
    if (!moment) return;
    Alert.alert("Block this user?", "Their Moments will no longer appear to you.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Block",
        style: "destructive",
        onPress: () => {
          void mobileApiRequest(`/users/${encodeURIComponent(moment.ownerId)}/block`, {
            method: "POST",
          })
            .then(() => router.back())
            .catch((e) => setNotice(e.message));
        },
      },
    ]);
  };
  const del = () => {
    if (!moment) return;
    Alert.alert("Delete Moment?", "This removes its media and saved copies.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          void act("", "DELETE").then(() => {
            if (list.length <= 1) router.back();
            else next();
          });
        },
      },
    ]);
  };
  if (loading)
    return (
      <View style={s.center}>
        <StatusBar hidden />
        <Skeleton shape="card" label="Loading Moments" />
      </View>
    );
  if (error || !moment)
    return (
      <View style={s.center}>
        <StatusBar hidden />
        <Text style={s.title}>{error ? "Couldn’t open Moments" : "No Moments to show"}</Text>
        <Text style={s.copy}>{error || "Share a glimpse of your day."}</Text>
        {error ? (
          <Pressable onPress={() => void load()} style={s.button}>
            <Text style={s.buttonText}>Try again</Text>
          </Pressable>
        ) : null}
        <Pressable onPress={() => router.back()}>
          <Text style={s.copy}>Close</Text>
        </Pressable>
      </View>
    );
  const age = Math.max(1, Math.floor((Date.now() - Date.parse(moment.createdAt)) / 60000));
  return (
    <View style={s.page} {...pan.panHandlers}>
      <StatusBar hidden />
      {moment.mediaType === "PHOTO" ? (
        <Image
          source={{ uri: momentMediaUrl(moment.mediaUrl) }}
          resizeMode="cover"
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <StoryVideo
          key={moment.id}
          uri={momentMediaUrl(moment.mediaUrl)}
          next={next}
          progress={setElapsed}
        />
      )}
      {moment.filter === "warm" ? (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(255,151,67,.12)" }]}
        />
      ) : moment.filter === "mono" ? (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(20,20,25,.35)" }]}
        />
      ) : null}
      <View pointerEvents="none" style={s.shade} />
      <View style={s.progress}>
        {list.map((m, i) => (
          <View key={m.id} style={s.track}>
            <View
              style={[
                s.fill,
                {
                  width:
                    i < index
                      ? "100%"
                      : i > index
                        ? "0%"
                        : `${Math.min(100, (elapsed / SLIDE) * 100)}%`,
                },
              ]}
            />
          </View>
        ))}
      </View>
      <View style={s.header}>
        {moment.owner.profile?.avatarUrl ? (
          <Image source={{ uri: avatarSrc(moment.owner.profile.avatarUrl) }} style={s.avatar} />
        ) : (
          <View style={s.avatarFallback}>
            <Text style={s.avatarText}>{moment.owner.displayName[0]}</Text>
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={s.name}>
            {moment.owner.displayName}
            {owner ? " · You" : ""}
          </Text>
          <Text style={s.copy}>
            {isMemory
              ? "Private Memory"
              : age < 60
                ? `${age}m ago`
                : `${Math.floor(age / 60)}h ago`}
          </Text>
        </View>
        <Pressable accessibilityLabel="Close story" onPress={() => router.back()} style={s.close}>
          <Text style={s.closeText}>×</Text>
        </Pressable>
      </View>
      <View pointerEvents="box-none" style={s.taps}>
        <Pressable accessibilityLabel="Previous Moment" onPress={prev} style={{ flex: 1 }} />
        <Pressable accessibilityLabel="Next Moment" onPress={next} style={{ flex: 1 }} />
      </View>
      {moment.overlayText ? (
        <Text pointerEvents="none" style={s.overlay}>
          {moment.overlayText}
        </Text>
      ) : null}
      {moment.sticker ? (
        <Text pointerEvents="none" style={s.sticker}>
          {moment.sticker}
        </Text>
      ) : null}
      <View style={[s.bottom, keyboard > 0 && Platform.OS === "ios" && { bottom: keyboard + 8 }]}>
        {moment.caption ? <Text style={s.caption}>{moment.caption}</Text> : null}
        {owner ? (
          <View style={s.stats}>
            <Text style={s.copy}>◉ {analytics?.views ?? moment.viewCount ?? 0} views</Text>
            <Text style={s.copy}>
              ↩ {analytics?.privateReplies ?? moment.replyCount ?? 0} replies
            </Text>
            <Pressable onPress={del}>
              <Text style={s.danger}>Delete</Text>
            </Pressable>
          </View>
        ) : null}
        {notice ? (
          <Text accessibilityRole="alert" style={s.copy}>
            {notice}
          </Text>
        ) : null}
        {reportOpen ? (
          <View style={s.report}>
            <TextInput
              accessibilityLabel="Report reason"
              value={reason}
              onChangeText={setReason}
              maxLength={300}
              placeholder="Why are you reporting this?"
              placeholderTextColor="#aaa"
              style={s.replyInput}
            />
            <Pressable
              disabled={busy || reason.trim().length < 3}
              onPress={async () => {
                const r = await act("/report", "POST", { reason: reason.trim() });
                if (r) {
                  setReportOpen(false);
                  setNotice("Moment reported for review.");
                }
              }}
            >
              <Text style={s.action}>Send</Text>
            </Pressable>
          </View>
        ) : null}
        {replyOpen ? (
          <View style={s.panel}>
            {repliesLoading ? (
              <Skeleton shape="more" label="Loading replies" />
            ) : (
              replies.slice(-4).map((r) => (
                <Text key={r.id} style={s.copy}>
                  <Text style={s.name}>{r.sender.displayName}: </Text>
                  {r.body}
                </Text>
              ))
            )}
            {owner ? (
              <Text style={s.copy}>Private replies are only visible to you and their sender.</Text>
            ) : (
              <View style={s.replyRow}>
                <TextInput
                  accessibilityLabel="Private reply"
                  value={reply}
                  onChangeText={setReply}
                  maxLength={500}
                  placeholder="Reply privately…"
                  placeholderTextColor="#aaa"
                  style={s.replyInput}
                />
                <Pressable
                  onPress={() => void sendReply()}
                  disabled={repliesLoading || busy || !reply.trim()}
                >
                  <Text style={s.action}>Send</Text>
                </Pressable>
              </View>
            )}
          </View>
        ) : null}
        <View style={s.emojiRow}>
          {emojis.map((e) => (
            <Pressable
              key={e}
              accessibilityRole="button"
              accessibilityLabel={`React ${e}`}
              onPress={() => void react(e)}
              disabled={busy}
              style={[s.emojiButton, moment.myReaction === e && s.selected]}
            >
              <Text style={{ fontSize: 18 }}>{e}</Text>
            </Pressable>
          ))}
        </View>
        <View style={s.actionRow}>
          {!owner ? (
            <Pressable onPress={() => void openReplies()} style={s.actionButton}>
              <Text style={s.action}>Reply privately</Text>
            </Pressable>
          ) : moment.replyCount ? (
            <Pressable onPress={() => void openReplies()} style={s.actionButton}>
              <Text style={s.action}>Read replies</Text>
            </Pressable>
          ) : null}
          {!isMemory && (owner || moment.allowSaving) ? (
            <Pressable
              disabled={saved || busy}
              onPress={async () => {
                const result = await act("/save");
                if (result) {
                  setSaved(true);
                  setNotice("Saved privately to Memories.");
                }
              }}
              style={s.actionButton}
            >
              <Text style={s.action}>{saved ? "Saved" : "Save"}</Text>
            </Pressable>
          ) : null}
          {!owner ? (
            <>
              {friendState === "NONE" ? (
                <Pressable
                  disabled={busy}
                  onPress={() => void requestFriend()}
                  style={s.actionButton}
                >
                  <Text style={s.action}>＋ Friend</Text>
                </Pressable>
              ) : friendState === "PENDING" ? (
                <View style={s.actionButton}>
                  <Text style={s.action}>Pending</Text>
                </View>
              ) : null}
              <Pressable onPress={() => setReportOpen(true)} style={s.actionButton}>
                <Text style={s.action}>Report</Text>
              </Pressable>
              <Pressable onPress={block} style={s.actionButton}>
                <Text style={s.action}>Block</Text>
              </Pressable>
            </>
          ) : null}
        </View>
      </View>
    </View>
  );
}
function StoryVideo({
  uri,
  next,
  progress,
}: {
  uri: string;
  next: () => void;
  progress: (value: number) => void;
}) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.timeUpdateEventInterval = 0.25;
    p.play();
  });
  useEffect(() => {
    const ended = player.addListener("playToEnd", next);
    const update = player.addListener("timeUpdate", ({ currentTime }) => {
      if (player.duration > 0) progress((SLIDE * currentTime) / player.duration);
    });
    return () => {
      ended.remove();
      update.remove();
    };
  }, [player, next, progress]);
  return (
    <VideoView player={player} contentFit="cover" nativeControls style={StyleSheet.absoluteFill} />
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#080808" },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
    padding: 25,
    backgroundColor: "#080808",
  },
  title: { color: "#fff", fontSize: 22, fontWeight: "900" },
  copy: { color: "#eee", fontSize: 11, lineHeight: 16 },
  button: { padding: 12, borderRadius: 14, backgroundColor: "#304FFE" },
  buttonText: { color: "#fff", fontWeight: "900" },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,.25)" },
  progress: {
    position: "absolute",
    top: 45,
    left: 12,
    right: 12,
    zIndex: 3,
    flexDirection: "row",
    gap: 4,
  },
  track: {
    flex: 1,
    height: 3,
    overflow: "hidden",
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,.4)",
  },
  fill: { height: 3, backgroundColor: "#fff" },
  header: {
    position: "absolute",
    top: 58,
    left: 14,
    right: 14,
    zIndex: 3,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  avatar: { width: 38, height: 38, borderRadius: 20 },
  avatarFallback: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: "#304FFE",
  },
  avatarText: { color: "#fff", fontWeight: "900" },
  name: { color: "#fff", fontSize: 12, fontWeight: "900" },
  close: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,.5)",
  },
  closeText: { color: "#fff", fontSize: 25 },
  taps: {
    ...StyleSheet.absoluteFill,
    flexDirection: "row",
    zIndex: 1,
    paddingTop: 105,
    paddingBottom: 300,
  },
  overlay: {
    position: "absolute",
    top: "43%",
    left: 20,
    right: 20,
    zIndex: 2,
    color: "#fff",
    fontSize: 27,
    fontWeight: "900",
    textAlign: "center",
    textShadowColor: "#000",
    textShadowRadius: 8,
  },
  sticker: { position: "absolute", top: "35%", alignSelf: "center", zIndex: 2, fontSize: 38 },
  bottom: { position: "absolute", left: 14, right: 14, bottom: 27, zIndex: 3, gap: 10 },
  caption: {
    color: "#fff",
    fontSize: 14,
    lineHeight: 20,
    textShadowColor: "#000",
    textShadowRadius: 5,
  },
  stats: { flexDirection: "row", alignItems: "center", gap: 12 },
  danger: { color: "#ff9b9b", fontSize: 10, fontWeight: "900" },
  emojiRow: { flexDirection: "row", justifyContent: "space-between", gap: 5 },
  emojiButton: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,.3)",
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,.5)",
  },
  selected: { borderColor: "#E8FF00" },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  actionButton: {
    minHeight: 32,
    justifyContent: "center",
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,.28)",
    borderRadius: 17,
    backgroundColor: "rgba(0,0,0,.55)",
  },
  action: { color: "#fff", fontSize: 10, fontWeight: "900" },
  panel: { gap: 7, padding: 9, borderRadius: 13, backgroundColor: "rgba(0,0,0,.78)" },
  replyRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  replyInput: {
    flex: 1,
    minHeight: 40,
    paddingHorizontal: 9,
    color: "#fff",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,.3)",
    borderRadius: 12,
  },
  report: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 8,
    borderRadius: 13,
    backgroundColor: "rgba(0,0,0,.8)",
  },
});
