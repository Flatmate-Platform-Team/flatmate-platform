"use client";

import { avatarSrc } from "../../lib/avatar";
import { Skeleton } from "@/components/skeleton";
import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ProductNav } from "../../components/product-nav";
import { ProfileMoments } from "../../components/profile-moments";

function getApiUrl() {
  return (
    process.env.NEXT_PUBLIC_API_URL ??
    `${window.location.protocol}//${window.location.hostname}:4000`
  );
}

type Person = {
  id: string;
  displayName: string;
  liked: boolean;
  profile: {
    avatarUrl?: string | null;
    bio: string | null;
    city: string | null;
    budgetMin: number | null;
    budgetMax: number | null;
  } | null;
};

const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export default function FlatmatesPage() {
  const router = useRouter();
  const [people, setPeople] = useState<Person[]>([]);
  const [city, setCity] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [blockNotice, setBlockNotice] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportNotice, setReportNotice] = useState("");
  const [passedIds, setPassedIds] = useState<string[]>([]);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const dragStartX = useRef(0);
  const knownMatches = useRef<Set<string> | null>(null);
  const swipeDeck = people.filter((person) => !person.liked && !passedIds.includes(person.id));
  const currentPerson = swipeDeck[0];

  async function loadPeople(cityFilter = "") {
    setLoading(true);
    setError("");
    const params = new URLSearchParams();
    if (cityFilter.trim()) params.set("city", cityFilter.trim());
    try {
      const response = await fetch(`${getApiUrl()}/flatmates?${params}`, {
        credentials: "include",
      });
      const result = await response.json();
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) throw new Error(result.message ?? "Could not load flatmate profiles.");
      setPeople(result.people);
      setPassedIds([]);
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
    void loadPeople();
  }, []);

  useEffect(() => {
    let active = true;
    let busy = false;
    async function checkMatches() {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const response = await fetch(getApiUrl() + "/matches", { credentials: "include" });
        if (!response.ok) return;
        const result: { matches: { id: string }[] } = await response.json();
        if (!active) return;
        const previous = knownMatches.current;
        const newest = previous && result.matches.find((item) => !previous.has(item.id));
        knownMatches.current = new Set(result.matches.map((item) => item.id));
        if (newest) router.push("/matches/celebrate?matchId=" + encodeURIComponent(newest.id));
      } catch {
        // Discovery remains available if the background refresh fails.
      } finally {
        busy = false;
      }
    }
    void checkMatches();
    const timer = window.setInterval(() => void checkMatches(), 20000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [router]);

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await loadPeople(city);
  }

  async function like(person: Person) {
    if (busyId) return;
    setBusyId(person.id);
    setError("");
    try {
      const response = await fetch(
        `${getApiUrl()}/flatmates/${encodeURIComponent(person.id)}/like`,
        {
          method: "POST",
          credentials: "include",
        },
      );
      const result = await response.json().catch(() => null);
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) throw new Error(result?.message ?? "Could not send your like.");
      setPeople((current) =>
        current.map((item) => (item.id === person.id ? { ...item, liked: true } : item)),
      );
      if (result.matched && result.matchId)
        router.push("/matches/celebrate?matchId=" + encodeURIComponent(result.matchId));
      setDragX(0);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not connect to the API.");
    } finally {
      setBusyId("");
    }
  }

  async function pass(person: Person) {
    if (busyId) return;
    setBusyId(person.id);
    setError("");
    try {
      const response = await fetch(
        `${getApiUrl()}/flatmates/${encodeURIComponent(person.id)}/pass`,
        {
          method: "POST",
          credentials: "include",
        },
      );
      const result = await response.json().catch(() => null);
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) throw new Error(result?.message ?? "Could not pass this profile.");
      setPassedIds((current) => (current.includes(person.id) ? current : [...current, person.id]));
      setDragX(0);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not connect to the API.");
    } finally {
      setBusyId("");
    }
  }

  async function block(person: Person) {
    if (
      busyId ||
      !window.confirm(
        `Block ${person.displayName}? Their profile and messages will be hidden from you. You can unblock them from your profile.`,
      )
    )
      return;
    setBusyId(person.id);
    setError("");
    setBlockNotice("");
    try {
      const response = await fetch(`${getApiUrl()}/users/${encodeURIComponent(person.id)}/block`, {
        method: "POST",
        credentials: "include",
      });
      const result = await response.json().catch(() => null);
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) throw new Error(result?.message ?? "Could not block this profile.");
      setPeople((current) => current.filter((item) => item.id !== person.id));
      setBlockNotice(`${person.displayName} is blocked. You can undo this in your profile.`);
      setDragX(0);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not connect to the API.");
    } finally {
      setBusyId("");
    }
  }

  async function report(event: FormEvent<HTMLFormElement>, person: Person) {
    event.preventDefault();
    if (busyId || reportReason.trim().length < 3) return;
    setBusyId(person.id);
    setError("");
    setReportNotice("");
    try {
      const response = await fetch(`${getApiUrl()}/users/${encodeURIComponent(person.id)}/report`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reportReason.trim() }),
      });
      const result = await response.json().catch(() => null);
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) throw new Error(result?.message ?? "Could not submit this report.");
      setReportReason("");
      setReportOpen(false);
      setReportNotice("Thanks. Your report was sent to the moderation team.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not connect to the API.");
    } finally {
      setBusyId("");
    }
  }

  function finishSwipe(person: Person, direction: "like" | "pass") {
    setDragging(false);
    if (busyId) {
      setDragX(0);
      return;
    }
    if (Math.abs(dragX) < 90) {
      setDragX(0);
      return;
    }
    if (direction === "like") void like(person);
    else void pass(person);
  }

  return (
    <main>
      <ProductNav active="Discover" />
      <section className="shell discover-page">
        <div className="eyebrow">
          <span className="eyebrow-dot" /> GOOD HOMES START WITH GOOD PEOPLE
        </div>
        <div className="discover-heading">
          <div>
            <h1>Meet your future flatmates.</h1>
            <p>
              Explore people by city, read a little about their routine, and connect when it feels
              right.
            </p>
          </div>
          <a className="text-link" href="/matches">
            See your matches <span>↗</span>
          </a>
        </div>
        {blockNotice && (
          <p className="listing-state" role="status">
            {blockNotice}
          </p>
        )}
        {reportNotice && (
          <p className="listing-state" role="status">
            {reportNotice}
          </p>
        )}
        <form className="people-search" onSubmit={search}>
          <label>
            Find people in a city
            <input
              value={city}
              onChange={(event) => setCity(event.target.value)}
              placeholder="e.g. Bengaluru"
              maxLength={80}
            />
          </label>
          <button className="btn" disabled={loading}>
            {loading ? "Loading…" : "Search people"}
          </button>
        </form>
        <div className="results-heading">
          <h2>
            {loading
              ? "Finding people…"
              : `${swipeDeck.length} ${swipeDeck.length === 1 ? "person" : "people"} to meet`}
          </h2>
          <span className="swipe-hint">Swipe right to like · left to pass</span>
        </div>
        {error && (
          <p className="listing-state listing-error" role="alert">
            {error}
          </p>
        )}
        {loading && <Skeleton shape="card" label="Loading people" />}
        {!loading && !error && !currentPerson && (
          <div className="listing-state">
            <span className="empty-icon">♡</span>
            <h3>You’re all caught up.</h3>
            <p>Check your mutual matches, browse homes, or update your profile preferences.</p>
            <div className="deck-empty-actions">
              <a className="btn" href="/matches">
                View matches <span>↗</span>
              </a>
              <a className="text-link" href="/discover">
                Browse homes <span>↗</span>
              </a>
            </div>
          </div>
        )}
        {!loading && !error && currentPerson && (
          <div className="swipe-layout">
            <article
              className={`swipe-card${dragging ? " is-dragging" : ""}`}
              style={{ transform: `translateX(${dragX}px) rotate(${dragX / 18}deg)` }}
              onPointerDown={(event) => {
                if (event.button !== 0 || busyId) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                dragStartX.current = event.clientX;
                setDragging(true);
                setDragX(0);
              }}
              onPointerMove={(event) => {
                if (dragging) setDragX(event.clientX - dragStartX.current);
              }}
              onPointerUp={() => finishSwipe(currentPerson, dragX >= 0 ? "like" : "pass")}
              onPointerCancel={() => {
                setDragging(false);
                setDragX(0);
              }}
              aria-label={`Profile for ${currentPerson.displayName}. Swipe right to like, left to pass.`}
            >
              <div className="swipe-card-visual">
                <span className="swipe-avatar" aria-hidden="true">
                  {currentPerson.profile?.avatarUrl ? (
                    <img
                      className="ft-face"
                      alt=""
                      src={avatarSrc(currentPerson.profile.avatarUrl)}
                    />
                  ) : (
                    currentPerson.displayName.trim().charAt(0).toUpperCase()
                  )}
                </span>
                <span
                  className={`swipe-stamp${dragX >= 0 ? " like-stamp" : " pass-stamp"}`}
                  style={{ opacity: dragging ? Math.min(1, Math.abs(dragX) / 90) : 0 }}
                  aria-hidden="true"
                >
                  {dragX >= 0 ? "LIKE" : "PASS"}
                </span>
                <p>{currentPerson.profile?.city || "City not added"}</p>
              </div>
              <div className="swipe-card-info">
                <div className="swipe-person-heading">
                  <h2>{currentPerson.displayName}</h2>
                  <span>Flatmate profile</span>
                </div>
                <p className="person-bio">
                  {currentPerson.profile?.bio || "This person hasn’t added a bio yet."}
                </p>
                <div className="home-meta">
                  {currentPerson.profile?.budgetMin !== null &&
                    currentPerson.profile?.budgetMin !== undefined && (
                      <span>From {rupees.format(currentPerson.profile.budgetMin)}</span>
                    )}
                  {currentPerson.profile?.budgetMax !== null &&
                    currentPerson.profile?.budgetMax !== undefined && (
                      <span>Up to {rupees.format(currentPerson.profile.budgetMax)}</span>
                    )}
                </div>
              </div>
            </article>
            <Link
              className="compatibility-link"
              href={"/compatibility/" + encodeURIComponent(currentPerson.id)}
            >
              View Compatibility <span aria-hidden="true">↗</span>
            </Link>
            <ProfileMoments ownerId={currentPerson.id} />
            <div className="swipe-controls" aria-label="Choose your response">
              <button
                className="swipe-pass"
                onClick={() => void pass(currentPerson)}
                disabled={busyId === currentPerson.id}
                aria-label="Pass this profile"
              >
                {busyId === currentPerson.id ? "…" : "×"}
              </button>
              <span>Pass</span>
              <button
                className="swipe-like"
                onClick={() => void like(currentPerson)}
                disabled={busyId === currentPerson.id}
                aria-label="Like this profile"
              >
                {busyId === currentPerson.id ? "…" : "♥"}
              </button>
              <span>Like</span>
            </div>
            <button
              className="profile-block-button"
              disabled={busyId === currentPerson.id}
              onClick={() => void block(currentPerson)}
            >
              Block this profile
            </button>
            <button
              className="profile-report-toggle"
              type="button"
              aria-expanded={reportOpen}
              onClick={() => setReportOpen((open) => !open)}
            >
              {reportOpen ? "Cancel report" : "Report this profile"}
            </button>
            {reportOpen && (
              <form
                className="profile-report-form"
                onSubmit={(event) => void report(event, currentPerson)}
              >
                <label htmlFor="profile-report-reason">What should our team know?</label>
                <textarea
                  id="profile-report-reason"
                  value={reportReason}
                  onChange={(event) => setReportReason(event.target.value)}
                  minLength={3}
                  maxLength={300}
                  required
                  rows={3}
                />
                <button
                  type="submit"
                  disabled={busyId === currentPerson.id || reportReason.trim().length < 3}
                >
                  {busyId === currentPerson.id ? "Sending…" : "Send report"}
                </button>
              </form>
            )}
          </div>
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
