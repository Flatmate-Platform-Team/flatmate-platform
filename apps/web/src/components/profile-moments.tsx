"use client";
import { momentMediaUrl } from "@/lib/moments";

import { Skeleton } from "@/components/skeleton";
import { MyMoments } from "./my-moments";
import Link from "next/link";
import { useEffect, useState } from "react";
import { momentsRequest, type WebMoment } from "../lib/moments";

export function ProfileMoments({ ownerId }: { ownerId?: string }) {
  const [items, setItems] = useState<WebMoment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setItems([]);
    setItems([]);
    setError("");
    const path = ownerId ? `/moments/profile/${encodeURIComponent(ownerId)}` : "/moments/mine";
    momentsRequest<{ moments: WebMoment[] }>(path)
      .then((result) => {
        if (active) setItems(result.moments);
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
  }, [ownerId]);
  if (loading) return <Skeleton shape="rail" label="Loading Moments" />;
  if (ownerId && !items.length && !error) return null;
  return (
    <section className="profile-moment-section">
      <h2>{ownerId ? "Recent Moments" : "Your Moments"}</h2>
      {error && <p role="status">{error}</p>}
      {!ownerId && !items.length && !error && <p>No active Moments yet.</p>}
      <div className="web-moment-rail">
        {!ownerId && <MyMoments items={items} />}
        {items.slice(0, 6).map((item) => (
          <Link
            key={item.id}
            href={`/stories?moment=${encodeURIComponent(item.id)}`}
            className="profile-moment-thumb"
          >
            {item.mediaType === "PHOTO" ? (
              <img
                loading="lazy"
                decoding="async"
                src={momentMediaUrl(item.mediaUrl)}
                alt="Open photo Moment"
              />
            ) : (
              <video src={momentMediaUrl(item.mediaUrl)} muted preload="metadata" />
            )}
          </Link>
        ))}
      </div>
      {!ownerId && (
        <Link className="text-link" href="/stories?compose=1">
          Share a Moment ↗
        </Link>
      )}
    </section>
  );
}
