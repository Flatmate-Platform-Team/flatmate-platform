import { listingPhotoUrl } from "@flatmate/shared";

export function mobileListingPhotoUrl(url: string) {
  return listingPhotoUrl(url, process.env.EXPO_PUBLIC_API_URL ?? "");
}
