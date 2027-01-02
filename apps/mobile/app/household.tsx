import { Skeleton } from "../components/skeleton";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { AppFrame, Eyebrow, SectionTitle, palette, ui } from "../components/app-ui";
import MomentsConnections from "../components/moments-connections";
import { getSignedInUser, mobileApiRequest } from "../lib/auth";

type Member = { id: string; displayName: string };
type Household = { id: string; name: string; creatorId: string; members: Member[] };
type Expense = {
  id: string;
  title: string;
  category: string;
  amount: number;
  incurredAt: string;
  enteredById: string;
  paidBy: Member;
};
type Balance = { userId: string; displayName: string; paid: number; share: number; net: number };
type Chore = {
  id: string;
  title: string;
  dueAt: string | null;
  completedAt: string | null;
  createdById: string;
  assignedTo: Member | null;
};
type Repayment = {
  id: string;
  fromUserId: string;
  toUserId: string;
  fromName: string;
  toName: string;
  amount: number;
  createdAt: string;
  confirmedAt: string | null;
};
type ExpenseData = {
  expenses: Expense[];
  total: number;
  balances: Balance[];
  repayments?: Repayment[];
};

const categories = ["RENT", "UTILITIES", "GROCERIES", "HOUSEHOLD", "OTHER"];
const formatMoney = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;

