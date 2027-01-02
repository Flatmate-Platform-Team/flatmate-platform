import { listingApiBase } from "./listings";
export function momentMediaUrl(url: string) {
  return url.startsWith("/moment-media/") ? listingApiBase().replace(/\/+$/, "") + url : url;
}

export type WebMoment = {
  id: string;
  ownerId: string;
  owner: { id: string; displayName: string; profile?: { avatarUrl?: string | null } | null };
  mediaType: "PHOTO" | "VIDEO";
  mediaUrl: string;
  caption: string;
  overlayText: string | null;
  sticker: string | null;
  filter?: string;
  locationLabel?: string | null;
  audience?: string;
  allowSaving?: boolean;
  createdAt: string;
  expiresAt: string;
  viewedByMe?: boolean;
  myReaction?: string | null;
  relationship?: string;
  expired?: boolean;
};

export async function momentsRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const base =
    process.env.NEXT_PUBLIC_API_URL ??
    `${window.location.protocol}//${window.location.hostname}:4000`;
  const response = await fetch(`${base}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...(init?.body && !(init.body instanceof FormData)
        ? { "Content-Type": "application/json" }
        : {}),
      ...init?.headers,
    },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(
      response.status === 401
        ? "Please sign in to continue."
        : typeof payload?.message === "string"
          ? payload.message
          : "Could not complete the request.",
    );
  return payload as T;
}

export async function loadMomentFeed() {
  const [feed, mine] = await Promise.all([
    momentsRequest<{ moments: WebMoment[] }>("/moments/feed"),
    momentsRequest<{ moments: WebMoment[] }>("/moments/mine"),
  ]);
  return [...new Map([...feed.moments, ...mine.moments].map((item) => [item.id, item])).values()];
}
