export function avatarSrc(url: string) {
  return url.startsWith("/profile-photos/")
    ? (process.env.EXPO_PUBLIC_API_URL ?? "").trim().replace(/\/+$/, "") + url
    : url;
}
