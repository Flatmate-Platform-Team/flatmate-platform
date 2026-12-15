"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ProductNav } from "../../components/product-nav";

type Verification = {
  email: { status: "VERIFIED" | "NOT_VERIFIED"; providers: string[] };
};

const providerNames: Record<string, string> = {
  GOOGLE: "Google",
  FACEBOOK: "Facebook",
  APPLE: "Apple",
};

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

  useEffect(() => {
    fetch(`${apiUrl()}/profiles/me/verification`, { credentials: "include" })
      .then(async (response) => {
        if (response.status === 401) {
          router.replace("/login");
          return;
        }
        const result = await response.json();
        if (!response.ok) throw new Error(result.message ?? "Could not load verification status.");
        setVerification(result);
      })
      .catch((reason) =>
        setError(reason instanceof Error ? reason.message : "Could not connect to the API."),
      )
      .finally(() => setLoading(false));
  }, [router]);

  const emailVerified = verification?.email.status === "VERIFIED";
  const verifiedProviders = verification?.email.providers
    .map((provider) => providerNames[provider] ?? provider)
    .join(", ");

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
        <div className="trust-summary">
          <span aria-hidden="true">◈</span>
          <div>
            <strong>Your verification status</strong>
            <p>
              {loading
                ? "Checking your account…"
                : emailVerified
                  ? `Email identity confirmed with ${verifiedProviders}.`
                  : "No verified details are recorded yet."}
            </p>
          </div>
        </div>
        {error && (
          <p className="listing-state listing-error" role="alert">
            {error}
          </p>
        )}
        <h2>Verification checklist</h2>
        <div className="trust-checklist">
          <article>
            <span>@</span>
            <div>
              <strong>Email via social sign-in</strong>
              <b className={emailVerified ? "trust-verified" : "trust-pending"}>
                {loading
                  ? "Checking"
                  : emailVerified
                    ? `Verified · ${verifiedProviders}`
                    : "Not verified"}
              </b>
              <p>
                {emailVerified
                  ? "A connected sign-in provider confirmed the email identity."
                  : "Password sign-in does not confirm an email address."}
              </p>
            </div>
          </article>
          <article>
            <span>⌕</span>
            <div>
              <strong>Phone number</strong>
              <b className="trust-pending">Not available</b>
              <p>Phone verification is not available in this version.</p>
            </div>
          </article>
          <article>
            <span>◈</span>
            <div>
              <strong>Identity</strong>
              <b className="trust-pending">Not available</b>
              <p>Identity documents are not collected or checked.</p>
            </div>
          </article>
          <article>
            <span>⌂</span>
            <div>
              <strong>Property listings</strong>
              <b className="trust-pending">Not verified</b>
              <p>Listing verification is not available in this version.</p>
            </div>
          </article>
        </div>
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
