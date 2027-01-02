import { useEffect, useState } from "react";
import { Pressable, Text, View, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { mobileApiRequest } from "../lib/auth";
import type { ListingInquiry, MatchedHome, MatchDetails } from "@flatmate/shared";
import { palette, ui } from "./app-ui";
import { Skeleton } from "./skeleton";
export function MatchHomes({ homes }: { homes: MatchedHome[] }) {
  const router = useRouter();
  if (!homes.length) return null;
  return (
    <View style={s.stack}>
      {homes.map((h) => (
        <Pressable
          key={h.id}
          accessibilityRole="link"
          onPress={() => router.push({ pathname: "/listing", params: { id: h.id } })}
          style={s.home}
        >
          <Text style={s.title}>{h.title} ↗</Text>
          <Text style={s.detail}>
            {h.city} · ₹{h.monthlyRent.toLocaleString("en-IN")}/month
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
export function FromMatches() {
  const [data, setData] = useState<MatchDetails | null>(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState("");
  async function toggle() {
    if (data) {
      setData(null);
      return;
    }
    setLoading(true);
    setError("");
    try {
      setData(await mobileApiRequest<MatchDetails>("/matches"));
    } catch {
      setError("Could not load your matches. Tap to retry.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <View style={s.stack}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: !!data }}
        style={s.home}
        onPress={() => void toggle()}
        disabled={loading}
      >
        <Text style={s.title}>Homes from your matches {data ? "−" : "＋"}</Text>
      </Pressable>
      {loading ? (
        <Skeleton shape="card" label="Loading homes" />
      ) : error ? (
        <Text accessibilityRole="alert" style={ui.muted}>
          {error}
        </Text>
      ) : data && !data.matches.some((m) => m.person.listings?.length) ? (
        <Text style={ui.muted}>Your matches have no published homes yet.</Text>
      ) : (
        data?.matches.map(({ id, person: p }) =>
          p.listings?.length ? (
            <View key={id} style={s.stack}>
              <Text style={s.title}>{p.displayName}</Text>
              <MatchHomes homes={p.listings} />
            </View>
          ) : null,
        )
      )}
    </View>
  );
}
export function ViewingRequest({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [state, setState] = useState<ListingInquiry | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const path = "/listings/" + encodeURIComponent(id) + "/request";
  useEffect(() => {
    let active = true;
    setState(null);
    setError("");
    mobileApiRequest<ListingInquiry>(path)
      .then((data) => {
        if (active) setState(data);
      })
      .catch(() => {
        if (active) setError("Could not check viewing requests. Reopen to retry.");
      });
    return () => {
      active = false;
    };
  }, [path]);
  async function send() {
    if (state?.sent && state.matchId) {
      router.push({ pathname: "/conversation", params: { matchId: state.matchId } });
      return;
    }
    setBusy(true);
    setError("");
    try {
      setState(await mobileApiRequest<ListingInquiry>(path, { method: "POST" }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send your request.");
    } finally {
      setBusy(false);
    }
  }
  if (!state?.matchId && !error) return null;
  return (
    <View style={s.stack}>
      {state?.matchId ? (
        <>
          {!state.sent && (
            <Text style={s.detail}>
              Send {name} a message asking about availability and a viewing.
            </Text>
          )}
          <Pressable
            accessibilityRole="button"
            onPress={() => void send()}
            style={[s.home, { backgroundColor: palette.blue }]}
            disabled={busy}
          >
            <Text style={s.title}>
              {busy ? "Sending…" : state.sent ? "Request sent · Open chat ↗" : "Request a viewing"}
            </Text>
          </Pressable>
        </>
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={ui.muted}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}
const s = StyleSheet.create({
  stack: { alignSelf: "stretch", gap: 10 },
  home: { padding: 15, borderRadius: 14, gap: 4, backgroundColor: "#202438" },
  title: { fontSize: 15, fontWeight: "700", color: "#fff" },
  detail: { fontSize: 14, color: "#c3cbff" },
});
