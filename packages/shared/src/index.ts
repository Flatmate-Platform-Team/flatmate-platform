export type UserStatus = "PENDING" | "ACTIVE" | "SUSPENDED";

export interface BasicProfile {
  id: string;
  displayName: string;
  city?: string;
  bio?: string;
}

export interface PropertySummary {
  id: string;
  title: string;
  city: string;
  monthlyRent: number;
}

export type CompatibilityResult = {
  person: { id: string; displayName: string };
  score: number | null;
  compared: number;
  aligned: number;
  factors: {
    key: string;
    label: string;
    status: "aligned" | "different" | "missing";
    yourValue: string | null;
    theirValue: string | null;
  }[];
};

export type MessagePerson = {
  id: string;
  displayName: string;
  city: string | null;
  avatarUrl: string | null;
};

export type Conversation = {
  matchId: string;
  matchedAt: string;
  person: MessagePerson;
  unreadCount: number;
  lastMessage: { body: string; createdAt: string } | null;
};

export type ChatMessage = {
  hasPhoto?: boolean;
  id: string;
  matchId: string;
  senderId: string;
  senderName: string;
  body: string;
  createdAt: string;
  isMine: boolean;
};

export type MessagePage = {
  messages: ChatMessage[];
  nextCursor: string | null;
  person: MessagePerson;
};

export type MatchDetails = {
  you: { id: string; displayName: string; avatarUrl: string | null };
  matches: {
    id: string;
    createdAt: string;
    person: {
      id: string;
      displayName: string;
      profile: {
        bio: string | null;
        city: string | null;
        avatarUrl: string | null;
        budgetMin: number | null;
        budgetMax: number | null;
      } | null;
    };
  }[];
};

export function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort(
    (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  );
}

export type ListingDetails = {
  latitude?: number | null;
  longitude?: number | null;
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
  photoUrls: string[];
  amenities: string[];
  status?: "ACTIVE" | "RENTED" | "ARCHIVED";
  reviewStatus?: "LEGACY" | "PENDING" | "APPROVED" | "REJECTED";
  reviewNote?: string | null;
  reviewedAt?: string | null;
  updatedAt?: string;
  owner: { displayName: string };
};

export function listingPhotoUrl(url: string, apiBase: string) {
  return url.startsWith("/listing-media/") ? apiBase.replace(/\/+$/, "") + url : url;
}

export type ListingDraft = {
  areaPin: string;
  title: string;
  description: string;
  city: string;
  neighborhood: string;
  monthlyRent: string;
  deposit: string;
  bedrooms: string;
  furnished: boolean;
  availableFrom: string;
  photos: string;
  amenities: string;
};

export function listingDraft(listing?: ListingDetails): ListingDraft {
  return {
    title: listing?.title ?? "",
    description: listing?.description ?? "",
    city: listing?.city ?? "",
    neighborhood: listing?.neighborhood ?? "",
    areaPin:
      listing?.latitude != null && listing.longitude != null
        ? [listing.latitude, listing.longitude].join(", ")
        : "",
    monthlyRent: listing ? String(listing.monthlyRent) : "",
    deposit: listing?.deposit == null ? "" : String(listing.deposit),
    bedrooms: String(listing?.bedrooms ?? 1),
    furnished: listing?.furnished ?? false,
    availableFrom: listing?.availableFrom.slice(0, 10) ?? "",
    photos: listing?.photoUrls?.join("\n") ?? "",
    amenities: listing?.amenities?.join(", ") ?? "",
  };
}

export function listingPayload(draft: ListingDraft) {
  const { photos, amenities, ...details } = draft;
  return {
    ...details,
    photoUrls: photos
      .split(/\r?\n/)
      .map((value) => value.trim())
      .filter(Boolean),
    amenities: amenities
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  };
}

export type ListingSearch = {
  city: string;
  minRent: string;
  maxRent: string;
  minBedrooms: string;
  furnished: string;
  sort: string;
};

export const defaultListingSearch: ListingSearch = {
  city: "",
  minRent: "",
  maxRent: "",
  minBedrooms: "",
  furnished: "",
  sort: "newest",
};

export function listingSearchParams(search: ListingSearch, offset = 0) {
  const params = new URLSearchParams();
  Object.entries(search).forEach(([key, value]) => {
    if (value.trim()) params.set(key, value.trim());
  });
  params.set("offset", String(offset));
  params.set("limit", "30");
  return params;
}

