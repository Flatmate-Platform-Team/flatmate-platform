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
  if (!file.size || file.size > 32 * 1024 * 1024) throw Error("Choose a photo up to 32 MB.");
  const src = URL.createObjectURL(file);
  const picture = new Image();
  const form = new FormData();
  try {
    picture.src = src;
    await picture.decode();
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1600 / Math.max(picture.naturalWidth, picture.naturalHeight));
    canvas.width = Math.max(1, Math.round(picture.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(picture.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error();
    ctx.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const image = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.86),
    );
    if (!image) throw Error();
    form.append("photo", image, "room.jpg");
  } catch {
    throw Error("Can’t open this photo. Try JPEG, PNG or WebP.");
  } finally {
    URL.revokeObjectURL(src);
  }
  const response = await fetch(listingApiBase().replace(/\/+$/, "") + "/listing-media", {
    method: "POST",
    credentials: "include",
    body: form,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.url) throw new Error(result?.message ?? "Could not upload photo.");
  return result.url as string;
}
