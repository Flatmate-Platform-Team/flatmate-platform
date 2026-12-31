import { listingApiBase } from "./listings";

let reportedAt = 0;
export function reportRender(kind: "web-page" | "web-root") {
  if (Date.now() - reportedAt < 30000) return;
  reportedAt = Date.now();
  void fetch(listingApiBase() + "/diagnostics/render", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
    keepalive: true,
    body: JSON.stringify({ kind }),
  }).catch(() => undefined);
}
