"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { momentsRequest } from "../lib/moments";
import type { ListingInquiry, MatchedHome, MatchDetails } from "@flatmate/shared";
import { Skeleton } from "./skeleton";

export function MatchHomes({ homes }: { homes: MatchedHome[] }) {
  if (!homes.length) return null;
  return (
    <div className="match-homes">
      {homes.map((h) => (
        <Link className="match-home" key={h.id} href={"/listings/" + encodeURIComponent(h.id)}>
          <span>
            {h.title}
            <small>
              {h.city} · ₹{h.monthlyRent.toLocaleString("en-IN")}/month
            </small>
          </span>
          <span>View ↗</span>
        </Link>
      ))}
    </div>
  );
}
export function FromMatches() {
  const [data, setData] = useState<MatchDetails | null>(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState("");
  async function load() {
    setLoading(true);
    setError("");
    try {
      setData(await momentsRequest<MatchDetails>("/matches"));
    } catch {
      setError("Could not load your matches. Check that you’re signed in.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <details
      className="match-homes"
      onToggle={(e) => {
        if (e.currentTarget.open) void load();
        else setData(null);
      }}
    >
      <summary>Homes from your matches</summary>
      {loading ? (
        <Skeleton shape="card" label="Loading homes" />
      ) : error ? (
        <p role="alert">{error}</p>
      ) : data && !data.matches.some((m) => m.person.listings?.length) ? (
        <p>Your matches have no published homes yet.</p>
      ) : (
        data?.matches.map(({ id, person: p }) =>
          p.listings?.length ? (
            <div key={id}>
              <strong>{p.displayName}</strong>
              <MatchHomes homes={p.listings} />
            </div>
          ) : null,
        )
      )}
    </details>
  );
}
export function ViewingRequest({ id, name }: { id: string; name: string }) {
  const [state, setState] = useState<ListingInquiry | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const path = "/listings/" + encodeURIComponent(id) + "/request";
  useEffect(() => {
    let active = true;
    setState(null);
    setError("");
    momentsRequest<ListingInquiry>(path)
      .then((data) => {
        if (active) setState(data);
      })
      .catch(() => {
        if (active) setError("Sign in to check whether you can request a viewing.");
      });
    return () => {
      active = false;
    };
  }, [path]);
  async function send() {
    setBusy(true);
    setError("");
    try {
      setState(await momentsRequest<ListingInquiry>(path, { method: "POST" }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send your request.");
    } finally {
      setBusy(false);
    }
  }
  if (!state?.matchId && !error) return null;
  return (
    <div className="listing-inquiry">
      {state?.matchId &&
        (state.sent ? (
          <Link href={"/messages?matchId=" + encodeURIComponent(state.matchId)}>
            Request sent · Open chat ↗
          </Link>
        ) : (
          <>
            <small>Send {name} a message asking about availability and a viewing.</small>
            <button type="button" onClick={() => void send()} disabled={busy}>
              {busy ? "Sending…" : "Request a viewing"}
            </button>
          </>
        ))}
      {error && <small role="alert">{error}</small>}
    </div>
  );
}
