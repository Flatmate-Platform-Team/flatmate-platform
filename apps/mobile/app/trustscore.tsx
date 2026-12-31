import { Skeleton } from "../components/skeleton";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { AppFrame, Eyebrow, SectionTitle, palette, ui } from "../components/app-ui";
import { MobileApiError, mobileApiRequest } from "../lib/auth";

import { verificationChecklist, type VerificationSummary as Verification } from "@flatmate/shared";
export default function TrustScore() {
  const router = useRouter();
  const [verification, setVerification] = useState<Verification | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [retry, setRetry] = useState(0);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      setError("");
      setVerification(null);
      mobileApiRequest<Verification>("/profiles/me/verification")
        .then((result) => {
          if (active) setVerification(result);
        })
        .catch((reason) => {
          if (!active) return;
          if (reason instanceof MobileApiError && reason.status === 401) {
            router.replace("/");
            return;
          }
          setError("Could not load verification status.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [router, retry]),
  );
  const emailVerified = verification?.email.status === "VERIFIED";
  const checks = verification ? verificationChecklist(verification) : [];
  return (
    <AppFrame active="Profile">
      <View style={styles.heading}>
        <Eyebrow>TRUST & TRANSPARENCY</Eyebrow>
        <Text style={ui.heading}>Trust, made{"\n"}clear.</Text>
        <Text style={ui.subheading}>See what’s confirmed about your account and listings.</Text>
      </View>

      <View style={styles.summary}>
        <View style={styles.shield}>
          <Text style={styles.shieldText}>◈</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.summaryTitle}>Your verification status</Text>
          <Text style={ui.muted}>
            {loading
              ? "Checking your account…"
              : error
                ? "Status unavailable. Try again below."
                : emailVerified
                  ? "Your email address is verified."
                  : "Your email address has not been verified."}
          </Text>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        style={{ paddingVertical: 12 }}
        onPress={() => router.push("/account-security")}
      >
        <Text style={styles.controlText}>Verify email or phone</Text>
      </Pressable>
      <SectionTitle title="Verification checklist" />
      {loading ? <Skeleton shape="people" label="Loading verification details" /> : null}
      {error ? (
        <View style={styles.errorCard}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={() => setRetry((n) => n + 1)}>
            <Text style={styles.controlText}>Try again</Text>
          </Pressable>
        </View>
      ) : null}
      {verification && (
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
                {item.title === "Listing reviews" && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push("/my-listings")}
                    style={styles.control}
                  >
                    <Text style={styles.controlText}>View my listings →</Text>
                  </Pressable>
                )}
              </View>
            </View>
          ))}
        </View>
      )}
      <View style={styles.safety}>
        <Text style={styles.safetyTitle}>Stay in control</Text>
        <Text style={ui.muted}>
          You can report a profile from Discover and manage blocked profiles from your Profile page.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/profile")}
          style={styles.control}
        >
          <Text style={styles.controlText}>Open your profile →</Text>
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
