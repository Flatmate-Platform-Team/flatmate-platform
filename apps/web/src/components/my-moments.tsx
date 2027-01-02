"use client";
import { avatarSrc } from "../lib/avatar";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { WebMoment } from "../lib/moments";

export function MyMoments({ items }: { items: WebMoment[] }) {
  const [now, setNow] = useState(Date.now);
  const first = items
    .filter((row) => Date.parse(row.expiresAt) > now)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))[0];
  useEffect(() => {
    if (!first) return;
    const timer = setTimeout(
      () => setNow(Date.now()),
      Math.max(0, Date.parse(first.expiresAt) - Date.now() + 50),
    );
    return () => clearTimeout(timer);
  }, [first]);
  return (
    <div className="web-own-moments">
      <Link
        className="web-moment-item"
        href={first ? "/stories?mine=1" : "/stories?compose=1"}
        aria-label={first ? "Replay your Moments" : "Create a Moment"}
      >
        {first ? (
          <span className="web-moment-ring">
            {first.owner.profile?.avatarUrl ? (
              <img
                loading="lazy"
                decoding="async"
                src={avatarSrc(first.owner.profile.avatarUrl)}
                alt=""
              />
            ) : (
              <b>{first.owner.displayName.charAt(0).toUpperCase()}</b>
            )}
          </span>
        ) : (
          <span className="web-moment-add">＋</span>
        )}
        <strong>My Moment</strong>
      </Link>
      {first && (
        <Link className="web-own-add" href="/stories?compose=1" aria-label="Add a Moment">
          ＋
        </Link>
      )}
    </div>
  );
}
