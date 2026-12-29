"use client";

import { Skeleton } from "@/components/skeleton";
import { useCallback, useEffect, useState } from "react";
import type { ListingDetails } from "@flatmate/shared";
import { ProductNav } from "../../../components/product-nav";
import { listingRequest } from "../../../lib/listings";

export default function ManageListings() {
  const [items, setItems] = useState<ListingDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await listingRequest<{ listings: ListingDetails[] }>("/mine");
      setItems(result.listings);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load listings.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function status(id: string, value: ListingDetails["status"]) {
    setBusy(id);
    setError("");
    try {
      const result = await listingRequest<{ listing: ListingDetails }>(
        "/" + encodeURIComponent(id),
        {
          method: "PATCH",
          body: JSON.stringify({ status: value }),
        },
      );
      setItems((current) => current.map((item) => (item.id === id ? result.listing : item)));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update listing.");
    } finally {
      setBusy("");
    }
  }

  return (
    <main className="product-page">
      <ProductNav active="Explore" />
      <section className="shell discover-page">
        <div className="discover-heading">
          <div>
            <p className="dashboard-kicker">YOUR SPACES</p>
            <h1>My listings</h1>
          </div>
          <a className="btn" href="/listings/new">
            List a room ↗
          </a>
        </div>
        {loading && <Skeleton shape="people" label="Loading listings" />}
        {error && (
          <p role="alert" className="listing-error">
            {error} <button onClick={() => void load()}>Reload</button>
          </p>
        )}
        {!loading && !error && !items.length && (
          <p className="listing-state">You haven’t listed a space yet.</p>
        )}
        <div className="listing-grid">
          {items.map((item) => (
            <article className="home-card" key={item.id}>
              <div className="home-card-content">
                <p className="home-location">
                  {item.status} · {item.city}
                </p>
                <h3>{item.title}</h3>
                <p>₹{item.monthlyRent.toLocaleString("en-IN")} / month</p>
                <p>Review: {item.reviewStatus ?? "Unknown"}</p>
                {item.reviewNote && <p>{item.reviewNote}</p>}
                <div className="listing-actions">
                  <a
                    className="text-link"
                    href={"/listings/" + encodeURIComponent(item.id) + "/edit"}
                  >
                    Edit ↗
                  </a>
                  {item.status === "ACTIVE" &&
                    (item.reviewStatus === "APPROVED" || item.reviewStatus === "LEGACY") && (
                      <a className="text-link" href={"/listings/" + encodeURIComponent(item.id)}>
                        View ↗
                      </a>
                    )}
                  <button
                    className="btn"
                    disabled={busy === item.id}
                    onClick={() =>
                      void status(item.id, item.status === "ACTIVE" ? "RENTED" : "ACTIVE")
                    }
                  >
                    {item.status === "ACTIVE" ? "Mark rented" : "Reactivate"}
                  </button>
                  {item.status !== "ARCHIVED" && (
                    <button
                      className="btn"
                      disabled={busy === item.id}
                      onClick={() => void status(item.id, "ARCHIVED")}
                    >
                      Archive
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
