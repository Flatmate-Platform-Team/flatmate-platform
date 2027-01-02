"use client";

import { Skeleton } from "@/components/skeleton";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { listingPhotoUrl, type ListingDetails } from "@flatmate/shared";
import { listingApiBase } from "../../../lib/listings";

type ReviewFilter = "PENDING" | "APPROVED" | "REJECTED" | "LEGACY" | "ALL";

export default function ListingReviews() {
  const router = useRouter();
  const [filter, setFilter] = useState<ReviewFilter>("PENDING");
  const [items, setItems] = useState<ListingDetails[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(
        listingApiBase() + "/admin/listing-reviews" + (filter === "ALL" ? "" : "?status=" + filter),
        { credentials: "include" },
      );
      if (response.status === 401) {
        router.replace("/admin/login");
        return;
      }
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? "Could not load listing reviews.");
      setItems(result.listings);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load reviews.");
    } finally {
      setLoading(false);
    }
  }, [filter, router]);
  useEffect(() => {
    void load();
  }, [load]);

  async function review(id: string, status: "APPROVED" | "REJECTED") {
    if (status === "REJECTED" && !notes[id]?.trim()) {
      setError("Add a reason before rejecting.");
      return;
    }
    setBusy(id);
    setError("");
    try {
      const response = await fetch(
        listingApiBase() + "/admin/listing-reviews/" + encodeURIComponent(id),
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status,
            note: notes[id] ?? "",
            updatedAt: items.find((item) => item.id === id)?.updatedAt,
          }),
        },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? "Could not save review.");
      setItems((current) =>
        current
          .map((item) => (item.id === id ? { ...item, ...result.listing } : item))
          .filter((item) => filter === "ALL" || item.reviewStatus === filter),
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save review.");
    } finally {
      setBusy("");
    }
  }

  return (
    <main className="product-page">
      <header className="shell header">
        <a className="logo" href="/">
          <img
            loading="lazy"
            decoding="async"
            className="flattik-lockup"
            src="/flattik.svg"
            width="122"
            height="27"
            alt="flattik"
          />
        </a>
        <nav className="links" aria-label="Admin navigation">
          <a href="/admin/safety">Safety queue</a>
          <a href="/admin/profiles">Member profiles</a>
          <a href="/admin/reports">Moment reports</a>
          <a href="/admin/member-reports">Profile reports</a>
          <a href="/admin/listing-reviews" aria-current="page">
            Listing reviews
          </a>
        </nav>
        <span className="admin-label">Admin</span>
      </header>
      <section className="shell discover-page">
        <p className="dashboard-kicker">LISTING MODERATION</p>
        <h1>Listing reviews</h1>
        <p>Review listing details and photos before they appear in discovery.</p>
        <div className="listing-view-tabs" role="group" aria-label="Review status">
          {(["PENDING", "APPROVED", "REJECTED", "LEGACY", "ALL"] as const).map((value) => (
            <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>
              {value}
            </button>
          ))}
        </div>
        {loading && <Skeleton shape="people" label="Loading reviews" />}
        {error && (
          <p role="alert" className="listing-error">
            {error} <button onClick={() => void load()}>Reload</button>
          </p>
        )}
        {!loading && !items.length && !error && (
          <p className="listing-state">No listings in this review queue.</p>
        )}
        <div className="listing-grid">
          {items.map((item) => (
            <article className="home-card" key={item.id}>
              <div className="home-card-content">
                <p className="home-location">
                  {item.reviewStatus} · {item.status}
                </p>
                <h2>{item.title}</h2>
                <p>
                  {item.neighborhood ? item.neighborhood + " · " : ""}
                  {item.city} · by {item.owner.displayName}
                </p>
                <p>
                  ₹{item.monthlyRent.toLocaleString("en-IN")} / month · {item.bedrooms} bedrooms
                </p>
                <p>{item.description}</p>
                <p>Amenities: {item.amenities?.join(", ") || "None added"}</p>
                <div className="listing-photo-previews">
                  {item.photoUrls?.map((url) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      loading="lazy"
                      decoding="async"
                      key={url}
                      src={listingPhotoUrl(url, listingApiBase())}
                      alt="Listing photo"
                    />
                  ))}
                </div>
                {item.reviewNote && <p>Review note: {item.reviewNote}</p>}
                <label>
                  Review note
                  <textarea
                    maxLength={500}
                    value={notes[item.id] ?? ""}
                    placeholder="Reason required for rejection"
                    onChange={(event) =>
                      setNotes((current) => ({ ...current, [item.id]: event.target.value }))
                    }
                  />
                </label>
                <div className="listing-actions">
                  <button
                    className="btn"
                    disabled={busy === item.id}
                    onClick={() => void review(item.id, "APPROVED")}
                  >
                    Approve
                  </button>
                  <button
                    className="btn"
                    disabled={busy === item.id}
                    onClick={() => void review(item.id, "REJECTED")}
                  >
                    Reject
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
