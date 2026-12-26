import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  ImageBackground,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import type { ListingDetails } from "@flatmate/shared";
import { mobileListingPhotoUrl } from "../lib/listing-photos";
import { AppFrame, Eyebrow, SectionTitle, palette, ui } from "../components/app-ui";
import { mobileApiRequest } from "../lib/auth";

type Listing = ListingDetails & {
  id: string;
  title: string;
  description: string;
  city: string;
  neighborhood: string | null;
  monthlyRent: number;
  deposit: number | null;
  bedrooms: number;
  furnished: boolean;
  availableFrom: string;
  owner: { displayName: string };
};
const money = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;

export default function Explore() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [properties, setProperties] = useState<Listing[]>([]);
  const [savedProperties, setSavedProperties] = useState<Listing[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const shown = useMemo(
    () =>
      (showSavedOnly ? savedProperties : properties).filter((item) =>
        `${item.neighborhood ?? ""} ${item.city}`
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      ),
    [properties, query, savedProperties, showSavedOnly],
  );

  useEffect(() => {
    Promise.all([
      mobileApiRequest<{ listings: Listing[] }>("/listings"),
      mobileApiRequest<{ listings: Listing[] }>("/listings/saved"),
    ])
      .then(([result, savedResult]) => {
        setProperties(result.listings);
        setSavedProperties(savedResult.listings);
        setSaved(savedResult.listings.map((listing) => listing.id));
      })
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : "Could not load homes."),
      )
      .finally(() => setLoading(false));
  }, []);

  async function toggleSave(id: string) {
    const isSaved = saved.includes(id);
    setBusyId(id);
    setError("");
    try {
      await mobileApiRequest(`/listings/${encodeURIComponent(id)}/save`, {
        method: isSaved ? "DELETE" : "POST",
      });
      setSaved((current) => (isSaved ? current.filter((item) => item !== id) : [...current, id]));
      setSavedProperties((current) =>
        isSaved
          ? current.filter((item) => item.id !== id)
          : [...current, properties.find((item) => item.id === id)!],
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update saved homes.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <AppFrame active="Explore">
      <View style={styles.heading}>
        <Eyebrow>EXPLORE FLATS</Eyebrow>
        <Text style={ui.heading}>Find a place{"\n"}that feels like home.</Text>
        <Text style={ui.subheading}>Thoughtful spaces, clear details, and room to settle in.</Text>
      </View>
      <Text style={styles.communityNote}>Community listings · saved to your account</Text>
      <View style={styles.viewToggle}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/listing-editor")}
          style={styles.toggleButton}
        >
          <Text style={styles.toggleText}>List a room ↗</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/my-listings")}
          style={styles.toggleButton}
        >
          <Text style={styles.toggleText}>My listings ↗</Text>
        </Pressable>
      </View>
      <View style={styles.search}>
        <Text style={styles.searchIcon}>⌕</Text>
        <TextInput
          accessibilityLabel="Search by city or area"
          placeholder="City or neighbourhood"
          placeholderTextColor="#85858D"
          value={query}
          onChangeText={setQuery}
          style={styles.searchInput}
        />
      </View>
      <View style={styles.viewToggle}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: !showSavedOnly }}
          onPress={() => setShowSavedOnly(false)}
          style={[styles.toggleButton, !showSavedOnly && styles.toggleActive]}
        >
          <Text style={[styles.toggleText, !showSavedOnly && styles.toggleSelected]}>
            All homes
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: showSavedOnly }}
          onPress={() => setShowSavedOnly(true)}
          style={[styles.toggleButton, showSavedOnly && styles.toggleActive]}
        >
          <Text style={[styles.toggleText, showSavedOnly && styles.toggleSelected]}>Saved</Text>
        </Pressable>
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      {loading ? <ActivityIndicator color={palette.blueLight} /> : null}
      <SectionTitle
        title={`${shown.length} ${showSavedOnly ? "saved homes" : "homes to explore"}`}
      />
      {!loading && !shown.length ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>
            {showSavedOnly ? "No saved homes yet" : "No community homes here yet"}
          </Text>
          <Text style={ui.muted}>
            {showSavedOnly
              ? "Save a home and it will stay here across your devices."
              : "Try another city or neighbourhood, or check back later."}
          </Text>
        </View>
      ) : null}
      {shown.map((home) => (
        <View key={home.id} style={styles.propertyCard}>
          <ImageBackground
            source={
              home.photoUrls?.[0] ? { uri: mobileListingPhotoUrl(home.photoUrls[0]) } : undefined
            }
            style={styles.photoArea}
            imageStyle={{ borderRadius: 20 }}
          >
            <View style={styles.photoShade} />
            {!home.photoUrls?.[0] && (
              <Text accessibilityElementsHidden style={styles.houseIcon}>
                ⌂
              </Text>
            )}
            <View style={styles.badge}>
              <Text style={styles.badgeText}>COMMUNITY LISTING</Text>
            </View>
            <View style={styles.photoActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  saved.includes(home.id) ? "Remove saved listing" : "Save listing"
                }
                accessibilityState={{
                  selected: saved.includes(home.id),
                  disabled: busyId === home.id,
                }}
                disabled={busyId === home.id}
                onPress={() => void toggleSave(home.id)}
                style={styles.roundButton}
              >
                <Text style={[styles.roundIcon, saved.includes(home.id) && styles.savedIcon]}>
                  {busyId === home.id ? "…" : saved.includes(home.id) ? "♥" : "♡"}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Share listing"
                onPress={() =>
                  void Share.share({
                    message: `${home.title}, ${home.neighborhood ? `${home.neighborhood}, ` : ""}${home.city} · ${money(home.monthlyRent)} per month`,
                  })
                }
                style={styles.roundButton}
              >
                <Text style={styles.roundIcon}>↗</Text>
              </Pressable>
            </View>
            <Text style={styles.photoTitle}>{home.title}</Text>
          </ImageBackground>
          <View style={styles.propertyBody}>
            <Text style={styles.location}>
              {home.neighborhood ? `${home.neighborhood.toUpperCase()} · ` : ""}
              {home.city.toUpperCase()}
            </Text>
            <View style={styles.rentRow}>
              <Text style={styles.rent}>
                {money(home.monthlyRent)}
                <Text style={styles.perMonth}> / month</Text>
              </Text>
              <Text style={styles.rooms}>
                {home.bedrooms} {home.bedrooms === 1 ? "room" : "rooms"}
              </Text>
            </View>
            {home.deposit !== null ? (
              <Text style={styles.deposit}>Deposit {money(home.deposit)}</Text>
            ) : null}
            <View style={styles.tags}>
              <Text style={styles.tag}>{home.furnished ? "Furnished" : "Unfurnished"}</Text>
              <Text style={styles.tag}>
                Available{" "}
                {new Date(home.availableFrom).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                })}
              </Text>
            </View>
            <Text style={styles.host}>Hosted by {home.owner.displayName}</Text>
            <Text style={styles.description}>{home.description}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: "/listing", params: { id: home.id } })}
            >
              <Text style={styles.cityLink}>View listing details ↗</Text>
            </Pressable>
          </View>
        </View>
      ))}
    </AppFrame>
  );
}

