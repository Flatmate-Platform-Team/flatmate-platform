import { Skeleton } from "../components/skeleton";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AppFrame, Eyebrow, palette, ui } from "../components/app-ui";
import { getSignedInUser, mobileApiRequest } from "../lib/auth";

type Member = { id: string; displayName: string };
type Household = { id: string; name: string; creatorId: string; members: Member[] };
type Agreement = {
  updatedAt: string;
  id: string;
  monthlyRent: number | null;
  moveInDate: string | null;
  moveOutDate: string | null;
  cleaningPlan: string | null;
  guestPolicy: string | null;
  quietHours: string | null;
  sharedExpenseNotes: string | null;
  acknowledgements: { userId: string; acknowledgedAt: string; user: Member }[];
};

const dateOnly = (value?: string | null) =>
  value ? new Date(value).toISOString().slice(0, 10) : "";

export default function Agreement() {
  const router = useRouter();
  const params = useLocalSearchParams<{ householdId?: string | string[] }>();
  const requestedId = Array.isArray(params.householdId)
    ? params.householdId[0]
    : params.householdId;
  const [userId, setUserId] = useState("");
  const [households, setHouseholds] = useState<Household[]>([]);
  const [householdId, setHouseholdId] = useState("");
  const [agreement, setAgreement] = useState<Agreement | null>(null);
  const [monthlyRent, setMonthlyRent] = useState("");
  const [moveInDate, setMoveInDate] = useState("");
  const [moveOutDate, setMoveOutDate] = useState("");
  const [cleaningPlan, setCleaningPlan] = useState("");
  const [guestPolicy, setGuestPolicy] = useState("");
  const [quietHours, setQuietHours] = useState("");
  const [sharedExpenseNotes, setSharedExpenseNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const household = households.find((item) => item.id === householdId) ?? null;
  const acknowledgedIds = useMemo(
    () => new Set(agreement?.acknowledgements.map((item) => item.userId) ?? []),
    [agreement],
  );

  const loadAgreement = useCallback(async (id: string) => {
    const result = await mobileApiRequest<{ agreement: Agreement | null }>(
      `/households/${encodeURIComponent(id)}/agreement`,
    );
    const saved = result.agreement;
    setAgreement(saved);
    setMonthlyRent(saved?.monthlyRent?.toString() ?? "");
    setMoveInDate(dateOnly(saved?.moveInDate));
    setMoveOutDate(dateOnly(saved?.moveOutDate));
    setCleaningPlan(saved?.cleaningPlan ?? "");
    setGuestPolicy(saved?.guestPolicy ?? "");
    setQuietHours(saved?.quietHours ?? "");
    setSharedExpenseNotes(saved?.sharedExpenseNotes ?? "");
  }, []);

  useEffect(() => {
    Promise.all([
      mobileApiRequest<{ households: Household[] }>("/households/me"),
      getSignedInUser(),
    ])
      .then(([result, user]) => {
        setHouseholds(result.households);
        setUserId(user?.id ?? "");
        setHouseholdId(
          result.households.some((item) => item.id === requestedId)
            ? requestedId!
            : (result.households[0]?.id ?? ""),
        );
      })
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : "Could not load your household."),
      )
      .finally(() => setLoading(false));
  }, [requestedId]);

  useEffect(() => {
    if (!householdId) {
      setAgreement(null);
      return;
    }
    setLoading(true);
    setError("");
    loadAgreement(householdId)
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : "Could not load the agreement."),
      )
      .finally(() => setLoading(false));
  }, [householdId, loadAgreement]);

  async function save() {
    if (!household) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await mobileApiRequest(`/households/${encodeURIComponent(household.id)}/agreement`, {
        method: "PUT",
        body: JSON.stringify({
          monthlyRent: monthlyRent === "" ? null : Number(monthlyRent),
          moveInDate: moveInDate || null,
          moveOutDate: moveOutDate || null,
          cleaningPlan,
          guestPolicy,
          quietHours,
          sharedExpenseNotes,
        }),
      });
      await loadAgreement(household.id);
      setNotice("Agreement saved. Everyone needs to acknowledge this version again.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save the agreement.");
    } finally {
      setBusy(false);
    }
  }

  async function acknowledge() {
    if (!household) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await mobileApiRequest(
        `/households/${encodeURIComponent(household.id)}/agreement/acknowledge`,
        {
          method: "POST",
          body: JSON.stringify({ id: agreement?.id, updatedAt: agreement?.updatedAt }),
        },
      );
      await loadAgreement(household.id);
      setNotice("Your acknowledgement was saved for this version.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save your acknowledgement.");
    } finally {
      setBusy(false);
    }
  }

  const editable = household?.creatorId === userId;

  return (
    <AppFrame active="Household">
      <View style={styles.heading}>
        <Eyebrow>ROOMMATE AGREEMENT</Eyebrow>
        <Text style={ui.heading}>Shared expectations.</Text>
        <Text style={ui.subheading}>
          A household checklist to review together. It is not a legal contract.
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.replace("/household")}
        style={styles.back}
      >
        <Text style={styles.backText}>← Household dashboard</Text>
      </Pressable>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      {notice ? (
        <Text accessibilityRole="status" style={styles.notice}>
          {notice}
        </Text>
      ) : null}
      {loading ? <Skeleton shape="form" label="Loading agreement" /> : null}
      {!loading && !households.length ? (
        <View style={styles.card}>
          <Text style={styles.title}>Create a household first</Text>
          <Text style={ui.muted}>Agreement details are shared with household members.</Text>
          <Pressable onPress={() => router.replace("/household")} style={styles.button}>
            <Text style={styles.buttonText}>Set up household</Text>
          </Pressable>
        </View>
      ) : null}
      {!loading && household ? (
        <>
          {households.length > 1 ? (
            <View style={styles.card}>
              <Text style={styles.label}>HOUSEHOLD</Text>
              <View style={styles.pills}>
                {households.map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() => setHouseholdId(item.id)}
                    style={[styles.pill, item.id === householdId && styles.pillActive]}
                  >
                    <Text
                      style={[styles.pillText, item.id === householdId && styles.pillTextActive]}
                    >
                      {item.name}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : (
            <View style={styles.homeBadge}>
              <Text style={styles.homeName}>{household.name}</Text>
              <Text style={ui.muted}>{household.members.length} active members</Text>
            </View>
          )}

          <View style={styles.card}>
            <Text style={styles.title}>Shared household details</Text>
            <Text style={styles.label}>MONTHLY RENT · RUPEES</Text>
            <TextInput
              accessibilityLabel="Monthly rent"
              value={monthlyRent}
              onChangeText={setMonthlyRent}
              editable={editable}
              keyboardType="number-pad"
              placeholder="Not set"
              placeholderTextColor={palette.muted}
              style={styles.input}
            />
            <Text style={styles.label}>MOVE-IN DATE · YYYY-MM-DD</Text>
            <TextInput
              accessibilityLabel="Move-in date"
              value={moveInDate}
              onChangeText={setMoveInDate}
              editable={editable}
              placeholder="Not set"
              placeholderTextColor={palette.muted}
              style={styles.input}
            />
            <Text style={styles.label}>MOVE-OUT DATE · YYYY-MM-DD</Text>
            <TextInput
              accessibilityLabel="Move-out date"
              value={moveOutDate}
              onChangeText={setMoveOutDate}
              editable={editable}
              placeholder="Not set"
              placeholderTextColor={palette.muted}
              style={styles.input}
            />
            <Text style={styles.label}>QUIET HOURS</Text>
            <TextInput
              accessibilityLabel="Quiet hours"
              value={quietHours}
              onChangeText={setQuietHours}
              editable={editable}
              maxLength={200}
              placeholder="e.g. 10 pm – 7 am"
              placeholderTextColor={palette.muted}
              style={styles.input}
            />
            <Text style={styles.label}>CLEANING RESPONSIBILITIES</Text>
            <TextInput
              accessibilityLabel="Cleaning responsibilities"
              value={cleaningPlan}
              onChangeText={setCleaningPlan}
              editable={editable}
              maxLength={2000}
              multiline
              placeholder="Agree on shared-space routines…"
              placeholderTextColor={palette.muted}
              style={[styles.input, styles.multiline]}
            />
            <Text style={styles.label}>GUEST POLICIES</Text>
            <TextInput
              accessibilityLabel="Guest policies"
              value={guestPolicy}
              onChangeText={setGuestPolicy}
              editable={editable}
              maxLength={2000}
              multiline
              placeholder="Discuss notice and overnight guests…"
              placeholderTextColor={palette.muted}
              style={[styles.input, styles.multiline]}
            />
            <Text style={styles.label}>SHARED EXPENSE NOTES</Text>
            <TextInput
              accessibilityLabel="Shared expense notes"
              value={sharedExpenseNotes}
              onChangeText={setSharedExpenseNotes}
              editable={editable}
              maxLength={2000}
              multiline
              placeholder="How will utilities and supplies be handled?"
              placeholderTextColor={palette.muted}
              style={[styles.input, styles.multiline]}
            />
            {editable ? (
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => void save()}
                style={[styles.button, busy && styles.disabled]}
              >
                <Text style={styles.buttonText}>{busy ? "Saving…" : "Save agreement"}</Text>
              </Pressable>
            ) : (
              <Text style={ui.muted}>Only the household creator can edit these details.</Text>
            )}
          </View>

          <View style={styles.card}>
            <View style={styles.ackHeader}>
              <Text style={styles.title}>Member acknowledgements</Text>
              <Text style={styles.count}>
                {acknowledgedIds.size}/{household.members.length}
              </Text>
            </View>
            {household.members.map((member) => {
              const item = agreement?.acknowledgements.find((ack) => ack.userId === member.id);
              return (
                <View key={member.id} style={styles.memberRow}>
                  <Text style={item ? styles.checked : styles.unchecked}>{item ? "✓" : "○"}</Text>
                  <Text style={styles.memberName}>{member.displayName}</Text>
                  <Text style={styles.ackText}>
                    {item
                      ? new Date(item.acknowledgedAt).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                        })
                      : "Pending"}
                  </Text>
                </View>
              );
            })}
            {agreement ? (
              <Pressable
                accessibilityRole="button"
                disabled={busy || acknowledgedIds.has(userId)}
                onPress={() => void acknowledge()}
                style={[styles.button, (busy || acknowledgedIds.has(userId)) && styles.disabled]}
              >
                <Text style={styles.buttonText}>
                  {acknowledgedIds.has(userId)
                    ? "You acknowledged this version"
                    : busy
                      ? "Saving…"
                      : "Acknowledge this version"}
                </Text>
              </Pressable>
            ) : (
              <Text style={ui.muted}>
                Save the household details before members can acknowledge them.
              </Text>
            )}
            <Text style={styles.disclaimer}>
              Acknowledgement records that someone reviewed the notes. It is not a signature or a
              legally binding agreement.
            </Text>
          </View>
        </>
      ) : null}
    </AppFrame>
  );
}

