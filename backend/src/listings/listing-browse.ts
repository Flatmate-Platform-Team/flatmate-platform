import { BadRequestException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";

type Query = Record<string, string | string[] | undefined>;

export function listingBrowse(query: Query) {
  const integer = (key: string, min: number, max: number, fallback?: number) => {
    const raw = query[key];
    if (raw === undefined || raw === "") return fallback;
    if (typeof raw !== "string" || !/^\d+$/.test(raw) || Number(raw) < min || Number(raw) > max)
      throw new BadRequestException(`Enter a valid ${key}.`);
    return Number(raw);
  };
  const location = typeof query.city === "string" ? query.city.trim().slice(0, 80) : "";
  const minRent = integer("minRent", 0, 1000000);
  const maxRent = integer("maxRent", 0, 1000000);
  const minBedrooms = integer("minBedrooms", 1, 100);
  const offset = integer("offset", 0, 1000000, 0)!;
  const limit = integer("limit", 1, 60, 60)!;
  if (minRent !== undefined && maxRent !== undefined && minRent > maxRent)
    throw new BadRequestException("Minimum rent must be below maximum rent.");
  const furnished = query.furnished;
  if (furnished !== undefined && furnished !== "" && furnished !== "true" && furnished !== "false")
    throw new BadRequestException("Choose a valid furnishing option.");
  const sort = query.sort ?? "newest";
  const orders: Record<string, Prisma.ListingOrderByWithRelationInput[]> = {
    newest: [{ createdAt: "desc" }, { id: "desc" }],
    rent_asc: [{ monthlyRent: "asc" }, { id: "asc" }],
    rent_desc: [{ monthlyRent: "desc" }, { id: "desc" }],
    available: [{ availableFrom: "asc" }, { id: "asc" }],
  };
  if (typeof sort !== "string" || !Object.prototype.hasOwnProperty.call(orders, sort))
    throw new BadRequestException("Choose a valid sort order.");
  const where: Prisma.ListingWhereInput = {
    status: "ACTIVE",
    owner: { status: { not: "SUSPENDED" } },
    reviewStatus: { in: ["APPROVED", "LEGACY"] },
    ...(location
      ? {
          OR: [
            { city: { contains: location, mode: "insensitive" } },
            { neighborhood: { contains: location, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(minRent !== undefined || maxRent !== undefined
      ? { monthlyRent: { gte: minRent, lte: maxRent } }
      : {}),
    ...(minBedrooms !== undefined ? { bedrooms: { gte: minBedrooms } } : {}),
    ...(furnished === "true" || furnished === "false" ? { furnished: furnished === "true" } : {}),
  };
  return { where, orderBy: orders[sort], offset, limit };
}
