"use client";

import { Skeleton } from "@/components/skeleton";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { CompatibilityResult } from "@flatmate/shared";
import { ProductNav } from "../../../components/product-nav";

function apiUrl() {
  return (
    process.env.NEXT_PUBLIC_API_URL ??
    window.location.protocol + "//" + window.location.hostname + ":4000"
  );
}

export default function MemberCompatibility() {
  const { id } = useParams<{ id: string }>();
  const [result, setResult] = useState<CompatibilityResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setResult(null);
    fetch(apiUrl() + "/flatmates/" + encodeURIComponent(id) + "/compatibility", {
      credentials: "include",
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json().catch(() => null);
        if (response.status === 401) throw new Error("Sign in to view compatibility.");
        if (!response.ok || !data)
          throw new Error(data?.message ?? "Could not load compatibility.");
        if (!controller.signal.aborted) setResult(data);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted)
          setError(reason instanceof Error ? reason.message : "Could not load compatibility.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [id, attempt]);

  return (
    <main className="product-page">
      <ProductNav active="Discover" />
      <div className="feature-shell compatibility-page">
        <Link className="text-link" href="/flatmates">
          ← Back to discovery
        </Link>
        <header className="feature-heading">
          <p className="dashboard-kicker">FLATMATE COMPATIBILITY</p>
          <h1>{result ? "You and " + result.person.displayName : "Compare home styles"}</h1>
          <p>See how your saved preferences compare.</p>
        </header>
        {loading && <Skeleton shape="score" label="Loading compatibility" />}
        {error && (
          <div className="feature-card" role="alert">
            <p>{error}</p>
            <button className="btn" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </button>
            <Link className="text-link" href="/login">
              Sign in
            </Link>
          </div>
        )}
        {result && !loading && !error && (
          <>
            <section className="compatibility-score-card">
              <p className="dashboard-kicker">SHARED PREFERENCES</p>
              <h2 className="compatibility-number">
                {result.score === null ? "No score yet" : result.score + "%"}
              </h2>
              <p>
                {result.compared
                  ? result.aligned + " of " + result.compared + " comparable factors align."
                  : "Add profile preferences to compare."}
              </p>
              <p>
                Each comparable factor has equal weight. Budget ranges align when they overlap,
                cities when they match, and lifestyle answers when the choices match. Missing
                answers are excluded. This is a guide for conversation.
              </p>
            </section>
            <section className="feature-card compatibility-factors">
              <h2>Individual factors</h2>
              {result.factors.map((factor) => (
                <div className="compatibility-factor" key={factor.key}>
                  <span>
                    <strong>{factor.label}</strong>
                    <small>You · {factor.yourValue ?? "Not added"}</small>
                    <small>
                      {result.person.displayName} · {factor.theirValue ?? "Not added"}
                    </small>
                  </span>
                  <b>
                    {factor.status === "aligned"
                      ? "Aligned"
                      : factor.status === "different"
                        ? "Different"
                        : "Missing"}
                  </b>
                </div>
              ))}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