const styles = StyleSheet.create({
  heading: { gap: 5 },
  back: { alignSelf: "flex-start" },
  backText: { color: palette.blueLight, fontSize: 11, fontWeight: "800" },
  error: { color: palette.danger, fontSize: 11 },
  notice: { color: palette.success, fontSize: 10, lineHeight: 15 },
  card: {
    gap: 10,
    padding: 15,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 20,
    backgroundColor: palette.card,
  },
  title: { color: palette.white, fontSize: 14, fontWeight: "900" },
  label: {
    marginTop: 3,
    color: palette.blueLight,
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 0.7,
  },
  input: {
    minHeight: 42,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 11,
    backgroundColor: "#101011",
    color: palette.white,
    fontSize: 12,
  },
  multiline: { minHeight: 80, textAlignVertical: "top" },
  disabled: { opacity: 0.75 },
  homeBadge: {
    gap: 4,
    padding: 13,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 15,
    backgroundColor: palette.card,
  },
  homeName: { color: palette.white, fontSize: 13, fontWeight: "900" },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 11,
  },
  pillActive: { borderColor: palette.blueLight, backgroundColor: "rgba(48,79,254,0.2)" },
  pillText: { color: palette.muted, fontSize: 9, fontWeight: "700" },
  pillTextActive: { color: palette.white },
  button: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: palette.blue,
  },
  buttonText: { color: palette.white, fontSize: 11, fontWeight: "900" },
  ackHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  count: { color: palette.yellow, fontSize: 11, fontWeight: "900" },
  memberRow: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    borderBottomWidth: 1,
    borderBottomColor: palette.line,
  },
  checked: { color: palette.success, fontSize: 16 },
  unchecked: { color: palette.muted, fontSize: 16 },
  memberName: { flex: 1, color: palette.white, fontSize: 10, fontWeight: "700" },
  ackText: { color: palette.muted, fontSize: 9 },
  disclaimer: { color: palette.muted, fontSize: 9, lineHeight: 14 },
});
