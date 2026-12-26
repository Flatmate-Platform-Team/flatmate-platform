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
