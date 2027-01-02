import { Skeleton } from "../components/skeleton";
import { useCallback, useState } from "react";
import { ImageBackground, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { AppFrame, ActionButton, Eyebrow, SectionTitle, palette } from "../components/app-ui";
import { mobileApiRequest } from "../lib/auth";
import MomentRail from "../components/moment-rail";

import type { HomeDashboard } from "@flatmate/shared";
import { mobileListingPhotoUrl } from "../lib/listing-photos";
export default function Home() {
  const router = useRouter();
  const [hasMoments, setHasMoments] = useState(false);
  const [data, setData] = useState<HomeDashboard | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [city, setCity] = useState("");
  const [busy, setBusy] = useState("");
  const [saveError, setSaveError] = useState("");
  const cities = Array.from(new Set(data?.listings.map((l) => l.city)));
  const selected = cities.includes(city) ? city : "";
  const featured = (data?.listings ?? [])
    .filter((l) => !selected || l.city === selected)
    .slice(0, 2);
  const best = data?.best;
  async function toggle(id: string, saved: boolean) {
    if (busy) return;
    setBusy(id);
    setSaveError("");
    try {
      const result = await mobileApiRequest<{ saved: boolean }>(
        "/listings/" + encodeURIComponent(id) + "/save",
        { method: saved ? "DELETE" : "POST" },
      );
      setData(
        (prev) =>
          prev && {
            ...prev,
            listings: prev.listings.map((l) => (l.id === id ? { ...l, saved: result.saved } : l)),
          },
      );
    } catch {
      setSaveError("Couldn't update saved homes. Please try again.");
    } finally {
      setBusy("");
    }
  }
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setError("");
      setData(null);
      mobileApiRequest<HomeDashboard>("/flatmates/dashboard")
        .then((value) => {
          if (active) setData(value);
        })
        .catch(() => {
          if (active) setError("Couldn’t load your dashboard.");
        });
      return () => {
        active = false;
      };
    }, [retry]),
  );
  if (!data)
    return (
      <AppFrame active="Discover">
        {error ? (
          <Text style={styles.aiCopy}>{error}</Text>
        ) : (
          <Skeleton shape="dashboard" label="Loading your dashboard" />
        )}
        {error && <ActionButton label="Retry" onPress={() => setRetry((v) => v + 1)} />}
      </AppFrame>
    );
  const name = data.name.split(" ")[0];
  return (
    <AppFrame active="Discover">
      <View style={styles.greetingRow}>
        <View style={styles.greetingCopy}>
          <Text style={styles.greeting}>
            Hey, {name} <Text style={styles.wave}>👋</Text>
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Set your location in profile"
            onPress={() => router.push("/profile")}
          >
            <Text style={styles.location}>
              ⌖ {data.city || "Add your location"} <Text style={styles.locationArrow}>↗</Text>
            </Text>
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={hasMoments ? "Replay your Moments" : "Open profile"}
          onPress={() => router.push(hasMoments ? "/stories?mine=1" : "/profile")}
          style={[
            styles.userAvatar,
            hasMoments && { borderColor: palette.blueLight, borderWidth: 3 },
          ]}
        >
          <Text style={styles.userInitial}>{name.charAt(0).toUpperCase()}</Text>
        </Pressable>
      </View>

      <View style={styles.hero}>
        <View style={styles.heroOverlay} />
        <View style={styles.heroContent}>
          <Eyebrow>THE RIGHT PEOPLE. A BETTER HOME.</Eyebrow>
          <Text style={styles.heroTitle}>Find Your{"\n"}Next Flatmate</Text>
          <Text style={styles.heroSubtitle}>Better living starts with the right people.</Text>
          <ActionButton label="Discover flatmates  →" onPress={() => router.push("/discover")} />
        </View>
        <View style={styles.heroOrb} />
      </View>

      <View>
        <SectionTitle title="Make your next move" />
        <View style={styles.featureRow}>
          <View style={[styles.featureCard, { backgroundColor: "#304ffe" }]}>
            <View style={styles.imageShade} />
            <Text style={styles.featureEyebrow}>YOUR PEOPLE</Text>
            <Text style={styles.featureTitle}>Find a{"\n"}flatmate</Text>
            <Text style={styles.featureMeta}>{data.flatmates} profiles available </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/discover")}
              style={styles.featureLink}
            >
              <Text style={styles.featureLinkText}>Explore ↗</Text>
            </Pressable>
          </View>
          <View style={[styles.featureCard, { backgroundColor: "#343757" }]}>
            <View style={styles.imageShade} />
            <Text style={styles.featureEyebrow}>YOUR NEXT ADDRESS</Text>
            <Text style={styles.featureTitle}>Explore{"\n"}flats</Text>
            <Text style={styles.featureMeta}>
              <Text style={styles.yellow}>{data.total}</Text> active listings
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/explore")}
              style={styles.featureLink}
            >
              <Text style={styles.featureLinkText}>Explore ↗</Text>
            </Pressable>
          </View>
        </View>
      </View>

      <View>
        <SectionTitle title="Flatmate compatibility" />
        <View style={styles.aiCard}>
          <View style={styles.aiGlow} />
          <View style={styles.aiTop}>
            <View style={{ flex: 1 }}>
              <Eyebrow>FLATMATE COMPATIBILITY</Eyebrow>
              <Text style={styles.aiTitle}>
                {best ? best.displayName + " · " + best.score + "% aligned" : "Compare home styles"}
              </Text>
            </View>
          </View>
          <Text style={styles.aiCopy}>
            {best
              ? best.aligned + " of " + best.compared + " preferences align."
              : "Suggestions need at least three comparable preferences."}
          </Text>
          <View style={styles.aiBottom}>
            <ActionButton
              label={best ? "View comparison" : "Browse flatmates"}
              onPress={() =>
                best
                  ? router.push({ pathname: "/compatibility", params: { id: best.id } })
                  : router.push("/discover")
              }
              secondary
            />
          </View>
        </View>
      </View>

      <View>
        <SectionTitle
          title="Recently added flats"
          action="See all  →"
          onAction={() => router.push("/explore")}
        />
        {cities.length > 1 && (
          <View style={styles.nearbyRow}>
            {["", ...cities].map((c) => (
              <Pressable
                key={c}
                accessibilityRole="button"
                accessibilityState={{ selected: selected === c }}
                onPress={() => setCity(c)}
                style={[styles.nearbyChip, selected === c && styles.nearbySelected]}
              >
                <Text style={[styles.nearbyText, selected === c && styles.nearbyTextSelected]}>
                  {c || "All cities"}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
        {saveError && (
          <Text accessibilityRole="alert" style={styles.aiCopy}>
            {saveError}
          </Text>
        )}
        {!featured.length && <Text style={styles.aiCopy}>No active listings yet.</Text>}
        {featured.map((home) => (
          <ImageBackground
            key={home.id}
            source={
              home.photoUrls[0] ? { uri: mobileListingPhotoUrl(home.photoUrls[0]) } : undefined
            }
            imageStyle={styles.listingImage}
            style={[styles.listingCard, { marginTop: 12 }]}
          >
            <View style={styles.imageShade} />
            <View style={styles.verified}>
              <Text style={styles.verifiedText}>
                {home.photoUrls[0] ? "COMMUNITY LISTING" : "NO PHOTO YET"}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              style={styles.listingDetails}
              onPress={() => router.push({ pathname: "/listing", params: { id: home.id } })}
            >
              <Text style={styles.listingPlace}>
                {[home.neighborhood, home.city].filter(Boolean).join(" · ")}
              </Text>
              <Text numberOfLines={2} style={styles.listingTitle}>
                {home.title} ↗
              </Text>
              <Text style={styles.listingPrice}>
                ₹{home.monthlyRent.toLocaleString("en-IN")}
                <Text style={styles.listingMonth}> / month</Text>
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={(home.saved ? "Unsave " : "Save ") + home.title}
              accessibilityState={{ selected: home.saved }}
              disabled={!!busy}
              onPress={() => toggle(home.id, home.saved)}
              style={styles.saveButton}
            >
              <Text style={[styles.saveIcon, home.saved && styles.savedIcon]}>
                {busy === home.id ? "…" : home.saved ? "♥" : "♡"}
              </Text>
            </Pressable>
          </ImageBackground>
        ))}
      </View>

      <View>
        <SectionTitle
          title="Flatmate Moments"
          action="See all  →"
          onAction={() => router.push("/stories")}
        />
        <MomentRail onActiveChange={setHasMoments} />
      </View>
    </AppFrame>
  );
}

const styles = StyleSheet.create({
  greetingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 1,
  },
  greetingCopy: { gap: 5, flex: 1 },
  greeting: { color: palette.white, fontSize: 24, fontWeight: "900", letterSpacing: -0.8 },
  wave: { fontSize: 20 },
  location: { color: palette.muted, fontSize: 12 },
  locationArrow: { color: palette.blueLight, fontWeight: "800" },
  userAvatar: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: palette.blueLight,
    borderRadius: 24,
    backgroundColor: "#252525",
  },
  userInitial: { color: palette.white, fontSize: 18, fontWeight: "900" },
  hero: {
    minHeight: 310,
    justifyContent: "flex-end",
    overflow: "hidden",
    borderRadius: 26,
    backgroundColor: palette.blue,
  },
  heroImage: { borderRadius: 26, opacity: 0.5 },
  heroOverlay: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(20,32,114,0.74)" },
  heroContent: { zIndex: 1, padding: 22, gap: 10 },
  heroTitle: {
    color: palette.white,
    fontSize: 33,
    lineHeight: 36,
    fontWeight: "900",
    letterSpacing: -1,
  },
  heroSubtitle: { maxWidth: 245, marginBottom: 7, color: "#F3F4FF", fontSize: 13, lineHeight: 19 },
  heroOrb: {
    position: "absolute",
    top: -72,
    right: -51,
    width: 210,
    height: 210,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    borderRadius: 105,
    backgroundColor: "rgba(82,109,255,0.35)",
  },
  featureRow: { flexDirection: "row", gap: 12 },
  featureCard: {
    flex: 1,
    minHeight: 205,
    justifyContent: "flex-end",
    overflow: "hidden",
    padding: 14,
    borderRadius: 21,
    backgroundColor: "#222",
  },
  featureImage: { borderRadius: 21, opacity: 0.62 },
  imageShade: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.45)" },
  featureEyebrow: { color: "#E4E7FF", fontSize: 8, fontWeight: "900", letterSpacing: 1.1 },
  featureTitle: {
    marginTop: 7,
    color: palette.white,
    fontSize: 20,
    lineHeight: 22,
    fontWeight: "900",
  },
  featureMeta: { marginTop: 5, color: "#E4E4E7", fontSize: 10 },
  yellow: { color: palette.yellow, fontWeight: "900" },
  featureLink: {
    alignSelf: "flex-start",
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 11,
    backgroundColor: palette.blue,
  },
  featureLinkText: { color: palette.white, fontSize: 10, fontWeight: "800" },
  aiCard: {
    overflow: "hidden",
    padding: 18,
    borderWidth: 1,
    borderColor: "rgba(82,109,255,0.42)",
    borderRadius: 22,
    backgroundColor: "#171A2B",
  },
  aiGlow: {
    position: "absolute",
    top: -85,
    right: -65,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: "rgba(48,79,254,0.25)",
  },
  aiTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  aiTitle: { marginTop: 7, color: palette.white, fontSize: 18, fontWeight: "800" },
  aiSpark: { color: palette.blueLight, fontSize: 34 },
  aiCopy: { maxWidth: 285, marginTop: 8, color: palette.muted, fontSize: 12, lineHeight: 18 },
  aiBottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 15,
  },
  listingCard: {
    height: 250,
    justifyContent: "space-between",
    overflow: "hidden",
    padding: 15,
    borderRadius: 22,
    backgroundColor: "#232323",
  },
  listingImage: { borderRadius: 22, opacity: 0.68 },
  verified: {
    alignSelf: "flex-start",
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: palette.yellow,
  },
  verifiedText: { color: "#080808", fontSize: 8, fontWeight: "900", letterSpacing: 0.5 },
  listingDetails: { zIndex: 1 },
  listingPlace: { color: "#E4E7FF", fontSize: 9, fontWeight: "800", letterSpacing: 1.2 },
  listingTitle: { marginTop: 5, color: palette.white, fontSize: 21, fontWeight: "900" },
  listingPrice: { marginTop: 5, color: palette.white, fontSize: 17, fontWeight: "900" },
  listingMonth: { color: "#E4E4E7", fontSize: 10, fontWeight: "500" },
  saveButton: {
    position: "absolute",
    zIndex: 2,
    top: 12,
    right: 12,
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.3)",
    borderRadius: 19,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  saveIcon: { color: palette.white, fontSize: 21 },
  savedIcon: { color: palette.yellow },
  storiesRow: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  storyItem: { alignItems: "center", gap: 6 },
  storyRing: {
    width: 58,
    height: 58,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 2,
    borderColor: palette.blueLight,
    borderRadius: 29,
  },
  storyPhoto: { borderRadius: 29 },
  storyPlay: {
    width: 22,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 11,
    backgroundColor: "rgba(0,0,0,0.52)",
  },
  storyPlayText: { color: palette.white, fontSize: 9 },
  storyName: { color: palette.muted, fontSize: 9 },
  addStory: { borderColor: "rgba(232,255,0,0.6)", backgroundColor: "rgba(232,255,0,0.07)" },
  addStoryText: { color: palette.yellow, fontSize: 28, lineHeight: 32 },
  disclaimer: { marginTop: 10, color: "#85858D", fontSize: 9, lineHeight: 14 },
  nearbyRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  nearbyChip: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    borderRadius: 99,
    backgroundColor: palette.card,
  },
  nearbySelected: { borderColor: palette.blueLight, backgroundColor: "rgba(48,79,254,0.2)" },
  nearbyText: { color: palette.muted, fontSize: 10, fontWeight: "700" },
  nearbyTextSelected: { color: palette.white },
});
