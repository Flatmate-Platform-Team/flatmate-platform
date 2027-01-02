"use client";
import { ViewingRequest } from "@/components/match-homes";

import { Skeleton } from "@/components/skeleton";
import { useEffect, useState } from "react";
import { listingPhotoUrl, type ListingDetails } from "@flatmate/shared";
import { ProductNav } from "../../../components/product-nav";
import { listingApiBase, listingRequest } from "../../../lib/listings";

export default function ListingDetail({ params }: { params: Promise<{ id: string }> }) {
  const [id, setId] = useState("");
  const [item, setItem] = useState<ListingDetails | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState(0);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setError("");
    void (async () => {
      try {
        const { id: key } = await params;
        const result = await listingRequest<{ listing: ListingDetails }>(
          "/" + encodeURIComponent(key),
        );
        if (!active) return;
        setId(key);
        setItem(result.listing);
        const saves = await listingRequest<{ listings: ListingDetails[] }>("/saved").catch(
          () => null,
        );
        if (active && saves) setSaved(saves.listings.some((listing) => listing.id === key));
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load listing.");
      }
    })();
    return () => {
      active = false;
    };
  }, [params, attempt]);

  async function toggle() {
    setBusy(true);
    setError("");
    try {
      await listingRequest("/" + encodeURIComponent(id) + "/save", {
        method: saved ? "DELETE" : "POST",
      });
      setSaved(!saved);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update saved homes.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="product-page">
      <ProductNav active="Explore" />
      <section className="shell discover-page">
        <a className="text-link" href="/discover">
          ← Browse homes
        </a>
        {error && (
          <p role="alert" className="listing-error">
            {error} <button onClick={() => setAttempt((n) => n + 1)}>Reload</button>
          </p>
        )}
        {!item && !error && <Skeleton shape="card" label="Loading listing" />}
        {item && (
          <article className="listing-detail">
            {item.photoUrls?.length ? (
              <div className="listing-gallery">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={listingPhotoUrl(item.photoUrls[photo], listingApiBase())}
                  alt={item.title + " photo " + (photo + 1)}
                />
                <div className="listing-actions">
                  <button
                    className="btn"
                    disabled={photo === 0}
                    onClick={() => setPhoto((n) => n - 1)}
                  >
                    Previous
                  </button>
                  <span>
                    {photo + 1} / {item.photoUrls.length}
                  </span>
                  <button
                    className="btn"
                    disabled={photo === item.photoUrls.length - 1}
                    onClick={() => setPhoto((n) => n + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            ) : (
              <div className="home-card-art" aria-label="No photos added">
                ⌂
              </div>
            )}
            <p className="home-location">
              {item.neighborhood && item.neighborhood + " · "}
              {item.city}
            </p>
            <h1>{item.title}</h1>
            {item.reviewStatus === "APPROVED" && <p className="listing-chip">Listing reviewed</p>}
            <h2>₹{item.monthlyRent.toLocaleString("en-IN")} / month</h2>
            <p>
              {item.deposit != null
                ? "Deposit ₹" + item.deposit.toLocaleString("en-IN") + " · "
                : ""}
              {item.bedrooms} bedrooms · {item.furnished ? "Furnished" : "Unfurnished"}
            </p>
            <p>
              Available {new Date(item.availableFrom).toLocaleDateString("en-IN")} · Listed by{" "}
              {item.owner.displayName}
            </p>
            <ViewingRequest id={item.id} name={item.owner.displayName} />
            <h2>About this space</h2>
            <p>{item.description}</p>
            <h2>Amenities</h2>
            <div className="listing-actions">
              {item.amenities?.length ? (
                item.amenities.map((amenity) => (
                  <span className="listing-chip" key={amenity}>
                    {amenity}
                  </span>
                ))
              ) : (
                <p>No amenities added.</p>
              )}
            </div>
            <button className="btn" disabled={busy} onClick={() => void toggle()}>
              {saved ? "Remove from saved" : "Save home"}
            </button>
          </article>
        )}
      </section>
    </main>
  );
}
