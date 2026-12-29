import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { accountAction, signOut } from "../lib/auth";

const actions = {
  email: "Verify email",
  phone: "Verify phone",
  delete: "Delete account",
  reset: "Reset password",
};
type Purpose = keyof typeof actions;

export default function AccountSecurity() {
  const router = useRouter();
  const recovery = useLocalSearchParams<{ recover?: string }>().recover === "1";
  const [purpose, setPurpose] = useState<Purpose>(recovery ? "reset" : "email");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [destination, setDestination] = useState("");
  const [code, setCode] = useState("");
  const [secret, setSecret] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  function choose(next: Purpose) {
    setPurpose(next);
    setCode("");
    setSecret("");
    setDestination("");
    setSent(false);
    setNotice("");
    setError("");
  }
  async function submit() {
    if (busy) return;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const result = await accountAction(sent, {
        purpose,
        [recovery ? "email" : "phone"]: destination,
        code,
        [recovery ? "password" : "confirmation"]: secret,
      });
      if (!sent) {
        setSent(true);
        setNotice(result.message ?? "Check your messages.");
        return;
      }
      setSecret("");
      setCode("");
      if (recovery || purpose === "delete") {
        if (!recovery) await signOut();
        router.replace("/");
      } else router.replace("/trustscore");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  const label = recovery ? "Account email" : "Phone with country code";
  return (
    <SafeAreaView style={s.screen}>
      <KeyboardAvoidingView
        style={s.screen}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.body}>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              router.canGoBack() ? router.back() : router.replace(recovery ? "/" : "/profile")
            }
          >
            <Text style={s.link}>Back</Text>
          </Pressable>
          <Text accessibilityRole="header" style={s.title}>
            {recovery ? "Reset your password" : "Account security"}
          </Text>
          {!recovery && (
            <View style={s.row}>
              {(["email", "phone", "delete"] as const).map((item) => (
                <Pressable
                  key={item}
                  accessibilityRole="button"
                  accessibilityState={{ selected: item === purpose }}
                  disabled={busy}
                  onPress={() => choose(item)}
                  style={[s.button, item === purpose && s.active]}
                >
                  <Text style={s.label}>{actions[item]}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {purpose === "delete" && (
            <Text style={s.warning}>
              This permanently deletes your profile, listings, Moments, matches and chats. Shared
              household history may remain under a former member label. Ownership passes to the
              earliest remaining active member. This cannot be undone.
            </Text>
          )}
          {recovery || purpose === "phone" ? (
            <>
              <Text style={s.label}>{label}</Text>
              <TextInput
                style={s.field}
                value={destination}
                onChangeText={setDestination}
                accessibilityLabel={label}
                autoCapitalize="none"
                editable={!sent && !busy}
                keyboardType={recovery ? "email-address" : "phone-pad"}
                placeholder={recovery ? "you@example.com" : "+919876543210"}
                placeholderTextColor="#a1a1aa"
              />
            </>
          ) : (
            <Text style={s.copy}>We will send a code to your account email.</Text>
          )}
          {sent && (
            <>
              <Text style={s.label}>8-digit code (valid for 10 minutes)</Text>
              <TextInput
                style={s.field}
                accessibilityLabel="Verification code"
                value={code}
                onChangeText={setCode}
                maxLength={8}
                keyboardType="number-pad"
                autoComplete="one-time-code"
              />
              {(recovery || purpose === "delete") && (
                <>
                  <Text style={s.label}>
                    {recovery ? "New password (12 to 128 characters)" : "Type DELETE to confirm"}
                  </Text>
                  <TextInput
                    style={s.field}
                    accessibilityLabel={recovery ? "New password" : "Deletion confirmation"}
                    secureTextEntry={recovery}
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={128}
                    value={secret}
                    onChangeText={setSecret}
                  />
                </>
              )}
            </>
          )}
          {notice ? (
            <Text style={s.copy} accessibilityLiveRegion="polite">
              {notice}
            </Text>
          ) : null}
          {error ? (
            <Text style={s.warning} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            style={[s.button, s.active, purpose === "delete" && sent && s.danger]}
            onPress={submit}
          >
            <Text style={s.label}>
              {busy ? "Please wait..." : sent ? actions[purpose] : "Send code"}
            </Text>
          </Pressable>
          {sent && (
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => choose(purpose)}>
              <Text style={s.link}>Start over or resend after 60 seconds</Text>
            </Pressable>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#080808" },
  body: { padding: 24, gap: 16 },
  title: { fontSize: 34, fontWeight: "800", color: "#fff" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  button: { backgroundColor: "#202232", padding: 14, borderRadius: 16, alignItems: "center" },
  active: { backgroundColor: "#304ffe" },
  danger: { backgroundColor: "#a61c39" },
  label: { color: "#fff", fontSize: 15, fontWeight: "600" },
  warning: { color: "#ffafb9", lineHeight: 22 },
  copy: { color: "#cacedf", lineHeight: 22 },
  link: { color: "#a4b3ff", paddingVertical: 12, fontWeight: "700" },
  field: {
    color: "#fff",
    backgroundColor: "#151515",
    fontSize: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#494f68",
    padding: 16,
  },
});
