import { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, StyleSheet, View } from "react-native";

type Shape =
  "dashboard" | "form" | "people" | "card" | "rail" | "chat" | "photo" | "more" | "score";

export function Skeleton({
  shape = "people",
  label = "Loading",
}: {
  shape?: Shape;
  label?: string;
}) {
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let active = true;
    let changed = false;
    const pulse = Animated.loop(
      Animated.sequence(
        [0.52, 1].map((toValue) =>
          Animated.timing(opacity, {
            toValue,
            duration: 850,
            useNativeDriver: true,
            isInteraction: false,
          }),
        ),
      ),
    );
    function update(reduced: boolean) {
      if (!active) return;
      pulse.stop();
      pulse.reset();
      opacity.setValue(1);
      if (!reduced) pulse.start();
    }
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (reduced) => {
      changed = true;
      update(reduced);
    });
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (!changed) update(reduced);
      })
      .catch(() => {});
    return () => {
      active = false;
      subscription.remove();
      pulse.stop();
    };
  }, [opacity]);

  const lines = (
    <View style={s.lines}>
      <View style={[s.block, { width: "56%", height: 16 }]} />
      <View style={[s.block, { width: "80%", height: 10 }]} />
    </View>
  );
  return (
    <Animated.View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
      style={[s.base, shape === "rail" && s.rail, shape === "photo" && s.photo, { opacity }]}
    >
      {shape === "dashboard" && (
        <>
          <View style={s.row}>
            {lines}
            <View style={[s.block, s.avatar]} />
          </View>
          <View style={[s.block, s.hero]} />
          <View style={s.row}>
            <View style={[s.block, s.tile]} />
            <View style={[s.block, s.tile]} />
          </View>
        </>
      )}
      {shape === "form" && (
        <>
          {lines}
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={[s.block, { height: 52 }]} />
          ))}
        </>
      )}
      {shape === "people" &&
        [0, 1, 2, 3].map((i) => (
          <View key={i} style={s.row}>
            <View style={[s.block, s.avatar]} />
            {lines}
          </View>
        ))}
      {shape === "card" && (
        <>
          <View style={[s.block, s.cover]} />
          {lines}
        </>
      )}
      {shape === "score" && (
        <>
          <View style={s.ring} />
          {lines}
          {lines}
        </>
      )}
      {shape === "rail" && [0, 1, 2, 3].map((i) => <View key={i} style={[s.block, s.avatar]} />)}
      {shape === "photo" && <View style={[s.block, { height: 210 }]} />}
      {(shape === "chat" || shape === "more") &&
        (shape === "more" ? [0] : [0, 1, 2, 3]).map((i) => (
          <View
            key={i}
            style={[
              s.block,
              {
                height: 40,
                width: i % 2 ? "60%" : "44%",
                alignSelf: i % 2 ? "flex-end" : "flex-start",
                backgroundColor: i % 2 ? "#212c58" : "#292b32",
              },
            ]}
          />
        ))}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  base: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    gap: 16,
    paddingVertical: 8,
    flexShrink: 1,
    overflow: "hidden",
  },
  block: { backgroundColor: "#292b32", borderRadius: 16 },
  avatar: { height: 48, width: 48, borderRadius: 24 },
  rail: { width: 240, flexDirection: "row" },
  photo: { width: 200 },
  row: { flexDirection: "row", alignItems: "center", gap: 16 },
  lines: { gap: 8, flexGrow: 1, flexShrink: 1, width: "100%" },
  hero: { height: 176, backgroundColor: "#1a2654", borderRadius: 24 },
  tile: { height: 160, flex: 1, borderRadius: 24 },
  cover: { height: 288, borderRadius: 24, backgroundColor: "#202432" },
  ring: {
    alignSelf: "center",
    width: 136,
    height: 136,
    borderRadius: 68,
    borderWidth: 12,
    borderColor: "#243366",
  },
});
