export type Consent = "essential" | "preferences";

const choice = "flattik_consent_v1";
const view = "flattik_homes_view";
const lifetime = 180 * 24 * 60 * 60;

function read(name: string) {
  try {
    const prefix = name + "=";
    return document.cookie
      .split(";")
      .map((pair) => pair.trim())
      .find((pair) => pair.startsWith(prefix))
      ?.slice(prefix.length);
  } catch {
    return undefined;
  }
}

function write(name: string, value: string, maxAge: number) {
  try {
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = name + "=" + value + "; Path=/; SameSite=Lax; Max-Age=" + maxAge + secure;
    return read(name) === (maxAge ? value : undefined);
  } catch {
    return false;
  }
}

export function consent(): Consent | null {
  const value = read(choice);
  return value === "essential" || value === "preferences" ? value : null;
}

export function saveConsent(value: Consent) {
  const saved = write(choice, value, lifetime);
  if (value === "essential") write(view, "", 0);
  return saved;
}

export function prefersSavedHomes() {
  return consent() === "preferences" && read(view) === "saved";
}

export function rememberHomesView(saved: boolean) {
  if (consent() === "preferences") write(view, saved ? "saved" : "all", lifetime);
}
