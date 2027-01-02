import { avatarSrc } from "../lib/avatar";
import { Image } from "react-native";
import { Skeleton } from "../components/skeleton";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  ActivityIndicator,
  Animated,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { AppFrame, palette } from "../components/app-ui";
import { getSignedInUser, MobileApiError, mobileApiRequest, signOut } from "../lib/auth";
import { useActivePolling } from "../lib/use-active-polling";

type Flatmate = {
  id: string;
  displayName: string;
  liked: boolean;
  profile: {
    avatarUrl?: string | null;
    bio: string | null;
    city: string | null;
    budgetMin: number | null;
    budgetMax: number | null;
    preferences: unknown;
  } | null;
};

type FlatmatesResponse = { people: Flatmate[] };
type LikeResponse = { matched: boolean; matchId?: string };
type PassResponse = { passed: boolean };

function budgetLabel(person: Flatmate) {
  const minimum = person.profile?.budgetMin;
  const maximum = person.profile?.budgetMax;
  if (minimum == null && maximum == null) return "Budget not added";
  const format = (value: number) => "₹" + value.toLocaleString("en-IN");
  if (minimum != null && maximum != null) return `${format(minimum)}–${format(maximum)} / month`;
  return `${format(minimum ?? maximum!)} / month`;
}

export default function Discover() {
  const router = useRouter();
  const [people, setPeople] = useState<Flatmate[]>([]);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");
  const [matchNotice, setMatchNotice] = useState("");
  const [showProfile, setShowProfile] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reporting, setReporting] = useState(false);
  const translateX = useRef(new Animated.Value(0)).current;
  const knownMatches = useRef<Set<string> | null>(null);
  const person = people[0] ?? null;

  const checkMatches = useCallback(async () => {
    try {
      const result = await mobileApiRequest<{ matches: { id: string }[] }>("/matches");
      const previous = knownMatches.current;
      const newest = previous && result.matches.find((item) => !previous.has(item.id));
      knownMatches.current = new Set(result.matches.map((item) => item.id));
      if (newest) router.push({ pathname: "/match", params: { matchId: newest.id } });
    } catch {
      // Discovery remains available if the background refresh fails.
    }
  }, [router]);
  useActivePolling(checkMatches, 20000);

  const loadPeople = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await mobileApiRequest<FlatmatesResponse>("/flatmates");
      setPeople(result.people.filter((candidate) => !candidate.liked));
    } catch (reason) {
      if (reason instanceof MobileApiError && reason.status === 401) {
        router.replace("/");
        return;
      }
      setError(reason instanceof Error ? reason.message : "Could not load flatmates.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    let active = true;
    getSignedInUser()
      .then((user) => {
        if (active && !user) router.replace("/");
        else if (active) void loadPeople();
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(reason instanceof Error ? reason.message : "Could not verify your sign-in.");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [loadPeople, router]);

  const finishCard = useCallback(() => {
    setPeople((current) => current.slice(1));
    translateX.setValue(0);
  }, [translateX]);

  const likeCurrent = useCallback(async () => {
    if (!person || working) return;
    setWorking(true);
    setError("");
    setMatchNotice("");
    try {
      const result = await mobileApiRequest<LikeResponse>(
        `/flatmates/${encodeURIComponent(person.id)}/like`,
        { method: "POST" },
      );
      finishCard();
      if (result.matched && result.matchId)
        router.push({ pathname: "/match", params: { matchId: result.matchId } });
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not like this profile. Please try again.",
      );
    } finally {
      setWorking(false);
    }
  }, [finishCard, person, router, working]);

  const passCurrent = useCallback(async () => {
    if (!person || working) return;
    setWorking(true);
    setError("");
    setMatchNotice("");
    try {
      await mobileApiRequest<PassResponse>(`/flatmates/${encodeURIComponent(person.id)}/pass`, {
        method: "POST",
      });
      finishCard();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Could not pass this profile. Please try again.",
      );
    } finally {
      setWorking(false);
    }
  }, [finishCard, person, working]);

  const blockCurrent = useCallback(async () => {
    if (!person || working) return;
    setWorking(true);
    setError("");
    setMatchNotice("");
    try {
      await mobileApiRequest(`/users/${encodeURIComponent(person.id)}/block`, { method: "POST" });
      setMatchNotice(`${person.displayName} is blocked. You can unblock them from your profile.`);
      finishCard();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not block this profile. Please try again.",
      );
    } finally {
      setWorking(false);
    }
  }, [finishCard, person, working]);

  function confirmBlock() {
    if (!person || working) return;
    Alert.alert(
      "Block this profile?",
      `${person.displayName} and their messages will be hidden from you. You can unblock them from your profile.`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Block", style: "destructive", onPress: () => void blockCurrent() },
      ],
    );
  }

  async function submitProfileReport() {
    if (!person || reporting || reportReason.trim().length < 3) return;
    setReporting(true);
    setError("");
    try {
      await mobileApiRequest(`/users/${encodeURIComponent(person.id)}/report`, {
        method: "POST",
        body: JSON.stringify({ reason: reportReason.trim() }),
      });
      setReportReason("");
      setReportOpen(false);
      setMatchNotice("Thanks. Your report was sent to the moderation team.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not submit this report.");
    } finally {
      setReporting(false);
    }
  }

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gesture) =>
          Math.abs(gesture.dx) > 12 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderMove: (_event, gesture) => translateX.setValue(gesture.dx),
        onPanResponderRelease: (_event, gesture) => {
          if (gesture.dx > 100) void likeCurrent();
          else if (gesture.dx < -100) void passCurrent();
          Animated.spring(translateX, { toValue: 0, useNativeDriver: true, friction: 6 }).start();
        },
        onPanResponderTerminate: () =>
          Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start(),
      }),
    [likeCurrent, passCurrent, translateX],
  );

  async function handleSignOut() {
    setSigningOut(true);
    await signOut();
    router.replace("/");
    setSigningOut(false);
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <Skeleton shape="card" label="Loading flatmates" />
      </View>
    );
  }

  return (
    <AppFrame active="Discover">
      <View style={styles.page}>
        <View pointerEvents="none" style={styles.glowTop} />
        <View pointerEvents="none" style={styles.glowBottom} />
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>Flatmate discovery</Text>
            <Text style={styles.eyebrow}>MEET YOUR FUTURE FLATMATES</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sign out"
            disabled={signingOut}
            onPress={handleSignOut}
            style={styles.signOutButton}
          >
            {signingOut ? (
              <ActivityIndicator color="#526DFF" />
            ) : (
              <Text style={styles.signOutText}>Sign out</Text>
            )}
          </Pressable>
        </View>

        {matchNotice ? (
          <Text accessibilityRole="alert" style={styles.matchNotice}>
            {matchNotice}
          </Text>
        ) : null}
        {error ? (
          <View style={styles.errorBox}>
            <Text accessibilityRole="alert" style={styles.errorText}>
              {error}
            </Text>
            <Pressable accessibilityRole="button" onPress={loadPeople} style={styles.retryButton}>
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : null}

        {person ? (
          <>
            <Text style={styles.deckCaption}>A good home starts with good people.</Text>
            <Animated.View
              {...panResponder.panHandlers}
              style={[
                styles.profileCard,
                {
                  transform: [
                    { translateX },
                    {
                      rotate: translateX.interpolate({
                        inputRange: [-220, 0, 220],
                        outputRange: ["-9deg", "0deg", "9deg"],
                        extrapolate: "clamp",
                      }),
                    },
                  ],
                },
              ]}
            >
              <View style={styles.avatar}>
                {person.profile?.avatarUrl ? (
                  <Image
                    source={{ uri: avatarSrc(person.profile.avatarUrl) }}
                    style={{ width: 74, height: 74, borderRadius: 37 }}
                  />
                ) : (
                  <Text style={styles.avatarText}>
                    {person.displayName.trim().charAt(0).toUpperCase()}
                  </Text>
                )}
              </View>
              <Text style={styles.name}>{person.displayName}</Text>
              <Text style={styles.location}>{person.profile?.city || "City not added"}</Text>
              <View style={styles.budgetPill}>
                <Text style={styles.budget}>{budgetLabel(person)}</Text>
              </View>
              <View style={styles.divider} />
              <Text style={styles.bio}>
                {person.profile?.bio || "This flatmate hasn’t added a bio yet."}
              </Text>
              <Text style={styles.swipeHint}>Swipe left to pass · right to like</Text>
            </Animated.View>
            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Pass on ${person.displayName}`}
                accessibilityHint="Removes this profile from your discovery deck"
                disabled={working}
                onPress={passCurrent}
                style={({ pressed }) => [
                  styles.passButton,
                  pressed && !working ? styles.pressed : null,
                  working ? styles.disabled : null,
                ]}
              >
                {working ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.passText}>Pass</Text>
                )}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Like ${person.displayName}`}
                accessibilityHint="Likes this profile and moves to the next one"
                disabled={working}
                onPress={likeCurrent}
                style={({ pressed }) => [
                  styles.likeButton,
                  pressed && !working ? styles.pressed : null,
                  working ? styles.disabled : null,
                ]}
              >
                {working ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.likeText}>Like ♥</Text>
                )}
              </Pressable>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={"View compatibility with " + person.displayName}
              onPress={() => router.push({ pathname: "/compatibility", params: { id: person.id } })}
              style={styles.retryButton}
            >
              <Text style={styles.retryText}>View Compatibility</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: showProfile }}
              onPress={() => setShowProfile((value) => !value)}
              style={styles.viewProfile}
            >
              <Text style={styles.viewProfileText}>
                {showProfile ? "Hide profile details" : "View profile details  ↓"}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                router.push(
                  `/member/${encodeURIComponent(person.id)}?name=${encodeURIComponent(person.displayName)}`,
                )
              }
              style={styles.viewProfile}
            >
              <Text style={[styles.viewProfileText, { color: palette.yellow }]}>
                See shared Moments ↗
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={working}
              onPress={confirmBlock}
              style={styles.blockProfile}
            >
              <Text style={styles.blockProfileText}>Block this profile</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: reportOpen }}
              onPress={() => setReportOpen((open) => !open)}
              style={styles.reportToggle}
            >
              <Text style={styles.reportToggleText}>
                {reportOpen ? "Cancel report" : "Report this profile"}
              </Text>
            </Pressable>
            {reportOpen ? (
              <View style={styles.reportCard}>
                <Text style={styles.reportLabel}>What should our team know?</Text>
                <TextInput
                  accessibilityLabel="Reason for reporting this profile"
                  multiline
                  maxLength={300}
                  onChangeText={setReportReason}
                  placeholder="Describe the issue"
                  placeholderTextColor="#A1A1AA"
                  style={styles.reportInput}
                  value={reportReason}
                />
                <Pressable
                  accessibilityRole="button"
                  disabled={reporting || reportReason.trim().length < 3}
                  onPress={() => void submitProfileReport()}
                  style={[styles.reportButton, reporting ? styles.disabled : null]}
                >
                  <Text style={styles.reportButtonText}>
                    {reporting ? "Sending…" : "Send report"}
                  </Text>
                </Pressable>
              </View>
            ) : null}
            {showProfile ? (
              <View style={styles.detailsCard}>
                <Text style={styles.detailsTitle}>Profile details</Text>
                <Text style={styles.detailsText}>
                  {person.profile?.bio || "Bio not added yet."}
                </Text>
                <Text style={styles.detailsMeta}>
                  Preferred location · {person.profile?.city || "Not added"}
                </Text>
                <Text style={styles.detailsMeta}>Monthly budget · {budgetLabel(person)}</Text>
                <Text style={styles.detailsMeta}>Age and profession · Not shared</Text>
                <Text style={styles.detailsMeta}>
                  Lifestyle preferences ·{" "}
                  {person.profile?.preferences ? "See profile answers" : "Not added"}
                </Text>
              </View>
            ) : null}
            <Text style={styles.remaining}>
              {people.length} {people.length === 1 ? "profile" : "profiles"} remaining
            </Text>
          </>
        ) : !error ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>♡</Text>
            <Text style={styles.emptyTitle}>You’re all caught up.</Text>
            <Text style={styles.emptyCopy}>
              There are no more flatmate profiles to show right now.
            </Text>
            <Pressable accessibilityRole="button" onPress={loadPeople} style={styles.retryButton}>
              <Text style={styles.retryText}>Refresh profiles</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </AppFrame>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, paddingHorizontal: 2, paddingTop: 12, paddingBottom: 18 },
  glowTop: {
    position: "absolute",
    top: -150,
    right: -120,
    width: 340,
    height: 340,
    borderRadius: 170,
    backgroundColor: "rgba(48,79,254,0.14)",
  },
  glowBottom: {
    position: "absolute",
    bottom: 70,
    left: -190,
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: "rgba(232,255,0,0.035)",
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
    backgroundColor: "#080808",
  },
  muted: { color: "#A1A1AA", fontSize: 15 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  brand: { color: palette.white, fontSize: 21, fontWeight: "900", letterSpacing: -0.5 },
  brandDot: { color: palette.blueLight },
  eyebrow: { marginTop: 4, color: "#8798FF", fontSize: 10, fontWeight: "800", letterSpacing: 1.1 },
  signOutButton: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
    backgroundColor: "rgba(255,255,255,0.055)",
  },
  signOutText: { color: "#E8FF00", fontSize: 12, fontWeight: "700" },
  deckCaption: { marginTop: 18, marginBottom: 13, color: "#A1A1AA", fontSize: 13 },
  profileCard: {
    minHeight: 330,
    maxHeight: 520,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 25,
    paddingVertical: 25,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.17)",
    backgroundColor: "#151515",
    elevation: 9,
    shadowColor: "#304FFE",
    shadowOpacity: 0.17,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
  },
  avatar: {
    width: 76,
    height: 76,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 38,
    borderWidth: 1,
    borderColor: "rgba(82,109,255,0.62)",
    backgroundColor: "rgba(48,79,254,0.2)",
  },
  avatarText: { color: "#FFFFFF", fontSize: 31, fontWeight: "800" },
  name: { marginTop: 19, color: "#FFFFFF", fontSize: 27, fontWeight: "900", textAlign: "center" },
  location: { marginTop: 6, color: "#A1A1AA", fontSize: 15 },
  budgetPill: {
    marginTop: 13,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(232,255,0,0.25)",
    backgroundColor: "rgba(232,255,0,0.08)",
  },
  budget: { color: "#E8FF00", fontSize: 13, fontWeight: "700" },
  divider: {
    width: 42,
    height: 1,
    marginTop: 19,
    marginBottom: 16,
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  bio: { color: "#D4D4D8", fontSize: 15, lineHeight: 23, textAlign: "center" },
  swipeHint: { marginTop: 19, color: "#A1A1AA", fontSize: 11 },
  actions: { flexDirection: "row", gap: 14, marginTop: 19 },
  passButton: {
    flex: 1,
    minHeight: 58,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.055)",
  },
  likeButton: {
    flex: 1,
    minHeight: 58,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 17,
    backgroundColor: "#304FFE",
    shadowColor: "#304FFE",
    shadowOpacity: 0.3,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
  passText: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  likeText: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  pressed: { opacity: 0.84, transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.65 },
  remaining: { marginTop: 13, color: "#A1A1AA", fontSize: 12, textAlign: "center" },
  errorBox: {
    marginTop: 16,
    padding: 15,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,158,150,0.27)",
    backgroundColor: "rgba(255,90,80,0.08)",
  },
  errorText: { color: "#FF9E96", fontSize: 13, lineHeight: 19 },
  retryButton: {
    alignSelf: "center",
    marginTop: 14,
    paddingHorizontal: 19,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(82,109,255,0.3)",
    backgroundColor: "rgba(48,79,254,0.15)",
  },
  retryText: { color: "#8798FF", fontSize: 14, fontWeight: "800" },
  matchNotice: {
    marginTop: 16,
    padding: 13,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: "rgba(232,255,0,0.22)",
    backgroundColor: "rgba(232,255,0,0.07)",
    color: "#E8FF00",
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 20,
  },
  emptyState: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  emptyIcon: { color: "#526DFF", fontSize: 54 },
  emptyTitle: {
    marginTop: 13,
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "900",
    textAlign: "center",
  },
  emptyCopy: { marginTop: 9, color: "#A1A1AA", fontSize: 14, lineHeight: 21, textAlign: "center" },
  viewProfile: { alignItems: "center", padding: 11 },
  viewProfileText: { color: "#A1A1AA", fontSize: 11, fontWeight: "800" },
  blockProfile: {
    alignSelf: "center",
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  blockProfileText: { color: palette.danger, fontSize: 11, fontWeight: "800" },
  reportToggle: {
    alignSelf: "center",
    minHeight: 38,
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  reportToggleText: { color: "#B7BDFF", fontSize: 11, fontWeight: "800" },
  reportCard: {
    gap: 10,
    marginTop: 6,
    padding: 15,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    borderRadius: 17,
    backgroundColor: "rgba(21,21,24,0.96)",
  },
  reportLabel: { color: "#E4E7FF", fontSize: 13, fontWeight: "700" },
  reportInput: {
    minHeight: 88,
    padding: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: 12,
    color: "#FFFFFF",
    backgroundColor: "#101014",
    textAlignVertical: "top",
  },
  reportButton: {
    alignSelf: "flex-start",
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: "#304FFE",
  },
  reportButtonText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  detailsCard: {
    gap: 8,
    marginTop: 6,
    padding: 15,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 17,
    backgroundColor: palette.card,
  },
  detailsTitle: { color: palette.white, fontSize: 13, fontWeight: "900" },
  detailsText: { color: "#D4D4D8", fontSize: 12, lineHeight: 18 },
  detailsMeta: { color: palette.muted, fontSize: 10 },
});
