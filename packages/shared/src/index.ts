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

export type MatchedHome = { id: string; title: string; city: string; monthlyRent: number };
export type ListingInquiry = { matchId: string | null; sent: boolean };
export type MatchDetails = {
  you: { id: string; displayName: string; avatarUrl: string | null };
  matches: {
    id: string;
    createdAt: string;
    person: {
      id: string;
      displayName: string;
      listings?: MatchedHome[];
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
  const { photos, amenities, areaPin, ...details } = draft;
  return {
    ...details,
    exactPin: areaPin,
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
  avatarUrl?: string | null;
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
  identity: { status: "PENDING_PROVIDER" | "NOT_AVAILABLE" };
  listings: {
    status: "PENDING_PROVIDER" | "NOT_AVAILABLE";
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
      status: "Pending provider selection",
      detail: "Identity checks have not started. Do not send identification documents.",
    },
    {
      symbol: "⌂",
      title: "Property ownership",
      verified: false,
      status: "Pending provider selection",
      detail:
        "Listing approval covers content only. No ownership or right to rent has been confirmed.",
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

export const betaPolicies = {
  privacy: {
    title: "Privacy notice",
    intro:
      "This draft describes how flattik handles information on the beta website and apps. The team is still reviewing retention periods and jurisdiction.",
    sections: [
      [
        "Service diagnostics",
        "If a screen fails to render we send a failure category to the API. It excludes screen contents and error messages. We use IP addresses for rate limiting and track request timing and errors to investigate reliability.",
      ],
      [
        "Your account",
        "We use your name, email, session information and profile to run your account. Passwords are stored as salted hashes. Social sign-in can provide a provider identifier, name and email. Phone verification records a keyed digest of the number and confirmation time.",
      ],
      [
        "What people can see",
        "Members can see profile information you choose to share, including lifestyle preferences, budget, photos and location. Published listings and listing photos can be public. Matches see messages and attachments you send them. Household members can see shared expenses, chores and agreement details.",
      ],
      [
        "Moments and media",
        "Your audience settings control who can view a Moment. Moments normally expire after 24 hours. Saved copies may remain available in Memories. Avoid posting documents, faces without permission or precise home access details.",
      ],
      [
        "Safety reviews",
        "Administrators can review profiles, reported content and reports. We flag repeated bios and open reports for human review. Flags never suspend a member automatically. We keep a record of moderation decisions. Identity and property checks are pending provider selection. We do not ask for identity or property documents.",
      ],
      [
        "Cookies and device storage",
        "Essential website cookies manage sessions, sign-in and your cookie choice. Optional cookies remember your Explore view for up to 180 days. Use the cookie icon to change your choice. The mobile app uses secure session storage and may register a push token if you enable notifications.",
      ],
      [
        "Service providers",
        "Depending on which features you use, social sign-in, hosting, storage, maps, notification and delivery services may process data. When enabled, Resend handles email and Twilio handles verification texts. External images and maps may receive your network address.",
      ],
      [
        "Control and deletion",
        "Edit your profile, manage blocks or request deletion in Profile under Account security. Email confirmation is required. If delivery is unavailable, contact support. Deletion removes the account and schedules eligible media for cleanup. Shared household history can remain under a former member label. Backup, support and moderation retention periods are still under review.",
      ],
      [
        "Questions and requests",
        "Contact flattik for access, correction or deletion requests. Share only the details needed to identify your request. Never send a password, verification code or identity document.",
      ],
    ],
  },
  terms: {
    title: "Terms of use",
    intro:
      "Draft terms for the flattik beta. Governing jurisdiction and final terms are pending team review.",
    sections: [
      [
        "Using the beta",
        "Flattik helps people find flatmates, explore rooms and coordinate shared living. Features may change or be unavailable. Use accurate information, keep your account secure and only post material you have permission to share.",
      ],
      [
        "Treat people respectfully",
        "Do not impersonate others, harass, discriminate, threaten, spam, scrape profiles, evade restrictions or publish private information without permission. Report suspicious accounts and block unwanted contact.",
      ],
      [
        "Homes and money",
        "List only spaces you have authority to offer. Describe rent, deposits, availability and conditions accurately. A listing review checks content. It does not prove ownership, authority to rent, identity or safety. Inspect the property and verify the parties and documents independently before paying.",
      ],
      [
        "Shared living",
        "Compatibility suggestions are estimates. Expense tracking records amounts and repayments but does not move funds. Household agreements record members’ arrangements. Review them together and seek appropriate advice before relying on them.",
      ],
      [
        "Moderation and appeals",
        "Admins may review reports and restrict access for abuse. An account suspension ends sessions and hides the member from discovery. For a review, contact flattik with the account email and relevant context. Do not include sensitive documents.",
      ],
      [
        "Leaving flattik",
        "Use Account security to delete your account or contact support if you cannot sign in. Read the privacy notice for details about shared records, stored media and pending retention decisions.",
      ],
    ],
  },
} as const;
export const supportEmail = "flattik.app@gmail.com";

/** Editorial entry points. Photographs are illustrations, never member or listing data. */
export const spotlights = [
  {
    id: "home",
    label: "Shared homes",
    title: "Explore flats",
    web: "/discover",
    publicHref: "/discover",
    mobile: "/explore",
  },
  {
    id: "people",
    label: "Shared routines",
    title: "Find a flatmate",
    web: "/flatmates",
    publicHref: "/flatmates",
    mobile: "/discover",
  },
  {
    id: "city",
    label: "Life after move-in",
    title: "Run your household",
    web: "/household",
    publicHref: "/household",
    mobile: "/household",
  },
] as const;

export * from "./circle";

export * from "./map-pin";
