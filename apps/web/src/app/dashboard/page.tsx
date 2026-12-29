"use client";

import { Skeleton } from "@/components/skeleton";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ProductNav } from "../../components/product-nav";
import { MomentsRail } from "../../components/moments-rail";

import { listingPhotoUrl, type HomeDashboard } from "@flatmate/shared";
import { listingApiBase, listingRequest } from "../../lib/listings";
const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export default function DashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<HomeDashboard | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [city, setCity] = useState("");
  const [busy, setBusy] = useState("");
  const [saveError, setSaveError] = useState("");
  const cities = Array.from(new Set(data?.listings.map((l) => l.city)));
  const selected = cities.includes(city) ? city : "";
  const featured = (data?.listings ?? [])
    .filter((l) => !selected || l.city === selected)
    .slice(0, 2);
  const best = data?.best;
  async function toggle(id: string, saved: boolean) {
    if (busy) return;
    setBusy(id);
    setSaveError("");
    try {
      const result = await listingRequest<{ saved: boolean }>(
        "/" + encodeURIComponent(id) + "/save",
        { method: saved ? "DELETE" : "POST" },
      );
      setData(
        (prev) =>
          prev && {
            ...prev,
            listings: prev.listings.map((l) => (l.id === id ? { ...l, saved: result.saved } : l)),
          },
      );
    } catch {
      setSaveError("Couldn't update saved homes. Please try again.");
    } finally {
      setBusy("");
    }
  }
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    fetch(listingApiBase() + "/flatmates/dashboard", {
      credentials: "include",
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        if (!res.ok) throw Error();
        const value = await res.json();
        if (!controller.signal.aborted) setData(value);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("Couldn’t load your dashboard.");
      });
    return () => controller.abort();
  }, [router, retry]);
  if (!data)
    return (
      <main className="product-page">
        <ProductNav active="Discover" name="" />
        {!error ? (
          <div className="dashboard-shell">
            <Skeleton shape="dashboard" label="Loading your dashboard" />
          </div>
        ) : (
          <div className="dashboard-empty" role="status">
            {error} {error && <button onClick={() => setRetry((v) => v + 1)}>Retry</button>}
          </div>
        )}
      </main>
    );
  const firstName = data.name.split(" ")[0];
  return (
    <main className="product-page">
      <ProductNav active="Discover" name={data.name} />
      <div className="dashboard-shell">
        <section className="dashboard-greeting">
          <div>
            <p className="dashboard-kicker">YOUR NEXT CHAPTER STARTS HERE</p>
            <h1>
              Hey, {firstName} <span aria-hidden="true">👋</span>
            </h1>
            <Link href="/profile" className="dashboard-location">
              ⌖ &nbsp;{data.city || "Add your location"} <span>↗</span>
            </Link>
          </div>
          <Link
            className="dashboard-notification"
            href="/notifications"
            aria-label="Open notifications"
          >
            <span aria-hidden="true">◌</span>
          </Link>
        </section>

        <section className="dashboard-hero">
          <div className="dashboard-hero-copy">
            <p className="dashboard-kicker">GOOD LIVING STARTS WITH THE RIGHT PEOPLE</p>
            <h2>
              Find Your
              <br />
              Next Flatmate
            </h2>
            <p>Better living starts with the right people.</p>
            <Link className="dashboard-primary" href="/flatmates">
              Discover flatmates <span>↗</span>
            </Link>
          </div>
          <div className="dashboard-hero-orbit" aria-hidden="true">
            <span>01</span>
            <span>02</span>
            <span>03</span>
          </div>
          <div className="dashboard-hero-note">
            <strong>{`${data.flatmates} profiles to explore`}</strong>
            <span>Live from your discovery list</span>
          </div>
        </section>

        <section className="dashboard-section">
          <div className="dashboard-section-title">
            <div>
              <p className="dashboard-kicker">EXPLORE WHAT’S NEXT</p>
              <h2>Make your next move.</h2>
            </div>
            <Link href="/discover">
              Browse all <span>↗</span>
            </Link>
          </div>
          <div className="dashboard-feature-grid">
            <article className="dashboard-feature dashboard-feature-people">
              <div
                className="feature-image-people"
                aria-hidden
                style={{ background: "radial-gradient(circle at 75% 15%,#526dff,#101634 65%)" }}
              />{" "}
              <div className="dashboard-feature-content">
                <span className="feature-label">YOUR PEOPLE</span>
                <h3>Find a flatmate</h3>
                <p>{`${data.flatmates} profiles available`}</p>
                <Link href="/flatmates">
                  Explore flatmates <span>↗</span>
                </Link>
              </div>
            </article>
            <article className="dashboard-feature dashboard-feature-homes">
              <div
                className="feature-image-home"
                aria-hidden
                style={{ background: "linear-gradient(135deg,#151515,#35417b)" }}
              />{" "}
              <div className="dashboard-feature-content">
                <span className="feature-label">YOUR NEXT ADDRESS</span>
                <h3>Explore flats</h3>
                <p>
                  <strong>{data.total}</strong> active listings
                </p>
                <Link href="/discover">
                  Explore homes <span>↗</span>
                </Link>
              </div>
            </article>
          </div>
        </section>

        <section className="dashboard-ai-card">
          <div>
            <p className="dashboard-kicker">FLATMATE COMPATIBILITY</p>
            <h2>
              {best ? best.displayName + " · " + best.score + "% aligned" : "Compare home styles"}
            </h2>
            <p>
              {best
                ? best.aligned +
                  " of " +
                  best.compared +
                  " preferences align. Based on your saved answers."
                : "Compare budgets, locations and daily routines. Suggestions need at least three shared answers."}
            </p>
          </div>
          <Link
            href={best ? "/compatibility/" + encodeURIComponent(best.id) : "/flatmates"}
            className="dashboard-ai-link"
          >
            {best ? "View comparison" : "Browse flatmates"} ↗{" "}
          </Link>
        </section>

        <section className="dashboard-section">
          <div className="dashboard-section-title">
            <div>
              <p className="dashboard-kicker">COMMUNITY PICKS</p>
              <h2>Recently added flats.</h2>
            </div>
            <Link href="/discover">
              See all <span>↗</span>
            </Link>
          </div>
          {cities.length > 1 && (
            <div className="dashboard-city-list">
              {["", ...cities].map((c) => (
                <button
                  key={c}
                  aria-pressed={selected === c}
                  className={selected === c ? "is-selected" : ""}
                  onClick={() => setCity(c)}
                >
                  {c || "All cities"}
                </button>
              ))}
            </div>
          )}
          {saveError && <p role="alert">{saveError}</p>}
          {featured.length ? (
            <div className="dashboard-listing-grid">
              {featured.map((listing) => {
                const isSaved = listing.saved;
                return (
                  <article className="dashboard-listing" key={listing.id}>
                    <div
                      className="dashboard-listing-image"
                      style={{
                        backgroundImage: listing.photoUrls[0]
                          ? "url(" +
                            JSON.stringify(
                              listingPhotoUrl(listing.photoUrls[0], listingApiBase()),
                            ) +
                            ")"
                          : "linear-gradient(120deg,#172558,#151515)",
                      }}
                    >
                      <span>{listing.photoUrls[0] ? "COMMUNITY LISTING" : "NO PHOTO YET"}</span>
                      <button
                        disabled={!!busy}
                        aria-label={(isSaved ? "Unsave " : "Save ") + listing.title}
                        aria-pressed={isSaved}
                        onClick={() => toggle(listing.id, isSaved)}
                      >
                        {busy === listing.id ? "…" : isSaved ? "♥" : "♡"}
                      </button>
                    </div>{" "}
                    <div className="dashboard-listing-body">
                      <p>
                        {listing.neighborhood ? `${listing.neighborhood} · ` : ""}
                        {listing.city}
                      </p>
                      <h3>
                        <Link href={"/listings/" + encodeURIComponent(listing.id)}>
                          {listing.title} ↗
                        </Link>
                      </h3>
                      <div className="dashboard-listing-meta">
                        <span>{listing.bedrooms} bedrooms</span>
                        {listing.furnished ? <span>Furnished</span> : null}
                      </div>
                      <strong>
                        {money.format(listing.monthlyRent)}
                        <small> / month</small>
                      </strong>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="dashboard-empty">
              <span>⌂</span>
              <h3>New homes are on the way.</h3>
              <p>When the community posts rooms, they’ll appear here.</p>
              <Link href="/listings/new" className="dashboard-inline-link">
                List a room <span>↗</span>
              </Link>
            </div>
          )}
        </section>

        <MomentsRail />

        <section className="dashboard-household-shortcuts">
          <Link href="/household">
            <span>◫</span>
            <strong>Splitmate & ChoreMate</strong>
            <small>Keep shared home tasks in sync</small>
            <b>↗</b>
          </Link>
          <Link href="/trustscore">
            <span>◈</span>
            <strong>Trust & verification</strong>
            <small>See what has actually been confirmed</small>
            <b>↗</b>
          </Link>
        </section>
      </div>
    </main>
  );
}
