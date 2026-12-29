import path from "node:path";
import type { NextConfig } from "next";

// Next inlines public environment variables into browser bundles.
// Allow only the API origin. Never include a rejected name or value in logs.
const publicKeys = Object.keys(process.env).filter((key) => /^NEXT_PUBLIC_/i.test(key));
if (publicKeys.some((key) => key !== "NEXT_PUBLIC_API_URL")) {
  throw new Error(
    "Only NEXT_PUBLIC_API_URL may be public. Keep provider credentials on the backend.",
  );
}

const origin = process.env.NEXT_PUBLIC_API_URL;
if (origin) {
  let valid = false;
  try {
    const url = new URL(origin);
    valid =
      (url.protocol === "https:" || url.protocol === "http:") &&
      /^https?:\/\/[a-z0-9.\-:\[\]]+\/?$/i.test(origin) &&
      !url.username &&
      !url.password &&
      url.pathname === "/";
  } catch {
    // URL parser errors can contain the original input.
  }
  if (!valid)
    throw new Error(
      "NEXT_PUBLIC_API_URL must be a plain HTTP(S) origin without credentials, paths or query parameters.",
    );
}

const nextConfig: NextConfig = {
  devIndicators: { position: "bottom-right" },
  outputFileTracingRoot: path.resolve(process.cwd(), "../.."),
};

export default nextConfig;
