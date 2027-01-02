import { useCallback, useState, useSyncExternalStore } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { circleOptions, createCircleStore } from "@flatmate/shared";
import { mobileApiRequest } from "../lib/auth";
import { palette } from "./app-ui";
import { MessageAvatar } from "./message-avatar";
import { Skeleton } from "./skeleton";

export function FriendActions({ personId }: { personId?: string }) {
  const [store] = useState(() => createCircleStore(mobileApiRequest));
  const circle = useSyncExternalStore(store.subscribe, store.snapshot);
  const [all, setAll] = useState(false);
  const router = useRouter();
  useFocusEffect(
    useCallback(() => {
      void store.refresh();
    }, [store]),
  );
  const people = personId ? circle.people.filter((p) => p.id === personId) : circle.people;
  return (
    <View style={s.stack}>
      {!personId && (
        <>
          <View style={s.row}>
            <Text style={s.title}>Matches & friends</Text>
            <Pressable
              accessibilityRole="button"
              disabled={circle.loading || !!circle.busy}
              onPress={() => void store.refresh()}
              style={s.secondary}
            >
              <Text style={s.button}>Refresh</Text>
            </Pressable>
          </View>
          <Text style={s.copy}>
            Become friends first. A household host can then invite a friend to join.
          </Text>
        </>
      )}
      {circle.error ? (
        <Pressable accessibilityRole="button" onPress={() => void store.refresh()}>
          <Text accessibilityRole="alert" style={{ color: palette.danger }}>
            {circle.error} · Retry
          </Text>
        </Pressable>
      ) : null}
      {circle.loading && !people.length ? (
        <Skeleton shape="people" label="Loading connections" />
      ) : null}
      {!personId && !circle.loading && !circle.error && !people.length ? (
        <Pressable
          accessibilityRole="button"
          style={s.secondary}
          onPress={() => router.push("/discover")}
        >
          <Text style={s.button}>Discover flatmates ↗</Text>
        </Pressable>
      ) : null}
      {(all ? people : people.slice(0, 5)).map((person) => {
        const { label, actions } = circleOptions(person, circle.homes);
        return (
          <View key={person.id} style={s.person}>
            <View style={s.row}>
              {!personId && <MessageAvatar name={person.displayName} url={person.avatarUrl} />}
              <View style={{ flex: 1, gap: 4 }}>
                {!personId && <Text style={s.name}>{person.displayName}</Text>}
                <Text
                  accessibilityLiveRegion="polite"
                  style={[s.copy, personId ? { textAlign: "center" } : null]}
                >
                  {circle.busy === person.id ? "Updating…" : label}
                </Text>
              </View>
            </View>
            {actions.length > 0 && (
              <View
                style={[
                  s.row,
                  { flexWrap: "wrap", justifyContent: personId ? "center" : "flex-start" },
                ]}
              >
                {actions.map((a) => (
                  <Pressable
                    accessibilityRole="button"
                    key={a.path}
                    accessibilityLabel={a.label + " · " + person.displayName}
                    disabled={!!circle.busy || circle.loading}
                    style={({ pressed }) => [
                      s.secondary,
                      !a.secondary && { backgroundColor: palette.blue },
                      pressed && { opacity: 0.72 },
                    ]}
                    onPress={() => void store.run(person.id, a)}
                  >
                    <Text style={s.button}>{a.label}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            {personId && person.state === "FRIENDS" && !actions.length ? (
              <Pressable
                accessibilityRole="button"
                style={s.secondary}
                onPress={() => router.push("/household")}
              >
                <Text style={s.button}>Open household ↗</Text>
              </Pressable>
            ) : null}
          </View>
        );
      })}
      {people.length > 5 && (
        <Pressable accessibilityRole="button" style={s.secondary} onPress={() => setAll(!all)}>
          <Text style={s.button}>{all ? "Show fewer" : "Show all " + people.length}</Text>
        </Pressable>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  stack: { alignSelf: "stretch", gap: 10 },
  title: { fontSize: 17, fontWeight: "800", color: palette.white, flex: 1 },
  copy: { fontSize: 14, lineHeight: 20, color: "#c4cdff" },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  person: { gap: 10, borderTopWidth: 1, borderTopColor: palette.line, paddingVertical: 12 },
  name: { fontWeight: "700", color: palette.white, fontSize: 16 },
  secondary: {
    backgroundColor: "#212335",
    minHeight: 44,
    maxWidth: "100%",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 14,
    justifyContent: "center",
  },
  button: { color: palette.white, fontSize: 14, fontWeight: "700", textAlign: "center" },
});
