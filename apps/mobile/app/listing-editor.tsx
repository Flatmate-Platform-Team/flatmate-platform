import { Skeleton } from "../components/skeleton";
import { useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  listingDraft,
  listingPayload,
  type ListingDetails,
  type ListingDraft,
} from "@flatmate/shared";
import { AppFrame, Eyebrow, palette, ui } from "../components/app-ui";
import { mobileApiRequest, mobileApiUpload } from "../lib/auth";
import { mobileListingPhotoUrl } from "../lib/listing-photos";

const fields: {
  key: Exclude<keyof ListingDraft, "furnished">;
  label: string;
  hint?: string;
  numeric?: boolean;
  multiline?: boolean;
}[] = [
  { key: "title", label: "Listing title" },
  { key: "description", label: "Description", multiline: true },
  { key: "city", label: "City" },
  { key: "neighborhood", label: "Neighborhood (optional)" },
  {
    key: "areaPin",
    label: "Approximate public map pin (optional, rounded to 2 decimals)",
    hint: "Latitude, longitude e.g. 18.52, 73.86",
  },
  { key: "monthlyRent", label: "Monthly rent (₹)", numeric: true },
  { key: "deposit", label: "Deposit (₹, optional)", numeric: true },
  { key: "bedrooms", label: "Bedrooms", numeric: true },
  { key: "availableFrom", label: "Available from", hint: "YYYY-MM-DD" },
  {
    key: "photos",
    label: "Photo links",
    hint: "One HTTPS image URL per line, up to 8",
    multiline: true,
  },
  { key: "amenities", label: "Amenities", hint: "Wi-Fi, kitchen, laundry" },
];

export default function ListingEditor() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const [draft, setDraft] = useState<ListingDraft>(() => listingDraft());
  const [loading, setLoading] = useState(Boolean(id));
  const [loaded, setLoaded] = useState(!id);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setLoaded(false);
    setError("");
    mobileApiRequest<{ listings: ListingDetails[] }>("/listings/mine")
      .then(({ listings }) => {
        const item = listings.find((listing) => listing.id === id);
        if (!item) throw new Error("Listing not found.");
        if (active) {
          setDraft(listingDraft(item));
          setLoaded(true);
        }
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load listing.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, attempt]);

  const photos = draft.photos
    .split(/\r?\n/)
    .map((value) => value.trim())
    .filter(Boolean);

  async function upload() {
    if (photos.length >= 8 || uploading) return;
    setError("");
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError("Allow photo library access to choose a listing photo.");
        return;
      }
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.85,
        preferredAssetRepresentationMode:
          ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      });
      if (picked.canceled || !picked.assets[0]) return;
      const asset = picked.assets[0];
      const form = new FormData();
      form.append("photo", {
        uri: asset.uri,
        name: asset.fileName ?? "photo.jpg",
        type: asset.mimeType ?? "image/jpeg",
      } as unknown as Blob);
      setUploading(true);
      const result = await mobileApiUpload<{ url: string }>("/listing-media", form);
      setDraft((current) => ({
        ...current,
        photos: [current.photos.trim(), result.url].filter(Boolean).join("\n"),
      }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not upload photo.");
    } finally {
      setUploading(false);
    }
  }

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await mobileApiRequest(id ? "/listings/" + encodeURIComponent(id) : "/listings", {
        method: id ? "PATCH" : "POST",
        body: JSON.stringify(listingPayload(draft)),
      });
      router.replace("/my-listings");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save listing.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <AppFrame active="Explore">
      <Eyebrow>SHARE A SPACE</Eyebrow>
      <Text style={ui.heading}>{id ? "Edit your listing" : "List a room"}</Text>
      {loading ? (
        <Skeleton shape="form" label="Loading listing" />
      ) : loaded ? (
        <View style={styles.card}>
          {fields.map(({ key, label, hint, numeric, multiline }) => (
            <View key={key} style={styles.field}>
              <Text style={styles.label}>{label}</Text>
              <TextInput
                accessibilityLabel={label}
                value={draft[key]}
                placeholder={hint}
                placeholderTextColor={palette.muted}
                multiline={multiline}
                keyboardType={numeric ? "number-pad" : "default"}
                autoCapitalize={key === "photos" || key === "availableFrom" ? "none" : "sentences"}
                onChangeText={(value) => setDraft((current) => ({ ...current, [key]: value }))}
                style={styles.input}
              />
            </View>
          ))}
          <Pressable
            accessibilityRole="button"
            disabled={uploading || photos.length >= 8}
            onPress={() => void upload()}
            style={styles.button}
          >
            <Text style={styles.buttonText}>
              {uploading ? "Uploading…" : "Choose photo from gallery"}
            </Text>
          </Pressable>
          <View style={styles.previews}>
            {photos.map((url) => (
              <View key={url}>
                <Image source={{ uri: mobileListingPhotoUrl(url) }} style={styles.preview} />
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    setDraft((current) => ({
                      ...current,
                      photos: current.photos
                        .split(/\r?\n/)
                        .filter((value) => value.trim() !== url)
                        .join("\n"),
                    }))
                  }
                >
                  <Text style={styles.label}>Remove</Text>
                </Pressable>
              </View>
            ))}
          </View>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: draft.furnished }}
            onPress={() => setDraft((current) => ({ ...current, furnished: !current.furnished }))}
          >
            <Text style={styles.label}>{draft.furnished ? "☑" : "☐"} Furnished</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={busy || uploading}
            onPress={() => void submit()}
            style={styles.button}
          >
            <Text style={styles.buttonText}>
              {busy ? "Saving…" : id ? "Save changes" : "Publish listing"}
            </Text>
          </Pressable>
        </View>
      ) : null}
      {error ? (
        <View>
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
          {id && (
            <Pressable accessibilityRole="button" onPress={() => setAttempt((n) => n + 1)}>
              <Text style={styles.label}>Reload</Text>
            </Pressable>
          )}
        </View>
      ) : null}
    </AppFrame>
  );
}
const styles = StyleSheet.create({
  card: { gap: 14, padding: 16, backgroundColor: palette.card, borderRadius: 20 },
  field: { gap: 6 },
  previews: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  preview: { width: 90, height: 75, borderRadius: 10 },
  label: { color: palette.white, fontWeight: "700", fontSize: 14 },
  input: {
    padding: 12,
    color: palette.white,
    backgroundColor: "#080808",
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 12,
  },
  button: { padding: 15, borderRadius: 14, alignItems: "center", backgroundColor: palette.blue },
  buttonText: { color: palette.white, fontWeight: "800" },
  error: { color: palette.danger },
});
