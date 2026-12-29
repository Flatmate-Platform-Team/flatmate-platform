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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiUrl()}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const body = await response.json().catch(() => null);
  if (response.status === 401)
    throw Object.assign(new Error("Please sign in to continue."), { status: 401 });
  if (!response.ok)
    throw new Error(
      typeof body?.message === "string" ? body.message : "The request could not be completed.",
    );
  return body as T;
}

function dateValue(value: string | null | undefined) {
  return value ? new Date(value).toISOString().slice(0, 10) : "";
}

export default function AgreementPage() {
  const router = useRouter();
  const [userId, setUserId] = useState("");
  const [households, setHouseholds] = useState<Household[]>([]);
  const [householdId, setHouseholdId] = useState("");
  const [agreement, setAgreement] = useState<Agreement | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [monthlyRent, setMonthlyRent] = useState("");
  const [moveInDate, setMoveInDate] = useState("");
  const [moveOutDate, setMoveOutDate] = useState("");
  const [cleaningPlan, setCleaningPlan] = useState("");
  const [guestPolicy, setGuestPolicy] = useState("");
  const [quietHours, setQuietHours] = useState("");
  const [sharedExpenseNotes, setSharedExpenseNotes] = useState("");

  const selected = households.find((home) => home.id === householdId) ?? null;
  const acknowledgedIds = useMemo(
    () => new Set(agreement?.acknowledgements.map((item) => item.userId) ?? []),
    [agreement],
  );

  const loadAgreement = useCallback(async (id: string) => {
    const result = await request<{ agreement: Agreement | null }>(
      `/households/${encodeURIComponent(id)}/agreement`,
    );
    const next = result.agreement;
    setAgreement(next);
    setMonthlyRent(next?.monthlyRent?.toString() ?? "");
    setMoveInDate(dateValue(next?.moveInDate));
    setMoveOutDate(dateValue(next?.moveOutDate));
    setCleaningPlan(next?.cleaningPlan ?? "");
    setGuestPolicy(next?.guestPolicy ?? "");
    setQuietHours(next?.quietHours ?? "");
    setSharedExpenseNotes(next?.sharedExpenseNotes ?? "");
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      request<{ user: { id: string } }>("/auth/me"),
      request<{ households: Household[] }>("/households/me"),
    ])
      .then(([user, result]) => {
        if (!active) return;
        setUserId(user.user.id);
        setHouseholds(result.households);
        const requested = new URLSearchParams(window.location.search).get("householdId");
        setHouseholdId(
          result.households.some((home) => home.id === requested)
            ? requested!
            : (result.households[0]?.id ?? ""),
        );
      })
      .catch((reason: unknown) => {
        if (!active) return;
        if ((reason as { status?: number })?.status === 401) router.replace("/login");
        else setError(reason instanceof Error ? reason.message : "Could not load your household.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (!householdId) {
      setAgreement(null);
      return;
    }
    let active = true;
    setLoading(true);
    setError("");
    loadAgreement(householdId)
      .catch((reason: unknown) => {
        if (active)
          setError(reason instanceof Error ? reason.message : "Could not load the agreement.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [householdId, loadAgreement]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request(`/households/${encodeURIComponent(selected.id)}/agreement`, {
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
      await loadAgreement(selected.id);
      setNotice("Agreement updated. Members need to acknowledge this version again.");
    } catch (reason) {
      if ((reason as { status?: number })?.status === 401) router.replace("/login");
      setError(reason instanceof Error ? reason.message : "Could not save the agreement.");
    } finally {
      setBusy(false);
    }
  }

  async function acknowledge() {
    if (!selected) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request(`/households/${encodeURIComponent(selected.id)}/agreement/acknowledge`, {
        method: "POST",
        body: JSON.stringify({ id: agreement?.id, updatedAt: agreement?.updatedAt }),
      });
      await loadAgreement(selected.id);
      setNotice("Your acknowledgement was saved for this agreement version.");
    } catch (reason) {
      if ((reason as { status?: number })?.status === 401) router.replace("/login");
      setError(reason instanceof Error ? reason.message : "Could not save your acknowledgement.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="product-page">
      <ProductNav active="Household" />
      <section className="feature-shell household-live">
        <div className="feature-heading">
          <p className="dashboard-kicker">ROOMMATE AGREEMENT</p>
          <h1>Make shared expectations clear.</h1>
          <p>
            A household checklist saved for members to review and acknowledge. This is not a legal
            contract.
          </p>
          <a className="feature-back" href="/household">
            ← Household dashboard
          </a>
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
        {loading ? <Skeleton shape="form" label="Loading household" /> : null}
        {!loading && !error && !households.length ? (
          <div className="listing-state">
            <h3>Create a household first</h3>
            <p>Agreements belong to a shared household.</p>
            <a className="btn" href="/household">
              Open household setup <span>↗</span>
            </a>
          </div>
        ) : null}
        {!loading && selected ? (
          <>
            <div className="household-select-row">
              <label htmlFor="agreement-household">HOUSEHOLD</label>
              <select
                id="agreement-household"
                value={householdId}
                onChange={(event) => setHouseholdId(event.target.value)}
              >
                {households.map((home) => (
                  <option key={home.id} value={home.id}>
                    {home.name}
                  </option>
                ))}
              </select>
              <span>{selected.members.length} active members</span>
            </div>
            <section className="feature-card">
              <div className="feature-section-title">
                <h2>Shared household details</h2>
                <span>
                  {selected.creatorId === userId ? "You manage this agreement" : "View only"}
                </span>
              </div>
              <form className="household-form agreement-form" onSubmit={save}>
                <label>
                  Monthly rent in rupees
                  <input
                    type="number"
                    min="0"
                    max="100000000"
                    step="1"
                    value={monthlyRent}
                    onChange={(event) => setMonthlyRent(event.target.value)}
                    disabled={selected.creatorId !== userId}
                    placeholder="Not set"
                  />
                </label>
                <label>
                  Move-in date
                  <input
                    type="date"
                    value={moveInDate}
                    onChange={(event) => setMoveInDate(event.target.value)}
                    disabled={selected.creatorId !== userId}
                  />
                </label>
                <label>
                  Move-out date
                  <input
                    type="date"
                    value={moveOutDate}
                    onChange={(event) => setMoveOutDate(event.target.value)}
                    disabled={selected.creatorId !== userId}
                  />
                </label>
                <label>
                  Quiet hours
                  <input
                    maxLength={200}
                    value={quietHours}
                    onChange={(event) => setQuietHours(event.target.value)}
                    disabled={selected.creatorId !== userId}
                    placeholder="e.g. 10 pm – 7 am"
                  />
                </label>
                <label>
                  Cleaning responsibilities
                  <textarea
                    maxLength={2000}
                    value={cleaningPlan}
                    onChange={(event) => setCleaningPlan(event.target.value)}
                    disabled={selected.creatorId !== userId}
                    placeholder="Agree on shared-space routines…"
                  />
                </label>
                <label>
                  Guest policies
                  <textarea
                    maxLength={2000}
                    value={guestPolicy}
                    onChange={(event) => setGuestPolicy(event.target.value)}
                    disabled={selected.creatorId !== userId}
                    placeholder="Discuss notice and overnight guests…"
                  />
                </label>
                <label>
                  Shared expense notes
                  <textarea
                    maxLength={2000}
                    value={sharedExpenseNotes}
                    onChange={(event) => setSharedExpenseNotes(event.target.value)}
                    disabled={selected.creatorId !== userId}
                    placeholder="How will utilities and supplies be handled?"
                  />
                </label>
                {selected.creatorId === userId ? (
                  <button className="dashboard-primary" disabled={busy}>
                    {busy ? "Saving…" : "Save agreement"}
                  </button>
                ) : null}
              </form>
            </section>
            <section className="feature-card">
              <div className="feature-section-title">
                <h2>Member acknowledgements</h2>
                <span>
                  {acknowledgedIds.size} of {selected.members.length}
                </span>
              </div>
              <div className="agreement-members">
                {selected.members.map((member) => (
                  <div key={member.id}>
                    <span>{acknowledgedIds.has(member.id) ? "✓" : "○"}</span>
                    <strong>{member.displayName}</strong>
                    <small>
                      {acknowledgedIds.has(member.id)
                        ? `Acknowledged ${new Date(agreement!.acknowledgements.find((item) => item.userId === member.id)!.acknowledgedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`
                        : "Not yet acknowledged"}
                    </small>
                  </div>
                ))}
              </div>
              {agreement ? (
                <button
                  type="button"
                  className="dashboard-primary agreement-acknowledge"
                  disabled={busy || acknowledgedIds.has(userId)}
                  onClick={() => void acknowledge()}
                >
                  {acknowledgedIds.has(userId)
                    ? "You acknowledged this version"
                    : busy
                      ? "Saving…"
                      : "Acknowledge this version"}
                </button>
              ) : (
                <p className="household-hint">
                  Save the household details first. Members can then acknowledge the current
                  version.
                </p>
              )}
              <p className="household-hint">
                Acknowledgement records that a member reviewed these notes. It is not a signature
                and does not make this a legally binding agreement.
              </p>
            </section>
          </>
        ) : null}
      </section>
    </main>
  );
}
