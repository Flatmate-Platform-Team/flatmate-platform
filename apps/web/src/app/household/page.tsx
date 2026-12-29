"use client";

import { Skeleton } from "@/components/skeleton";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ProductNav } from "../../components/product-nav";

function apiUrl() {
  return (
    process.env.NEXT_PUBLIC_API_URL ??
    `${window.location.protocol}//${window.location.hostname}:4000`
  );
}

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
const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

async function readJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiUrl()}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const payload = await response.json().catch(() => null);
  if (response.status === 401)
    throw Object.assign(new Error("Please sign in to continue."), { status: 401 });
  if (!response.ok)
    throw new Error(
      typeof payload?.message === "string"
        ? payload.message
        : "The request could not be completed.",
    );
  return payload as T;
}

export default function HouseholdPage() {
  const router = useRouter();
  const [userId, setUserId] = useState("");
  const [households, setHouseholds] = useState<Household[]>([]);
  const [householdId, setHouseholdId] = useState("");
  const [expenseData, setExpenseData] = useState<ExpenseData>({
    expenses: [],
    total: 0,
    balances: [],
  });
  const [chores, setChores] = useState<Chore[]>([]);
  const [tab, setTab] = useState<"expenses" | "chores">("expenses");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [friends, setFriends] = useState<Member[]>([]);
  const [invites, setInvites] = useState<
    { householdId: string; name: string; invitedBy: Member }[]
  >([]);
  const [sent, setSent] = useState<string[]>([]);
  const [householdName, setHouseholdName] = useState("");
  const [expenseTitle, setExpenseTitle] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const [category, setCategory] = useState("OTHER");
  const [paidById, setPaidById] = useState("");
  const [repaymentTo, setRepaymentTo] = useState("");
  const [repaymentAmount, setRepaymentAmount] = useState("");
  const [choreTitle, setChoreTitle] = useState("");
  const [assignedToId, setAssignedToId] = useState("");
  const [dueDate, setDueDate] = useState("");

  const selected = households.find((home) => home.id === householdId) ?? null;
  const myBalance = expenseData.balances.find((item) => item.userId === userId)?.net ?? 0;
  const creditors = expenseData.balances.filter((item) => item.net > 0 && item.userId !== userId);
  const effectiveRecipient = creditors.some((item) => item.userId === repaymentTo)
    ? repaymentTo
    : (creditors[0]?.userId ?? "");

  const loadHouseholds = useCallback(async () => {
    const [user, result, connections, invitations] = await Promise.all([
      readJson<{ user: { id: string; displayName: string } }>("/auth/me"),
      readJson<{ households: Household[] }>("/households/me"),
      readJson<{ friends: Member[] }>("/friends"),
      readJson<{ invitations: typeof invites }>("/households/invitations"),
    ]);
    setFriends(connections.friends);
    setInvites(invitations.invitations);
    setUserId(user.user.id);
    setHouseholds(result.households);
    setHouseholdId((current) =>
      result.households.some((home) => home.id === current)
        ? current
        : (result.households[0]?.id ?? ""),
    );
  }, []);

  const loadHouseholdData = useCallback(async (id: string) => {
    const [expenseResult, choreResult] = await Promise.all([
      readJson<ExpenseData>(`/households/${encodeURIComponent(id)}/expenses`),
      readJson<{ chores: Chore[] }>(`/households/${encodeURIComponent(id)}/chores`),
    ]);
    setExpenseData(expenseResult);
    setChores(choreResult.chores);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    loadHouseholds()
      .catch((reason: unknown) => {
        if (active && (reason as { status?: number })?.status === 401) router.replace("/login");
        else if (active)
          setError(reason instanceof Error ? reason.message : "Could not load your households.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadHouseholds, router]);

  useEffect(() => {
    if (!householdId) {
      setExpenseData({ expenses: [], total: 0, balances: [] });
      setChores([]);
      return;
    }
    let active = true;
    setLoading(true);
    setError("");
    setExpenseData({ expenses: [], total: 0, balances: [] });
    setChores([]);
    loadHouseholdData(householdId)
      .catch((reason: unknown) => {
        if (active)
          setError(reason instanceof Error ? reason.message : "Could not load this household.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [householdId, loadHouseholdData]);

  const pendingTotal = useMemo(
    () => expenseData.balances.reduce((total, balance) => total + Math.max(0, -balance.net), 0),
    [expenseData.balances],
  );

  async function perform(run: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await run();
      setNotice(success);
      if (householdId) await loadHouseholdData(householdId);
      return true;
    } catch (reason) {
      if ((reason as { status?: number })?.status === 401) router.replace("/login");
      setError(reason instanceof Error ? reason.message : "The request could not be completed.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function createHousehold(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const created = await perform(async () => {
      await readJson("/households", {
        method: "POST",
        body: JSON.stringify({ name: householdName }),
      });
      await loadHouseholds();
    }, "Household created.");
    if (created) setHouseholdName("");
  }

  async function addExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const created = await perform(
      () =>
        readJson(`/households/${encodeURIComponent(selected.id)}/expenses`, {
          method: "POST",
          body: JSON.stringify({
            title: expenseTitle,
            amount: Number(expenseAmount),
            category,
            paidById: paidById || userId,
          }),
        }),
      "Expense saved for the household.",
    );
    if (created) {
      setExpenseTitle("");
      setExpenseAmount("");
    }
  }

  async function addChore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const created = await perform(
      () =>
        readJson(`/households/${encodeURIComponent(selected.id)}/chores`, {
          method: "POST",
          body: JSON.stringify({
            title: choreTitle,
            assignedToId: assignedToId || userId || undefined,
            dueAt: dueDate || undefined,
          }),
        }),
      "Task added to the household schedule.",
    );
    if (created) {
      setChoreTitle("");
      setDueDate("");
    }
  }

  return (
    <main className="product-page">
      <ProductNav active="Household" />
      <section className="feature-shell household-live">
        <div className="feature-heading">
          <p className="dashboard-kicker">YOUR SHARED HOME</p>
          <h1>A home that runs smoothly.</h1>
          <p>Shared expenses and weekly tasks saved for your household.</p>
        </div>
        {error ? (
          <p className="listing-state listing-error" role="alert">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p className="household-notice" role="status">
            {notice}
          </p>
        ) : null}
        {loading ? <Skeleton shape="dashboard" label="Loading household" /> : null}

        {invites.map((invite) => (
          <section className="feature-card" key={invite.householdId}>
            <h2>{invite.name}</h2>
            <p>{invite.invitedBy.displayName} invited you to share this household.</p>
            <button
              className="dashboard-primary"
              disabled={busy}
              onClick={() =>
                void perform(async () => {
                  await readJson(
                    "/households/" + encodeURIComponent(invite.householdId) + "/accept",
                    { method: "POST" },
                  );
                  await loadHouseholds();
                  setHouseholdId(invite.householdId);
                }, "Joined household.")
              }
            >
              Join household
            </button>
          </section>
        ))}
        {selected?.creatorId === userId && selected && (
          <details className="feature-card">
            <summary>Invite friends to {selected.name}</summary>
            <p>
              Only accepted friends can join.{" "}
              <a className="text-link" href="/notifications">
                Manage friends ↗
              </a>
            </p>
            {friends
              .filter((f) => !selected.members.some((m) => m.id === f.id))
              .map((f) => {
                const key = selected.id + ":" + f.id;
                return (
                  <button
                    key={key}
                    className="dashboard-primary"
                    disabled={busy || sent.includes(key)}
                    onClick={() =>
                      void perform(async () => {
                        await readJson(
                          "/households/" + encodeURIComponent(selected.id) + "/invitations",
                          { method: "POST", body: JSON.stringify({ userId: f.id }) },
                        );
                        setSent((prev) => [...prev, key]);
                      }, "Invitation sent.")
                    }
                  >
                    {sent.includes(key) ? "Invited" : "Invite"} {f.displayName}
                  </button>
                );
              })}
          </details>
        )}
        {!loading && !households.length ? (
          <section className="feature-card household-create">
            <h2>Create your household</h2>
            <p>
              Start a shared space for expenses, chores, and agreements. Invite accepted friends
              after creating your household.
            </p>
            <form onSubmit={createHousehold}>
              <label>
                Household name
                <input
                  value={householdName}
                  onChange={(event) => setHouseholdName(event.target.value)}
                  minLength={2}
                  maxLength={80}
                  required
                  placeholder="e.g. Indiranagar Flat"
                />
              </label>
              <button className="dashboard-primary" disabled={busy}>
                {busy ? "Creating…" : "＋ Create household"}
              </button>
            </form>
          </section>
        ) : null}

        {!loading && households.length > 0 ? (
          <>
            <div className="household-select-row">
              <label htmlFor="household-select">HOUSEHOLD</label>
              <select
                id="household-select"
                value={householdId}
                onChange={(event) => setHouseholdId(event.target.value)}
              >
                {households.map((home) => (
                  <option key={home.id} value={home.id}>
                    {home.name}
                  </option>
                ))}
              </select>
              <a
                href={
                  householdId
                    ? `/agreement?householdId=${encodeURIComponent(householdId)}`
                    : "/agreement"
                }
              >
                Roommate agreement ↗
              </a>
            </div>
            <div className="feature-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "expenses"}
                onClick={() => setTab("expenses")}
              >
                Splitmate · Expenses
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "chores"}
                onClick={() => setTab("chores")}
              >
                ChoreMate · Tasks
              </button>
            </div>

            {tab === "expenses" ? (
              <>
                <section className="household-live-summary">
                  <div>
                    <p className="dashboard-kicker">RECORDED HOUSEHOLD EXPENSES</p>
                    <strong>{money.format(expenseData.total)}</strong>
                    <span>{expenseData.expenses.length} saved records</span>
                  </div>
                  <div>
                    <small>PENDING BALANCE</small>
                    <b>{money.format(pendingTotal)}</b>
                  </div>
                </section>
                <section className="feature-card">
                  <h2>Add an expense</h2>
                  <form className="household-form" onSubmit={addExpense}>
                    <label>
                      Expense name
                      <input
                        value={expenseTitle}
                        onChange={(event) => setExpenseTitle(event.target.value)}
                        minLength={2}
                        maxLength={100}
                        required
                        placeholder="Rent, electricity, groceries…"
                      />
                    </label>
                    <label>
                      Amount in rupees
                      <input
                        type="number"
                        value={expenseAmount}
                        onChange={(event) => setExpenseAmount(event.target.value)}
                        min="1"
                        max="10000000"
                        step="1"
                        required
                        placeholder="0"
                      />
                    </label>
                    <label>
                      Category
                      <select
                        value={category}
                        onChange={(event) => setCategory(event.target.value)}
                      >
                        {categories.map((item) => (
                          <option key={item} value={item}>
                            {item.toLowerCase().replace(/^./, (letter) => letter.toUpperCase())}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Paid by
                      <select
                        value={paidById || userId}
                        onChange={(event) => setPaidById(event.target.value)}
                      >
                        {selected?.members.map((member) => (
                          <option key={member.id} value={member.id}>
                            {member.displayName}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button className="dashboard-primary" disabled={busy}>
                      {busy ? "Saving…" : "＋ Save expense"}
                    </button>
                  </form>
                </section>
                <section className="feature-card">
                  <div className="feature-section-title">
                    <h2>Shared expenses</h2>
                    <span>{expenseData.expenses.length} records</span>
                  </div>
                  {!loading && !expenseData.expenses.length ? (
                    <p className="household-empty">
                      No expenses yet. Add your first shared cost above.
                    </p>
                  ) : null}
                  <div className="expense-list">
                    {expenseData.expenses.map((expense) => (
                      <div className="expense-row" key={expense.id}>
                        <span className="expense-icon">
                          {expense.category === "RENT"
                            ? "⌂"
                            : expense.category === "UTILITIES"
                              ? "ϟ"
                              : expense.category === "GROCERIES"
                                ? "◉"
                                : "＋"}
                        </span>
                        <span>
                          <strong>{expense.title}</strong>
                          <small>
                            {expense.category} · Paid by {expense.paidBy.displayName} ·{" "}
                            {new Date(expense.incurredAt).toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "short",
                            })}
                          </small>
                        </span>
                        <b>{money.format(expense.amount)}</b>
                        {expense.enteredById === userId || selected?.creatorId === userId ? (
                          <button
                            className="household-remove"
                            type="button"
                            aria-label={`Remove ${expense.title}`}
                            disabled={busy}
                            onClick={() =>
                              void perform(
                                () =>
                                  readJson(
                                    `/households/${encodeURIComponent(selected!.id)}/expenses/${encodeURIComponent(expense.id)}`,
                                    { method: "DELETE" },
                                  ),
                                "Expense removed.",
                              )
                            }
                          >
                            ×
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </section>
                <section className="feature-card">
                  <h2>Member balances</h2>
                  <div className="household-balances">
                    {expenseData.balances.map((balance) => (
                      <article key={balance.userId}>
                        <span>{balance.displayName.trim().charAt(0).toUpperCase()}</span>
                        <strong>{balance.displayName}</strong>
                        <small>
                          Paid {money.format(balance.paid)} · Share {money.format(balance.share)}
                        </small>
                        <b className={balance.net >= 0 ? "balance-credit" : "balance-due"}>
                          {balance.net >= 0
                            ? `Owed ${money.format(balance.net)}`
                            : `Owes ${money.format(-balance.net)}`}
                        </b>
                      </article>
                    ))}
                  </div>
                  <p className="household-hint">
                    Costs are split equally across current household members. Balances track
                    contributions and confirmed repayments; no payments are collected.
                  </p>
                </section>
                <section className="feature-card">
                  <h2>Repayments</h2>
                  <p className="household-hint">
                    Record a repayment made outside flattik. The recipient confirms it to update
                    balances.
                  </p>
                  {myBalance < 0 && creditors.length > 0 ? (
                    <form
                      className="household-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        if (!selected) return;
                        void perform(
                          () =>
                            readJson(`/households/${encodeURIComponent(selected.id)}/repayments`, {
                              method: "POST",
                              body: JSON.stringify({
                                toUserId: effectiveRecipient,
                                amount: Number(repaymentAmount),
                              }),
                            }),
                          "Repayment sent for confirmation.",
                        ).then((saved) => {
                          if (saved) setRepaymentAmount("");
                        });
                      }}
                    >
                      <label>
                        Recipient
                        <select
                          value={effectiveRecipient}
                          onChange={(event) => setRepaymentTo(event.target.value)}
                        >
                          {creditors.map((member) => (
                            <option key={member.userId} value={member.userId}>
                              {member.displayName}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Amount in rupees
                        <input
                          type="number"
                          required
                          min="1"
                          step="1"
                          max={Math.min(
                            -myBalance,
                            creditors.find((item) => item.userId === effectiveRecipient)?.net ?? 0,
                          )}
                          value={repaymentAmount}
                          onChange={(event) => setRepaymentAmount(event.target.value)}
                        />
                      </label>
                      <button className="dashboard-primary" disabled={busy}>
                        Record repayment
                      </button>
                    </form>
                  ) : null}
                  {!expenseData.repayments?.length ? (
                    <p className="household-empty">No repayments recorded yet.</p>
                  ) : null}
                  <div className="expense-list">
                    {expenseData.repayments?.map((item) => (
                      <div className="expense-row" key={item.id}>
                        <span>
                          <strong>
                            {item.fromName} → {item.toName}
                          </strong>
                          <small>
                            {item.confirmedAt ? "Confirmed" : "Awaiting confirmation"} ·{" "}
                            {new Date(item.confirmedAt ?? item.createdAt).toLocaleDateString(
                              "en-IN",
                            )}
                          </small>
                        </span>
                        <b>{money.format(item.amount)}</b>
                        {!item.confirmedAt &&
                        (item.toUserId === userId || item.fromUserId === userId) ? (
                          <button
                            type="button"
                            className="household-remove"
                            disabled={busy}
                            onClick={() =>
                              void perform(
                                () =>
                                  readJson(
                                    `/households/${encodeURIComponent(selected!.id)}/repayments/${encodeURIComponent(item.id)}`,
                                    { method: item.toUserId === userId ? "PATCH" : "DELETE" },
                                  ),
                                item.toUserId === userId
                                  ? "Repayment confirmed."
                                  : "Repayment cancelled.",
                              )
                            }
                          >
                            {item.toUserId === userId ? "Confirm" : "Cancel"}
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </section>
              </>
            ) : (
              <>
                <section className="household-live-summary chore-progress">
                  <span>
                    <small>HOUSEHOLD TASKS</small>
                    <b>
                      {chores.filter((chore) => chore.completedAt).length} of {chores.length}{" "}
                      complete
                    </b>
                  </span>
                  <strong>
                    {chores.length
                      ? Math.round(
                          (chores.filter((chore) => chore.completedAt).length / chores.length) *
                            100,
                        )
                      : 0}
                    %
                  </strong>
                  <div className="progress-track">
                    <i
                      style={{
                        width: `${chores.length ? (chores.filter((chore) => chore.completedAt).length / chores.length) * 100 : 0}%`,
                      }}
                    />
                  </div>
                </section>
                <section className="feature-card">
                  <h2>Add a task</h2>
                  <form className="household-form" onSubmit={addChore}>
                    <label>
                      Task
                      <input
                        value={choreTitle}
                        onChange={(event) => setChoreTitle(event.target.value)}
                        minLength={2}
                        maxLength={100}
                        required
                        placeholder="Clean the kitchen…"
                      />
                    </label>
                    <label>
                      Assign to
                      <select
                        value={assignedToId || userId}
                        onChange={(event) => setAssignedToId(event.target.value)}
                      >
                        {selected?.members.map((member) => (
                          <option key={member.id} value={member.id}>
                            {member.displayName}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Due date
                      <input
                        type="date"
                        value={dueDate}
                        onChange={(event) => setDueDate(event.target.value)}
                      />
                    </label>
                    <button className="dashboard-primary" disabled={busy}>
                      {busy ? "Saving…" : "＋ Add task"}
                    </button>
                  </form>
                </section>
                <section className="feature-card">
                  <div className="feature-section-title">
                    <h2>Household schedule</h2>
                    <span>{chores.length} tasks</span>
                  </div>
                  {!loading && !chores.length ? (
                    <p className="household-empty">
                      No tasks yet. Add a task to start the schedule.
                    </p>
                  ) : null}
                  <div className="household-task-list">
                    {chores.map((chore) => (
                      <article className="household-task" key={chore.id}>
                        <button
                          type="button"
                          className={chore.completedAt ? "task-check is-done" : "task-check"}
                          aria-label={
                            chore.completedAt
                              ? `Mark ${chore.title} incomplete`
                              : `Mark ${chore.title} complete`
                          }
                          onClick={() =>
                            void perform(
                              () =>
                                readJson(
                                  `/households/${encodeURIComponent(selected!.id)}/chores/${encodeURIComponent(chore.id)}`,
                                  {
                                    method: "PATCH",
                                    body: JSON.stringify({ completed: !chore.completedAt }),
                                  },
                                ),
                              chore.completedAt ? "Task reopened." : "Task completed.",
                            )
                          }
                        >
                          {chore.completedAt ? "✓" : ""}
                        </button>
                        <span>
                          <strong className={chore.completedAt ? "task-done" : ""}>
                            {chore.title}
                          </strong>
                          <small>
                            {chore.assignedTo
                              ? `Assigned to ${chore.assignedTo.displayName}`
                              : "Unassigned"}
                            {chore.dueAt
                              ? ` · Due ${new Date(chore.dueAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`
                              : ""}
                          </small>
                        </span>
                        {chore.createdById === userId || selected?.creatorId === userId ? (
                          <button
                            className="household-remove"
                            aria-label={`Remove ${chore.title}`}
                            type="button"
                            onClick={() =>
                              void perform(
                                () =>
                                  readJson(
                                    `/households/${encodeURIComponent(selected!.id)}/chores/${encodeURIComponent(chore.id)}`,
                                    { method: "DELETE" },
                                  ),
                                "Task removed.",
                              )
                            }
                          >
                            ×
                          </button>
                        ) : null}
                      </article>
                    ))}
                  </div>
                </section>
              </>
            )}
          </>
        ) : null}
      </section>
    </main>
  );
}
