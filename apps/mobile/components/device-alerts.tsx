import Constants from "expo-constants";
import { useEffect, useState } from "react";
import { Platform, Text, View } from "react-native";
import { ActionButton, ui } from "./app-ui";
import { mobileApiRequest } from "../lib/auth";
export function DeviceAlerts() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
  const supported =
    !!projectId && Constants.executionEnvironment !== "storeClient" && Platform.OS !== "web";
  async function load() {
    setError("");
    try {
      setEnabled((await mobileApiRequest<{ enabled: boolean }>("/notifications/device")).enabled);
    } catch {
      setError("Could not check device alerts.");
    }
  }
  useEffect(() => {
    if (supported) void load();
  }, [supported]);
  const [notice, setNotice] = useState("");
  async function testLocal() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const api = await import("expo-notifications");
      if (Platform.OS === "android")
        await api.setNotificationChannelAsync("updates", {
          name: "flattik updates",
          importance: api.AndroidImportance.DEFAULT,
        });
      if (!(await api.requestPermissionsAsync()).granted) {
        setError("Allow notifications in device settings to test alerts.");
        return;
      }
      await api.scheduleNotificationAsync({
        content: {
          title: "flattik",
          body: "Local test alert. Tap to open notifications.",
          data: { destination: "notifications" },
        },
        trigger: {
          type: api.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: 5,
          channelId: "updates",
        },
      });
      setNotice("Local alert scheduled for five seconds from now. This checks this device only.");
    } catch {
      setError("Local alert failed. Check notification permissions and retry.");
    } finally {
      setBusy(false);
    }
  }
  async function toggle() {
    setBusy(true);
    setError("");
    try {
      let address: string | null = null;
      if (!enabled) {
        const api = await import("expo-notifications");
        if (Platform.OS === "android")
          await api.setNotificationChannelAsync("updates", {
            name: "flattik updates",
            importance: api.AndroidImportance.DEFAULT,
          });
        if (!(await api.requestPermissionsAsync()).granted) {
          setError("Allow notifications in device settings to receive alerts.");
          return;
        }
        address = (await api.getExpoPushTokenAsync({ projectId })).data;
      }
      const result = await mobileApiRequest<{ enabled: boolean }>("/notifications/device", {
        method: "PUT",
        body: JSON.stringify({ address }),
      });
      setEnabled(result.enabled);
    } catch {
      setError("Could not change device alerts. Check your connection and app configuration.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: 10 }}>
      <Text style={ui.muted}>
        {supported
          ? "Receive private alerts for messages and activity during this sign-in. Message content stays in the app."
          : "Device alerts need a configured app build. You can still view updates here."}
      </Text>
      {Constants.executionEnvironment !== "storeClient" &&
        Platform.OS !== "web" &&
        Constants.expoConfig?.extra?.localAlertTest === true && (
          <ActionButton
            label={busy ? "Please wait…" : "Test a local alert"}
            onPress={() => {
              if (!busy) void testLocal();
            }}
          />
        )}
      {notice ? (
        <Text accessibilityLiveRegion="polite" style={ui.muted}>
          {notice}
        </Text>
      ) : null}
      {error && (
        <Text accessibilityRole="alert" style={ui.muted}>
          {error}
        </Text>
      )}
      {supported && (enabled !== null || !!error) && (
        <ActionButton
          label={
            busy
              ? "Updating…"
              : enabled === null
                ? "Retry"
                : enabled
                  ? "Turn off device alerts"
                  : "Enable device alerts"
          }
          onPress={() => {
            if (!busy) void (enabled === null ? load() : toggle());
          }}
        />
      )}
    </View>
  );
}
