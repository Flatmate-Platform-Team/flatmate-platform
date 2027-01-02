import { ViewingRequest } from "../components/match-homes";
import { Skeleton } from "../components/skeleton";
import { useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import type { ListingDetails } from "@flatmate/shared";
import { AppFrame, Eyebrow, palette, ui } from "../components/app-ui";
import { mobileApiRequest } from "../lib/auth";
import { mobileListingPhotoUrl } from "../lib/listing-photos";

export default function ListingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [item, setItem] = useState<ListingDetails | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState(0);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setError("");
    if (!id) {
      setError("Listing not found.");
      return;
    }
    async function load() {
      const result = await mobileApiRequest<{ listing: ListingDetails }>(
        "/listings/" + encodeURIComponent(id),
      );
      if (!active) return;
      setItem(result.listing);
      const saves = await mobileApiRequest<{ listings: ListingDetails[] }>("/listings/saved").catch(
        () => null,
      );
      if (active && saves) setSaved(saves.listings.some((entry) => entry.id === id));
    }
    void load().catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "Could not load listing.");
    });
    return () => {
      active = false;
    };
  }, [id, attempt]);
  async function toggle() {
    setBusy(true);
    setError("");
    try {
      await mobileApiRequest("/listings/" + encodeURIComponent(id) + "/save", {
        method: saved ? "DELETE" : "POST",
      });
      setSaved(!saved);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update saved homes.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <AppFrame active="Explore">
      <Pressable accessibilityRole="button" onPress={() => router.replace("/explore")}>
        <Text style={styles.link}>← Browse homes</Text>
      </Pressable>
      <Eyebrow>HOME DETAILS</Eyebrow>
      {!item && !error && <Skeleton shape="card" label="Loading listing" />}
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
      {item && (
        <View style={styles.card}>
          {item.photoUrls?.length ? (
            <>
              <Image
                source={{ uri: mobileListingPhotoUrl(item.photoUrls[photo]) }}
                style={styles.image}
                accessibilityLabel={item.title + " photo " + (photo + 1)}
              />
              <View style={styles.row}>
                <Pressable
                  accessibilityRole="button"
                  disabled={!photo}
                  onPress={() => setPhoto((n) => n - 1)}
                >
                  <Text style={styles.link}>Previous</Text>
                </Pressable>
                <Text style={ui.muted}>
                  {photo + 1} / {item.photoUrls.length}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  disabled={photo === item.photoUrls.length - 1}
                  onPress={() => setPhoto((n) => n + 1)}
                >
                  <Text style={styles.link}>Next</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <Text style={ui.muted}>No photos added.</Text>
          )}
          <Text style={ui.heading}>{item.title}</Text>
          {item.reviewStatus === "APPROVED" && <Text style={styles.link}>Listing reviewed</Text>}
          <Text style={ui.muted}>{[item.neighborhood, item.city].filter(Boolean).join(" · ")}</Text>
          <Text style={styles.rent}>₹{item.monthlyRent.toLocaleString("en-IN")} / month</Text>
          <Text style={ui.muted}>
            {item.deposit != null ? "Deposit ₹" + item.deposit.toLocaleString("en-IN") + " · " : ""}
            {item.bedrooms} bedrooms · {item.furnished ? "Furnished" : "Unfurnished"}
          </Text>
          <Text style={ui.muted}>
            Available {new Date(item.availableFrom).toLocaleDateString("en-IN")} · Listed by{" "}
            {item.owner.displayName}
          </Text>
          <ViewingRequest id={item.id} name={item.owner.displayName} />
          <Text style={styles.label}>About this space</Text>
          <Text style={ui.muted}>{item.description}</Text>
          <Text style={styles.label}>Amenities</Text>
          <Text style={ui.muted}>{item.amenities?.join(" · ") || "No amenities added."}</Text>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => void toggle()}
            style={styles.button}
          >
            <Text style={styles.buttonText}>{saved ? "Remove from saved" : "Save home"}</Text>
          </Pressable>
        </View>
      )}
    </AppFrame>
  );
}
const styles = StyleSheet.create({
  card: { gap: 12, backgroundColor: palette.card, borderRadius: 20, padding: 16 },
  image: { width: "100%", height: 220, borderRadius: 16 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  link: { color: palette.blueLight, fontWeight: "800", paddingVertical: 8 },
  rent: { color: palette.yellow, fontSize: 19, fontWeight: "800" },
  label: { color: palette.white, fontSize: 16, fontWeight: "800" },
  button: { backgroundColor: palette.blue, padding: 14, borderRadius: 14, alignItems: "center" },
  buttonText: { color: palette.white, fontWeight: "800" },
  error: { color: palette.danger },
});
