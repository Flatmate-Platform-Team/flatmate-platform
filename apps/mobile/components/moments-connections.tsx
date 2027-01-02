import { FriendActions } from "./friend-actions";
import { useFocusEffect } from "expo-router";
import { Skeleton } from "./skeleton";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { mobileApiRequest } from "../lib/auth";
import { palette } from "./app-ui";

type Person = { id: string; displayName: string };
type Home = { id: string; name: string; creatorId: string; members: Person[] };
type Invite = { householdId: string; name: string; invitedBy: Person };

export default function MomentsConnections({
  onHouseholdsChanged,
}: { onHouseholdsChanged?: () => void } = {}) {
  const [homes, setHomes] = useState<Home[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [homeResult, inviteResult] = await Promise.all([
        mobileApiRequest<{ households: Home[] }>("/households/me"),
        mobileApiRequest<{ invitations: Invite[] }>("/households/invitations"),
      ]);
      setHomes(homeResult.households);
      setInvites(inviteResult.invitations);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load connections.");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  async function action(run: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await run();
      setNotice(success);
      await refresh();
      onHouseholdsChanged?.();
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Action failed.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function createHome() {
    if (name.trim().length < 2) {
      setError("Enter a household name with at least 2 characters.");
      return;
    }
    void action(
      () =>
        mobileApiRequest("/households", {
          method: "POST",
          body: JSON.stringify({ name: name.trim() }),
        }),
      "Household created.",
    ).then((created) => {
      if (created) setName("");
    });
  }

  return (
    <View style={s.card}>
      <View style={s.header}>
        <View style={{ flex: 1 }}>
          <Text style={s.kicker}>YOUR CIRCLE</Text>
          <Text style={s.title}>Household members</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Refresh connections"
          disabled={busy || loading}
          onPress={() => {
            void refresh();
            onHouseholdsChanged?.();
          }}
        >
          <Text style={s.refresh}>↻</Text>
        </Pressable>
      </View>
      {loading ? <Skeleton shape="people" label="Loading connections" /> : null}
      {error ? (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      ) : null}
      {notice ? <Text style={s.notice}>{notice}</Text> : null}

      {invites.map((invite) => (
        <View key={invite.householdId} style={s.group}>
          <View>
            <Text style={s.person}>{invite.name}</Text>
            <Text style={s.sub}>Invited by {invite.invitedBy.displayName}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            style={s.button}
            onPress={() =>
              void action(
                () =>
                  mobileApiRequest(`/households/${encodeURIComponent(invite.householdId)}/accept`, {
                    method: "POST",
                  }),
                "You joined the household.",
              )
            }
          >
            <Text style={s.buttonText}>Join household</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            style={s.invite}
            onPress={() =>
              void action(
                () =>
                  mobileApiRequest(
                    "/households/" + encodeURIComponent(invite.householdId) + "/invitations/me",
                    { method: "DELETE" },
                  ),
                "Invitation declined.",
              )
            }
          >
            <Text style={s.buttonText}>Decline</Text>
          </Pressable>
        </View>
      ))}

      {!loading && !homes.length ? (
        <View style={s.group}>
          <Text style={s.label}>SET UP HOUSEHOLD SHARING</Text>
          <Text style={s.sub}>Household-only Moments are shared with current members.</Text>
          <View style={s.createRow}>
            <TextInput
              accessibilityLabel="Household name"
              value={name}
              onChangeText={setName}
              maxLength={80}
              placeholder="Household name"
              placeholderTextColor="#888"
              style={s.input}
            />
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              style={s.button}
              onPress={createHome}
            >
              <Text style={s.buttonText}>Create</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {homes.map((home) => (
        <View key={home.id} style={s.group}>
          <Text style={s.label}>
            {home.name.toUpperCase()} · {home.members.length} MEMBERS
          </Text>
          {home.members.map((member) => (
            <Text key={member.id} style={s.person}>
              • {member.displayName}
              {member.id === home.creatorId ? " · host" : ""}
            </Text>
          ))}
        </View>
      ))}
      <FriendActions key={homes.map((home) => home.id).join(",")} />
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    gap: 11,
    padding: 14,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 19,
    backgroundColor: palette.card,
  },
  header: { flexDirection: "row", alignItems: "center" },
  kicker: { color: palette.blueLight, fontSize: 8, fontWeight: "900", letterSpacing: 1 },
  title: { marginTop: 4, color: palette.white, fontSize: 15, fontWeight: "900" },
  refresh: { padding: 8, color: palette.yellow, fontSize: 22 },
  group: { gap: 8, paddingTop: 9, borderTopWidth: 1, borderTopColor: palette.line },
  label: { color: palette.muted, fontSize: 8, fontWeight: "900", letterSpacing: 0.8 },
  row: { minHeight: 37, flexDirection: "row", alignItems: "center", gap: 9 },
  person: { color: palette.white, fontSize: 14, fontWeight: "800" },
  sub: { color: palette.muted, fontSize: 14, lineHeight: 20 },
  button: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: 11,
    backgroundColor: palette.blue,
  },
  buttonText: { color: palette.white, fontSize: 14, fontWeight: "900" },
  input: {
    flex: 1,
    minHeight: 40,
    paddingHorizontal: 10,
    color: palette.white,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 11,
  },
  createRow: { flexDirection: "row", gap: 7 },
  invite: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 9,
    borderWidth: 1,
    borderColor: palette.blueLight,
    borderRadius: 10,
  },
  error: { color: palette.danger, fontSize: 10 },
  notice: { color: palette.success, fontSize: 10 },
});
