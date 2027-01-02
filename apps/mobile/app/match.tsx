import { MatchHomes } from "../components/match-homes";
import { FriendActions } from "../components/friend-actions";
import { Skeleton } from "../components/skeleton";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { CompatibilityResult, MatchDetails } from "@flatmate/shared";
import { AppFrame, Eyebrow, palette, ui } from "../components/app-ui";
import { MessageAvatar } from "../components/message-avatar";
import { mobileApiRequest } from "../lib/auth";

export default function MatchScreen() {
  const { matchId } = useLocalSearchParams<{ matchId: string }>();
  const router = useRouter();
  const [details, setDetails] = useState<MatchDetails | null>(null);
  const [compatibility, setCompatibility] = useState<CompatibilityResult | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const match = details?.matches.find((item) => item.id === matchId);

  useEffect(() => {
    let active = true;
    setError("");
    async function load() {
      const result = await mobileApiRequest<MatchDetails>("/matches");
      const found = result.matches.find((item) => item.id === matchId);
      if (!found) throw new Error("This match is unavailable.");
      if (!active) return;
      setDetails(result);
      const comparison = await mobileApiRequest<CompatibilityResult>(
        "/flatmates/" + encodeURIComponent(found.person.id) + "/compatibility",
      ).catch(() => null);
      if (active) setCompatibility(comparison);
    }
    void load().catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "Could not load your match.");
    });
    return () => {
      active = false;
    };
  }, [matchId, attempt]);

  return (
    <AppFrame active="Messages">
      <View style={styles.card}>
        <Eyebrow>A MUTUAL CONNECTION</Eyebrow>
        {error ? (
          <>
            <Text accessibilityRole="alert" style={ui.muted}>
              {error}
            </Text>
            <Pressable
              accessibilityRole="button"
              style={styles.button}
              onPress={() => setAttempt((n) => n + 1)}
            >
              <Text style={styles.buttonText}>Retry</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => router.replace("/discover")}>
              <Text style={ui.muted}>Keep Exploring</Text>
            </Pressable>
          </>
        ) : !details || !match ? (
          <Skeleton shape="people" label="Loading match" />
        ) : (
          <>
            <View style={styles.avatars}>
              <MessageAvatar name={details.you.displayName} url={details.you.avatarUrl} large />
              <Text style={styles.heart}>♥</Text>
              <MessageAvatar
                name={match.person.displayName}
                url={match.person.profile?.avatarUrl}
                large
              />
            </View>
            <Text style={ui.heading}>It’s a Match!</Text>
            <Text style={styles.center}>You and {match.person.displayName} liked each other.</Text>
            {compatibility?.score != null ? (
              <Text style={styles.center}>
                {compatibility.score}% aligned across {compatibility.compared} shared preferences
              </Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              style={styles.button}
              onPress={() =>
                router.replace({ pathname: "/conversation", params: { matchId: match.id } })
              }
            >
              <Text style={styles.buttonText}>Send Message ↗</Text>
            </Pressable>
            <MatchHomes homes={match.person.listings ?? []} />
            <FriendActions personId={match.person.id} />
            <Pressable accessibilityRole="button" onPress={() => router.replace("/discover")}>
              <Text style={ui.muted}>Keep Exploring</Text>
            </Pressable>
          </>
        )}
      </View>
    </AppFrame>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: "center",
    gap: 18,
    padding: 24,
    borderRadius: 24,
    backgroundColor: palette.card,
    borderWidth: 1,
    borderColor: palette.line,
  },
  avatars: { flexDirection: "row", alignItems: "center", gap: 10 },
  heart: { color: palette.yellow, fontSize: 24 },
  center: { color: palette.muted, textAlign: "center", fontSize: 15 },
  button: {
    backgroundColor: palette.blue,
    borderRadius: 16,
    padding: 16,
    alignSelf: "stretch",
    alignItems: "center",
  },
  buttonText: { color: palette.white, fontWeight: "800", fontSize: 16 },
});
