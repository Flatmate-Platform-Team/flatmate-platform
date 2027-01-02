import { FromMatches } from "../components/match-homes";
import { LazyCard } from "../components/app-ui";
import { Skeleton } from "../components/skeleton";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Linking,
  ImageBackground,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { DomWebView } from "@expo/dom-webview";
import { useRouter } from "expo-router";
import {
  listingMap,
  defaultListingSearch,
  filterSavedListings,
  listingSearchParams,
  type ListingDetails,
  type ListingSearch,
} from "@flatmate/shared";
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
  const [filters, setFilters] = useState<ListingSearch>(defaultListingSearch);
  const [applied, setApplied] = useState<ListingSearch>(defaultListingSearch);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [properties, setProperties] = useState<Listing[]>([]);
  const [savedProperties, setSavedProperties] = useState<Listing[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [mapMode, setMapMode] = useState(false);
  const [pinId, setPinId] = useState("");
  const [savedLoading, setSavedLoading] = useState(true);
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const resultsLoading = showSavedOnly ? savedLoading : loading;
  const shown = useMemo(
    () => (showSavedOnly ? filterSavedListings(savedProperties, applied) : properties),
    [properties, applied, savedProperties, showSavedOnly],
  );

  const results = shown;
  const index = Math.max(
    0,
    results.findIndex((home) => home.id === pinId),
  );
  const focusHome = results[index];
  const map = focusHome ? listingMap(focusHome) : null;
  const cards = mapMode && focusHome ? [focusHome] : results;
  function move(delta: number) {
    setPinId(results[(index + delta + results.length) % results.length].id);
  }
  const loadHomes = useCallback(async (search: ListingSearch, offset = 0) => {
    setLoading(true);
    setError("");
    try {
      const result = await mobileApiRequest<{ listings: Listing[]; nextOffset: number | null }>(
        `/listings?${listingSearchParams(search, offset)}`,
      );
      setProperties((current) =>
        offset
          ? [
              ...current,
              ...result.listings.filter(
                (item) => !current.some((existing) => existing.id === item.id),
              ),
            ]
          : result.listings,
      );
      setNextOffset(result.nextOffset);
      setApplied(search);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load homes.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHomes(defaultListingSearch);
    mobileApiRequest<{ listings: Listing[] }>("/listings/saved")
      .then((savedResult) => {
        setSavedProperties(savedResult.listings);
        setSaved(savedResult.listings.map((listing) => listing.id));
      })
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : "Could not load saved homes."),
      )
      .finally(() => setSavedLoading(false));
  }, [loadHomes]);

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
      <FromMatches />
      <View style={styles.search}>
        <Text style={styles.searchIcon}>⌕</Text>
        <TextInput
          accessibilityLabel="Search by city or area"
          placeholder="City or neighbourhood"
          placeholderTextColor="#85858D"
          value={filters.city}
          onChangeText={(city) => setFilters({ ...filters, city })}
          style={styles.searchInput}
        />
      </View>
      <View style={styles.filterCard}>
        <View style={styles.filterRow}>
          <TextInput
            accessibilityLabel="Minimum rent"
            placeholder="Min rent ₹"
            placeholderTextColor={palette.muted}
            keyboardType="number-pad"
            value={filters.minRent}
            onChangeText={(minRent) => setFilters({ ...filters, minRent })}
            style={styles.filterInput}
          />
          <TextInput
            accessibilityLabel="Maximum rent"
            placeholder="Max rent ₹"
            placeholderTextColor={palette.muted}
            keyboardType="number-pad"
            value={filters.maxRent}
            onChangeText={(maxRent) => setFilters({ ...filters, maxRent })}
            style={styles.filterInput}
          />
        </View>
        {(
          [
            [
              "minBedrooms",
              "Bedrooms",
              [
                ["", "Any"],
                ["1", "1+"],
                ["2", "2+"],
                ["3", "3+"],
                ["4", "4+"],
              ],
            ],
            [
              "furnished",
              "Furnishing",
              [
                ["", "Any"],
                ["true", "Furnished"],
                ["false", "Unfurnished"],
              ],
            ],
            [
              "sort",
              "Sort",
              [
                ["newest", "Newest"],
                ["rent_asc", "Low rent"],
                ["rent_desc", "High rent"],
                ["available", "Available soon"],
              ],
            ],
          ] as [keyof ListingSearch, string, string[][]][]
        ).map(([key, label, options]) => (
          <View key={key}>
            <Text style={styles.filterLabel}>{label}</Text>
            <View style={styles.filterRow}>
              {options.map(([value, title]) => (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: filters[key] === value }}
                  onPress={() => setFilters({ ...filters, [key]: value })}
                  style={[styles.filterChip, filters[key] === value && styles.toggleActive]}
                >
                  <Text style={styles.toggleText}>{title}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
        <View style={styles.filterRow}>
          <Pressable
            accessibilityRole="button"
            disabled={loading}
            onPress={() => void loadHomes(filters)}
            style={[styles.toggleButton, styles.toggleActive]}
          >
            <Text style={styles.toggleSelected}>{loading ? "Searching…" : "Search homes"}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setFilters(defaultListingSearch);
              void loadHomes(defaultListingSearch);
            }}
            style={styles.toggleButton}
          >
            <Text style={styles.toggleText}>Reset</Text>
          </Pressable>
        </View>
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
      {!resultsLoading || shown.length > 0 ? (
        <SectionTitle
          title={`${shown.length} ${showSavedOnly ? "saved homes" : "homes to explore"}`}
        />
      ) : null}
      {!resultsLoading && !shown.length ? (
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
      {results.length > 0 && (
        <View style={styles.viewToggle}>
          {["List", "Map"].map((label, i) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityState={{ selected: mapMode === Boolean(i) }}
              onPress={() => setMapMode(Boolean(i))}
              style={[styles.toggleButton, mapMode === Boolean(i) && styles.toggleActive]}
            >
              <Text style={[styles.toggleText, mapMode === Boolean(i) && styles.toggleSelected]}>
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {mapMode && map && (
        <View style={styles.areaCard}>
          <View style={styles.areaSteps}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous home"
              disabled={results.length < 2}
              style={styles.areaButton}
              onPress={() => move(-1)}
            >
              <Text style={styles.toggleSelected}>←</Text>
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={styles.areaTitle}>
                {map.area} · {money(focusHome.monthlyRent)}/mo
              </Text>
              <Text style={[ui.muted, { textAlign: "center" }]}>
                {index + 1} of {results.length} ·{" "}
                {map.embed ? "Approximate location" : "No pin shared"}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next home"
              disabled={results.length < 2}
              style={styles.areaButton}
              onPress={() => move(1)}
            >
              <Text style={styles.toggleSelected}>→</Text>
            </Pressable>
          </View>
          {map.embed && (
            <View style={{ height: 285, borderRadius: 16, overflow: "hidden" }}>
              <DomWebView
                key={focusHome.id}
                source={{ uri: map.embed }}
                useExpoModulesBridge={false}
                style={{ flex: 1 }}
              />
            </View>
          )}
          <Pressable
            accessibilityRole="link"
            onPress={() =>
              Linking.openURL(map.link).catch(() => setError("Could not open OpenStreetMap."))
            }
          >
            <Text style={styles.areaTitle}>
              {map.embed ? "Open larger map" : "Search this area"} on OpenStreetMap ↗
            </Text>
          </Pressable>
        </View>
      )}
      {cards.map((home) => (
        <LazyCard key={home.id} style={styles.propertyCard}>
          {(visible) => (
            <>
              <ImageBackground
                source={
                  visible && home.photoUrls?.[0]
                    ? { uri: mobileListingPhotoUrl(home.photoUrls[0]) }
                    : undefined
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
            </>
          )}
        </LazyCard>
      ))}
      {resultsLoading ? (
        <Skeleton shape="card" label="Loading homes" />
      ) : !showSavedOnly && nextOffset !== null ? (
        <Pressable
          accessibilityRole="button"
          disabled={loading}
          onPress={() => void loadHomes(applied, nextOffset)}
          style={[styles.toggleButton, styles.toggleActive]}
        >
          <Text style={styles.toggleSelected}>Load more homes</Text>
        </Pressable>
      ) : null}
    </AppFrame>
  );
}

const styles = StyleSheet.create({
  filterCard: { backgroundColor: palette.card, borderRadius: 16, padding: 12, gap: 10 },
  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  filterInput: {
    flex: 1,
    minWidth: 100,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 10,
    padding: 10,
    color: palette.white,
  },
  filterLabel: { color: palette.muted, fontSize: 11, fontWeight: "700", marginBottom: 5 },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.line,
  },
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
  areaCard: { backgroundColor: palette.card, padding: 16, borderRadius: 22, gap: 16 },
  areaSteps: { flexDirection: "row", alignItems: "center", gap: 10 },
  areaButton: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
    backgroundColor: palette.blue,
  },
  areaTitle: { color: palette.white, textAlign: "center", fontWeight: "700", lineHeight: 22 },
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
