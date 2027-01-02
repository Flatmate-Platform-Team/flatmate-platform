import { listingApiBase } from "./listings";
export function avatarSrc(url: string) {
  return url.startsWith("/profile-photos/") ? listingApiBase().replace(/\/+$/, "") + url : url;
}
