import { useState } from "react";
import {
  useWindowDimensions,
  type NativeSyntheticEvent,
  type NativeScrollEvent,
} from "react-native";

// Request one extra card past the visible edge and keep previously loaded items mounted.
export function useLazyRail(stride: number) {
  const { width } = useWindowDimensions();
  const [furthest, setFurthest] = useState(0);
  const visibleCount = Math.ceil(width / stride) + 1;
  return {
    until: visibleCount + furthest,
    scrollProps: {
      scrollEventThrottle: 96,
      onScroll: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
        const index = Math.floor(nativeEvent.contentOffset.x / stride);
        setFurthest((previous) => Math.max(previous, index));
      },
    },
  };
}