const styles = StyleSheet.create({
  cityLink: { color: palette.blueLight, fontWeight: "800", paddingVertical: 10 },
  heading: { gap: 5, marginBottom: 4 },
  communityNote: { color: palette.blueLight, fontSize: 10, fontWeight: "800" },
  error: { color: palette.danger, fontSize: 11, lineHeight: 16 },
  search: {
    height: 54,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 15,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 16,
    backgroundColor: palette.card,
  },
  searchIcon: { color: palette.blueLight, fontSize: 24 },
  searchInput: { flex: 1, color: palette.white, fontSize: 14 },
  viewToggle: {
    flexDirection: "row",
    gap: 6,
    padding: 5,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 15,
    backgroundColor: palette.card,
  },
  toggleButton: {
    flex: 1,
    minHeight: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 11,
  },
  toggleActive: { backgroundColor: palette.blue },
  toggleText: { color: palette.muted, fontSize: 12, fontWeight: "700" },
  toggleSelected: { color: palette.white },
  mapPreview: {
    height: 220,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 22,
    backgroundColor: "#171923",
  },
  mapGrid: {
    ...StyleSheet.absoluteFill,
    opacity: 0.45,
    backgroundColor: "#1D2237",
    borderColor: "#4C5580",
    borderWidth: 1,
    transform: [{ rotate: "-18deg" }, { scale: 1.5 }],
  },
  mapPin: {
    position: "absolute",
    top: 55,
    left: 55,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: palette.yellow,
    color: "#080808",
    fontSize: 11,
    fontWeight: "900",
  },
  mapPinTwo: {
    position: "absolute",
    top: 92,
    right: 50,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: palette.yellow,
    color: "#080808",
    fontSize: 11,
    fontWeight: "900",
  },
  mapTitle: { color: palette.white, fontSize: 19, fontWeight: "900" },
  mapHint: { maxWidth: 250, marginTop: 6, color: palette.muted, fontSize: 11, textAlign: "center" },
  propertyCard: {
    overflow: "hidden",
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 23,
    backgroundColor: palette.card,
  },
  photoArea: {
    height: 205,
    justifyContent: "space-between",
    overflow: "hidden",
    padding: 13,
    backgroundColor: "#171923",
  },
  photoShade: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(48,79,254,0.12)" },
  houseIcon: {
    position: "absolute",
    right: 30,
    bottom: -35,
    color: "rgba(255,255,255,0.10)",
    fontSize: 210,
    lineHeight: 220,
  },
  badge: {
    alignSelf: "flex-start",
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: palette.yellow,
  },
  badgeText: { color: "#080808", fontSize: 8, fontWeight: "900" },
  photoActions: { position: "absolute", top: 12, right: 12, flexDirection: "row", gap: 8 },
  roundButton: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
    borderRadius: 20,
    backgroundColor: "rgba(8,8,8,0.65)",
  },
  roundIcon: { color: palette.white, fontSize: 19, fontWeight: "800" },
  savedIcon: { color: palette.yellow },
  photoTitle: { zIndex: 1, color: palette.white, fontSize: 21, fontWeight: "900" },
  propertyBody: { padding: 15 },
  location: { color: palette.blueLight, fontSize: 9, fontWeight: "900", letterSpacing: 1.1 },
  rentRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 7,
  },
  rent: { color: palette.white, fontSize: 19, fontWeight: "900" },
  perMonth: { color: palette.muted, fontSize: 10, fontWeight: "500" },
  rooms: { color: palette.yellow, fontSize: 11, fontWeight: "800" },
  deposit: { marginTop: 4, color: palette.muted, fontSize: 11 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 13 },
  tag: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    borderRadius: 99,
    color: "#E4E4E7",
    fontSize: 9,
  },
  host: { marginTop: 11, color: palette.muted, fontSize: 10, fontWeight: "700" },
  description: { marginTop: 8, color: "#C5C5CC", fontSize: 11, lineHeight: 17 },
  empty: {
    alignItems: "center",
    gap: 7,
    padding: 24,
    borderRadius: 20,
    backgroundColor: palette.card,
  },
  emptyTitle: { color: palette.white, fontSize: 15, fontWeight: "800" },
  disclaimer: { color: "#85858D", fontSize: 9, lineHeight: 14, textAlign: "center" },
});
