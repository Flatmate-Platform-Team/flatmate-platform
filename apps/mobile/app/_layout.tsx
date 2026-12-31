import Constants from "expo-constants";
import { useEffect } from "react";
import { useRouter } from "expo-router";
import { Platform } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";

export default function Layout() {
  const router = useRouter();
  useEffect(() => {
    if (Constants.executionEnvironment === "storeClient" || Platform.OS === "web") return;
    let active = true;
    let remove: (() => void) | undefined;
    void import("expo-notifications")
      .then((api) => {
        if (!active) return;
        function open(response: import("expo-notifications").NotificationResponse) {
          const destination = response.notification.request.content.data?.destination;
          if (destination === "messages" || destination === "notifications") {
            router.push(destination === "messages" ? "/messages" : "/notifications");
            api.clearLastNotificationResponse();
          }
        }
        const subscription = api.addNotificationResponseReceivedListener(open);
        remove = () => subscription.remove();
        const last = api.getLastNotificationResponse();
        if (last) open(last);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      remove?.();
    };
  }, [router]);
  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#080808" } }} />
    </>
  );
}

export { RenderFallback as ErrorBoundary } from "../components/render-fallback";