export default function Household() {
  const router = useRouter();
  const [view, setView] = useState<"expenses" | "chores">("expenses");
  const [households, setHouseholds] = useState<Household[]>([]);
  const [householdId, setHouseholdId] = useState("");
  const [userId, setUserId] = useState("");
  const [expenseData, setExpenseData] = useState<ExpenseData>({
    expenses: [],
    total: 0,
    balances: [],
  });
  const [chores, setChores] = useState<Chore[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [expenseTitle, setExpenseTitle] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [repaymentTo, setRepaymentTo] = useState("");
  const [repaymentAmount, setRepaymentAmount] = useState("");
  const [category, setCategory] = useState("OTHER");
  const [choreTitle, setChoreTitle] = useState("");
  const [assignedToId, setAssignedToId] = useState("");
  const [dueAt, setDueAt] = useState("");

  const household = households.find((item) => item.id === householdId) ?? null;
  const myBalance = expenseData.balances.find((item) => item.userId === userId)?.net ?? 0;
  const creditors = expenseData.balances.filter((item) => item.net > 0 && item.userId !== userId);
  const effectiveRecipient = creditors.some((item) => item.userId === repaymentTo)
    ? repaymentTo
    : (creditors[0]?.userId ?? "");
  const effectiveAssigneeId = household?.members.some((member) => member.id === assignedToId)
    ? assignedToId
    : household?.members.some((member) => member.id === userId)
      ? userId
      : (household?.members[0]?.id ?? "");
  const pending = useMemo(
    () => expenseData.balances.reduce((sum, member) => sum + Math.max(0, -member.net), 0),
    [expenseData.balances],
  );
  const completedCount = chores.filter((item) => item.completedAt).length;

  const refreshHouseholds = useCallback(async () => {
    const [result, user] = await Promise.all([
      mobileApiRequest<{ households: Household[] }>("/households/me"),
      getSignedInUser(),
    ]);
    setHouseholds(result.households);
    setUserId(user?.id ?? "");
    setHouseholdId((current) =>
      result.households.some((item) => item.id === current)
        ? current
        : (result.households[0]?.id ?? ""),
    );
  }, []);

  const refreshData = useCallback(async (id: string) => {
    const [expenses, tasks] = await Promise.all([
      mobileApiRequest<ExpenseData>(`/households/${encodeURIComponent(id)}/expenses`),
      mobileApiRequest<{ chores: Chore[] }>(`/households/${encodeURIComponent(id)}/chores`),
    ]);
    setExpenseData(expenses);
    setChores(tasks.chores);
  }, []);

  useEffect(() => {
    refreshHouseholds()
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : "Could not load your household."),
      )
      .finally(() => setLoading(false));
  }, [refreshHouseholds]);

  useEffect(() => {
    if (!householdId) {
      setExpenseData({ expenses: [], total: 0, balances: [] });
      setChores([]);
      return;
    }
    setLoading(true);
    setError("");
    refreshData(householdId)
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : "Could not load household activity."),
      )
      .finally(() => setLoading(false));
  }, [householdId, refreshData]);

  async function mutate(run: () => Promise<unknown>, success: string): Promise<boolean> {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await run();
      setNotice(success);
      if (householdId) await refreshData(householdId);
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The request could not be completed.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function addExpense() {
    if (!household || !expenseTitle.trim() || !expenseAmount) return;
    void mutate(
      () =>
        mobileApiRequest(`/households/${encodeURIComponent(household.id)}/expenses`, {
          method: "POST",
          body: JSON.stringify({
            title: expenseTitle.trim(),
            amount: Number(expenseAmount),
            category,
            paidById: userId,
          }),
        }),
      "Expense saved for the household.",
    ).then((saved) => {
      if (saved) {
        setExpenseTitle("");
        setExpenseAmount("");
      }
    });
  }

  function addChore() {
    if (!household || !choreTitle.trim()) return;
    void mutate(
      () =>
        mobileApiRequest(`/households/${encodeURIComponent(household.id)}/chores`, {
          method: "POST",
          body: JSON.stringify({
            title: choreTitle.trim(),
            assignedToId: effectiveAssigneeId || undefined,
            dueAt: dueAt.trim() || undefined,
          }),
        }),
      "Task added to your household.",
    ).then((saved) => {
      if (saved) {
        setChoreTitle("");
        setDueAt("");
      }
    });
  }

  return (
    <AppFrame active="Household">
      <View style={styles.heading}>
        <Eyebrow>YOUR SHARED HOME</Eyebrow>
        <Text style={ui.heading}>A home that{"\n"}runs smoothly.</Text>
        <Text style={ui.subheading}>Keep shared costs and weekly tasks in sync.</Text>
      </View>
      <MomentsConnections
        onHouseholdsChanged={() => {
          void refreshHouseholds().catch(() => setError("Could not refresh household members."));
        }}
      />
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

      {households.length > 1 ? (
        <View style={styles.houseSelector}>
          <Text style={styles.label}>CHOOSE HOUSEHOLD</Text>
          <View style={styles.houseChips}>
            {households.map((item) => (
              <Pressable
                key={item.id}
                onPress={() => setHouseholdId(item.id)}
                style={[styles.chip, householdId === item.id && styles.chipActive]}
              >
                <Text style={[styles.chipText, householdId === item.id && styles.chipTextActive]}>
                  {item.name}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      {!households.length && !loading ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>Create a household above</Text>
          <Text style={ui.muted}>
            Once you have a household, expenses, chores, and agreements can be shared with its
            members.
          </Text>
        </View>
      ) : null}
      {loading ? <Skeleton shape="dashboard" label="Loading household" /> : null}

      {!loading && household ? (
        <>
          <View style={styles.switcher}>
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: view === "expenses" }}
              onPress={() => setView("expenses")}
              style={[styles.switchTab, view === "expenses" && styles.switchActive]}
            >
              <Text style={[styles.switchText, view === "expenses" && styles.switchTextActive]}>
                Splitmate · expenses
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: view === "chores" }}
              onPress={() => setView("chores")}
              style={[styles.switchTab, view === "chores" && styles.switchActive]}
            >
              <Text style={[styles.switchText, view === "chores" && styles.switchTextActive]}>
                ChoreMate · tasks
              </Text>
            </Pressable>
          </View>

          {view === "expenses" ? (
            <>
              <View style={styles.balanceCard}>
                <View style={styles.balanceOrb} />
                <Text style={styles.balanceEyebrow}>RECORDED HOUSEHOLD EXPENSES</Text>
                <Text style={styles.total}>{formatMoney(expenseData.total)}</Text>
                <Text style={styles.period}>
                  {expenseData.expenses.length} saved records · no payments collected
                </Text>
                <View style={styles.balanceStats}>
                  <View style={styles.balanceStat}>
                    <Text style={styles.statLabel}>YOUR CONTRIBUTION</Text>
                    <Text style={styles.statValue}>
                      {formatMoney(
                        expenseData.balances.find((item) => item.userId === userId)?.paid ?? 0,
                      )}
                    </Text>
                  </View>
                  <View style={styles.statRule} />
                  <View style={styles.balanceStat}>
                    <Text style={styles.statLabel}>AMOUNT OWED</Text>
                    <Text style={[styles.statValue, styles.yellow]}>{formatMoney(pending)}</Text>
                  </View>
                </View>
              </View>
              <View style={styles.formCard}>
                <Text style={styles.formTitle}>Add a shared expense</Text>
                <TextInput
                  accessibilityLabel="Expense name"
                  value={expenseTitle}
                  onChangeText={setExpenseTitle}
                  maxLength={100}
                  placeholder="Rent, electricity, groceries…"
                  placeholderTextColor={palette.muted}
                  style={styles.input}
                />
                <TextInput
                  accessibilityLabel="Amount in rupees"
                  value={expenseAmount}
                  onChangeText={setExpenseAmount}
                  keyboardType="number-pad"
                  placeholder="Amount in ₹"
                  placeholderTextColor={palette.muted}
                  style={styles.input}
                />
                <Text style={styles.label}>CATEGORY</Text>
                <View style={styles.choiceRow}>
                  {categories.map((item) => (
                    <Pressable
                      key={item}
                      onPress={() => setCategory(item)}
                      style={[styles.chip, category === item && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, category === item && styles.chipTextActive]}>
                        {item.charAt(0) + item.slice(1).toLowerCase()}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy || !expenseTitle.trim() || !expenseAmount}
                  onPress={addExpense}
                  style={[
                    styles.primary,
                    (busy || !expenseTitle.trim() || !expenseAmount) && styles.disabled,
                  ]}
                >
                  <Text style={styles.primaryText}>{busy ? "Saving…" : "＋ Save expense"}</Text>
                </Pressable>
              </View>
              <SectionTitle
                title="Shared expenses"
                action={`${expenseData.expenses.length} saved`}
              />
              {!loading && !expenseData.expenses.length ? (
                <View style={styles.empty}>
                  <Text style={ui.muted}>No expenses yet. Add your first shared cost above.</Text>
                </View>
              ) : null}
              <View style={styles.listCard}>
                {expenseData.expenses.map((expense, index) => (
                  <View
                    key={expense.id}
                    style={[
                      styles.expenseRow,
                      index < expenseData.expenses.length - 1 && styles.rowBorder,
                    ]}
                  >
                    <View
                      style={[
                        styles.expenseIcon,
                        {
                          backgroundColor:
                            expense.category === "RENT"
                              ? palette.blue
                              : expense.category === "UTILITIES"
                                ? "#6551D9"
                                : expense.category === "GROCERIES"
                                  ? "#AD6A31"
                                  : "#277EAA",
                        },
                      ]}
                    >
                      <Text style={styles.expenseSymbol}>
                        {expense.category === "RENT"
                          ? "⌂"
                          : expense.category === "UTILITIES"
                            ? "ϟ"
                            : "◉"}
                      </Text>
                    </View>
                    <View style={styles.expenseInfo}>
                      <Text style={styles.expenseName}>{expense.title}</Text>
                      <Text style={styles.expenseCategory}>
                        {expense.category} · {expense.paidBy.displayName} ·{" "}
                        {new Date(expense.incurredAt).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                        })}
                      </Text>
                    </View>
                    <Text style={styles.expenseAmount}>{formatMoney(expense.amount)}</Text>
                  </View>
                ))}
              </View>
              <SectionTitle title="Member balances" />
              <View style={styles.listCard}>
                {expenseData.balances.map((member, index) => (
                  <View
                    key={member.userId}
                    style={[
                      styles.memberBalance,
                      index < expenseData.balances.length - 1 && styles.rowBorder,
                    ]}
                  >
                    <View style={styles.memberAvatar}>
                      <Text style={styles.memberInitial}>
                        {member.displayName.trim().charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.memberName}>{member.displayName}</Text>
                      <Text style={styles.balanceDetails}>
                        Paid {formatMoney(member.paid)} · Share {formatMoney(member.share)}
                      </Text>
                    </View>
                    <Text style={member.net >= 0 ? styles.paid : styles.owes}>
                      {member.net >= 0
                        ? `Owed ${formatMoney(member.net)}`
                        : `Owes ${formatMoney(-member.net)}`}
                    </Text>
                  </View>
                ))}
              </View>
              <Text style={styles.disclaimer}>
                Each expense is split equally across current members. Confirmed repayments adjust
                balances; flattik does not transfer money.
              </Text>
              <SectionTitle title="Repayments" />
              <Text style={styles.disclaimer}>
                Record a repayment made outside flattik. The recipient confirms it to update
                balances.
              </Text>
              {myBalance < 0 && creditors.length > 0 ? (
                <View style={styles.formCard}>
                  <Text style={styles.label}>RECIPIENT</Text>
                  <View style={styles.choiceRow}>
                    {creditors.map((member) => (
                      <Pressable
                        key={member.userId}
                        accessibilityRole="button"
                        accessibilityState={{ selected: effectiveRecipient === member.userId }}
                        onPress={() => setRepaymentTo(member.userId)}
                        style={[
                          styles.chip,
                          effectiveRecipient === member.userId && styles.chipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            effectiveRecipient === member.userId && styles.chipTextActive,
                          ]}
                        >
                          {member.displayName}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <Text style={styles.disclaimer}>
                    Maximum{" "}
                    {formatMoney(
                      Math.min(
                        -myBalance,
                        creditors.find((item) => item.userId === effectiveRecipient)?.net ?? 0,
                      ),
                    )}
                  </Text>
                  <TextInput
                    accessibilityLabel="Repayment amount in rupees"
                    value={repaymentAmount}
                    onChangeText={setRepaymentAmount}
                    keyboardType="number-pad"
                    placeholder="Amount in ₹"
                    placeholderTextColor={palette.muted}
                    style={styles.input}
                  />
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy || !repaymentAmount}
                    onPress={() =>
                      void mutate(
                        () =>
                          mobileApiRequest(
                            `/households/${encodeURIComponent(household.id)}/repayments`,
                            {
                              method: "POST",
                              body: JSON.stringify({
                                toUserId: effectiveRecipient,
                                amount: Number(repaymentAmount),
                              }),
                            },
                          ),
                        "Repayment sent for confirmation.",
                      ).then((saved) => {
                        if (saved) setRepaymentAmount("");
                      })
                    }
                    style={[styles.primary, (busy || !repaymentAmount) && styles.disabled]}
                  >
                    <Text style={styles.primaryText}>Record repayment</Text>
                  </Pressable>
                </View>
              ) : null}
              {!expenseData.repayments?.length ? (
                <View style={styles.empty}>
                  <Text style={ui.muted}>No repayments recorded yet.</Text>
                </View>
              ) : null}
              <View style={styles.listCard}>
                {expenseData.repayments?.map((item, index) => (
                  <View
                    key={item.id}
                    style={[
                      styles.expenseRow,
                      index < (expenseData.repayments?.length ?? 0) - 1 && styles.rowBorder,
                    ]}
                  >
                    <View style={styles.expenseInfo}>
                      <Text style={styles.expenseName}>
                        {item.fromName} → {item.toName}
                      </Text>
                      <Text style={styles.expenseCategory}>
                        {item.confirmedAt ? "Confirmed" : "Awaiting confirmation"} ·{" "}
                        {new Date(item.confirmedAt ?? item.createdAt).toLocaleDateString("en-IN")}
                      </Text>
                      {!item.confirmedAt &&
                      (item.toUserId === userId || item.fromUserId === userId) ? (
                        <Pressable
                          accessibilityRole="button"
                          disabled={busy}
                          onPress={() =>
                            void mutate(
                              () =>
                                mobileApiRequest(
                                  `/households/${encodeURIComponent(household.id)}/repayments/${encodeURIComponent(item.id)}`,
                                  { method: item.toUserId === userId ? "PATCH" : "DELETE" },
                                ),
                              item.toUserId === userId
                                ? "Repayment confirmed."
                                : "Repayment cancelled.",
                            )
                          }
                        >
                          <Text style={styles.chipTextActive}>
                            {item.toUserId === userId ? "Confirm" : "Cancel"}
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                    <Text style={styles.expenseAmount}>{formatMoney(item.amount)}</Text>
                  </View>
                ))}
              </View>
            </>
          ) : (
            <>
              <View style={styles.choreSummary}>
                <View>
                  <Text style={styles.choreSummaryLabel}>HOUSEHOLD TASKS</Text>
                  <Text style={styles.choreSummaryTitle}>
                    {completedCount} of {chores.length} complete
                  </Text>
                </View>
                <Text style={styles.chorePercent}>
                  {chores.length ? Math.round((completedCount / chores.length) * 100) : 0}%
                </Text>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${chores.length ? (completedCount / chores.length) * 100 : 0}%` },
                    ]}
                  />
                </View>
              </View>
              <View style={styles.formCard}>
                <Text style={styles.formTitle}>Add a household task</Text>
                <TextInput
                  accessibilityLabel="Task name"
                  value={choreTitle}
                  onChangeText={setChoreTitle}
                  maxLength={100}
                  placeholder="Clean the kitchen…"
                  placeholderTextColor={palette.muted}
                  style={styles.input}
                />
                <Text style={styles.label}>ASSIGN TO</Text>
                <View style={styles.choiceRow}>
                  {household.members.map((member) => (
                    <Pressable
                      key={member.id}
                      onPress={() => setAssignedToId(member.id)}
                      style={[styles.chip, effectiveAssigneeId === member.id && styles.chipActive]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          effectiveAssigneeId === member.id && styles.chipTextActive,
                        ]}
                      >
                        {member.displayName}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  accessibilityLabel="Due date"
                  value={dueAt}
                  onChangeText={setDueAt}
                  placeholder="Due date · YYYY-MM-DD (optional)"
                  placeholderTextColor={palette.muted}
                  style={styles.input}
                />
                <Pressable
                  accessibilityRole="button"
                  disabled={busy || !choreTitle.trim()}
                  onPress={addChore}
                  style={[styles.primary, (busy || !choreTitle.trim()) && styles.disabled]}
                >
                  <Text style={styles.primaryText}>{busy ? "Saving…" : "＋ Add task"}</Text>
                </Pressable>
              </View>
              <SectionTitle title="Household schedule" action={`${chores.length} tasks`} />
              {!loading && !chores.length ? (
                <View style={styles.empty}>
                  <Text style={ui.muted}>No chores yet. Add one to start a shared schedule.</Text>
                </View>
              ) : null}
              <View style={styles.listCard}>
                {chores.map((chore, index) => (
                  <Pressable
                    key={chore.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: Boolean(chore.completedAt) }}
                    onPress={() =>
                      void mutate(
                        () =>
                          mobileApiRequest(
                            `/households/${encodeURIComponent(household.id)}/chores/${encodeURIComponent(chore.id)}`,
                            {
                              method: "PATCH",
                              body: JSON.stringify({ completed: !chore.completedAt }),
                            },
                          ),
                        chore.completedAt ? "Task reopened." : "Task completed.",
                      )
                    }
                    style={[styles.choreRow, index < chores.length - 1 && styles.rowBorder]}
                  >
                    <View style={[styles.checkbox, chore.completedAt && styles.checkboxDone]}>
                      <Text style={styles.check}>{chore.completedAt ? "✓" : ""}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.choreName, chore.completedAt && styles.choreComplete]}>
                        {chore.title}
                      </Text>
                      <Text style={styles.expenseCategory}>
                        {chore.assignedTo
                          ? `ASSIGNED TO ${chore.assignedTo.displayName.toUpperCase()}`
                          : "UNASSIGNED"}
                        {chore.dueAt
                          ? ` · DUE ${new Date(chore.dueAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`
                          : ""}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.disclaimer}>
                Tap a task to mark it done or reopen it. Household members share the same schedule.
              </Text>
            </>
          )}

          <Pressable
            accessibilityRole="button"
            onPress={() =>
              router.push(`/agreement?householdId=${encodeURIComponent(household.id)}`)
            }
            style={styles.agreementLink}
          >
            <Text style={styles.agreementTitle}>Roommate agreement</Text>
            <Text style={styles.agreementCopy}>
              Save shared expectations and record member acknowledgements →
            </Text>
          </Pressable>
        </>
      ) : null}
    </AppFrame>
  );
}

const styles = StyleSheet.create({
  heading: { gap: 5 },
  error: { color: palette.danger, fontSize: 11, lineHeight: 16 },
  notice: { color: palette.success, fontSize: 11 },
  switcher: {
    flexDirection: "row",
    gap: 5,
    padding: 5,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 17,
    backgroundColor: palette.card,
  },
  switchTab: {
    flex: 1,
    minHeight: 43,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
    borderRadius: 12,
  },
  switchActive: { backgroundColor: palette.blue },
  switchText: { color: palette.muted, fontSize: 10, fontWeight: "700" },
  switchTextActive: { color: palette.white },
  houseSelector: { gap: 8 },
  label: { color: palette.muted, fontSize: 8, fontWeight: "900", letterSpacing: 0.8 },
  houseChips: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  chip: {
    minHeight: 34,
    justifyContent: "center",
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 12,
    backgroundColor: palette.card,
  },
  chipActive: { borderColor: palette.blueLight, backgroundColor: "rgba(48,79,254,0.22)" },
  chipText: { color: palette.muted, fontSize: 9, fontWeight: "800" },
  chipTextActive: { color: palette.white },
  balanceCard: {
    position: "relative",
    overflow: "hidden",
    padding: 20,
    borderRadius: 23,
    backgroundColor: palette.blue,
  },
  balanceOrb: {
    position: "absolute",
    top: -68,
    right: -40,
    width: 185,
    height: 185,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.17)",
    borderRadius: 93,
    backgroundColor: "rgba(82,109,255,0.55)",
  },
  balanceEyebrow: { color: "#E4E7FF", fontSize: 9, fontWeight: "900", letterSpacing: 1.3 },
  total: {
    marginTop: 8,
    color: palette.white,
    fontSize: 39,
    fontWeight: "900",
    letterSpacing: -1.5,
  },
  period: { marginTop: 2, color: "#E4E7FF", fontSize: 10 },
  balanceStats: {
    flexDirection: "row",
    alignItems: "center",
    gap: 17,
    marginTop: 21,
    paddingTop: 15,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.24)",
  },
  balanceStat: { flex: 1, gap: 6 },
  statLabel: { color: "#E4E7FF", fontSize: 8, fontWeight: "900", letterSpacing: 0.7 },
  statValue: { color: palette.white, fontSize: 16, fontWeight: "900" },
  statRule: { width: 1, height: 36, backgroundColor: "rgba(255,255,255,0.25)" },
  yellow: { color: palette.yellow },
  formCard: {
    gap: 10,
    padding: 15,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 19,
    backgroundColor: palette.card,
  },
  formTitle: { color: palette.white, fontSize: 14, fontWeight: "900" },
  input: {
    minHeight: 42,
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 11,
    color: palette.white,
    fontSize: 12,
    backgroundColor: "#101011",
  },
  choiceRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  primary: {
    minHeight: 45,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: palette.blue,
  },
  primaryText: { color: palette.white, fontSize: 12, fontWeight: "900" },
  disabled: { opacity: 0.55 },
  listCard: {
    overflow: "hidden",
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 20,
    backgroundColor: palette.card,
  },
  expenseRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: palette.line },
  expenseIcon: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 13,
  },
  expenseSymbol: { color: palette.white, fontSize: 16, fontWeight: "900" },
  expenseInfo: { flex: 1, gap: 3 },
  expenseName: { color: palette.white, fontSize: 11, fontWeight: "800" },
  expenseCategory: { color: palette.muted, fontSize: 8, fontWeight: "800", letterSpacing: 0.45 },
  expenseAmount: { color: palette.white, fontSize: 12, fontWeight: "900" },
  memberBalance: {
    minHeight: 62,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
  },
  memberAvatar: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 17,
    backgroundColor: "#252525",
  },
  memberInitial: { color: palette.white, fontSize: 12, fontWeight: "900" },
  memberName: { color: palette.white, fontSize: 10, fontWeight: "800" },
  balanceDetails: { marginTop: 3, color: palette.muted, fontSize: 8 },
  paid: { color: palette.success, fontSize: 9, fontWeight: "800" },
  owes: { color: palette.yellow, fontSize: 9, fontWeight: "800" },
  disclaimer: { color: palette.muted, fontSize: 9, lineHeight: 14, textAlign: "center" },
  choreSummary: {
    position: "relative",
    gap: 6,
    padding: 17,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 20,
    backgroundColor: palette.card,
  },
  choreSummaryLabel: { color: palette.blueLight, fontSize: 9, fontWeight: "900", letterSpacing: 1 },
  choreSummaryTitle: { marginTop: 5, color: palette.white, fontSize: 16, fontWeight: "800" },
  chorePercent: {
    position: "absolute",
    top: 17,
    right: 18,
    color: palette.yellow,
    fontSize: 24,
    fontWeight: "900",
  },
  progressTrack: {
    height: 7,
    marginTop: 5,
    overflow: "hidden",
    borderRadius: 4,
    backgroundColor: "#303033",
  },
  progressFill: { height: 7, borderRadius: 4, backgroundColor: palette.blueLight },
  choreRow: {
    minHeight: 65,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingHorizontal: 12,
  },
  checkbox: {
    width: 22,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#63636B",
    borderRadius: 8,
  },
  checkboxDone: { borderColor: palette.blue, backgroundColor: palette.blue },
  check: { color: palette.white, fontSize: 12, fontWeight: "900" },
  choreName: { color: palette.white, fontSize: 11, fontWeight: "800" },
  choreComplete: { color: palette.muted, textDecorationLine: "line-through" },
  agreementLink: {
    gap: 5,
    padding: 15,
    borderWidth: 1,
    borderColor: "rgba(82,109,255,0.3)",
    borderRadius: 18,
    backgroundColor: "#171A2B",
  },
  agreementTitle: { color: palette.white, fontSize: 13, fontWeight: "900" },
  agreementCopy: { color: palette.blueLight, fontSize: 10, lineHeight: 15 },
  empty: {
    gap: 6,
    padding: 15,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 17,
    backgroundColor: palette.card,
  },
  emptyTitle: { color: palette.white, fontSize: 12, fontWeight: "800" },
});
