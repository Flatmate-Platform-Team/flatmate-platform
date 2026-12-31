"use client";

import { Skeleton } from "@/components/skeleton";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ProductNav } from "../../components/product-nav";

import { verificationChecklist, type VerificationSummary as Verification } from "@flatmate/shared";
function apiUrl() {
  return (
    process.env.NEXT_PUBLIC_API_URL ??
    `${window.location.protocol}//${window.location.hostname}:4000`
  );
}

export default function TrustScorePage() {
  const router = useRouter();
  const [verification, setVerification] = useState<Verification | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetch(`${apiUrl()}/profiles/me/verification`, {
      credentials: "include",
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (response.status === 401) {
          router.replace("/login");
          return;
        }
        const result = await response.json();
        if (!response.ok) throw new Error(result.message ?? "Could not load verification status.");
        if (!controller.signal.aborted) setVerification(result);
      })
      .catch(
        (reason) =>
          !controller.signal.aborted &&
          setError(reason instanceof Error ? reason.message : "Could not connect to the API."),
      )
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [router, retry]);

  const emailVerified = verification?.email.status === "VERIFIED";
  return (
    <main className="product-page">
      <ProductNav active="Profile" />
      <section className="shell trust-page">
        <p className="eyebrow">
          <span className="eyebrow-dot" /> TRUST & TRANSPARENCY
        </p>
        <h1>Trust, made clear.</h1>
        <p className="copy">
          We only mark a detail verified when the app has evidence for that specific check.
        </p>
        <a href="/profile#security" className="text-link">
          Verify email or phone
        </a>
        <div className="trust-summary">
          <span aria-hidden="true">◈</span>
          <div>
            <strong>Your verification status</strong>
            <p>
              {loading
                ? "Checking your account…"
                : error
                  ? "Status unavailable. Try again below."
                  : emailVerified
                    ? "Your email address is verified."
                    : "Your email address has not been verified."}{" "}
            </p>
          </div>
        </div>
        {error && (
          <p className="listing-state listing-error" role="alert">
            {error}{" "}
            <button className="text-link" onClick={() => setRetry((n) => n + 1)}>
              Try again
            </button>
          </p>
        )}
        {loading && <Skeleton shape="people" label="Loading verification details" />}
        {verification && !loading && !error && (
          <>
            <h2>Verification checklist</h2>
            <div className="trust-checklist">
              {verificationChecklist(verification).map((item) => (
                <article key={item.title}>
                  <span aria-hidden>{item.symbol}</span>
                  <div>
                    <strong>{item.title}</strong>
                    <b className={item.verified ? "trust-verified" : "trust-pending"}>
                      {item.status}
                    </b>
                    <p>{item.detail}</p>
                    {item.title === "Listing reviews" && (
                      <a className="text-link" href="/listings/manage">
                        View my listings ↗
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
        <aside className="trust-safety-note">
          <strong>Stay in control</strong>
          <p>
            You can report a profile from Discover and manage blocked profiles from your Profile
            page.
          </p>
          <a className="text-link" href="/profile">
            Open your profile ↗
          </a>
        </aside>
      </section>
    </main>
  );
}
