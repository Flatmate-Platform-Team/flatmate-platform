import { BadRequestException } from "@nestjs/common";

function text(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max + 1) : "";
}

function list(value: unknown, maxItems: number, maxLength: number) {
  if (value === undefined || value === null) return [];
  if (
    !Array.isArray(value) ||
    value.length > maxItems ||
    value.some((item) => typeof item !== "string")
  )
    throw new BadRequestException("Enter a valid list of details.");
  const items = [...new Set(value.map((item: string) => item.trim()).filter(Boolean))];
  if (items.some((item) => item.length > maxLength))
    throw new BadRequestException("A listing detail is too long.");
  return items;
}

function areaPin(value: unknown, precision: number) {
  if (value === undefined) return {};
  if (value === null || (typeof value === "string" && !value.trim()))
    return { latitude: null, longitude: null };
  const parts = typeof value === "string" ? value.split(",").map((part) => part.trim()) : [];
  const [lat, lon] = parts.map(Number);
  if (
    parts.length !== 2 ||
    parts.some((part) => !/^[-+]?\d+(?:\.\d+)?$/.test(part)) ||
    Math.abs(lat) > 85 ||
    Math.abs(lon) > 180
  )
    throw new BadRequestException("Choose a valid spot on the map or clear the pin.");
  return { latitude: Number(lat.toFixed(precision)), longitude: Number(lon.toFixed(precision)) };
}
export function listingInput(body: Record<string, unknown>) {
  const title = text(body.title, 100);
  const description = text(body.description, 1600);
  const city = text(body.city, 80);
  const neighborhood = text(body.neighborhood, 100);
  const monthlyRent = Number(body.monthlyRent);
  const deposit = body.deposit == null || body.deposit === "" ? null : Number(body.deposit);
  const bedrooms = Number(body.bedrooms ?? 1);
  const availableFrom =
    typeof body.availableFrom === "string" ? new Date(body.availableFrom) : new Date("");
  const photoUrls = list(body.photoUrls, 8, 2048);
  const amenities = list(body.amenities, 12, 40);
  if (title.length < 8 || title.length > 100)
    throw new BadRequestException("Title must be 8 to 100 characters.");
  if (description.length < 20 || description.length > 1600)
    throw new BadRequestException("Description must be 20 to 1,600 characters.");
  if (city.length < 2 || city.length > 80) throw new BadRequestException("Enter a city name.");
  if (neighborhood.length > 100)
    throw new BadRequestException("Neighborhood must be 100 characters or fewer.");
  if (!Number.isInteger(monthlyRent) || monthlyRent < 1 || monthlyRent > 1000000)
    throw new BadRequestException("Enter a valid monthly rent.");
  if (deposit !== null && (!Number.isInteger(deposit) || deposit < 0 || deposit > 1000000))
    throw new BadRequestException("Enter a valid deposit amount.");
  if (!Number.isInteger(bedrooms) || bedrooms < 1 || bedrooms > 20)
    throw new BadRequestException("Bedrooms must be between 1 and 20.");
  if (Number.isNaN(availableFrom.getTime()))
    throw new BadRequestException("Choose a valid available date.");
  for (const url of photoUrls) {
    if (
      /^\/listing-media\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/i.test(
        url,
      )
    )
      continue;
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "https:" || parsed.username || parsed.password) throw new Error();
    } catch {
      throw new BadRequestException("Photo links must be valid HTTPS URLs.");
    }
  }
  return {
    title,
    description,
    city,
    neighborhood: neighborhood || null,
    ...(body.exactPin !== undefined ? areaPin(body.exactPin, 6) : areaPin(body.areaPin, 2)),
    monthlyRent,
    deposit,
    bedrooms,
    availableFrom,
    furnished: body.furnished === true || body.furnished === "true",
    photoUrls,
    amenities,
  };
}
