import { betaPolicies, supportEmail } from "@flatmate/shared";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
export default function Policy() {
  const router = useRouter();
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  const { title, intro, sections } = betaPolicies[kind === "terms" ? "terms" : "privacy"];
  return (
    <SafeAreaView style={s.page}>
      <ScrollView contentContainerStyle={s.content}>
        <Pressable
          accessibilityRole="button"
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
        >
          <Text style={s.link}>Back</Text>
        </Pressable>
        <Text style={s.sub}>FLATTIK · BETA DRAFT</Text>
        <Text accessibilityRole="header" style={s.title}>
          {title}
        </Text>
        <Text style={s.copy}>{intro}</Text>
        {sections.map(([heading, body]) => (
          <View key={heading} style={s.block}>
            <Text accessibilityRole="header" style={s.heading}>
              {heading}
            </Text>
            <Text style={s.copy}>{body}</Text>
          </View>
        ))}
        <Text style={s.copy}>Contact flattik</Text>
        <Text
          selectable
          style={s.link}
          accessibilityRole="link"
          onPress={() => void Linking.openURL("mailto:" + supportEmail).catch(() => {})}
        >
          {supportEmail}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#090a0e" },
  content: { padding: 24, gap: 16, paddingBottom: 64 },
  sub: { color: "#b0bfff", letterSpacing: 2, fontWeight: "700" },
  title: { color: "white", fontSize: 36, fontWeight: "800" },
  heading: { color: "white", fontSize: 21, fontWeight: "700" },
  link: { color: "#b0bfff", fontSize: 16, fontWeight: "700", paddingVertical: 12 },
  copy: { color: "#c8cddd", fontSize: 16, lineHeight: 25 },
  block: { gap: 8, borderTopWidth: 1, borderColor: "#303346", paddingTop: 20 },
});