export function filterSavedListings<T extends ListingDetails>(
  items: T[],
  search: ListingSearch,
): T[] {
  const location = search.city.trim().toLowerCase();
  const result = items.filter(
    (item) =>
      (!location || `${item.city} ${item.neighborhood ?? ""}`.toLowerCase().includes(location)) &&
      (!search.minRent || item.monthlyRent >= Number(search.minRent)) &&
      (!search.maxRent || item.monthlyRent <= Number(search.maxRent)) &&
      (!search.minBedrooms || item.bedrooms >= Number(search.minBedrooms)) &&
      (!search.furnished || item.furnished === (search.furnished === "true")),
  );
  if (search.sort === "rent_asc") result.sort((a, b) => a.monthlyRent - b.monthlyRent);
  if (search.sort === "rent_desc") result.sort((a, b) => b.monthlyRent - a.monthlyRent);
  if (search.sort === "available")
    result.sort((a, b) => a.availableFrom.localeCompare(b.availableFrom));
  return result;
}

export type HomeDashboard = {
  name: string;
  city?: string | null;
  flatmates: number;
  total: number;
  best: {
    id: string;
    displayName: string;
    score: number;
    aligned: number;
    compared: number;
  } | null;
  listings: Array<{
    id: string;
    title: string;
    city: string;
    neighborhood: string | null;
    monthlyRent: number;
    bedrooms: number;
    furnished: boolean;
    photoUrls: string[];
    saved: boolean;
  }>;
};

export type VerificationSummary = {
  email: { status: "VERIFIED" | "NOT_VERIFIED"; providers: string[] };
  phone: { status: "NOT_AVAILABLE" | "VERIFIED" | "NOT_VERIFIED" };
  identity: { status: "NOT_AVAILABLE" };
  listings: {
    status: "NOT_AVAILABLE";
    reviews?: Record<"APPROVED" | "PENDING" | "REJECTED" | "LEGACY", number>;
  };
};

export function verificationChecklist(data: VerificationSummary) {
  const verified = data.email.status === "VERIFIED";
  const providers = data.email.providers
    .map((name) => (name === "GOOGLE" ? "Google" : name === "APPLE" ? "Apple" : name))
    .join(", ");
  const counts = data.listings.reviews;
  const labels = counts
    ? [
        [counts.APPROVED, "approved"],
        [counts.PENDING, "awaiting review"],
        [counts.REJECTED, "rejected"],
        [counts.LEGACY, "without a recorded review"],
      ]
        .filter(([count]) => Number(count) > 0)
        .map((pair) => pair.join(" "))
        .join(" · ")
    : "";
  return [
    {
      symbol: "@",
      title: "Email address",
      verified,
      status: verified
        ? providers
          ? "Verified via " + providers
          : "Verified by email"
        : "Not verified",
      detail: verified
        ? providers
          ? "Your provider confirmed your email at sign-up."
          : "Your email address was confirmed with a code."
        : "No email confirmation is recorded for this account.",
    },
    {
      symbol: "⌂",
      title: "Listing reviews",
      verified: false,
      status: counts ? labels || "No active listings" : "Review data unavailable",
      detail:
        "Counts exclude rented and archived homes. Approval covers the listing content only. Property ownership has not been checked.",
    },
    {
      symbol: "⌕",
      title: "Phone number",
      verified: data.phone.status === "VERIFIED",
      status: data.phone.status === "VERIFIED" ? "Verified" : "Not verified",
      detail:
        data.phone.status === "VERIFIED"
          ? "Phone confirmed by SMS."
          : "No phone confirmation is recorded.",
    },
    {
      symbol: "◈",
      title: "Identity",
      verified: false,
      status: "Not available",
      detail: "This app does not check identity documents.",
    },
  ];
}

export function listingMap(home: ListingDetails) {
  const { latitude: lat, longitude: lon } = home;
  const area = [home.neighborhood, home.city].filter(Boolean).join(", ");
  const base = "https://www.openstreetmap.org";
  if (lat == null || lon == null)
    return { area, embed: null, link: base + "/search?query=" + encodeURIComponent(area) };
  const box = [
    Math.max(-180, lon - 0.025),
    lat - 0.02,
    Math.min(180, lon + 0.025),
    lat + 0.02,
  ].join(",");
  return {
    area,
    embed:
      base +
      "/export/embed.html?bbox=" +
      encodeURIComponent(box) +
      "&layer=mapnik&marker=" +
      lat +
      "%2C" +
      lon,
    link: base + "/?mlat=" + lat + "&mlon=" + lon + "#map=14/" + lat + "/" + lon,
  };
}
