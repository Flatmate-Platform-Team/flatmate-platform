export async function listingRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const base =
    process.env.NEXT_PUBLIC_API_URL ??
    window.location.protocol + "//" + window.location.hostname + ":4000";
  const response = await fetch(base + "/listings" + path, {
    ...init,
    credentials: "include",
    headers: { ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.message ?? "Could not connect to listings.");
  return result as T;
}
