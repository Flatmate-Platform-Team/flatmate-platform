import { useCallback } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";

export function useActivePolling(refresh: () => Promise<void>, interval: number) {
  useFocusEffect(
    useCallback(() => {
      let busy = false;
      let active = true;
      async function run() {
        if (!active || busy || AppState.currentState !== "active") return;
        busy = true;
        try {
          await refresh();
        } finally {
          busy = false;
        }
      }
      void run();
      const timer = setInterval(() => void run(), interval);
      const subscription = AppState.addEventListener("change", (state) => {
        if (state === "active") void run();
      });
      return () => {
        active = false;
        clearInterval(timer);
        subscription.remove();
      };
    }, [refresh, interval]),
  );
}
