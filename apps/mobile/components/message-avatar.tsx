import { avatarSrc } from "../lib/avatar";
import { Image, StyleSheet, Text, View } from "react-native";
import { palette } from "./app-ui";

export function MessageAvatar({
  name,
  url,
  large = false,
}: {
  name: string;
  url: string | null | undefined;
  large?: boolean;
}) {
  return (
    <View style={[styles.avatar, large && styles.large]} accessibilityLabel={name}>
      {url ? (
        <Image source={{ uri: avatarSrc(url) }} style={styles.image} />
      ) : (
        <Text style={styles.initial}>{name.trim().charAt(0).toUpperCase()}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 50,
    backgroundColor: "#22243A",
    borderColor: "#526DFF",
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  large: { width: 82, height: 82 },
  image: { width: "100%", height: "100%" },
  initial: { color: palette.white, fontWeight: "900", fontSize: 22 },
});
