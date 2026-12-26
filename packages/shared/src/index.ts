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
