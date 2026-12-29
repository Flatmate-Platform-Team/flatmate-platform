"use client";

import { Skeleton } from "@/components/skeleton";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { loadMomentFeed, type WebMoment } from "../lib/moments";

export function MomentsRail() {
  const [moments, setMoments] = useState<WebMoment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    loadMomentFeed()
      .then((rows) => {
        if (active) setMoments(rows);
      })
      .catch(() => {
        if (active) setError("Moments are temporarily unavailable.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const groups = useMemo(() => {
    const map = new Map<string, WebMoment[]>();
    for (const item of moments) map.set(item.ownerId, [...(map.get(item.ownerId) ?? []), item]);
    return [...map.values()].map((items) => ({
      ...items[0],
      viewedByMe: items.every((item) => item.viewedByMe),
    }));
  }, [moments]);
  return (
    <section className="dashboard-section dashboard-stories-section">
      <div className="dashboard-section-title">
        <div>
          <p className="dashboard-kicker">LIFE, SHARED</p>
          <h2>Flatmate Moments.</h2>
        </div>
        <Link href="/stories">
          See all <span>↗</span>
        </Link>
      </div>
      {loading && <Skeleton shape="rail" label="Loading Moments" />}
      <div className="web-moment-rail">
        <Link href="/stories?compose=1" className="web-moment-item">
          <span className="web-moment-add">＋</span>
          <strong>My Moment</strong>
        </Link>
        {groups.map((item) => (
          <Link
            key={item.ownerId}
            href={`/stories?moment=${encodeURIComponent(item.id)}`}
            className="web-moment-item"
          >
            <span className={`web-moment-ring ${item.viewedByMe ? "is-viewed" : ""}`}>
              {item.owner.profile?.avatarUrl ? (
                <img src={item.owner.profile.avatarUrl} alt="" />
              ) : (
                <b>{item.owner.displayName.charAt(0).toUpperCase()}</b>
              )}
            </span>
            <strong>{item.relationship === "MINE" ? "Your story" : item.owner.displayName}</strong>
          </Link>
        ))}
      </div>
      {error && (
        <p className="household-hint" role="status">
          {error}
        </p>
      )}
    </section>
  );
}
