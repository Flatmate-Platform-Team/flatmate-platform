"use client";
import { MatchHomes } from "@/components/match-homes";
import { CircleFeedback, FriendActions, useCircle } from "@/components/friend-actions";

import { Skeleton } from "@/components/skeleton";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { CompatibilityResult, MatchDetails } from "@flatmate/shared";
import { ProductNav } from "../../../components/product-nav";
import { MessageAvatar } from "../../../components/message-avatar";

export default function MatchCelebration() {
  const router = useRouter();
  const circle = useCircle();
  const [details, setDetails] = useState<MatchDetails | null>(null);
  const [matchId, setMatchId] = useState("");
  const [compatibility, setCompatibility] = useState<CompatibilityResult | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const match = details?.matches.find((item) => item.id === matchId);

  useEffect(() => {
    let active = true;
    const id = new URLSearchParams(window.location.search).get("matchId") ?? "";
    const api =
      process.env.NEXT_PUBLIC_API_URL ??
      window.location.protocol + "//" + window.location.hostname + ":4000";
    setMatchId(id);
    setError("");
    async function load() {
      const response = await fetch(api + "/matches", { credentials: "include" });
      if (response.status === 401) {
        router.replace("/login");
        return;
      }
      if (!response.ok) throw new Error("Could not load this match.");
      const result: MatchDetails = await response.json();
      const found = result.matches.find((item) => item.id === id);
      if (!found) throw new Error("This match is unavailable.");
      if (!active) return;
      setDetails(result);
      const comparison = await fetch(
        api + "/flatmates/" + encodeURIComponent(found.person.id) + "/compatibility",
        { credentials: "include" },
      ).catch(() => null);
      if (comparison?.ok && active) setCompatibility(await comparison.json().catch(() => null));
    }
    void load().catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "Could not load this match.");
    });
    return () => {
      active = false;
    };
  }, [attempt, router]);

  return (
    <main className="product-page">
      <ProductNav active="Messages" />
      <section className="shell celebration-shell">
        {error ? (
          <div className="listing-state" role="alert">
            <p>{error}</p>
            <button className="btn" onClick={() => setAttempt((value) => value + 1)}>
              Retry
            </button>
            <a className="text-link" href="/flatmates">
              Keep exploring
            </a>
          </div>
        ) : !details || !match ? (
          <Skeleton shape="people" label="Loading your match" />
        ) : (
          <div className="celebration-card">
            <p className="dashboard-kicker">A MUTUAL CONNECTION</p>
            <div className="celebration-avatars">
              <MessageAvatar name={details.you.displayName} url={details.you.avatarUrl} large />
              <span aria-hidden="true">♥</span>
              <MessageAvatar
                name={match.person.displayName}
                url={match.person.profile?.avatarUrl}
                large
              />
            </div>
            <h1>It’s a Match!</h1>
            <p>You and {match.person.displayName} liked each other.</p>
            {compatibility?.score != null ? (
              <p className="celebration-score">
                {compatibility.score}% aligned across {compatibility.compared} shared preferences
              </p>
            ) : null}
            <CircleFeedback circle={circle} />
            <MatchHomes homes={match.person.listings ?? []} />
            <FriendActions
              circle={circle}
              person={circle.people.find((p) => p.id === match.person.id)}
              inline
            />
            <div className="celebration-actions">
              <a
                className="dashboard-primary"
                href={"/messages?matchId=" + encodeURIComponent(match.id)}
              >
                Send Message ↗
              </a>
              <a className="btn" href="/flatmates">
                Keep Exploring
              </a>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
