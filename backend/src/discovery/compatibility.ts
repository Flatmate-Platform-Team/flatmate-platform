export type CompatibilityProfile = {
  city: string | null;
  budgetMin: number | null;
  budgetMax: number | null;
  preferences: unknown;
};

const lifestyleFactors = [
  {
    key: "cleanliness",
    label: "Cleanliness",
    choices: ["Tidy every day", "Weekly cleaning", "Relaxed and respectful"],
  },
  {
    key: "sleep",
    label: "Sleeping habits",
    choices: ["Early nights", "Late nights", "Varies through the week"],
  },
  {
    key: "guests",
    label: "Guests",
    choices: ["A heads-up first", "Guests welcome often", "Mostly quiet at home"],
  },
  {
    key: "food",
    label: "Food preferences",
    choices: ["Cook most days", "Mix of cooking and ordering", "Own food routine"],
  },
  {
    key: "noise",
    label: "Noise preferences",
    choices: ["Quiet and calm", "Some music and conversation", "Headphones when needed"],
  },
  {
    key: "personalSpace",
    label: "Personal space",
    choices: ["A lot of solo time", "A good balance", "Enjoy shared time"],
  },
] as const;

type Factor = {
  key: string;
  label: string;
  status: "aligned" | "different" | "missing";
  yourValue: string | null;
  theirValue: string | null;
};

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

function budget(profile: CompatibilityProfile | null) {
  const min = profile?.budgetMin;
  const max = profile?.budgetMax;
  return typeof min === "number" &&
    typeof max === "number" &&
    Number.isFinite(min) &&
    Number.isFinite(max) &&
    min >= 0 &&
    max >= min
    ? { min, max }
    : null;
}

function city(profile: CompatibilityProfile | null) {
  return typeof profile?.city === "string"
    ? profile.city.trim().replace(/\s+/g, " ") || null
    : null;
}

function choice(profile: CompatibilityProfile | null, key: string, choices: readonly string[]) {
  const prefs = profile?.preferences;
  if (!prefs || typeof prefs !== "object" || Array.isArray(prefs)) return null;
  const value = (prefs as Record<string, unknown>)[key];
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value < choices.length
    ? choices[value]
    : null;
}

function factor(
  key: string,
  label: string,
  yourValue: string | null,
  theirValue: string | null,
  aligned: boolean,
): Factor {
  return {
    key,
    label,
    yourValue,
    theirValue,
    status:
      yourValue === null || theirValue === null ? "missing" : aligned ? "aligned" : "different",
  };
}

/** Each comparable factor has equal weight. Missing answers do not affect the score. */
export function calculateCompatibility(
  you: CompatibilityProfile | null,
  other: CompatibilityProfile | null,
) {
  const yourBudget = budget(you);
  const theirBudget = budget(other);
  const budgetText = (value: ReturnType<typeof budget>) =>
    value ? `${money.format(value.min)}–${money.format(value.max)} / month` : null;
  const yourCity = city(you);
  const theirCity = city(other);
  const factors: Factor[] = [
    factor(
      "budget",
      "Budget range",
      budgetText(yourBudget),
      budgetText(theirBudget),
      Boolean(
        yourBudget &&
        theirBudget &&
        Math.max(yourBudget.min, theirBudget.min) <= Math.min(yourBudget.max, theirBudget.max),
      ),
    ),
    factor(
      "location",
      "Preferred location",
      yourCity,
      theirCity,
      Boolean(yourCity && theirCity && yourCity.toLowerCase() === theirCity.toLowerCase()),
    ),
    ...lifestyleFactors.map(({ key, label, choices }) => {
      const yourValue = choice(you, key, choices);
      const theirValue = choice(other, key, choices);
      return factor(key, label, yourValue, theirValue, yourValue === theirValue);
    }),
  ];
  const compared = factors.filter((item) => item.status !== "missing");
  const aligned = compared.filter((item) => item.status === "aligned").length;
  return {
    score: compared.length ? Math.round((aligned / compared.length) * 100) : null,
    compared: compared.length,
    aligned,
    factors,
  };
}
