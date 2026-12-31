import { Link } from "expo-router";
import { View } from "react-native";
export function PolicyLinks() {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 16 }}>
      {(["privacy", "terms"] as const).map((kind) => (
        <Link
          key={kind}
          href={{ pathname: "/policy", params: { kind } }}
          style={{ color: "#aebcff", paddingVertical: 14, fontSize: 14, fontWeight: "600" }}
        >
          {kind === "privacy" ? "Privacy notice" : "Terms of use"}
        </Link>
      ))}
    </View>
  );
}
