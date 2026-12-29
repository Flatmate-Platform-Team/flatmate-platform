import { Skeleton } from "../components/skeleton";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import type { ListingDetails } from "@flatmate/shared";
import { AppFrame, Eyebrow, palette, ui } from "../components/app-ui";
import { mobileApiRequest } from "../lib/auth";

export default function MyListings() {
  const router = useRouter();
  const [items, setItems] = useState<ListingDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [attempt, setAttempt] = useState(0);
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setItems((await mobileApiRequest<{ listings: ListingDetails[] }>("/listings/mine")).listings);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load listings.");
    } finally {
      setLoading(false);
    }
  }, [attempt]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  async function status(id: string, value: ListingDetails["status"]) {
    setBusy(id);
    setError("");
    try {
      const result = await mobileApiRequest<{ listing: ListingDetails }>(
        "/listings/" + encodeURIComponent(id),
        {
          method: "PATCH",
          body: JSON.stringify({ status: value }),
        },
      );
      setItems((current) => current.map((item) => (item.id === id ? result.listing : item)));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update listing.");
    } finally {
      setBusy("");
    }
  }
  return (
    <AppFrame active="Explore">
      <Eyebrow>YOUR SPACES</Eyebrow>
      <Text style={ui.heading}>My listings</Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push("/listing-editor")}
        style={styles.button}
      >
        <Text style={styles.buttonText}>List a room ↗</Text>
      </Pressable>
      {loading && <Skeleton shape="people" label="Loading your listings" />}
      {error ? (
        <View>
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
          <Pressable accessibilityRole="button" onPress={() => setAttempt((n) => n + 1)}>
            <Text style={styles.link}>Reload</Text>
          </Pressable>
        </View>
      ) : null}
      {!loading && !error && !items.length && (
        <Text style={ui.muted}>You haven’t listed a space yet.</Text>
      )}
      {items.map((item) => (
        <View key={item.id} style={styles.card}>
          <Text style={styles.link}>
            {item.status} · {item.city}
          </Text>
          <Text style={styles.title}>{item.title}</Text>
          <Text style={ui.muted}>Review: {item.reviewStatus ?? "Unknown"}</Text>
          {item.reviewNote && <Text style={ui.muted}>{item.reviewNote}</Text>}
          <Text style={ui.muted}>₹{item.monthlyRent.toLocaleString("en-IN")} / month</Text>
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: "/listing-editor", params: { id: item.id } })}
            >
              <Text style={styles.link}>Edit</Text>
            </Pressable>
            {item.status === "ACTIVE" &&
              (item.reviewStatus === "APPROVED" || item.reviewStatus === "LEGACY") && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: "/listing", params: { id: item.id } })}
                >
                  <Text style={styles.link}>View</Text>
                </Pressable>
              )}
            <Pressable
              accessibilityRole="button"
              disabled={busy === item.id}
              onPress={() => void status(item.id, item.status === "ACTIVE" ? "RENTED" : "ACTIVE")}
            >
              <Text style={styles.link}>
                {item.status === "ACTIVE" ? "Mark rented" : "Reactivate"}
              </Text>
            </Pressable>
            {item.status !== "ARCHIVED" && (
              <Pressable
                accessibilityRole="button"
                disabled={busy === item.id}
                onPress={() => void status(item.id, "ARCHIVED")}
              >
                <Text style={styles.link}>Archive</Text>
              </Pressable>
            )}
          </View>
        </View>
      ))}
    </AppFrame>
  );
}
const styles = StyleSheet.create({
  card: { gap: 8, backgroundColor: palette.card, padding: 16, borderRadius: 18 },
  title: { color: palette.white, fontSize: 18, fontWeight: "800" },
  link: { color: palette.blueLight, fontWeight: "800", paddingVertical: 6 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
  button: { backgroundColor: palette.blue, padding: 14, borderRadius: 14, alignItems: "center" },
  buttonText: { color: palette.white, fontWeight: "800" },
  error: { color: palette.danger },
});
