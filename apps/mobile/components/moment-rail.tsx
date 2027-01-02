import { useLazyRail } from "../lib/use-lazy-rail";
import { avatarSrc } from "../lib/avatar";
import { Skeleton } from "./skeleton";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import { palette } from "./app-ui";
import { getSignedInUser, mobileApiRequest } from "../lib/auth";
type Moment = {
  id: string;
  ownerId: string;
  createdAt: string;
  expiresAt: string;
  viewedByMe: boolean;
  relationship: "MINE" | "FRIENDS" | "FLATMATES" | "MATCHES" | "EVERYONE";
  owner: { id: string; displayName: string; profile?: { avatarUrl?: string | null } };
  mediaUrl: string;
};
const filters = [
  { id: "ALL", label: "Everyone" },
  { id: "FRIENDS", label: "Friends" },
  { id: "FLATMATES", label: "Flatmates" },
  { id: "MATCHES", label: "Matches" },
  { id: "EVERYONE", label: "Community" },
];
export default function MomentRail({
  compact = false,
  ownPhoto,
  onActiveChange,
}: {
  compact?: boolean;
  ownPhoto?: string | null;
  onActiveChange?: (active: boolean) => void;
}) {
  const router = useRouter();
  const rail = useLazyRail(68 + 14);
  const [moments, setMoments] = useState<Moment[]>([]);
  const [me, setMe] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [feed, own, user] = await Promise.all([
        mobileApiRequest<{ moments: Moment[] }>("/moments/feed"),
        mobileApiRequest<{ moments: Moment[] }>("/moments/mine"),
        getSignedInUser(),
      ]);
      setMoments([...new Map([...feed.moments, ...own.moments].map((m) => [m.id, m])).values()]);
      setMe(user?.id ?? "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load Moments.");
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );
  const groups = useMemo(() => {
    const map = new Map<string, Moment[]>();
    for (const m of moments) {
      if (filter !== "ALL" && m.relationship !== filter) continue;
      const list = map.get(m.ownerId) || [];
      list.push(m);
      map.set(m.ownerId, list);
    }
    return [...map.values()]
      .map((items) => ({
        owner: items[0].owner,
        moments: items.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)),
      }))
      .filter((g) => g.owner.id !== me);
  }, [filter, moments, me]);
  const own = moments.filter((m) => m.ownerId === me && Date.parse(m.expiresAt) > Date.now());
  const active = own.length > 0;
  const myPhoto = ownPhoto === undefined ? own[0]?.owner.profile?.avatarUrl : ownPhoto;
  useEffect(() => onActiveChange?.(active), [active, onActiveChange]);
  useEffect(() => {
    if (!moments.length) return;
    const earliest = Math.min(...moments.map((m) => Date.parse(m.expiresAt)));
    const timer = setTimeout(
      () => setMoments((rows) => rows.filter((m) => Date.parse(m.expiresAt) > Date.now())),
      Math.max(0, earliest - Date.now() + 50),
    );
    return () => clearTimeout(timer);
  }, [moments]);
  return (
    <View style={s.wrap}>
      {!compact ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.filters}
        >
          {filters.map((f) => (
            <Pressable
              key={f.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: filter === f.id }}
              onPress={() => setFilter(f.id)}
              style={[s.filter, filter === f.id && s.active]}
            >
              <Text style={[s.filterText, filter === f.id && s.activeText]}>{f.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <ScrollView
        horizontal
        {...rail.scrollProps}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.rail}
      >
        <View style={s.item}>
          <View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={active ? "Replay your Moments" : "Create your Moment"}
              onPress={() => router.push(active ? "/stories?mine=1" : "/capture")}
            >
              <View style={[s.ownRing, !active && { borderColor: "#555560" }]}>
                {myPhoto ? (
                  <Image source={{ uri: avatarSrc(myPhoto) }} style={s.avatar} />
                ) : (
                  <View style={s.fallback}>
                    <Text style={s.initial}>You</Text>
                  </View>
                )}
              </View>
            </Pressable>
            <Pressable
              style={s.plus}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Add a Moment"
              onPress={() => router.push("/capture")}
            >
              <Text style={s.plusText}>＋</Text>
            </Pressable>
          </View>
          <Text style={s.name}>My Moment</Text>
        </View>
        {groups.map(({ owner, moments: list }, i) => {
          const unseen = list.some((m) => !m.viewedByMe);
          const lead = list.find((m) => !m.viewedByMe) ?? list[0];
          return (
            <Pressable
              key={owner.id}
              accessibilityRole="button"
              accessibilityLabel={`View ${owner.displayName}'s Moments`}
              onPress={() => router.push(`/stories?momentId=${encodeURIComponent(lead.id)}`)}
              style={s.item}
            >
              <LinearGradient
                colors={unseen ? ["#304FFE", "#A855F7", "#E8FF00"] : ["#45454B", "#777780"]}
                style={s.ring}
              >
                <View style={s.pad}>
                  {i < rail.until && owner.profile?.avatarUrl ? (
                    <Image source={{ uri: avatarSrc(owner.profile.avatarUrl) }} style={s.avatar} />
                  ) : (
                    <View style={s.fallback}>
                      <Text style={s.initial}>{owner.displayName[0]?.toUpperCase()}</Text>
                    </View>
                  )}
                </View>
              </LinearGradient>
              <Text numberOfLines={1} style={s.name}>
                {owner.displayName.split(" ")[0]}
              </Text>
            </Pressable>
          );
        })}
        {loading ? <Skeleton shape="rail" label="Loading Moments" /> : null}
        {!loading && !active && !groups.length && !error ? (
          <Text style={s.empty}>No Moments yet. Share your first one.</Text>
        ) : null}
      </ScrollView>
      {error ? (
        <View style={s.errorRow}>
          <Text accessibilityRole="alert" style={s.error}>
            {error}
          </Text>
          <Pressable accessibilityRole="button" onPress={() => void refresh()}>
            <Text style={s.retry}>Retry</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { gap: 10 },
  filters: { gap: 7 },
  filter: {
    minHeight: 31,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 99,
    backgroundColor: palette.card,
  },
  active: { borderColor: "rgba(135,152,255,0.55)", backgroundColor: "rgba(48,79,254,0.23)" },
  filterText: { color: palette.muted, fontSize: 10, fontWeight: "700" },
  activeText: { color: palette.white },
  rail: { alignItems: "flex-start", gap: 14, minHeight: 94, paddingRight: 12 },
  item: { width: 68, alignItems: "center", gap: 6 },
  ring: { width: 62, height: 62, alignItems: "center", justifyContent: "center", borderRadius: 31 },
  pad: { width: 55, height: 55, padding: 2, borderRadius: 28, backgroundColor: palette.background },
  avatar: { width: 51, height: 51, borderRadius: 26, backgroundColor: "#252536" },
  fallback: {
    width: 51,
    height: 51,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 26,
    backgroundColor: "#252536",
  },
  initial: { color: palette.white, fontSize: 20, fontWeight: "900" },
  ownRing: {
    position: "relative",
    width: 62,
    height: 62,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: palette.blueLight,
    borderRadius: 31,
    backgroundColor: palette.card,
  },
  plus: {
    position: "absolute",
    right: -1,
    bottom: -1,
    width: 23,
    height: 23,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: palette.background,
    borderRadius: 12,
    backgroundColor: palette.blue,
  },
  plusText: { color: palette.white, fontSize: 17, fontWeight: "800" },
  name: { width: 68, color: palette.white, fontSize: 9, fontWeight: "700", textAlign: "center" },
  empty: { maxWidth: 240, paddingTop: 10, color: palette.muted, fontSize: 11 },
  errorRow: { flexDirection: "row", gap: 8 },
  error: { flex: 1, color: palette.danger, fontSize: 10 },
  retry: { color: palette.yellow, fontWeight: "800" },
});
