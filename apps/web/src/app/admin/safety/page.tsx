"use client";
import { useState, useEffect } from "react";
import { listingApiBase } from "@/lib/listings";
import { Skeleton } from "@/components/skeleton";
import s from "./safety.module.css";

type Member = {
  id: string;
  displayName: string;
  city: string | null;
  bio: string | null;
  copies: number;
  moments: number;
  reports: number;
  status: string;
  revision: number;
  reason: string | null;
  decidedAt: string | null;
};
export default function Safety() {
  const [page, setPage] = useState(0);
  const [version, refresh] = useState(0);
  const [result, setResult] = useState<{ members: Member[]; more: boolean } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const member = new URLSearchParams(location.search).get("member") || "";
    setResult(null);
    setError("");
    fetch(
      listingApiBase() + "/admin/safety?" + new URLSearchParams({ page: String(page), member }),
      { credentials: "include", cache: "no-store", signal: controller.signal },
    )
      .then(async (r) => {
        if (!r.ok)
          throw new Error(
            r.status === 401 || r.status === 403
              ? "Sign in with an administrator account."
              : "Could not load safety reports.",
          );
        const data = await r.json();
        if (!controller.signal.aborted) setResult(data);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [version, page]);

  async function decide(member: Member, reason: string) {
    if (busy) return;
    const suspend = member.status !== "SUSPENDED";
    if (
      !window.confirm(
        (suspend ? "Suspend " : "Restore ") +
          member.displayName +
          "? " +
          (suspend
            ? "This will end active sessions and hide their profile and listings."
            : "They will be able to sign in again."),
      )
    )
      return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const r = await fetch(listingApiBase() + "/admin/safety/" + encodeURIComponent(member.id), {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          revision: member.revision,
          reason,
          action: suspend ? "SUSPEND" : "RESTORE",
        }),
      });
      if (!r.ok)
        throw new Error(
          (await r.json().catch(() => null))?.message || "Unable to update the account.",
        );
      setNotice(member.displayName + (suspend ? " was suspended." : " was restored."));
      refresh((v) => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save your decision.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className={s.page}>
      <div className={s.shell}>
        <nav>
          <a href="/admin/profiles">
            <img src="/flattik.svg" alt="flattik" width="116" height="26" />
          </a>
          <a href="/admin/safety">All flags</a>
          <a href="/admin/member-reports">Profile reports</a>
          <a href="/admin/reports">Moment reports</a>
        </nav>
        <header>
          <small>ADMINISTRATION</small>
          <h1>Safety queue</h1>
          <p>
            Check the reports and member details before acting. Matching bios can be coincidental.
            No account is suspended automatically.
          </p>
        </header>
        {error && (
          <p role="alert">
            {error} <button onClick={() => refresh((v) => v + 1)}>Refresh</button>{" "}
            <a href="/admin/login">Admin sign in</a>
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
        {!result && !error && <Skeleton label="Loading safety queue" />}
        {result && !result.members.length && <p>No eligible members for this view.</p>}
        {result?.members.map((member) => (
          <article key={member.id + ":" + member.revision}>
            <small>
              {member.status} · {member.city || "No city"}
            </small>
            <h2>{member.displayName}</h2>
            <code>{member.id}</code>
            <p>{member.bio || "No bio provided."}</p>
            <div className={s.tags}>
              <span>{member.reports} open profile reports</span>
              <span>{member.moments} open Moment reports</span>
              {member.copies > 0 && <span>{member.copies} other matching bios</span>}
            </div>
            {member.decidedAt && (
              <p>
                Last decision · {new Date(member.decidedAt).toLocaleDateString()} · {member.reason}
              </p>
            )}
            {member.status === "SUSPENDED" && !member.revision ? (
              <p>Contact the original administrator to review this suspension.</p>
            ) : (
              <details>
                <summary>
                  {member.status === "SUSPENDED" ? "Restore access" : "Suspend account"}
                </summary>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void decide(member, String(new FormData(e.currentTarget).get("reason")));
                  }}
                >
                  <label>
                    Internal reason for this decision
                    <textarea
                      name="reason"
                      maxLength={500}
                      minLength={10}
                      required
                      placeholder="Describe the evidence. Omit sensitive details."
                    />
                  </label>
                  <button disabled={busy}>
                    {member.status === "SUSPENDED" ? "Restore access" : "Suspend account"}
                  </button>
                </form>
              </details>
            )}
          </article>
        ))}
        <nav>
          {page > 0 && (
            <button disabled={busy} onClick={() => setPage(page - 1)}>
              Previous
            </button>
          )}
          {result?.more && (
            <button disabled={busy} onClick={() => setPage(page + 1)}>
              Next
            </button>
          )}
        </nav>
      </div>
    </main>
  );
}
