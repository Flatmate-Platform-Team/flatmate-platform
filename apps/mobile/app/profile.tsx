import { avatarSrc } from "../lib/avatar";
import * as Picker from "expo-image-picker";
import { uploadAvatar } from "../lib/auth";
import { Image, Alert } from "react-native";
import { PolicyLinks } from "../components/policy-links";
import { Skeleton } from "../components/skeleton";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { AppFrame, Eyebrow, SectionTitle, palette, ui } from "../components/app-ui";
import { signOut } from "../lib/auth";
import type { MobileUser } from "../lib/auth";
import { mobileApiRequest } from "../lib/auth";
import MomentRail from "../components/moment-rail";

type FlatmateProfile = {
  avatarUrl?: string | null;
  city: string | null;
  bio: string | null;
  budgetMin: number | null;
  budgetMax: number | null;
};
type ProfileResponse = { user: MobileUser; profile: FlatmateProfile | null };
type BlockedMember = { id: string; displayName: string; city: string | null; blockedAt: string };

export default function Profile() {
  const router = useRouter();
  const [hasMoments, setHasMoments] = useState(false);
  const [user, setUser] = useState<MobileUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<FlatmateProfile | null>(null);
  const [editing, setEditing] = useState(false);
  const [city, setCity] = useState("");
  const [about, setAbout] = useState("");
  const [budgetMin, setBudgetMin] = useState("");
  const [budgetMax, setBudgetMax] = useState("");
  const [profileError, setProfileError] = useState("");
  const [profileNotice, setProfileNotice] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [momentsPublic, setMomentsPublic] = useState(false);
  const [privacyError, setPrivacyError] = useState("");
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [blockedMembers, setBlockedMembers] = useState<BlockedMember[]>([]);
  const [blocksLoading, setBlocksLoading] = useState(true);
  const [blocksError, setBlocksError] = useState("");
  const [unblockingId, setUnblockingId] = useState("");

  useEffect(() => {
    let active = true;
    mobileApiRequest<ProfileResponse>("/profiles/me")
      .then((result) => {
        if (!active) return;
        setUser(result.user);
        setProfile(result.profile);
        setCity(result.profile?.city ?? "");
        setAbout(result.profile?.bio ?? "");
        setBudgetMin(result.profile?.budgetMin?.toString() ?? "");
        setBudgetMax(result.profile?.budgetMax?.toString() ?? "");
      })
      .catch((reason: unknown) => {
        if (active)
          setProfileError(
            reason instanceof Error ? reason.message : "Could not load your profile.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    mobileApiRequest<{ momentsPublic: boolean }>("/moments/settings")
      .then((result) => {
        if (active) setMomentsPublic(result.momentsPublic);
      })
      .catch(() => undefined);
    mobileApiRequest<{ blocks: BlockedMember[] }>("/users/blocks")
      .then((result) => {
        if (active) setBlockedMembers(result.blocks);
      })
      .catch((reason: unknown) => {
        if (active)
          setBlocksError(
            reason instanceof Error ? reason.message : "Could not load blocked profiles.",
          );
      })
      .finally(() => {
        if (active) setBlocksLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const name = user?.displayName ?? "Your profile";
  const hasBudget =
    (profile?.budgetMin !== null && profile?.budgetMin !== undefined) ||
    (profile?.budgetMax !== null && profile?.budgetMax !== undefined);
  const budgetSummary = hasBudget
    ? `${profile?.budgetMin !== null && profile?.budgetMin !== undefined ? `₹${profile.budgetMin.toLocaleString("en-IN")}` : "Any"} – ${profile?.budgetMax !== null && profile?.budgetMax !== undefined ? `₹${profile.budgetMax.toLocaleString("en-IN")}` : "Any"}`
    : "Not added";

  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoStatus, setPhotoStatus] = useState("");
  async function changePhoto(remove = false) {
    setPhotoBusy(true);
    setPhotoStatus("");
    try {
      let avatarUrl: string | null = null;
      if (remove) await mobileApiRequest("/profiles/me/photo", { method: "DELETE" });
      else {
        const result = await Picker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.82,
          preferredAssetRepresentationMode:
            Picker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
        });
        if (result.canceled) return;
        const file = result.assets[0];
        avatarUrl = await uploadAvatar(file.uri, file.mimeType ?? "image/jpeg");
      }
      setProfile((prev) => ({
        ...(prev ?? { city: null, bio: null, budgetMin: null, budgetMax: null }),
        avatarUrl,
      }));
      setPhotoStatus(remove ? "Photo removed." : "Photo saved.");
    } catch (e) {
      setPhotoStatus(e instanceof Error ? e.message : "Could not update your photo.");
    } finally {
      setPhotoBusy(false);
    }
  }
  async function leave() {
    setSigningOut(true);
    await signOut();
    router.replace("/");
  }

  function editProfile() {
    if (editing) {
      setCity(profile?.city ?? "");
      setAbout(profile?.bio ?? "");
      setBudgetMin(profile?.budgetMin?.toString() ?? "");
      setBudgetMax(profile?.budgetMax?.toString() ?? "");
      setEditing(false);
      setProfileError("");
      return;
    }
    setProfileNotice("");
    setEditing(true);
  }

  async function saveProfile() {
    const min = budgetMin.trim() ? Number(budgetMin) : null;
    const max = budgetMax.trim() ? Number(budgetMax) : null;
    if (
      (min !== null && (!Number.isInteger(min) || min < 0 || min > 1_000_000)) ||
      (max !== null && (!Number.isInteger(max) || max < 0 || max > 1_000_000))
    ) {
      setProfileError("Enter a monthly budget between ₹0 and ₹10,00,000.");
      return;
    }
    if (min !== null && max !== null && min > max) {
      setProfileError("Your minimum budget cannot be higher than your maximum.");
      return;
    }
    setSavingProfile(true);
    setProfileError("");
    setProfileNotice("");
    try {
      const result = await mobileApiRequest<{ profile: FlatmateProfile }>("/profiles/me", {
        method: "PATCH",
        body: JSON.stringify({ city, bio: about, budgetMin: min, budgetMax: max }),
      });
      setProfile(result.profile);
      setCity(result.profile.city ?? "");
      setAbout(result.profile.bio ?? "");
      setBudgetMin(result.profile.budgetMin?.toString() ?? "");
      setBudgetMax(result.profile.budgetMax?.toString() ?? "");
      setEditing(false);
      setProfileNotice("Your profile is saved and synced across web and mobile.");
    } catch (reason) {
      setProfileError(reason instanceof Error ? reason.message : "Could not save your profile.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function unblockMember(member: BlockedMember) {
    setUnblockingId(member.id);
    setBlocksError("");
    try {
      await mobileApiRequest(`/users/${encodeURIComponent(member.id)}/block`, { method: "DELETE" });
      setBlockedMembers((current) => current.filter((item) => item.id !== member.id));
    } catch (reason) {
      setBlocksError(reason instanceof Error ? reason.message : "Could not unblock this profile.");
    } finally {
      setUnblockingId("");
    }
  }

  if (loading)
    return (
      <AppFrame active="Profile">
        <Skeleton shape="form" label="Loading profile" />
      </AppFrame>
    );
  return (
    <AppFrame active="Profile">
      <Pressable
        accessibilityRole="button"
        style={{ paddingVertical: 14 }}
        onPress={() => router.push("/account-security")}
      >
        <Text style={styles.linkTitle}>Account security and deletion</Text>
      </Pressable>
      <View style={styles.heading}>
        <Eyebrow>YOUR flattik PROFILE</Eyebrow>
        <Text style={ui.heading}>A little more{"\n"}about you.</Text>
        <Text style={ui.subheading}>
          Help future flatmates understand what living together could feel like.
        </Text>
      </View>

      <Text style={styles.syncLabel}>PROFILE DETAILS · SYNCED TO YOUR ACCOUNT</Text>
      <View style={styles.profileCard}>
        <View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hasMoments ? "Replay your Moments" : "Create a Moment"}
            style={[styles.avatar, !hasMoments && { borderColor: "#555560" }]}
            onPress={() => router.push(hasMoments ? "/stories?mine=1" : "/capture")}
          >
            {profile?.avatarUrl ? (
              <Image
                style={{ width: 76, height: 76, borderRadius: 38 }}
                source={{ uri: avatarSrc(profile.avatarUrl) }}
              />
            ) : (
              <Text style={styles.avatarText}>{name.trim().charAt(0).toUpperCase()}</Text>
            )}
          </Pressable>
          <Pressable
            hitSlop={7}
            accessibilityRole="button"
            accessibilityLabel="Add a Moment"
            style={{ position: "absolute", bottom: 0, right: 0, width: 25, height: 25 }}
            onPress={() => router.push("/capture")}
          >
            <Text style={styles.avatarEdit}>＋</Text>
          </Pressable>
        </View>
        <View style={{ flexDirection: "row", gap: 16 }}>
          <Pressable
            accessibilityRole="button"
            disabled={photoBusy || savingProfile || loading || !user}
            onPress={() => void changePhoto()}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text style={styles.editText}>
              {photoBusy ? "Please wait…" : profile?.avatarUrl ? "Change photo" : "Add photo"}
            </Text>
          </Pressable>
          {profile?.avatarUrl ? (
            <Pressable
              accessibilityRole="button"
              disabled={photoBusy || savingProfile}
              onPress={() =>
                Alert.alert("Remove photo?", "Your initials will appear instead.", [
                  { text: "Cancel", style: "cancel" },
                  { text: "Remove", style: "destructive", onPress: () => void changePhoto(true) },
                ])
              }
              style={{ minHeight: 44, justifyContent: "center" }}
            >
              <Text style={{ color: palette.danger }}>Remove</Text>
            </Pressable>
          ) : null}
        </View>
        <Text style={ui.muted}>Anyone with the photo link can view it.</Text>
        {photoStatus ? (
          <Text style={ui.muted} accessibilityLiveRegion="polite">
            {photoStatus}
          </Text>
        ) : null}
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.email}>{user?.email ?? "Sign in to see your profile"}</Text>
        <View style={styles.badges}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>CHECK EMAIL IN TRUST & VERIFICATION</Text>
          </View>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>IDENTITY · PROVIDER PENDING</Text>
          </View>
        </View>
      </View>

      <View style={styles.momentsCard}>
        <View style={styles.momentsHeader}>
          <View style={{ flex: 1 }}>
            <SectionTitle title="Your Moments" />
            <Text style={ui.muted}>Recent shares expire after 24 hours.</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={() => router.push("/capture")}>
            <Text style={styles.editText}>＋ Add</Text>
          </Pressable>
        </View>
        <MomentRail ownPhoto={profile?.avatarUrl ?? null} onActiveChange={setHasMoments} compact />
        <View style={styles.privacyRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.linkTitle}>Allow public Moments</Text>
            <Text style={ui.muted}>Lets you choose Everyone on individual posts.</Text>
          </View>
          <Switch
            accessibilityLabel="Allow public Moments"
            value={momentsPublic}
            disabled={savingPrivacy}
            onValueChange={async (value) => {
              setSavingPrivacy(true);
              setPrivacyError("");
              try {
                const r = await mobileApiRequest<{ momentsPublic: boolean }>("/moments/settings", {
                  method: "PATCH",
                  body: JSON.stringify({ momentsPublic: value }),
                });
                setMomentsPublic(r.momentsPublic);
              } catch (e) {
                setPrivacyError(e instanceof Error ? e.message : "Could not update privacy.");
              } finally {
                setSavingPrivacy(false);
              }
            }}
            trackColor={{ false: "#45454B", true: palette.blue }}
            thumbColor={palette.white}
          />
        </View>
        {privacyError ? (
          <Text accessibilityRole="alert" style={{ color: palette.danger, fontSize: 10 }}>
            {privacyError}
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/memories")}
          style={styles.memoryLink}
        >
          <Text style={styles.linkTitle}>Private Memories</Text>
          <Text style={styles.arrow}>↗</Text>
        </Pressable>
      </View>

      <View style={styles.detailCard}>
        <View style={styles.detailHeader}>
          <SectionTitle title="Your flatmate profile" />
          <Pressable
            accessibilityRole="button"
            disabled={loading || savingProfile || !user}
            onPress={editProfile}
          >
            <Text style={styles.editText}>{editing ? "Cancel" : "Edit profile"}</Text>
          </Pressable>
        </View>
        {profileError ? (
          <Text accessibilityRole="alert" style={styles.profileError}>
            {profileError}
          </Text>
        ) : null}
        {profileNotice ? (
          <Text accessibilityRole="status" style={styles.savedNotice}>
            {profileNotice}
          </Text>
        ) : null}
        {editing ? (
          <View style={styles.form}>
            <Text style={styles.label}>Preferred city</Text>
            <TextInput
              accessibilityLabel="Preferred city"
              value={city}
              onChangeText={setCity}
              maxLength={100}
              placeholder="e.g. Bengaluru"
              placeholderTextColor="#A1A1AA"
              style={styles.input}
            />
            <Text style={styles.label}>Monthly budget range · ₹</Text>
            <View style={styles.budgetFields}>
              <TextInput
                accessibilityLabel="Minimum monthly budget"
                value={budgetMin}
                onChangeText={setBudgetMin}
                keyboardType="number-pad"
                placeholder="From"
                placeholderTextColor="#A1A1AA"
                style={[styles.input, styles.budgetInput]}
              />
              <TextInput
                accessibilityLabel="Maximum monthly budget"
                value={budgetMax}
                onChangeText={setBudgetMax}
                keyboardType="number-pad"
                placeholder="To"
                placeholderTextColor="#A1A1AA"
                style={[styles.input, styles.budgetInput]}
              />
            </View>
            <Text style={styles.label}>About me</Text>
            <TextInput
              accessibilityLabel="About me"
              value={about}
              onChangeText={setAbout}
              maxLength={500}
              multiline
              placeholder="A bit about your routines and the home you want…"
              placeholderTextColor="#A1A1AA"
              style={[styles.input, styles.multiline]}
            />
            <Pressable
              accessibilityRole="button"
              disabled={savingProfile}
              onPress={() => void saveProfile()}
              style={[styles.saveButton, savingProfile && styles.saveButtonDisabled]}
            >
              <Text style={styles.saveButtonText}>
                {savingProfile ? "Saving…" : "Save profile"}
              </Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.details}>
            <Detail label="Profession" value="Not added" />
            <Detail label="Preferred location" value={profile?.city || "Not added"} />
            <Detail label="Monthly budget" value={budgetSummary} />
            <Detail label="About me" value={profile?.bio || "Add a bio to introduce yourself."} />
          </View>
        )}
      </View>

      {profileNotice && !editing ? (
        <View style={styles.nextSteps}>
          <Text style={styles.nextTitle}>Your next step</Text>
          <Text style={ui.muted}>Explore people and homes that fit what you shared.</Text>
          <View style={styles.nextActions}>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/discover")}
              style={styles.nextButton}
            >
              <Text style={styles.nextButtonText}>Find flatmates</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/explore")}
              style={[styles.nextButton, styles.nextButtonSecondary]}
            >
              <Text style={styles.nextButtonText}>Browse homes</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <View>
        <SectionTitle title="Build a better match" />
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/personality")}
          style={styles.linkCard}
        >
          <Text style={styles.linkIcon}>✦</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.linkTitle}>Lifestyle compatibility</Text>
            <Text style={ui.muted}>Share what matters in a home</Text>
          </View>
          <Text style={styles.arrow}>↗</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/trustscore")}
          style={styles.linkCard}
        >
          <Text style={styles.linkIcon}>◈</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.linkTitle}>Trust & verification</Text>

            <Text style={ui.muted}>See current verification status</Text>
          </View>
          <Text style={styles.arrow}>↗</Text>
        </Pressable>
      </View>
      <View style={styles.blockedCard}>
        <SectionTitle title="Blocked profiles" />
        <Text style={ui.muted}>
          Blocked people are hidden from your flatmate discovery and messages.
        </Text>
        {blocksLoading ? <Skeleton shape="people" label="Loading blocked members" /> : null}
        {blocksError ? (
          <Text accessibilityRole="alert" style={styles.profileError}>
            {blocksError}
          </Text>
        ) : null}
        {!blocksLoading && !blocksError && blockedMembers.length === 0 ? (
          <Text style={ui.muted}>You haven’t blocked anyone.</Text>
        ) : null}
        {blockedMembers.map((member) => (
          <View key={member.id} style={styles.blockedRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.linkTitle}>{member.displayName}</Text>
              <Text style={ui.muted}>{member.city || "City not added"}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              disabled={unblockingId === member.id}
              onPress={() => void unblockMember(member)}
            >
              <Text style={styles.editText}>
                {unblockingId === member.id ? "Saving…" : "Unblock"}
              </Text>
            </Pressable>
          </View>
        ))}
      </View>
      <Pressable
        accessibilityRole="button"
        disabled={signingOut}
        onPress={() => void leave()}
        style={styles.signOut}
      >
        <Text style={styles.signOutText}>{signingOut ? "Signing out…" : "Sign out"}</Text>
      </Pressable>
      <PolicyLinks />
      <Text style={styles.disclaimer}>
        We only show a verified badge when verification has actually been completed and recorded.
      </Text>
    </AppFrame>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detail}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { gap: 5 },
  syncLabel: { color: palette.blueLight, fontSize: 9, fontWeight: "900", letterSpacing: 0.8 },
  profileError: { color: palette.danger, fontSize: 10, lineHeight: 15 },
  profileCard: {
    alignItems: "center",
    padding: 22,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 23,
    backgroundColor: palette.card,
  },
  avatar: {
    position: "relative",
    width: 84,
    height: 84,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: palette.blueLight,
    borderRadius: 44,
    backgroundColor: "#20243A",
  },
  avatarText: { color: palette.white, fontSize: 33, fontWeight: "900" },
  avatarEdit: {
    position: "absolute",
    right: -4,
    bottom: -2,
    width: 25,
    height: 25,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: palette.card,
    borderRadius: 14,
    backgroundColor: palette.blue,
    color: palette.white,
    textAlign: "center",
    textAlignVertical: "center",
    fontSize: 17,
  },
  name: { marginTop: 14, color: palette.white, fontSize: 22, fontWeight: "900" },
  email: { marginTop: 4, color: palette.muted, fontSize: 12 },
  badges: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 7,
    marginTop: 14,
  },
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    borderRadius: 99,
    backgroundColor: "#202020",
  },
  badgeText: { color: palette.muted, fontSize: 7, fontWeight: "900", letterSpacing: 0.5 },
  detailCard: {
    padding: 17,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 21,
    backgroundColor: palette.card,
  },
  detailHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  editText: { color: palette.yellow, fontSize: 11, fontWeight: "800" },
  details: { gap: 14 },
  detail: { gap: 4 },
  label: { color: palette.muted, fontSize: 10, fontWeight: "800", letterSpacing: 0.5 },
  detailValue: { color: palette.white, fontSize: 13, lineHeight: 19 },
  form: { gap: 10 },
  budgetFields: { flexDirection: "row", gap: 9 },
  budgetInput: { flex: 1 },
  input: {
    minHeight: 45,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    borderRadius: 13,
    backgroundColor: "#0D0D0E",
    color: palette.white,
    fontSize: 13,
  },
  multiline: { minHeight: 90, paddingTop: 12, textAlignVertical: "top" },
  saveButton: {
    minHeight: 47,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: palette.blue,
  },
  saveButtonDisabled: { opacity: 0.55 },
  saveButtonText: { color: palette.white, fontSize: 12, fontWeight: "900" },
  savedNotice: { color: palette.yellow, fontSize: 10, lineHeight: 15 },
  nextSteps: {
    gap: 8,
    padding: 16,
    borderWidth: 1,
    borderColor: "rgba(82,109,255,0.35)",
    borderRadius: 18,
    backgroundColor: "#171A2B",
  },
  nextTitle: { color: palette.white, fontSize: 15, fontWeight: "900" },
  nextActions: { flexDirection: "row", gap: 8, marginTop: 5 },
  nextButton: {
    flex: 1,
    minHeight: 42,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: palette.blue,
  },
  nextButtonSecondary: { backgroundColor: "#24242A", borderWidth: 1, borderColor: palette.line },
  nextButtonText: { color: palette.white, fontSize: 10, fontWeight: "900" },
  linkCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 9,
    padding: 14,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 17,
    backgroundColor: palette.card,
  },
  linkIcon: { color: palette.blueLight, fontSize: 23 },
  linkTitle: { marginBottom: 3, color: palette.white, fontSize: 12, fontWeight: "800" },
  arrow: { color: palette.yellow, fontSize: 18 },
  signOut: {
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,138,128,0.28)",
    borderRadius: 15,
    backgroundColor: "rgba(255,138,128,0.055)",
  },
  signOutText: { color: palette.danger, fontSize: 12, fontWeight: "800" },
  disclaimer: { color: "#85858D", fontSize: 9, lineHeight: 14, textAlign: "center" },
  momentsCard: {
    gap: 13,
    padding: 15,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 20,
    backgroundColor: palette.card,
  },
  momentsHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  blockedCard: {
    gap: 10,
    padding: 15,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 20,
    backgroundColor: palette.card,
  },
  blockedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: palette.line,
  },
  privacyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: palette.line,
  },
  memoryLink: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 12,
  },
});
