import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { AppFrame, Eyebrow, PreviewTag, SectionTitle, palette, ui } from "../components/app-ui";
import { MobileApiError, mobileApiRequest } from "../lib/auth";

type Verification = {
  email: { status: "VERIFIED" | "NOT_VERIFIED"; providers: string[] };
};

const providerNames: Record<string, string> = {
  GOOGLE: "Google",
  FACEBOOK: "Facebook",
  APPLE: "Apple",
};

export default function TrustScore() {
  const router = useRouter();
  const [verification, setVerification] = useState<Verification | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadVerification = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await mobileApiRequest<Verification>("/profiles/me/verification");
      setVerification(result);
    } catch (reason) {
      if (reason instanceof MobileApiError && reason.status === 401) {
        router.replace("/");
        return;
      }
      setError(reason instanceof Error ? reason.message : "Could not load verification status.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadVerification();
  }, [loadVerification]);

  const emailVerified = verification?.email.status === "VERIFIED";
  const checks = [
    {
      title: "Email via social sign-in",
      status: emailVerified
        ? "Verified with " +
          verification.email.providers
            .map((provider) => providerNames[provider] ?? provider)
            .join(", ")
        : "Not verified",
      detail: emailVerified
        ? "A connected sign-in provider confirmed the email identity."
        : "Password sign-in does not confirm an email address.",
      symbol: "@",
      verified: emailVerified,
    },
    {
      title: "Phone number",
      status: "Not available",
      detail: "Phone verification is not available in this version.",
      symbol: "⌕",
      verified: false,
    },
    {
      title: "Identity",
      status: "Not available",
      detail: "Identity documents are not collected or checked.",
      symbol: "◈",
      verified: false,
    },
    {
      title: "Property listings",
      status: "Not verified",
      detail: "Listing verification is not available in this version.",
      symbol: "⌂",
      verified: false,
    },
  ];
  return (
    <AppFrame active="Household">
      <View style={styles.heading}>
        <Eyebrow>TRUST & TRANSPARENCY</Eyebrow>
        <Text style={ui.heading}>Trust, made{"\n"}clear.</Text>
        <Text style={ui.subheading}>
          See which details are confirmed, and which still need a real verification flow.
        </Text>
      </View>
      <PreviewTag>NO TRUST SCORE IS CALCULATED</PreviewTag>
      <View style={styles.summary}>
        <View style={styles.shield}>
          <Text style={styles.shieldText}>◈</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.summaryTitle}>Your verification status</Text>
          <Text style={ui.muted}>
            {loading
              ? "Checking your account…"
              : emailVerified
                ? "Your social sign-in confirmed an email identity."
                : "No verified details are recorded yet."}
          </Text>
        </View>
      </View>
      <SectionTitle title="Verification checklist" />
      {loading ? <ActivityIndicator color={palette.blueLight} /> : null}
      {error ? (
        <View style={styles.errorCard}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={() => void loadVerification()}>
            <Text style={styles.controlText}>Try again</Text>
          </Pressable>
        </View>
      ) : null}
      <View style={styles.checkCard}>
        {checks.map((item, index) => (
          <View
            key={item.title}
            style={[styles.checkRow, index < checks.length - 1 && styles.border]}
          >
            <View style={styles.checkIcon}>
              <Text style={styles.checkSymbol}>{item.symbol}</Text>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.checkTitle}>{item.title}</Text>
              <Text style={[styles.status, item.verified ? styles.verifiedStatus : null]}>
                {item.status}
              </Text>
              <Text style={styles.detail}>{item.detail}</Text>
            </View>
          </View>
        ))}
      </View>
      <View style={styles.safety}>
        <Text style={styles.safetyTitle}>Stay in control</Text>
        <Text style={ui.muted}>
          You can report a profile from Discover and manage blocked profiles from your Profile page.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/messages")}
          style={styles.control}
        >
          <Text style={styles.controlText}>Open messages preview →</Text>
        </Pressable>
      </View>
      <Text style={styles.disclaimer}>
        A badge will only appear after a check is actually completed and verified. No personal
        identity data is collected by this screen.
      </Text>
    </AppFrame>
  );
}

const styles = StyleSheet.create({
  heading: { gap: 5 },
  summary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    padding: 17,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 20,
    backgroundColor: palette.card,
  },
  shield: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 16,
    backgroundColor: "#292020",
  },
  shieldText: { color: palette.danger, fontSize: 25 },
  summaryTitle: { marginBottom: 4, color: palette.white, fontSize: 13, fontWeight: "900" },
  checkCard: {
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 20,
    backgroundColor: palette.card,
  },
  checkRow: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 15 },
  border: { borderBottomWidth: 1, borderBottomColor: palette.line },
  checkIcon: {
    width: 37,
    height: 37,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 13,
    backgroundColor: "#22232A",
  },
  checkSymbol: { color: palette.muted, fontSize: 17, fontWeight: "800" },
  checkTitle: { color: palette.white, fontSize: 12, fontWeight: "800" },
  status: { alignSelf: "flex-start", color: palette.yellow, fontSize: 9, fontWeight: "900" },
  verifiedStatus: { color: "#75E5A2" },
  errorCard: {
    gap: 7,
    padding: 14,
    borderWidth: 1,
    borderColor: "rgba(255,158,150,0.28)",
    borderRadius: 15,
    backgroundColor: "rgba(255,90,80,0.08)",
  },
  errorText: { color: "#FF9E96", fontSize: 12, lineHeight: 18 },
  detail: { color: palette.muted, fontSize: 10, lineHeight: 15 },
  safety: {
    gap: 7,
    padding: 16,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 18,
    backgroundColor: "#151515",
  },
  safetyTitle: { color: palette.white, fontSize: 13, fontWeight: "900" },
  control: { alignSelf: "flex-start", marginTop: 5, paddingVertical: 7 },
  controlText: { color: palette.blueLight, fontSize: 11, fontWeight: "800" },
  disclaimer: { color: "#85858D", fontSize: 9, lineHeight: 14, textAlign: "center" },
});
