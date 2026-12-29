import { Skeleton } from "./skeleton";
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { getSignedInUser, mobileApiRequest } from "../lib/auth";
import { palette } from "./app-ui";

type Person = { id: string; displayName: string };
type Home = { id: string; name: string; creatorId: string; members: Person[] };
type FriendRequest = { id: string; user: Person };
type Invite = { householdId: string; name: string; invitedBy: Person };

export default function MomentsConnections({
  onHouseholdsChanged,
}: { onHouseholdsChanged?: () => void } = {}) {
  const [me, setMe] = useState("");
  const [friends, setFriends] = useState<Person[]>([]);
  const [requests, setRequests] = useState<FriendRequest[]>([]);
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
      const [friendResult, requestResult, homeResult, inviteResult, user] = await Promise.all([
        mobileApiRequest<{ friends: Person[] }>("/friends"),
        mobileApiRequest<{ incoming: FriendRequest[] }>("/friends/requests"),
        mobileApiRequest<{ households: Home[] }>("/households/me"),
        mobileApiRequest<{ invitations: Invite[] }>("/households/invitations"),
        getSignedInUser(),
      ]);
      setFriends(friendResult.friends);
      setRequests(requestResult.incoming);
      setHomes(homeResult.households);
      setInvites(inviteResult.invitations);
      setMe(user?.id ?? "");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load connections.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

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
          <Text style={s.title}>Friends & household</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Refresh connections"
          onPress={() => void refresh()}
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

      {requests.length ? (
        <View style={s.group}>
          <Text style={s.label}>FRIEND REQUESTS</Text>
          {requests.map((request) => (
            <View key={request.id} style={s.row}>
              <Text style={s.person}>{request.user.displayName}</Text>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                style={s.button}
                onPress={() =>
                  void action(
                    () =>
                      mobileApiRequest(`/friends/${encodeURIComponent(request.user.id)}/accept`, {
                        method: "POST",
                      }),
                    "Friend request accepted.",
                  )
                }
              >
                <Text style={s.buttonText}>Accept</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}

      {invites.map((invite) => (
        <View key={invite.householdId} style={s.row}>
          <View style={{ flex: 1 }}>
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
            <Text style={s.buttonText}>Join</Text>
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
          {home.creatorId === me ? (
            <View style={s.invites}>
              {friends
                .filter((friend) => !home.members.some((member) => member.id === friend.id))
                .map((friend) => (
                  <Pressable
                    key={friend.id}
                    accessibilityRole="button"
                    disabled={busy}
                    style={s.invite}
                    onPress={() =>
                      void action(
                        () =>
                          mobileApiRequest(
                            `/households/${encodeURIComponent(home.id)}/invitations`,
                            { method: "POST", body: JSON.stringify({ userId: friend.id }) },
                          ),
                        `Invitation sent to ${friend.displayName}.`,
                      )
                    }
                  >
                    <Text style={s.inviteText}>＋ {friend.displayName}</Text>
                  </Pressable>
                ))}
            </View>
          ) : null}
        </View>
      ))}
      {!loading && !friends.length ? (
        <Text style={s.sub}>Add friends from their Moments to invite them here.</Text>
      ) : null}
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
  person: { flex: 1, color: palette.white, fontSize: 10, fontWeight: "800" },
  sub: { color: palette.muted, fontSize: 9, lineHeight: 14 },
  button: {
    minHeight: 32,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: 11,
    backgroundColor: palette.blue,
  },
  buttonText: { color: palette.white, fontSize: 10, fontWeight: "900" },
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
  invites: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  invite: {
    minHeight: 32,
    justifyContent: "center",
    paddingHorizontal: 9,
    borderWidth: 1,
    borderColor: palette.blueLight,
    borderRadius: 10,
  },
  inviteText: { color: palette.blueLight, fontSize: 9, fontWeight: "800" },
  error: { color: palette.danger, fontSize: 10 },
  notice: { color: palette.success, fontSize: 10 },
});
