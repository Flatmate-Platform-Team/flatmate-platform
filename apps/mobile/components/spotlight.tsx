import { useRef, useState } from "react";
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { spotlights } from "@flatmate/shared";
import { useReducedMotion } from "../lib/use-reduced-motion";
import { palette } from "./app-ui";

const photos = {
  home: require("../assets/editorial/home.jpg"),
  people: require("../assets/editorial/people.jpg"),
  city: require("../assets/editorial/city.jpg"),
};
const slides = [spotlights[1], spotlights[0], spotlights[2]];
const pages = [slides[slides.length - 1], ...slides, slides[0]];
type Props = { flatmates: number; total: number };

export default function Spotlight(props: Props) {
  const [width, setWidth] = useState(0);
  return (
    <View onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))} style={s.mask}>
      {width > 0 && <Pager key={width} width={width} {...props} />}
    </View>
  );
}

function Pager({ width, flatmates, total }: Props & { width: number }) {
  const router = useRouter();
  const reduced = useReducedMotion();
  const { fontScale } = useWindowDimensions();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(new Animated.Value(width)).current;
  const [index, setIndex] = useState(0);
  const height = Math.max(355, Math.min(485, width * 1.04)) + Math.max(0, fontScale - 1) * 160;
  // Sentinel pages let a swipe wrap without sliding back across the whole deck.
  function settle(page: number) {
    const current = (page - 1 + slides.length) % slides.length;
    setIndex(current);
    if (page !== current + 1) {
      scroll.current?.scrollTo({ x: (current + 1) * width, animated: false });
      offset.setValue((current + 1) * width);
    }
  }
  function move(step: number) {
    const page = index + 1 + step;
    if (reduced !== false) {
      const next = (index + step + slides.length) % slides.length;
      scroll.current?.scrollTo({ x: (next + 1) * width, animated: false });
      setIndex(next);
      return;
    }
    scroll.current?.scrollTo({ x: page * width, animated: true });
  }
  return (
    <View style={{ height }}>
      <Animated.ScrollView
        horizontal
        ref={scroll}
        showsHorizontalScrollIndicator={false}
        pagingEnabled
        bounces={false}
        overScrollMode="never"
        disableIntervalMomentum
        onLayout={() => scroll.current?.scrollTo({ x: (index + 1) * width, animated: false })}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: offset } } }], {
          useNativeDriver: true,
        })}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(event) =>
          settle(Math.round(event.nativeEvent.contentOffset.x / width))
        }
      >
        {pages.map((slide, i) => {
          const hidden = i !== index + 1;
          const inputRange = [(i - 1) * width, i * width, (i + 1) * width];
          const x = offset.interpolate({
            inputRange,
            outputRange: [-width * 0.2, 0, width * 0.2],
            extrapolate: "clamp",
          });
          return (
            <View
              key={i}
              accessibilityElementsHidden={hidden}
              importantForAccessibility={hidden ? "no-hide-descendants" : "auto"}
              style={[s.page, { width, height }]}
            >
              <Animated.Image
                source={photos[slide.id]}
                accessible={false}
                resizeMode="cover"
                style={[
                  StyleSheet.absoluteFill,
                  { width, height },
                  reduced === false && { transform: [{ translateX: x }] },
                ]}
              />
              <LinearGradient
                colors={["transparent", "rgba(7,9,28,.05)", "rgba(6,8,26,.88)", "#080b21"]}
                locations={[0, 0.32, 0.67, 1]}
                style={StyleSheet.absoluteFill}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={slide.title}
                onPress={() => router.push(slide.mobile)}
                style={({ pressed }) => [s.link, pressed && { opacity: 0.76 }]}
              >
                <Text style={s.kicker}>
                  {slide.id === "home"
                    ? total + " active listings"
                    : slide.id === "people"
                      ? flatmates + " profiles to explore"
                      : slide.label}
                </Text>
                <Text style={s.title}>
                  {slide.title} <Text style={s.arrow}>↗</Text>
                </Text>
              </Pressable>
            </View>
          );
        })}
      </Animated.ScrollView>
      <Text
        style={s.count}
        accessibilityLiveRegion="polite"
        accessibilityLabel={slides[index].title + ", " + (index + 1) + " of " + slides.length}
      >
        0{index + 1} / 0{slides.length}
      </Text>
      <View style={s.controls} pointerEvents="box-none">
        <View style={s.bars} pointerEvents="none">
          {slides.map((item, i) => (
            <View key={item.id} style={[s.bar, i === index && s.active]} />
          ))}
        </View>
        {[-1, 1].map((step) => (
          <Pressable
            key={step}
            accessibilityLabel={step === 1 ? "Next slide" : "Previous slide"}
            accessibilityRole="button"
            style={({ pressed }) => [s.button, step === 1 && s.next, pressed && { opacity: 0.75 }]}
            onPress={() => move(step)}
          >
            <Text style={s.arrow}>{step === 1 ? "→" : "←"}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  mask: { minHeight: 355, borderRadius: 26, overflow: "hidden", backgroundColor: palette.card },
  page: { justifyContent: "flex-end", overflow: "hidden" },
  link: { paddingHorizontal: 21, paddingTop: 32, paddingBottom: 86, gap: 7 },
  kicker: {
    color: palette.yellow,
    fontWeight: "800",
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  title: { color: "white", fontWeight: "800", fontSize: 34, letterSpacing: -1.25, lineHeight: 39 },
  count: {
    position: "absolute",
    left: 18,
    top: 18,
    backgroundColor: "#080912db",
    fontVariant: ["tabular-nums"],
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 22,
    overflow: "hidden",
    color: "white",
    fontWeight: "700",
    fontSize: 12,
  },
  controls: {
    position: "absolute",
    left: 21,
    right: 18,
    bottom: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  bars: { marginRight: "auto", flexDirection: "row", gap: 5 },
  bar: { height: 4, width: 26, borderRadius: 4, backgroundColor: "#ffffff55" },
  active: { backgroundColor: "white" },
  button: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#ffffff70",
  },
  next: { backgroundColor: palette.blue, borderColor: palette.blue },
  arrow: { fontSize: 24, lineHeight: 28, color: "white", fontWeight: "500" },
});
