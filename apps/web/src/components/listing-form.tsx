"use client";

import { Skeleton } from "@/components/skeleton";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  listingDraft,
  listingPayload,
  type ListingDetails,
  type ListingDraft,
} from "@flatmate/shared";
import { listingApiBase, listingRequest, uploadListingPhoto } from "../lib/listings";
import { listingPhotoUrl } from "@flatmate/shared";
import { ProductNav } from "./product-nav";

export function ListingForm({ id }: { id?: string }) {
  const router = useRouter();
  const [draft, setDraft] = useState(() => listingDraft());
  const [loading, setLoading] = useState(Boolean(id));
  const [loaded, setLoaded] = useState(!id);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setLoaded(false);
    setError("");
    listingRequest<{ listings: ListingDetails[] }>("/mine")
      .then(({ listings }) => {
        const listing = listings.find((item) => item.id === id);
        if (!listing) throw new Error("Listing not found.");
        if (active) {
          setDraft(listingDraft(listing));
          setLoaded(true);
        }
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load listing.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, attempt]);

  function field<K extends keyof ListingDraft>(key: K, value: ListingDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  const photos = draft.photos
    .split(/\r?\n/)
    .map((value) => value.trim())
    .filter(Boolean);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    if (files.length + photos.length > 8) {
      setError("Add up to eight photos.");
      return;
    }
    setUploading(true);
    setError("");
    try {
      for (const file of Array.from(files)) {
        const url = await uploadListingPhoto(file);
        setDraft((current) => ({
          ...current,
          photos: [current.photos.trim(), url].filter(Boolean).join("\n"),
        }));
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not upload photo.");
    } finally {
      setUploading(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await listingRequest(id ? "/" + encodeURIComponent(id) : "", {
        method: id ? "PATCH" : "POST",
        body: JSON.stringify(listingPayload(draft)),
      });
      router.push("/listings/manage");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save your listing.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="product-page">
      <ProductNav active="Explore" />
      <section className="auth-card listing-form-card">
        <p className="eyebrow">
          <span className="eyebrow-dot" /> SHARE A SPACE
        </p>
        <h1>{id ? "Edit your listing." : "List a room."}</h1>
        <p className="copy">Describe the space and add optional photo links and amenities.</p>
        {loading ? (
          <Skeleton shape="form" label="Loading listing" />
        ) : loaded ? (
          <form className="auth-form" onSubmit={submit}>
            <label>
              Listing title
              <input
                required
                minLength={8}
                maxLength={100}
                value={draft.title}
                onChange={(e) => field("title", e.target.value)}
              />
            </label>
            <label>
              Description
              <textarea
                required
                minLength={20}
                maxLength={1600}
                rows={5}
                value={draft.description}
                onChange={(e) => field("description", e.target.value)}
              />
            </label>
            <div className="budget-row">
              <label>
                City
                <input
                  required
                  maxLength={80}
                  value={draft.city}
                  onChange={(e) => field("city", e.target.value)}
                />
              </label>
              <label>
                Neighborhood
                <input
                  maxLength={100}
                  value={draft.neighborhood}
                  onChange={(e) => field("neighborhood", e.target.value)}
                />
              </label>
            </div>
            <label>
              Approximate public map pin (optional)
              <input
                value={draft.areaPin}
                placeholder="Latitude, longitude e.g. 18.52, 73.86"
                onChange={(e) => field("areaPin", e.target.value)}
              />
              <small>
                Choose a nearby landmark. Coordinates are rounded to two decimal places.
              </small>
            </label>
            <div className="budget-row">
              <label>
                Monthly rent (₹)
                <input
                  required
                  type="number"
                  min={1}
                  max={1000000}
                  value={draft.monthlyRent}
                  onChange={(e) => field("monthlyRent", e.target.value)}
                />
              </label>
              <label>
                Deposit (₹)
                <input
                  type="number"
                  min={0}
                  max={1000000}
                  value={draft.deposit}
                  onChange={(e) => field("deposit", e.target.value)}
                />
              </label>
            </div>
            <div className="budget-row">
              <label>
                Bedrooms
                <input
                  required
                  type="number"
                  min={1}
                  max={20}
                  value={draft.bedrooms}
                  onChange={(e) => field("bedrooms", e.target.value)}
                />
              </label>
              <label>
                Available from
                <input
                  required
                  type="date"
                  value={draft.availableFrom}
                  onChange={(e) => field("availableFrom", e.target.value)}
                />
              </label>
            </div>
            <label className="check-label">
              <input
                type="checkbox"
                checked={draft.furnished}
                onChange={(e) => field("furnished", e.target.checked)}
              />{" "}
              Furnished
            </label>
            <label>
              Upload photos
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                disabled={uploading || photos.length >= 8}
                onChange={(event) => {
                  void upload(event.target.files);
                  event.target.value = "";
                }}
              />
            </label>
            {uploading && <p role="status">Uploading photos…</p>}
            <div className="listing-photo-previews">
              {photos.map((url) => (
                <div key={url}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    loading="lazy"
                    decoding="async"
                    src={listingPhotoUrl(url, listingApiBase())}
                    alt="Listing photo preview"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      field("photos", photos.filter((item) => item !== url).join("\n"))
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
            <label>
              Photo links (optional)
              <textarea
                rows={3}
                placeholder="One HTTPS image URL per line, up to 8"
                value={draft.photos}
                onChange={(e) => field("photos", e.target.value)}
              />
            </label>
            <label>
              Amenities
              <input
                placeholder="Wi-Fi, kitchen, laundry"
                value={draft.amenities}
                onChange={(e) => field("amenities", e.target.value)}
              />
            </label>
            <button className="btn auth-submit" disabled={busy || uploading}>
              {busy ? "Saving…" : id ? "Save changes" : "Publish listing"} →
            </button>
          </form>
        ) : null}
        {error && (
          <p className="form-message" role="alert">
            {error} {id && <button onClick={() => setAttempt((n) => n + 1)}>Reload</button>}
          </p>
        )}
        <a className="text-link" href="/listings/manage">
          Manage my listings ↗
        </a>
      </section>
    </main>
  );
}
