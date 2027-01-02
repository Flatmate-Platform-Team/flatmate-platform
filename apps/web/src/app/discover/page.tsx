"use client";
import { FromMatches } from "@/components/match-homes";

import { prefersSavedHomes, rememberHomesView } from "@/lib/cookie-preferences";
import { Skeleton } from "@/components/skeleton";
import { FormEvent, useEffect, useState } from "react";
import { ProductNav } from "../../components/product-nav";
import {
  listingMap,
  defaultListingSearch,
  filterSavedListings,
  listingPhotoUrl,
  listingSearchParams,
  type ListingDetails,
  type ListingSearch,
} from "@flatmate/shared";
import { listingApiBase } from "../../lib/listings";

function getApiUrl() {
  return (
    process.env.NEXT_PUBLIC_API_URL ??
    `${window.location.protocol}//${window.location.hostname}:4000`
  );
}

type Listing = ListingDetails & {
  id: string;
  title: string;
  description: string;
  city: string;
  neighborhood: string | null;
  monthlyRent: number;
  deposit: number | null;
  bedrooms: number;
  furnished: boolean;
  availableFrom: string;
  owner: { displayName: string };
};

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export default function DiscoverPage() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [savedListings, setSavedListings] = useState<Listing[]>([]);
  const [saveBusyId, setSaveBusyId] = useState("");
  const [saveError, setSaveError] = useState("");
  const [mapMode, setMapMode] = useState(false);
  const [pinId, setPinId] = useState("");
  const [savedLoading, setSavedLoading] = useState(true);
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  function selectView(saved: boolean) {
    setShowSavedOnly(saved);
    rememberHomesView(saved);
  }
  const resultsLoading = showSavedOnly ? savedLoading : loading;
  const [filters, setFilters] = useState<ListingSearch>(defaultListingSearch);
  const [applied, setApplied] = useState<ListingSearch>(defaultListingSearch);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const visibleListings = showSavedOnly ? filterSavedListings(savedListings, applied) : listings;

  const results = visibleListings;
  const index = Math.max(
    0,
    results.findIndex((home) => home.id === pinId),
  );
  const focusHome = results[index];
  const map = focusHome ? listingMap(focusHome) : null;
  const cards = mapMode && focusHome ? [focusHome] : results;
  function move(delta: number) {
    setPinId(results[(index + delta + results.length) % results.length].id);
  }
  async function loadListings(nextFilters: ListingSearch, offset = 0) {
    setLoading(true);
    setError("");
    const params = listingSearchParams(nextFilters, offset);
    try {
      const response = await fetch(`${getApiUrl()}/listings?${params}`, { credentials: "include" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? "Could not load homes.");
      setListings((current) =>
        offset
          ? [
              ...current,
              ...result.listings.filter(
                (item: Listing) => !current.some((existing) => existing.id === item.id),
              ),
            ]
          : result.listings,
      );
      setNextOffset(result.nextOffset ?? null);
      setApplied(nextFilters);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Could not connect to the API. Check that it is running.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setShowSavedOnly(prefersSavedHomes());
    void loadListings(defaultListingSearch);
  }, []);

  useEffect(() => {
    fetch(`${getApiUrl()}/listings/saved`, { credentials: "include" })
      .then(async (response) => {
        if (response.status === 401) return;
        if (!response.ok) throw new Error("Could not load your saved homes.");
        const result = await response.json();
        setSavedListings(result.listings);
        setSavedIds(result.listings.map((listing: Listing) => listing.id));
      })
      .catch(() => setSaveError("Saved homes are temporarily unavailable."))
      .finally(() => setSavedLoading(false));
  }, []);

  async function toggleSaved(id: string) {
    setSaveBusyId(id);
    setSaveError("");
    const isSaved = savedIds.includes(id);
    try {
      const response = await fetch(`${getApiUrl()}/listings/${encodeURIComponent(id)}/save`, {
        method: isSaved ? "DELETE" : "POST",
        credentials: "include",
      });
      const result = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(
          result?.message ??
            (response.status === 401 ? "Sign in to save a home." : "Could not update saved homes."),
        );
      setSavedIds((current) =>
        isSaved ? current.filter((savedId) => savedId !== id) : [...current, id],
      );
      setSavedListings((current) =>
        isSaved
          ? current.filter((listing) => listing.id !== id)
          : [...current, listings.find((listing) => listing.id === id)!],
      );
    } catch (reason) {
      setSaveError(reason instanceof Error ? reason.message : "Could not update saved homes.");
    } finally {
      setSaveBusyId("");
    }
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void loadListings(filters);
  }

  return (
    <main>
      <ProductNav active="Explore" />
      <section className="shell discover-page">
        <div className="eyebrow">
          <span className="eyebrow-dot" /> FIND A PLACE THAT FEELS RIGHT
        </div>
        <div className="discover-heading">
          <div>
            <h1>Find your kind of home.</h1>
            <p>Browse shared homes and rooms posted by the community.</p>
          </div>
          <a className="btn" href="/listings/new">
            List a room <span>↗</span>
          </a>
        </div>
        <form className="search-panel listing-search-panel" onSubmit={search}>
          <label>
            City or neighbourhood
            <input
              value={filters.city}
              onChange={(event) => setFilters({ ...filters, city: event.target.value })}
              placeholder="e.g. Bengaluru"
              maxLength={80}
            />
          </label>
          <label>
            Minimum bedrooms
            <select
              value={filters.minBedrooms}
              onChange={(event) => setFilters({ ...filters, minBedrooms: event.target.value })}
            >
              <option value="">Any</option>
              {[1, 2, 3, 4, 5].map((count) => (
                <option key={count} value={count}>
                  {count}+
                </option>
              ))}
            </select>
          </label>
          <label>
            Furnishing
            <select
              value={filters.furnished}
              onChange={(event) => setFilters({ ...filters, furnished: event.target.value })}
            >
              <option value="">Any</option>
              <option value="true">Furnished</option>
              <option value="false">Unfurnished</option>
            </select>
          </label>
          <label>
            Sort by
            <select
              value={filters.sort}
              onChange={(event) => setFilters({ ...filters, sort: event.target.value })}
            >
              <option value="newest">Newest</option>
              <option value="rent_asc">Lowest rent</option>
              <option value="rent_desc">Highest rent</option>
              <option value="available">Available soon</option>
            </select>
          </label>
          <label>
            Rent from
            <input
              type="number"
              min="0"
              value={filters.minRent}
              onChange={(event) => setFilters({ ...filters, minRent: event.target.value })}
              placeholder="₹ 0"
            />
          </label>
          <label>
            Rent to
            <input
              type="number"
              min="0"
              value={filters.maxRent}
              onChange={(event) => setFilters({ ...filters, maxRent: event.target.value })}
              placeholder="₹ 30,000"
            />
          </label>
          <button className="btn" disabled={loading}>
            {loading ? "Searching…" : "Search homes"}
          </button>
          <button
            className="text-link"
            type="button"
            disabled={loading}
            onClick={() => {
              setFilters(defaultListingSearch);
              void loadListings(defaultListingSearch);
            }}
          >
            Reset filters
          </button>
        </form>
        <div className="results-heading">
          <h2>
            {resultsLoading
              ? "Finding homes…"
              : `${visibleListings.length} ${visibleListings.length === 1 ? "home" : "homes"} ${showSavedOnly ? "saved" : "to explore"}`}
          </h2>
          <a className="text-link" href="/listings/new">
            Have a room to share? <span>↗</span>
          </a>
          <a className="text-link" href="/listings/manage">
            My listings ↗
          </a>
        </div>
        <FromMatches />
        <div className="listing-view-tabs" role="group" aria-label="Listing filter">
          <button type="button" aria-pressed={!showSavedOnly} onClick={() => selectView(false)}>
            All homes
          </button>
          <button type="button" aria-pressed={showSavedOnly} onClick={() => selectView(true)}>
            Saved homes
          </button>
        </div>
        {error && (
          <p className="listing-state listing-error" role="alert">
            {error}
          </p>
        )}
        {saveError && (
          <p className="listing-error" role="status">
            {saveError}
          </p>
        )}
        {!resultsLoading && !error && visibleListings.length === 0 && (
          <div className="listing-state">
            <span className="empty-icon">⌂</span>
            <h3>{showSavedOnly ? "No saved homes yet." : "No homes match just yet."}</h3>
            <p>
              {showSavedOnly
                ? "Save a community listing and it will stay here across your devices."
                : "Try a wider budget or another city, or be the first to post a room."}
            </p>
            {!showSavedOnly && (
              <a className="btn" href="/listings/new">
                Create a listing <span>↗</span>
              </a>
            )}
          </div>
        )}
        {results.length > 0 && (
          <div className="listing-view-tabs" role="group" aria-label="View homes">
            <button aria-pressed={!mapMode} onClick={() => setMapMode(false)}>
              List
            </button>
            <button aria-pressed={mapMode} onClick={() => setMapMode(true)}>
              Map
            </button>
          </div>
        )}
        {mapMode && map && (
          <section className="area-browser" aria-label="Map of selected home">
            <div className="area-steps">
              <button
                disabled={results.length < 2}
                aria-label="Previous home"
                onClick={() => move(-1)}
              >
                ←
              </button>
              <div aria-live="polite">
                <strong>
                  {map.area} · {currency.format(focusHome.monthlyRent)}/mo
                </strong>
                <br />
                {index + 1} of {results.length} loaded homes ·{" "}
                {map.embed ? "Approximate location" : "No pin shared"}
              </div>
              <button disabled={results.length < 2} aria-label="Next home" onClick={() => move(1)}>
                →
              </button>
            </div>
            {map.embed && (
              <iframe
                key={focusHome.id}
                title={"Approximate location in " + map.area}
                src={map.embed}
                loading="lazy"
              />
            )}
            <a className="text-link" target="_blank" rel="noopener noreferrer" href={map.link}>
              {map.embed ? "Open larger map" : "Search this area"} on OpenStreetMap ↗
            </a>
          </section>
        )}
        <div className="listing-grid">
          {cards.map((listing) => (
            <article className="home-card" key={listing.id}>
              <div
                className={
                  "home-card-art" + (listing.photoUrls?.[0] ? " has-listing-photo ft-lazy" : "")
                }
              >
                {listing.photoUrls?.[0] && (
                  <img
                    loading="lazy"
                    decoding="async"
                    alt=""
                    src={listingPhotoUrl(listing.photoUrls[0], listingApiBase())}
                  />
                )}
                {!listing.photoUrls?.[0] && (
                  <>
                    <span aria-hidden="true">⌂</span>
                    <i aria-hidden="true" />
                    <b aria-hidden="true" />
                  </>
                )}
                <button
                  type="button"
                  className="save-listing"
                  aria-label={savedIds.includes(listing.id) ? "Remove saved home" : "Save home"}
                  aria-pressed={savedIds.includes(listing.id)}
                  disabled={saveBusyId === listing.id}
                  onClick={() => void toggleSaved(listing.id)}
                >
                  {saveBusyId === listing.id ? "…" : savedIds.includes(listing.id) ? "♥" : "♡"}
                </button>
              </div>
              <div className="home-card-content">
                <p className="home-location">
                  {listing.neighborhood ? `${listing.neighborhood} · ` : ""}
                  {listing.city}
                </p>
                <h3>
                  <a href={"/listings/" + encodeURIComponent(listing.id)}>{listing.title}</a>
                </h3>
                <p className="home-description">{listing.description}</p>
                <div className="home-meta">
                  <span>
                    {listing.bedrooms} {listing.bedrooms === 1 ? "room" : "rooms"}
                  </span>
                  <span>{listing.furnished ? "Furnished" : "Unfurnished"}</span>
                  <span>
                    Available{" "}
                    {new Date(listing.availableFrom).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                    })}
                  </span>
                </div>
                <div className="home-card-footer">
                  <span>
                    <strong>{currency.format(listing.monthlyRent)}</strong>
                    <small>/ month</small>
                  </span>
                  <span className="home-owner">Hosted by {listing.owner.displayName}</span>
                </div>
                <a className="text-link" href={"/listings/" + encodeURIComponent(listing.id)}>
                  View details ↗
                </a>
              </div>
            </article>
          ))}
        </div>
        {resultsLoading ? (
          <Skeleton shape="homes" label="Loading homes" />
        ) : (
          !showSavedOnly &&
          nextOffset !== null && (
            <button
              className="btn"
              type="button"
              disabled={loading}
              onClick={() => void loadListings(applied, nextOffset)}
            >
              Load more homes
            </button>
          )
        )}
      </section>
      <footer className="shell footer">
        <a className="logo" href="/">
          <img
            className="flattik-lockup"
            src="/flattik.svg"
            width="122"
            height="27"
            alt="flattik"
          />
        </a>
        <p>Find your people. Find your place.</p>
        <span>© {new Date().getFullYear()} flattik · Beta</span>
      </footer>
    </main>
  );
}
