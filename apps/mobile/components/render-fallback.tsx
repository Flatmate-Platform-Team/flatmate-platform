import { useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { ErrorBoundaryProps } from "expo-router";
import { reportRender } from "../lib/auth";

export function RenderFallback({ retry }: ErrorBoundaryProps) {
  useEffect(() => {
    reportRender();
  }, []);
  return (
    <View style={s.screen}>
      <Text accessibilityRole="alert" style={s.title}>
        This screen couldn't load.
      </Text>
      <Text style={s.body}>Try opening it again. If this keeps happening, restart Flattik.</Text>
      <Pressable accessibilityRole="button" onPress={() => void retry()} style={s.button}>
        <Text style={s.action}>Try again</Text>
      </Pressable>
      <Text style={s.brand}>flattik.</Text>
    </View>
  );
}
const s = StyleSheet.create({
  screen: { flex: 1, padding: 32, gap: 20, justifyContent: "center", backgroundColor: "#080808" },
  title: { fontSize: 34, fontWeight: "800", color: "#fff" },
  body: { color: "#c9cde1", fontSize: 17, lineHeight: 26 },
  button: { backgroundColor: "#304ffe", padding: 16, borderRadius: 16 },
  action: { color: "#fff", textAlign: "center", fontSize: 16, fontWeight: "700" },
  brand: { textAlign: "center", color: "#fff", fontSize: 24, fontWeight: "700" },
});
