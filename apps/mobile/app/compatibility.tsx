import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { CompatibilityResult } from "@flatmate/shared";
import { AppFrame, Eyebrow, palette, ui } from "../components/app-ui";
import { mobileApiRequest } from "../lib/auth";

export default function Compatibility() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const [result, setResult] = useState<CompatibilityResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setResult(null);
    setError("");
    if (!id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    mobileApiRequest<CompatibilityResult>("/flatmates/" + encodeURIComponent(id) + "/compatibility")
      .then((data) => {
        if (active) setResult(data);
      })
      .catch((reason: unknown) => {
        if (active)
          setError(reason instanceof Error ? reason.message : "Could not load compatibility.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, attempt]);

  function backToDiscovery() {
    if (router.canGoBack()) router.back();
    else router.replace("/discover");
  }

  return (
    <AppFrame active="Discover">
      <View style={styles.heading}>
        <Eyebrow>FLATMATE COMPATIBILITY</Eyebrow>
        <Text style={ui.heading}>
          {result ? "You and " + result.person.displayName : "Compare home styles"}
        </Text>
        <Text style={ui.subheading}>See how your saved preferences compare.</Text>
      </View>
      {!id && (
        <Text style={styles.copy}>Choose a flatmate in discovery to see your comparison.</Text>
      )}
      {loading && (
        <ActivityIndicator accessibilityLabel="Loading compatibility" color={palette.blueLight} />
      )}
      {error ? (
        <View style={styles.card}>
          <Text accessibilityRole="alert" style={styles.copy}>
            {error}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setAttempt((n) => n + 1)}
            style={styles.button}
          >
            <Text style={styles.buttonText}>Try again</Text>
          </Pressable>
        </View>
      ) : null}
      {result && !loading && !error && (
        <>
          <View style={styles.card}>
            <Text style={styles.eyebrow}>SHARED PREFERENCES</Text>
            <Text style={styles.score}>
              {result.score === null ? "No score yet" : result.score + "%"}
            </Text>
            <Text style={styles.copy}>
              {result.compared
                ? result.aligned + " of " + result.compared + " comparable factors align."
                : "Add profile preferences to compare."}
            </Text>
            <Text style={styles.note}>
              Each comparable factor has equal weight. Budget ranges align when they overlap, cities
              when they match, and lifestyle answers when the choices match. Missing answers are
              excluded. This is a guide for conversation.
            </Text>
          </View>
          <Text style={styles.section}>Individual factors</Text>
          {result.factors.map((factor) => (
            <View key={factor.key} style={styles.card}>
              <View style={styles.row}>
                <Text style={styles.factorTitle}>{factor.label}</Text>
                <Text style={styles.status}>
                  {factor.status === "aligned"
                    ? "Aligned"
                    : factor.status === "different"
                      ? "Different"
                      : "Missing"}
                </Text>
              </View>
              <Text style={styles.note}>You · {factor.yourValue ?? "Not added"}</Text>
              <Text style={styles.note}>
                {result.person.displayName} · {factor.theirValue ?? "Not added"}
              </Text>
            </View>
          ))}
        </>
      )}
      <Pressable accessibilityRole="button" onPress={backToDiscovery} style={styles.button}>
        <Text style={styles.buttonText}>Back to discovery</Text>
      </Pressable>
    </AppFrame>
  );
}

const styles = StyleSheet.create({
  heading: { gap: 5 },
  card: {
    gap: 8,
    padding: 18,
    borderRadius: 20,
    backgroundColor: palette.card,
    borderWidth: 1,
    borderColor: palette.line,
  },
  eyebrow: { color: palette.blueLight, fontSize: 11, fontWeight: "800", letterSpacing: 1 },
  score: { color: palette.yellow, fontSize: 36, fontWeight: "900" },
  copy: { color: palette.white, fontSize: 15, lineHeight: 22 },
  note: { color: palette.muted, fontSize: 13, lineHeight: 20 },
  section: { color: palette.white, fontSize: 20, fontWeight: "800" },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  factorTitle: { color: palette.white, fontSize: 16, fontWeight: "800", flex: 1 },
  status: { color: palette.blueLight, fontSize: 13, fontWeight: "700" },
  button: { padding: 15, alignItems: "center", borderRadius: 16, backgroundColor: palette.blue },
  buttonText: { color: palette.white, fontSize: 15, fontWeight: "800" },
});
