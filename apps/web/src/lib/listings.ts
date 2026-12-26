export function listingApiBase() {
  return (
    process.env.NEXT_PUBLIC_API_URL ??
    (typeof window === "undefined"
      ? ""
      : window.location.protocol + "//" + window.location.hostname + ":4000")
  );
}

export async function listingRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const base = listingApiBase();
  const json = init.body && !(typeof FormData !== "undefined" && init.body instanceof FormData);
  const response = await fetch(base + "/listings" + path, {
    ...init,
    credentials: "include",
    headers: { ...(json ? { "Content-Type": "application/json" } : {}), ...init.headers },
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.message ?? "Could not connect to listings.");
  return result as T;
}

export async function uploadListingPhoto(file: File): Promise<string> {
  const form = new FormData();
  form.append("photo", file);
  const response = await fetch(listingApiBase() + "/listing-media", {
    method: "POST",
    credentials: "include",
    body: form,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.url) throw new Error(result?.message ?? "Could not upload photo.");
  return result.url as string;
}
